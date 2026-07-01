const express = require("express");
const paypal = require("../lib/paypal");

const router = express.Router();

// GET /api/payments/config — تزوّد الواجهة الأمامية بمعرّف PayPal العام
router.get("/config", (req, res) => {
  res.json(paypal.publicConfig());
});

module.exports = router;
