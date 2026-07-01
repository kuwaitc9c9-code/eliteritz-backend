const express = require("express");
const { v4: uuid } = require("uuid");
const duffel = require("../lib/duffel");
const paypal = require("../lib/paypal");
const { sendMail } = require("../lib/mailer");
const { store } = require("../lib/store");

const router = express.Router();

// POST /api/bookings/payment  (حجوزات الرحلات)
// body: { offerId, passengers }
router.post("/payment", async (req, res, next) => {
  try {
    const { offerId, passengers } = req.body || {};
    if (!offerId) return res.status(400).json({ error: "offerId مطلوب" });

    const { offer } = await duffel.getOfferForConfirm(offerId);
    const { paypalOrderId } = await paypal.createOrder({
      amount: offer.totalAmount,
      currency: offer.totalCurrency,
    });

    store.insert("bookings", {
      id: paypalOrderId,
      type: "flight",
      offerId,
      passengers,
      amount: offer.totalAmount,
      currency: offer.totalCurrency,
      status: "pending_payment",
      createdAt: new Date().toISOString(),
    });

    res.json({ paypalOrderId });
  } catch (err) {
    next(err);
  }
});

// POST /api/bookings/finalize
// body: { paypalOrderId, lang }
router.post("/finalize", async (req, res, next) => {
  try {
    const { paypalOrderId, lang } = req.body || {};
    const record = store.get("bookings", paypalOrderId);
    if (!record) return res.status(404).json({ error: "لم يتم العثور على طلب الحجز" });

    const capture = await paypal.captureOrder(paypalOrderId);
    if (capture.status !== "COMPLETED") {
      return res.status(402).json({ error: "لم يتم تأكيد الدفع بعد" });
    }

    const order = await duffel.createOrder({
      offerId: record.offerId,
      passengers: record.passengers,
      contact: record.passengers?.[0],
    });

    const bookingId = order?.id || uuid();
    store.update("bookings", paypalOrderId, {
      status: "confirmed",
      bookingId,
      duffelOrderId: order?.id,
      capture,
      lang,
    });

    const contactEmail = record.passengers?.[0]?.email;
    if (contactEmail) {
      await sendMail({
        to: contactEmail,
        subject: "EliteRitz — تأكيد حجز رحلتك / Your flight booking is confirmed",
        html: `<p>رقم الحجز / Booking reference: <b>${bookingId}</b></p>`,
      });
    }

    res.json({ bookingId });
  } catch (err) {
    next(err);
  }
});

// GET /api/bookings/:id
router.get("/:id", (req, res) => {
  const record = store.get("bookings", req.params.id) || store.get("hotel_bookings", req.params.id);
  if (!record) return res.status(404).json({ error: "الحجز غير موجود" });
  res.json(record);
});

// POST /api/bookings/:id/resend-email
router.post("/:id/resend-email", async (req, res, next) => {
  try {
    const record = store.get("bookings", req.params.id);
    if (!record) return res.status(404).json({ error: "الحجز غير موجود" });
    const contactEmail = record.passengers?.[0]?.email;
    if (!contactEmail) return res.status(400).json({ error: "لا يوجد بريد إلكتروني مرتبط بهذا الحجز" });
    await sendMail({
      to: contactEmail,
      subject: "EliteRitz — إعادة إرسال تأكيد الحجز",
      html: `<p>رقم الحجز: <b>${record.bookingId || record.id}</b></p>`,
    });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.expo