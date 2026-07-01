const nodemailer = require("nodemailer");
const { config } = require("../config");

let transporter = null;
function getTransporter() {
  if (transporter) return transporter;
  if (!config.mail.host || !config.mail.user || !config.mail.pass) return null;
  transporter = nodemailer.createTransport({
    host: config.mail.host,
    port: config.mail.port,
    secure: config.mail.port === 465,
    auth: { user: config.mail.user, pass: config.mail.pass },
  });
  return transporter;
}

async function sendMail({ to, subject, html, text }) {
  const t = getTransporter();
  if (!t) {
    // eslint-disable-next-line no-console
    console.warn(`[mailer] SMTP غير مضبوط — تم تخطي إرسال البريد إلى ${to}: ${subject}`);
    return { skipped: true };
  }
  return t.sendMail({ from: config.mail.from, to, subject, html, text });
}

module.exports = { sendMail };
