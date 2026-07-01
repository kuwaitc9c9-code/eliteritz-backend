const express = require("express");
const travelpayouts = require("../lib/travelpayouts");
const paypal = require("../lib/paypal");
const { store } = require("../lib/store");
const { v4: uuid } = require("uuid");

const router = express.Router();

// POST /api/hotels/search
// body: { city, cityAr, lat, lng, checkIn, checkOut, rooms, adults, children }
router.post("/search", async (req, res, next) => {
  try {
    const { city, checkIn, checkOut } = req.body || {};
    if (!city || !checkIn || !checkOut) {
      return res.status(400).json({ error: "city و checkIn و checkOut مطلوبة" });
    }
    const result = await travelpayouts.searchHotels(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/hotels/rates
// body: { hotelId, checkIn, checkOut, adults }
router.post("/rates", async (req, res, next) => {
  try {
    const { hotelId, checkIn, checkOut } = req.body || {};
    if (!hotelId || !checkIn || !checkOut) {
      return res.status(400).json({ error: "hotelId و checkIn و checkOut مطلوبة" });
    }
    const result = await travelpayouts.getRates(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/hotels/quote
// body: { hotelId, checkIn, checkOut, adults }
router.post("/quote", async (req, res, next) => {
  try {
    const { hotelId, checkIn, checkOut } = req.body || {};
    if (!hotelId || !checkIn || !checkOut) {
      return res.status(400).json({ error: "hotelId و checkIn و checkOut مطلوبة" });
    }
    const result = await travelpayouts.quote(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/hotels/booking/payment
// ينشئ طلب دفع PayPal لمبلغ الحجز، ويسجّل حجزاً أولياً بحالة "بانتظار الدفع".
// body متوقع: { hotel, meta, totalAmount, currency, demo }
router.post("/booking/payment", async (req, res, next) => {
  try {
    const { hotel, meta, totalAmount, currency, demo } = req.body || {};
    if (!totalAmount || !currency) {
      return res.status(400).json({ error: "totalAmount و currency مطلوبة" });
    }
    const bookingId = uuid();
    store.insert("hotel_bookings", {
      id: bookingId,
      hotel,
      meta,
      totalAmount,
      currency,
      demo: !!demo,
      status: "pending_payment",
      createdAt: new Date().toISOString(),
    });
    const { paypalOrderId } = await paypal.createOrder({ amount: totalAmount, currency });
    store.update("hotel_bookings", bookingId, { paypalOrderId });
    res.json({ bookingId, paypalOrderId });
  } catch (err) {
    next(err);
  }
});

// POST /api/hotels/booking/finalize
// body: { bookingId, lang }
// يلتقط الدفعة عبر PayPal، ثم يضع الحجز في حالة "بانتظار تأكيد الفريق"
// (راجع التعليق التوضيحي في src/lib/travelpayouts.js لفهم السبب).
router.post("/booking/finalize", async (req, res, next) => {
  try {
    const { bookingId } = req.body || {};
    const booking = store.get("hotel_bookings", bookingId);
    if (!booking) return res.status(404).json({ error: "الحجز غير موجود" });

    const capture = booking.demo
      ? { status: "COMPLETED", captureId: "DEMO", amount: booking.totalAmount, currency: booking.currency }
      : await paypal.captureOrder(booking.paypalOrderId);

    const bookingReference = `ER-H-${bookingId.slice(0, 8).toUpperCase()}`;
    store.update("hotel_bookings", bookingId, {
      status: "pending_team_confirmation",
      bookingReference,
      capture,
    });
    res.json({ bookingId, bookingReference });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
