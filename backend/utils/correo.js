const nodemailer = require('nodemailer');

let transportador = null;

function obtenerTransportador() {
  if (transportador) return transportador;
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null; // SMTP aún no configurado (ver .env.example)
  }
  transportador = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  return transportador;
}

async function enviarCorreo({ to, subject, html, replyTo }) {
  const transporte = obtenerTransportador();
  if (!transporte) {
    throw new Error('SMTP no está configurado todavía (ver variables SMTP_* en el .env).');
  }
  await transporte.sendMail({
    from: process.env.EMAIL_FROM || process.env.SMTP_USER,
    to,
    subject,
    html,
    replyTo,
  });
}

module.exports = { enviarCorreo };
