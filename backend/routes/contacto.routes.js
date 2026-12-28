const express = require('express');
const pool = require('../db/pool');
const { enviarCorreo } = require('../utils/correo');

const router = express.Router();

// POST /api/contacto
// Guarda siempre la solicitud (respaldo aunque el correo falle) y
// devuelve si el correo pudo enviarse o no, para que el frontend
// muestre el aviso de éxito/error correspondiente.
router.post('/', async (req, res, next) => {
  try {
    const { nombreCompleto, email, telefono, programaInteres, mensaje } = req.body;

    if (!nombreCompleto || !email) {
      return res.status(400).json({ error: 'Nombre y correo son obligatorios.' });
    }

    let correoEnviado = false;
    let errorCorreo = null;

    try {
      await enviarCorreo({
        to: process.env.EMAIL_FROM || 'info@grupoxeer.com',
        replyTo: email,
        subject: `Solicitud de información — ${programaInteres || 'General'}`,
        html: `
          <h2>Nueva solicitud de información</h2>
          <p><strong>Nombre:</strong> ${nombreCompleto}</p>
          <p><strong>Correo:</strong> ${email}</p>
          <p><strong>Teléfono:</strong> ${telefono || '—'}</p>
          <p><strong>Programa de interés:</strong> ${programaInteres || '—'}</p>
          <p><strong>Mensaje:</strong></p>
          <p>${(mensaje || '').replace(/\n/g, '<br>')}</p>
        `,
      });
      correoEnviado = true;
    } catch (err) {
      errorCorreo = err.message;
    }

    await pool.query(
      `INSERT INTO solicitudes_informacion (nombre_completo, email, telefono, programa_interes, mensaje, correo_enviado)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [nombreCompleto, email, telefono, programaInteres, mensaje, correoEnviado]
    );

    if (!correoEnviado) {
      return res.status(502).json({
        error: 'NO_SE_PUDO_ENVIAR',
        mensaje: 'Tu solicitud se guardó, pero no pudimos enviar el correo en este momento. Por favor intentalo de nuevo.',
        detalle: errorCorreo,
      });
    }

    res.status(201).json({ mensaje: 'Solicitud enviada correctamente.' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
