const express = require("express");
const chatProvider = require("../lib/chatProvider");

const router = express.Router();

// POST /api/chat
// body متوقع: { message, history? }
router.post("/", async (req, res, next) => {
  try {
    const { message, history } = req.body || {};
    if (!message) return res.status(400).json({ error: "message مطلوب" });
    const reply = await chatProvider.reply({ message, history });
    res.json({ reply });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
