// مزوّد المحادثة الذكية (Chat) — افتراضياً OpenAI، ومصمّم ليسهل تبديله.
// إن أردت استخدام Anthropic (Claude) بدلاً من OpenAI، أضف فرعاً جديداً هنا
// يقرأ ANTHROPIC_API_KEY ويستدعي https://api.anthropic.com/v1/messages.
const { config } = require("../config");

async function askOpenAI(message, history = []) {
  if (!config.chat.openaiApiKey) {
    const err = new Error("OPENAI_API_KEY غير مضبوط في متغيرات البيئة");
    err.status = 503;
    throw err;
  }
  const messages = [
    {
      role: "system",
      content:
        "You are the AI assistant for EliteRitz, a luxury travel agency. Help visitors with flights, hotels, tours, and bookings. Be concise and helpful.",
    },
    ...history.map((h) => ({ role: h.role === "user" ? "user" : "assistant", content: h.content })),
    { role: "user", content: message },
  ];

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.chat.openaiApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.chat.openaiModel,
      messages,
      temperature: 0.5,
    }),
  });
  const json = await res.json();
  if (!res.ok) {
    throw new Error(json?.error?.message || "تعذر الاتصال بمزوّد المحادثة الذكية");
  }
  return json.choices?.[0]?.message?.content || "";
}

async function reply({ message, history }) {
  switch (config.chat.provider) {
    case "openai":
    default:
      return askOpenAI(message, history);
  }
}

module.exports = { reply };
