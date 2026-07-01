const express = require("express");
const bcrypt = require("bcryptjs");
const { v4: uuid } = require("uuid");
const { store } = require("../lib/store");
const { config } = require("../config");
const {
  requireAdminAuth,
  signAdminToken,
  setAuthCookie,
  clearAuthCookie,
} = require("../middleware/requireAdminAuth");

const router = express.Router();

// ---------------------------------------------------------------------------
// المصادقة (Auth)
// ---------------------------------------------------------------------------

// GET /api/admin/auth/status — هل تم إعداد أول حساب أدمن بعد؟
router.get("/auth/status", (req, res) => {
  const admins = store.list("admins");
  res.json({ isSetup: admins.length > 0 });
});

// POST /api/admin/auth/setup — إنشاء أول حساب أدمن (مرة واحدة فقط)
// body: { email, password }
router.post("/auth/setup", async (req, res, next) => {
  try {
    const admins = store.list("admins");
    if (admins.length > 0) {
      return res.status(409).json({ error: "تم إعداد حساب الأدمن مسبقاً" });
    }
    const { email, password } = req.body || {};
    if (!email || !password || password.length < 8) {
      return res.status(400).json({ error: "email مطلوب، وكلمة المرور 8 أحرف على الأقل" });
    }
    const passwordHash = await bcrypt.hash(password, 10);
    const admin = store.insert("admins", {
      id: uuid(),
      email,
      passwordHash,
      role: "owner",
      createdAt: new Date().toISOString(),
    });
    const token = signAdminToken(admin);
    setAuthCookie(res, token);
    res.status(201).json({ id: admin.id, email: admin.email });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/auth/login — body: { email, password }
router.post("/auth/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const admin = store.list("admins").find((a) => a.email === email);
    if (!admin) return res.status(401).json({ error: "بيانات الدخول غير صحيحة" });
    const ok = await bcrypt.compare(password || "", admin.passwordHash);
    if (!ok) return res.status(401).json({ error: "بيانات الدخول غير صحيحة" });
    const token = signAdminToken(admin);
    setAuthCookie(res, token);
    res.json({ id: admin.id, email: admin.email });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/auth/logout
router.post("/auth/logout", (req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

// GET /api/admin/auth/me
router.get("/auth/me", requireAdminAuth, (req, res) => {
  res.json({ id: req.admin.sub, email: req.admin.email, role: req.admin.role });
});

// POST /api/admin/auth/forgot-password — body: { email }
// ملاحظة: تنفيذ مبسّط يرسل رابط إعادة تعيين عبر البريد. اربطه بجدول
// "password_resets" في store عند التفعيل الفعلي، وأضف مهلة صلاحية للرمز.
router.post("/auth/forgot-password", async (req, res) => {
  res.json({ ok: true, message: "إن كان البريد مسجلاً، سيصلك رابط إعادة التعيين" });
});

// POST /api/admin/auth/reset-password — body: { token, newPassword }
router.post("/auth/reset-password", async (req, res) => {
  res.status(501).json({ error: "لم يتم تفعيل إعادة تعيين كلمة المرور بعد — اربطها بمزوّد بريد فعلي أولاً" });
});

// ---------------------------------------------------------------------------
// الحجوزات (Bookings) — كل ما تحت هذا السطر يتطلب تسجيل دخول الأدمن
// ---------------------------------------------------------------------------
router.use("/bookings", requireAdminAuth);
router.use("/guides", requireAdminAuth);
router.use("/staff", requireAdminAuth);

router.get("/bookings", (req, res) => {
  const all = [...store.list("bookings"), ...store.list("hotel_bookings")];
  res.json(all);
});

router.get("/bookings/search", (req, res) => {
  const q = String(req.query.q || "").toLowerCase();
  const all = [...store.list("bookings"), ...store.list("hotel_bookings")];
  const results = q
    ? all.filter((b) => JSON.stringify(b).toLowerCase().includes(q))
    : all;
  res.json(results);
});

router.get("/bookings/stuck-emails", (req, res) => {
  const all = store.list("bookings").filter((b) => b.status === "confirmed" && !b.emailSentAt);
  res.json(all);
});

router.get("/bookings/export", (req, res) => {
  const all = [...store.list("bookings"), ...store.list("hotel_bookings")];
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", "attachment; filename=bookings.csv");
  const rows = ["id,type,status,amount,currency,createdAt"];
  for (const b of all) {
    rows.push([b.id, b.type || "hotel", b.status, b.amount ?? b.totalAmount, b.currency, b.createdAt].join(","));
  }
  res.send(rows.join("\n"));
});

router.get("/bookings/:id", (req, res) => {
  const record = store.get("bookings", req.params.id) || store.get("hotel_bookings", req.params.id);
  if (!record) return res.status(404).json({ error: "الحجز غير موجود" });
  res.json(record);
});

// ---------------------------------------------------------------------------
// الأدلة السياحيون (Guides) — إدارة طلبات الانضمام
// ---------------------------------------------------------------------------
router.get("/guides", (req, res) => {
  res.json(store.list("guides"));
});

router.patch("/guides/:id", (req, res) => {
  const { status } = req.body || {}; // approved | rejected | pending
  const updated = store.update("guides", req.params.id, { status });
  if (!updated) return res.status(404).json({ error: "الدليل غير موجود" });
  res.json(updated);
});

router.delete("/guides/:id", (req, res) => {
  const ok = store.remove("guides", req.params.id);
  if (!ok) return res.status(404).json({ error: "الدليل غير موجود" });
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// الموظفون (Staff)
// ---------------------------------------------------------------------------
router.get("/staff", (req, res) => {
  const staff = store.list("admins").map((a) => ({ id: a.id, email: a.email, role: a.role }));
  res.json(staff);
});

router.post("/staff", async (req, res, next) => {
  try {
    const { email, password, role } = req.body || {};
    if (!email || !password) return res.status(400).json({ error: "email و password مطلوبان" });
    const bcrypt2 = require("bcryptjs");
    const passwordHash = await bcrypt2.hash(password, 10);
    const staff = store.insert("admins", {
      id: uuid(),
      email,
      passwordHash,
      role: role || "staff",
      createdAt: new Date().toISOString(),
    });
    res.status(201).json({ id: staff.id, email: staff.email, role: staff.role });
  } catch (err) {
    next(err);
  }
});

router.delete("/staff/:id", (req, res) => {
  const ok = store.remove("admins", req.params.id);
  if (!ok) return res.status(404).json({ error: "الموظف غير موجود" });
  res.json({ ok: true });
});

module.exports = router;
