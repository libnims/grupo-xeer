const express = require('express');
const pool = require('../db/pool');
const { requireAdmin } = require('../middleware/auth');

// Genera un router CRUD estándar para tablas de contenido
// administrable (anuncios, blog, eventos, alianzas, publicidad).
// Lectura pública; escritura solo para administradores con
// alguno de los roles indicados.
function crudFactory({
  tabla,
  columnas,
  soloPublicados = null, // nombre de la columna booleana a filtrar en GET público, o null
  rolesEscritura = ['directivo', 'editor_contenido'],
  ordenPor = 'id DESC',
}) {
  const router = express.Router();

  router.get('/', async (req, res, next) => {
    try {
      const filtro = soloPublicados ? `WHERE ${soloPublicados} = true` : '';
      const { rows } = await pool.query(
        `SELECT * FROM ${tabla} ${filtro} ORDER BY ${ordenPor}`
      );
      res.json(rows);
    } catch (err) {
      next(err);
    }
  });

  router.get('/:id', async (req, res, next) => {
    try {
      const { rows } = await pool.query(`SELECT * FROM ${tabla} WHERE id = $1`, [req.params.id]);
      if (!rows.length) return res.status(404).json({ error: 'No encontrado.' });
      res.json(rows[0]);
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireAdmin(rolesEscritura), async (req, res, next) => {
    try {
      const valores = columnas.map((c) => req.body[c] ?? null);
      const placeholders = columnas.map((_, i) => `$${i + 1}`).join(', ');
      const { rows } = await pool.query(
        `INSERT INTO ${tabla} (${columnas.join(', ')}) VALUES (${placeholders}) RETURNING *`,
        valores
      );
      res.status(201).json(rows[0]);
    } catch (err) {
      next(err);
    }
  });

  router.put('/:id', requireAdmin(rolesEscritura), async (req, res, next) => {
    try {
      const asignaciones = columnas.map((c, i) => `${c} = $${i + 1}`).join(', ');
      const valores = columnas.map((c) => req.body[c] ?? null);
      const { rows } = await pool.query(
        `UPDATE ${tabla} SET ${asignaciones} WHERE id = $${columnas.length + 1} RETURNING *`,
        [...valores, req.params.id]
      );
      if (!rows.length) return res.status(404).json({ error: 'No encontrado.' });
      res.json(rows[0]);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/:id', requireAdmin(rolesEscritura), async (req, res, next) => {
    try {
      await pool.query(`DELETE FROM ${tabla} WHERE id = $1`, [req.params.id]);
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = crudFactory;
