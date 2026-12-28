import nodemailer from 'nodemailer';

const smtpHost = process.env.SMTP_HOST || '';
const smtpUser = process.env.SMTP_USER || '';
const smtpPass = process.env.SMTP_PASS || '';
const smtpPort = Number(process.env.SMTP_PORT || 587);
const mailFrom = process.env.MAIL_FROM || process.env.SMTP_FROM || 'Practice Portal <noreply@practiceportal.alikohub.com>';

export const mailEnabled = Boolean(smtpHost && smtpUser && smtpPass);

const transporter = mailEnabled
  ? nodemailer.createTransport({
      host: smtpHost,
      port: smtpPort,
      secure: smtpPort === 465,
      auth: { user: smtpUser, pass: smtpPass },
    })
  : null;

export async function sendMail(to, subject, text) {
  const list = Array.isArray(to) ? to.filter(Boolean) : [to].filter(Boolean);
  if (!list.length || !transporter) return false;
  try {
    await transporter.sendMail({ from: mailFrom, to: list.join(', '), subject, text });
    return true;
  } catch (e) {
    console.warn('[PlatformMail] send failed:', e?.message);
    return false;
  }
}
