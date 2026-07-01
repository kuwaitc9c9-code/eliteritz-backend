const jwt = require("jsonwebtoken");
const { config } = require("../config");

const COOKIE_NAME = "eliteritz_admin_token";

function signAdminToken(admin) {
  return jwt.sign({ sub: admin.id, email: admin.email, role: admin.role || "admin" }, config.jwtSecret, {
    expiresIn: "7d",
  });
}

function setAuthCookie(res, token) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME);
}

function requireAdminAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return res.status(401).json({ error: "يجب تسجيل الدخول كأدمن للوصول لهذا المسار" });
  try {
    req.admin = jwt.verify(token, config.jwtSecret);
    next();
  } catch {
    return res.status(401).json({ error: "جلسة الدخول غير صالحة أو منتهية" });
  }
}

module.exports = { requireAdminAuth, signAdminToken, setAuthCookie, clearAuthCookie, COOKIE_NAME };
