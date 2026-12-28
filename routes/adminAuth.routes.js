const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

const router = express.Router();

// Las 3 credenciales de directivos se crean con un script/seed (ver
// db/seed_admins.js), no se codifican en el frontend ni en texto plano
// en ningún archivo. Cada una inicia sesión aquí y recibe un token con
// su rol (directivo / editor_contenido / moderador) para autorizar
// cada acción de administración en el resto de la API.
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { rows } = await pool.query('SELECT * FROM admin_users WHERE email = $1 AND activo = true', [email]);
    const admin = rows[0];

    if (!admin) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }
    const coincide = await bcrypt.compare(password, admin.password_hash);
    if (!coincide) {
      return res.status(401).json({ error: 'Credenciales incorrectas.' });
    }

    const token = jwt.sign(
      { id: admin.id, tipo: 'admin', rol: admin.rol, email: admin.email },
      process.env.JWT_SECRET,
      { expiresIn: '2h' }
    );

    res.json({ token, admin: { id: admin.id, nombreCompleto: admin.nombre_completo, rol: admin.rol } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
