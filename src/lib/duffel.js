// عميل بسيط لواجهة Duffel لبحث وحجز الرحلات: https://duffel.com/docs/api
// كل الدوال هنا تفترض أن DUFFEL_API_KEY مضبوط في متغيرات البيئة.
// ملاحظة: Duffel يوفر مفاتيح اختبار (duffel_test_...) تُرجع رحلات وهمية
// آمنة للتجربة قبل التبديل لمفتاح حقيقي (duffel_live_...).

const { config } = require("../config");

function assertConfigured() {
  if (!config.duffel.apiKey) {
    const err = new Error("DUFFEL_API_KEY غير مضبوط في متغيرات البيئة");
    err.status = 503;
    throw err;
  }
}

async function duffelFetch(pathname, { method = "GET", body } = {}) {
  assertConfigured();
  const res = await fetch(`${config.duffel.apiBase}${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${config.duffel.apiKey}`,
      "Content-Type": "application/json",
      "Duffel-Version": config.duffel.apiVersion,
      Accept: "application/json",
    },
    body: body ? JSON.stringify({ data: body }) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const message = json?.errors?.[0]?.message || `Duffel API error (${res.status})`;
    const err = new Error(message);
    err.status = res.status;
    err.details = json;
    throw err;
  }
  return json;
}

// يحوّل عرض Duffel الخام إلى الشكل المبسّط الذي تتوقعه الواجهة الأمامية
// (تم استنتاج الحقول: offerId, airlineName, cabinClass, totalAmount,
// totalCurrency, stops, slices من شيفرة الواجهة الأمامية المبنية).
function mapOffer(offer) {
  const firstSlice = offer.slices?.[0];
  const firstSegment = firstSlice?.segments?.[0];
  const stops = firstSlice ? Math.max(0, (firstSlice.segments?.length || 1) - 1) : 0;
  return {
    offerId: offer.id,
    airlineName: firstSegment?.marketing_carrier?.name || offer.owner?.name || "",
    cabinClass: offer.cabin_class || firstSegment?.passengers?.[0]?.cabin_class || "economy",
    totalAmount: offer.total_amount,
    totalCurrency: offer.total_currency,
    stops,
    slices: (offer.slices || []).map((slice) => ({
      duration: slice.duration,
      segments: (slice.segments || []).map((seg) => ({
        origin: seg.origin?.iata_code,
        destination: seg.destination?.iata_code,
        departingAt: seg.departing_at,
        arrivingAt: seg.arriving_at,
        flightNumber: `${seg.marketing_carrier?.iata_code || ""}${seg.marketing_carrier_flight_number || ""}`,
        carrierName: seg.marketing_carrier?.name,
      })),
    })),
    expiresAt: offer.expires_at,
  };
}

function buildPassengers({ adults = 1, children = 0, infants = 0 }) {
  const passengers = [];
  for (let i = 0; i < adults; i++) passengers.push({ type: "adult" });
  for (let i = 0; i < children; i++) passengers.push({ type: "child" });
  for (let i = 0; i < infants; i++) passengers.push({ type: "infant_without_seat" });
  return passengers;
}

// تطابق حقول الطلب المكتشفة من الواجهة الأمامية:
// { origin, destination, departureDate, returnDate, cabinClass, adults, children, infants }
async function searchFlights({ origin, destination, departureDate, returnDate, cabinClass, adults, children, infants }) {
  const slices = [{ origin, destination, departure_date: departureDate }];
  if (returnDate) slices.push({ origin: destination, destination: origin, departure_date: returnDate });

  const json = await duffelFetch("/air/offer_requests?return_offers=true", {
    method: "POST",
    body: {
      slices,
      passengers: buildPassengers({ adults, children, infants }),
      cabin_class: cabinClass || "economy",
    },
  });

  const offers = (json.data?.offers || []).map(mapOffer);
  return { offers, currency: offers[0]?.totalCurrency };
}

async function getOffer(offerId) {
  const json = await duffelFetch(`/air/offers/${encodeURIComponent(offerId)}`);
  return mapOffer(json.data);
}

// إنشاء حجز فعلي لدى Duffel بعد تأكيد الدفع من العميل (عبر PayPal).
// يستخدم رصيد الوكالة (balance) بافتراض أن EliteRitz له رصيد مسبق لدى Duffel.
// إن كنتم تستخدمون طريقة دفع أخرى لدى Duffel، عدّلوا "payments" أدناه حسب
// توثيق Duffel: https://duffel.com/docs/api/orders/create-order
async function createOrder({ offerId, passengers, contact }) {
  const offer = await getOffer(offerId);
  const json = await duffelFetch("/air/orders", {
    method: "POST",
    body: {
      type: "instant",
      selected_offers: [offerId],
      passengers: (passengers || []).map((p, i) => ({
        id: p.id || `pas_${i}`,
        title: p.title || "mr",
        given_name: p.firstName,
        family_name: p.lastName,
        born_on: p.birthDate,
        email: p.email || contact?.email,
        phone_number: p.phone || contact?.phone,
        gender: p.gender || "m",
      })),
      payments: [
        {
          type: "balance",
          currency: offer.totalCurrency,
          amount: offer.totalAmount,
        },
      ],
    },
  });
  return json.data;
}

module.exports = { searchFlights, getOffer, createOrder };
