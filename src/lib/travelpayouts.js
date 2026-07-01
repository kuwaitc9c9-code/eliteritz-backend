// عميل بسيط لواجهة Travelpayouts/Hotellook للفنادق:
// https://support.travelpayouts.com/hc/en-us/categories/201421967
//
// تنبيه مهم يجب قراءته قبل الاعتماد على هذا الملف في الإنتاج:
// Travelpayouts/Hotellook هو "محرّك مقارنة أسعار وروابط إحالة" (affiliate) —
// أي أن الحجز الفعلي للغرفة يتم لدى الفندق أو منصة الحجز الشريكة (مثل
// Booking.com)، وليس لديكم مباشرة. هذا يعني أن واجهته لا توفر عادة "إنشاء
// حجز" حقيقي عبر API تتحكمون فيه أنتم، بخلاف Duffel للرحلات الذي يدعم
// الحجز الفعلي والدفع عبر الـ API.
//
// لذلك تم تصميم /api/hotels/booking/payment و /api/hotels/booking/finalize
// أدناه على النحو التالي (وهو نمط شائع وآمن لهذه الحالة):
//   1) نُحصّل مبلغ الحجز من العميل مباشرة عبر PayPal (كما في الرحلات تماماً).
//   2) نسجّل الحجز في قاعدة بياناتنا بحالة "بانتظار تأكيد الفريق" بدل تأكيد
//      فوري تلقائي، ليقوم فريق EliteRitz بإتمام الحجز الفعلي يدوياً أو عبر
//      نظام حجز فنادق حقيقي (Channel Manager / GDS) إن توفر لاحقاً.
// إن كان لديكم عقد مباشر مع مزوّد حجز فنادق يدعم الحجز الفوري عبر API
// (مثل Amadeus أو مزوّد GDS آخر)، استبدلوا هذا الملف بعميل ذلك المزوّد.

const { config } = require("../config");

function assertConfigured() {
  if (!config.travelpayouts.apiToken) {
    const err = new Error("TRAVELPAYOUTS_API_TOKEN غير مضبوط في متغيرات البيئة");
    err.status = 503;
    throw err;
  }
}

async function tpFetch(pathname, params = {}) {
  assertConfigured();
  const url = new URL(`${config.travelpayouts.hotelsApiBase}${pathname}`);
  url.searchParams.set("token", config.travelpayouts.apiToken);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
  }
  const res = await fetch(url.toString());
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(`Travelpayouts API error (${res.status})`);
    err.status = res.status;
    err.details = json;
    throw err;
  }
  return json;
}

// حقول الطلب المتوقعة من الواجهة الأمامية (استُنتجت من نموذج البحث):
// { city, cityAr, lat, lng, checkIn, checkOut, rooms, adults, children }
async function searchHotels({ city, lat, lng, checkIn, checkOut, adults = 2, rooms = 1 }) {
  const json = await tpFetch("/cache/searchHotelsByRates.json", {
    location: city,
    checkIn,
    checkOut,
    adults,
    limit: 30,
    currency: "usd",
  });
  const hotels = Array.isArray(json)
    ? json.map((h) => ({
        hotelId: h.hotelId,
        name: h.hotelName,
        stars: h.stars,
        pricePerNight: h.priceFrom,
        currency: "USD",
        location: { lat: h.location?.lat ?? lat, lng: h.location?.lon ?? lng },
      }))
    : [];
  return { hotels, checkIn, checkOut, rooms, adults };
}

// أسعار الغرف لفندق محدد
async function getRates({ hotelId, checkIn, checkOut, adults = 2 }) {
  const json = await tpFetch("/cache/searchHotelsByRates.json", {
    hotelId,
    checkIn,
    checkOut,
    adults,
    currency: "usd",
  });
  return { hotelId, checkIn, checkOut, rates: json || [] };
}

// "عرض سعر" نهائي قبل الدفع — نعيد جلب السعر للتأكد أنه لم يتغيّر
// (Travelpayouts لا يوفر قفل سعر حقيقي كما في أنظمة الحجز المباشر).
async function quote({ hotelId, checkIn, checkOut, adults = 2 }) {
  const fresh = await getRates({ hotelId, checkIn, checkOut, adults });
  const bestRate = fresh.rates?.[0];
  if (!bestRate) {
    const err = new Error("لا يوجد سعر متاح لهذا الفندق في هذه التواريخ");
    err.status = 404;
    throw err;
  }
  return {
    hotelId,
    checkIn,
    checkOut,
    rate: { currency: "USD", amount: bestRate.priceFrom },
  };
}

module.exports = { searchHotels, getRates, quote };
