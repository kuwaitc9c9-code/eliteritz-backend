const express = require("express");
const { v4: uuid } = require("uuid");
const { store } = require("../lib/store");

const router = express.Router();

// GET /api/guides — قائمة الأدلة السياحيين المعتمدين فقط (للعرض العام)
router.get("/", (req, res) => {
  const guides = store.list("guides").filter((g) => g.status === "approved");
  res.json(guides);
});

// POST /api/guides — تقديم طلب الانضمام كدليل سياحي
// الحقول مستنتجة من نموذج التقديم في الواجهة الأمامية:
// name, bio, languages, specialty, whatsapp, facebook, instagram, tiktok,
// website, photo
router.post("/", (req, res) => {
  const { name, bio } = req.body || {};
  if (!name || !bio) {
    return res.status(400).json({ error: "name و bio مطلوبان على الأقل" });
  }
  const guide = store.insert("guides", {
    id: uuid(),
    ...req.body,
    status: "pending", // pending | approved | rejected — يديرها الأدمن
    createdAt: new Date().toISOString(),
  });
  res.status(201).json(guide);
});

// GET /api/guides/:slug — تفاصيل دليل سياحي واحد (عام إن كان معتمداً)
router.get("/:id", (req, res) => {
  const guide = store.get("guides", req.params.id);
  if (!guide || guide.status !== "approved") {
    return res.status(404).json({ error: "الدليل غير موجود" });
  }
  res.json(guide);
});

module.exports = router;
