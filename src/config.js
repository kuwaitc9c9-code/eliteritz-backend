// المكان المركزي الوحيد لقراءة متغيرات البيئة في المشروع بالكامل.
// لا تقرأ process.env مباشرة من أي ملف آخر — استورد من هنا فقط،
// حتى يسهل معرفة كل الإعدادات المطلوبة من مكان واحد.

require("dotenv").config();

function req(name, fallback = undefined) {
  const v = process.env[name];
  if (v === undefined || v === "") return fallback;
  return v;
}

const config = {
  nodeEnv: req("NODE_ENV", "development"),
  isProduction: req("NODE_ENV", "development") === "production",
  port: Number(process.env.PORT) || 4000, // Render يوفر PORT تلقائياً
  corsOrigin: req("CORS_ORIGIN", "*"),
  jwtSecret: req("JWT_SECRET", "dev-only-insecure-secret-change-me"),

  duffel: {
    apiKey: req("DUFFEL_API_KEY"),
    apiBase: req("DUFFEL_API_BASE", "https://api.duffel.com"),
    apiVersion: req("DUFFEL_API_VERSION", "v2"),
  },

  travelpayouts: {
    apiToken: req("TRAVELPAYOUTS_API_TOKEN"),
    marker: req("TRAVELPAYOUTS_MARKER"),
    hotelsApiBase: req("TRAVELPAYOUTS_HOTELS_API_BASE", "https://engine.hotellook.com/api/v2"),
  },

  paypal: {
    clientId: req("PAYPAL_CLIENT_ID"),
    clientSecret: req("PAYPAL_CLIENT_SECRET"),
    env: req("PAYPAL_ENV", "sandbox"), // "sandbox" | "live"
  },

  chat: {
    provider: req("CHAT_PROVIDER", "openai"),
    openaiApiKey: req("OPENAI_API_KEY"),
    openaiModel: req("OPENAI_MODEL", "gpt-4o-mini"),
  },

  mail: {
    host: req("SMTP_HOST"),
    port: Number(req("SMTP_PORT", "587")),
    user: req("SMTP_USER"),
    pass: req("SMTP_PASS"),
    from: req("MAIL_FROM", "EliteRitz <no-reply@eliteritz.com>"),
  },

  adminSetup: {
    email: req("ADMIN_SETUP_EMAIL"),
    password: req("ADMIN_SETUP_PASSWORD"),
  },
};

// تحذيرات عند بدء التشغيل بدل فشل صامت لاحقاً — تساعد على اكتشاف
// أي مفتاح ناقص فوراً من سجلات Render (Logs) بدل انتظار خطأ من المستخدم.
function warnIfMissing() {
  const checks = [
    ["DUFFEL_API_KEY", config.duffel.apiKey, "بحث الرحلات لن يعمل"],
    ["TRAVELPAYOUTS_API_TOKEN", config.travelpayouts.apiToken, "بحث الفنادق لن يعمل"],
    ["PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET", config.paypal.clientId && config.paypal.clientSecret, "الدفع عبر PayPal لن يعمل"],
    ["OPENAI_API_KEY", config.chat.openaiApiKey, "المحادثة الذكية لن تعمل"],
    ["SMTP_HOST / SMTP_USER / SMTP_PASS", config.mail.host && config.mail.user && config.mail.pass, "إرسال رسائل التذاكر لن يعمل"],
  ];
  for (const [name, present, effect] of checks) {
    if (!present) {
      // eslint-disable-next-line no-console
      console.warn(`[config] تحذير: ${name} غير مضبوط — ${effect} حتى تضيفه في متغيرات البيئة.`);
    }
  }
}

module.exports = { config, warnIfMissing };
