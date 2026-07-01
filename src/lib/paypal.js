// عميل PayPal REST API (v2 Orders): https://developer.paypal.com/docs/api/orders/v2/
const { config } = require("../config");

function baseUrl() {
  return config.paypal.env === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

function assertConfigured() {
  if (!config.paypal.clientId || !config.paypal.clientSecret) {
    const err = new Error("PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET غير مضبوطين في متغيرات البيئة");
    err.status = 503;
    throw err;
  }
}

let cachedToken = null; // { value, expiresAt }

async function getAccessToken() {
  assertConfigured();
  if (cachedToken && cachedToken.expiresAt > Date.now() + 30_000) {
    return cachedToken.value;
  }
  const basic = Buffer.from(`${config.paypal.clientId}:${config.paypal.clientSecret}`).toString("base64");
  const res = await fetch(`${baseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error_description || "تعذر الحصول على PayPal access token");
  cachedToken = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 };
  return cachedToken.value;
}

async function paypalFetch(pathname, { method = "GET", body } = {}) {
  const token = await getAccessToken();
  const res = await fetch(`${baseUrl()}${pathname}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = new Error(json?.message || `PayPal API error (${res.status})`);
    err.status = res.status;
    err.details = json;
    throw err;
  }
  return json;
}

async function createOrder({ amount, currency }) {
  const order = await paypalFetch("/v2/checkout/orders", {
    method: "POST",
    body: {
      intent: "CAPTURE",
      purchase_units: [
        {
          amount: {
            currency_code: currency || "USD",
            value: Number(amount).toFixed(2),
          },
        },
      ],
    },
  });
  return { paypalOrderId: order.id };
}

async function captureOrder(paypalOrderId) {
  const result = await paypalFetch(`/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`, {
    method: "POST",
  });
  const capture = result.purchase_units?.[0]?.payments?.captures?.[0];
  return {
    status: result.status,
    captureId: capture?.id,
    amount: capture?.amount?.value,
    currency: capture?.amount?.currency_code,
    raw: result,
  };
}

// يُستخدم في GET /api/payments/config لتزويد الواجهة الأمامية بمعرّف
// العميل العام (Client ID لا يُعتبر سرّاً — آمن لإرساله للمتصفح، على عكس
// PAYPAL_CLIENT_SECRET الذي يبقى في الخادم فقط ولا يُرسل أبداً).
function publicConfig() {
  return {
    clientId: config.paypal.clientId || null,
    environment: config.paypal.env,
  };
}

module.exports = { createOrder, captureOrder, publicConfig };
