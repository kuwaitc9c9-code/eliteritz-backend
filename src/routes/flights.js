const express = require("express");
const duffel = require("../lib/duffel");

const router = express.Router();

// POST /api/flights/search
// body: { origin, destination, departureDate, returnDate, cabinClass, adults, children, infants }
router.post("/search", async (req, res, next) => {
  try {
    const { origin, destination, departureDate, adults } = req.body || {};
    if (!origin || !destination || !departureDate || !adults) {
      return res.status(400).json({ error: "origin و destination و departureDate و adults مطلوبة" });
    }
    const result = await duffel.searchFlights(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// POST /api/flights/offer/confirm
// body: { offerId }
router.post("/offer/confirm", async (req, res, next) => {
  try {
    const { offerId } = req.body || {};
    if (!offerId) return res.status(400).json({ error: "offerId مطلوب" });
    const confirm = await duffel.getOfferForConfirm(offerId);
    res.json(confirm);
  } catch (err) {
    next(err);
  }
});

module.expo