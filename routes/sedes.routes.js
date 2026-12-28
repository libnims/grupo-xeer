const express = require('express');
const pool = require('../db/pool');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM sedes WHERE activa = true ORDER BY nombre');
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAdmin(['directivo']), async (req, res, next) => {
  try {
    const { nombre, direccion } = req.body;
    const { rows } = await pool.query(
      'INSERT INTO sedes (nombre, direccion) VALUES ($1, $2) RETURNING *',
      [nombre, direccion]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
