const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const pool = require('../db/pool');
const { requireUsuario } = require('../middleware/auth');

const router = express.Router();

function firmarToken(usuario) {
  return jwt.sign(
    { id: usuario.id, tipo: 'usuario', email: usuario.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '15m' }
  );
}

// POST /api/usuarios/registro
router.post('/registro', async (req, res, next) => {
  try {
    const {
      nombreCompleto, telefono, email, password,
      provinciaId, cantonId, distritoId, direccionExacta,
    } = req.body;

    if (!nombreCompleto || !telefono || !email || !password) {
      return res.status(400).json({ error: 'Faltan datos obligatorios.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
    }

    const yaExiste = await pool.query('SELECT id FROM usuarios WHERE email = $1', [email]);
    if (yaExiste.rows.length) {
      return res.status(409).json({ error: 'Ya existe una cuenta con ese correo. Iniciá sesión.' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const { rows } = await pool.query(
      `INSERT INTO usuarios
        (nombre_completo, telefono, email, password_hash, provincia_id, canton_id, distrito_id, direccion_exacta)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, nombre_completo, email`,
      [nombreCompleto, telefono, email, passwordHash, provinciaId, cantonId, distritoId, direccionExacta]
    );

    const token = firmarToken(rows[0]);
    res.status(201).json({ token, usuario: rows[0] });
  } catch (err) {
    next(err);
  }
});

// POST /api/usuarios/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { rows } = await pool.query('SELECT * FROM usuarios WHERE email = $1', [email]);
    const usuario = rows[0];

    if (!usuario || !usuario.password_hash) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }
    const coincide = await bcrypt.compare(password, usuario.password_hash);
    if (!coincide) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }

    const token = firmarToken(usuario);
    res.json({ token, usuario: { id: usuario.id, nombreCompleto: usuario.nombre_completo, email: usuario.email } });
  } catch (err) {
    next(err);
  }
});

// POST /api/usuarios/google
// El frontend valida el token de Google Identity Services y envía aquí
// el email y el "sub" (google_id) ya verificados por Google.
router.post('/google', async (req, res, next) => {
  try {
    const { googleId, email, nombreCompleto } = req.body;
    if (!googleId || !email) {
      return res.status(400).json({ error: 'Datos de Google incompletos.' });
    }

    let { rows } = await pool.query('SELECT * FROM usuarios WHERE google_id = $1 OR email = $2', [googleId, email]);
    let usuario = rows[0];

    if (!usuario) {
      const insertado = await pool.query(
        `INSERT INTO usuarios (nombre_completo, telefono, email, google_id)
         VALUES ($1, '', $2, $3) RETURNING *`,
        [nombreCompleto || email, email, googleId]
      );
      usuario = insertado.rows[0];
    } else if (!usuario.google_id) {
      await pool.query('UPDATE usuarios SET google_id = $1 WHERE id = $2', [googleId, usuario.id]);
    }

    const token = firmarToken(usuario);
    res.json({ token, usuario: { id: usuario.id, nombreCompleto: usuario.nombre_completo, email: usuario.email } });
  } catch (err) {
    next(err);
  }
});

// POST /api/usuarios/olvide-password
// Genera un token de recuperación. El envío real del correo requiere
// configurar SMTP_* en el .env (ver utils/correo.js, pendiente de credenciales reales).
router.post('/olvide-password', async (req, res, next) => {
  try {
    const { email } = req.body;
    const { rows } = await pool.query('SELECT id FROM usuarios WHERE email = $1', [email]);

    // Responder siempre igual, exista o no la cuenta, para no filtrar
    // qué correos están registrados.
    if (rows.length) {
      const token = crypto.randomBytes(32).toString('hex');
      const expira = new Date(Date.now() + 30 * 60 * 1000);
      await pool.query(
        'UPDATE usuarios SET reset_token = $1, reset_token_expira = $2 WHERE id = $3',
        [token, expira, rows[0].id]
      );
      // TODO: enviar correo con enlace tipo /restablecer-password?token=...
    }

    res.json({ mensaje: 'Si el correo existe en nuestro sistema, se envió un enlace de recuperación.' });
  } catch (err) {
    next(err);
  }
});

router.post('/restablecer-password', async (req, res, next) => {
  try {
    const { token, passwordNueva } = req.body;
    if (!passwordNueva || passwordNueva.length < 8) {
      return res.status(400).json({ error: 'La contraseña debe tener al menos 8 caracteres.' });
    }

    const { rows } = await pool.query(
      'SELECT id FROM usuarios WHERE reset_token = $1 AND reset_token_expira > now()',
      [token]
    );
    if (!rows.length) {
      return res.status(400).json({ error: 'El enlace de recuperación es inválido o venció.' });
    }

    const passwordHash = await bcrypt.hash(passwordNueva, 12);
    await pool.query(
      'UPDATE usuarios SET password_hash = $1, reset_token = NULL, reset_token_expira = NULL WHERE id = $2',
      [passwordHash, rows[0].id]
    );
    res.json({ mensaje: 'Contraseña actualizada correctamente.' });
  } catch (err) {
    next(err);
  }
});

router.get('/perfil', requireUsuario, async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, nombre_completo, email, telefono FROM usuarios WHERE id = $1',
      [req.usuario.id]
    );
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
