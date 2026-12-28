const express = require('express');
const pool = require('../db/pool');

const router = express.Router();

router.get('/provincias', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT id, nombre FROM provincias ORDER BY id');
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/provincias/:id/cantones', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, nombre FROM cantones WHERE provincia_id = $1 ORDER BY nombre',
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/cantones/:id/distritos', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, nombre FROM distritos WHERE canton_id = $1 ORDER BY nombre',
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
