// عميل بسيط لواجهة Duffel لبحث وحجز الرحلات: https://duffel.com/docs/api
// كل الدوال هنا تفترض أن DUFFEL_API_KEY مضبوط في متغيرات البيئة.
// ملاحظة: Duffel يوفر مفاتيح اختبار (duffel_test_...) تُرجع رحلات وهمية
// آمنة للتجربة قبل التبديل لمفتاح حقيقي (duffel_live_...).
//
// تحديث مهم: الحقول أدناه (id, airlineLogoUrl, originIata, durationMinutes,
// stops على مستوى الـ slice، passengerCount...) لم تُستنتج تخميناً، بل
// استُخرجت حرفياً من قراءة الكود الفعلي لصفحتي نتائج البحث وتأكيد الحجز في
// الواجهة الأمامية (index-CDUYjY1J-apifix2.js). أي تغيير هنا يجب أن يبقى
// مطابقاً تماماً لتلك الأسماء وإلا ستعود مشكلة الحقول الفارغة (undefined).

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

// يحوّل مدة Duffel بصيغة ISO 8601 (مثال: "PT5H30M") إلى عدد دقائق صحيح،
// لأن الواجهة الأمامية تتوقع durationMinutes كرقم مباشرة وليس نصاً.
function isoDurationToMinutes(iso) {
  if (!iso) return null;
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(iso);
  if (!m) return null;
  const hours = Number(m[1] || 0);
  const minutes = Number(m[2] || 0);
  return hours * 60 + minutes;
}

// يحوّل slice خام من Duffel إلى الشكل الذي تقرأه الواجهة مباشرة على
// مستوى الـ slice نفسه (originIata, destinationIata, departingAt, arrivingAt,
// durationMinutes, stops) بدل تركها متداخلة داخل segments[].
function mapSlice(slice) {
  const segments = slice.segments || [];
  const first = segments[0];
  const last = segments[segments.length - 1] || first;
  return {
    originIata: slice.origin?.iata_code || first?.origin?.iata_code,
    originCity: slice.origin?.city_name || slice.origin?.city?.name,
    destinationIata: slice.destination?.iata_code || last?.destination?.iata_code,
    destinationCity: slice.destination?.city_name || slice.destination?.city?.name,
    departingAt: first?.departing_at,
    arrivingAt: last?.arriving_at,
    durationMinutes: isoDurationToMinutes(slice.duration),
    stops: Math.max(0, segments.length - 1),
  };
}

// يحوّل عرض (offer) خام من Duffel إلى الشكل الذي تعرضه بطاقة الرحلة في
// نتائج البحث وصفحة تأكيد الحجز.
function mapOffer(offer) {
  const firstSlice = offer.slices?.[0];
  const firstSegment = firstSlice?.segments?.[0];
  return {
    id: offer.id, // مهم: الواجهة تستخدم "id" وليس "offerId" لبناء رابط /book/:id
    airlineName: firstSegment?.marketing_carrier?.name || offer.owner?.name || "",
    airlineLogoUrl:
      firstSegment?.marketing_carrier?.logo_symbol_url ||
      firstSegment?.marketing_carrier?.logo_lockup_url ||
      offer.owner?.logo_symbol_url ||
      null,
    cabinClass: offer.cabin_class || firstSegment?.passengers?.[0]?.cabin_class || "economy",
    totalAmount: offer.total_amount,
    totalCurrency: offer.total_currency,
    passengerCount: (offer.passengers || []).length,
    slices: (offer.slices || []).map(mapSlice),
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

// يُستخدم في GET /api/flights/offer/confirm — لاحظ أن الشكل هنا مختلف
// عمداً عن نتائج البحث: الواجهة في صفحة تأكيد الحجز تقرأ غلافاً يحوي
// { offer, currency, passengerSlots, identityDocumentsRequired } وليس
// العرض مباشرة، بخلاف بطاقات نتائج البحث.
async function getOfferForConfirm(offerId) {
  const json = await duffelFetch(
    `/air/offers/${encodeURIComponent(offerId)}?return_available_services=true`
  );
  const raw = json.data;
  const offer = mapOffer(raw);
  const identityDocumentsRequired = (raw.passenger_identity_documents_required ?? false) === true;
  const passengerSlots = (raw.passengers || []).map((p) => ({ type: p.type || "adult" }));

  return {
    offer,
    currency: offer.totalCurrency,
    passengerSlots,
    identityDocumentsRequired,
  };
}

// إنشاء حجز فعلي لدى Duffel بعد تأكيد الدفع من العميل (عبر PayPal).
// يستخدم رصيد الوكالة (balance) بافتراض أن EliteRitz له رصيد مسبق لدى Duffel.
// حقول الراكب هنا (givenName, familyName, bornOn, phoneNumber...) تطابق
// تماماً ما ترسله الواجهة فعلياً (راجع دالة K() في صفحة تأكيد الحجز).
async function createOrder({ offerId, passengers, contact }) {
  const confirm = await getOfferForConfirm(offerId);
  const offer = confirm.offer;
  const json = await duffelFetch("/air/orders", {
    method: "POST",
    body: {
      type: "instant",
      selected_offers: [offerId],
      passengers: (passengers || []).map((p, i) => {
        const mapped = {
          id: p.id || `pas_${i}`,
          title: p.title || "mr",
          given_name: p.givenName,
          family_name: p.familyName,
          born_on: p.bornOn,
          email: p.email || contact?.email,
          phone_number: p.phoneNumber || contact?.phoneNumber,
          gender: p.gender || "m",
        };
        if (confirm.identityDocumentsRequired && p.passportNumber) {
          mapped.identity_documents = [
            {
              type: "passport",
              unique_identifier: p.passportNumber,
              issuing_country_code: p.passportCountry,
              expires_on: p.passportExpiry,
            },
          ];
        }
        return mapped;
      }),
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

module.exports = { searchFlights, getOfferForConfirm, createOrder };
