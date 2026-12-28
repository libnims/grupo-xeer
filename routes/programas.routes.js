const express = require('express');
const pool = require('../db/pool');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();

const COLUMNAS_ESCRIBIBLES = [
  'categoria_id', 'sede_id', 'slug', 'orden', 'activo',
  'nombre_es', 'nombre_en',
  'titulacion_es', 'titulacion_en',
  'modalidad_es', 'modalidad_en',
  'descripcion_es', 'descripcion_en',
  'salida_laboral_es', 'salida_laboral_en',
  'requisitos_es', 'requisitos_en',
  'lugar_es', 'lugar_en',
  'fecha_inicio', 'fecha_fin',
  'horario_es', 'horario_en',
  'informacion_adicional_es', 'informacion_adicional_en',
  'contenido_programa_es', 'contenido_programa_en',
  'cupos_totales', 'cupos_disponibles', 'precio_unitario',
];

// Listado público: /api/programas?categoria=carrera_profesional&sede=1
router.get('/', async (req, res, next) => {
  try {
    const condiciones = ['p.activo = true'];
    const valores = [];

    if (req.query.categoria) {
      valores.push(req.query.categoria);
      condiciones.push(`c.tipo = $${valores.length}`);
    }
    if (req.query.sede) {
      valores.push(req.query.sede);
      condiciones.push(`p.sede_id = $${valores.length}`);
    }

    const { rows } = await pool.query(
      `SELECT p.*, c.nombre AS categoria_nombre, c.tipo AS categoria_tipo
       FROM programas p
       JOIN categorias c ON c.id = p.categoria_id
       WHERE ${condiciones.join(' AND ')}
       ORDER BY p.orden ASC`,
      valores
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.get('/:slug', async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT p.*, ph.dia_semana, ph.hora_inicio, ph.hora_fin
       FROM programas p
       LEFT JOIN programa_horarios ph ON ph.programa_id = p.id
       WHERE p.slug = $1`,
      [req.params.slug]
    );
    if (!rows.length) return res.status(404).json({ error: 'Programa no encontrado.' });

    const { dia_semana, hora_inicio, hora_fin, ...programa } = rows[0];
    programa.horarios = rows
      .filter((r) => r.dia_semana !== null)
      .map((r) => ({ dia_semana: r.dia_semana, hora_inicio: r.hora_inicio, hora_fin: r.hora_fin }));

    res.json(programa);
  } catch (err) {
    next(err);
  }
});

// Alta/edición: solo directivos y editores de contenido, ya que la
// oferta académica cambia con frecuencia (petición explícita del cliente).
router.post('/', requireAdmin(['directivo', 'editor_contenido']), async (req, res, next) => {
  try {
    const valores = COLUMNAS_ESCRIBIBLES.map((c) => req.body[c] ?? null);
    const placeholders = COLUMNAS_ESCRIBIBLES.map((_, i) => `$${i + 1}`).join(', ');
    const { rows } = await pool.query(
      `INSERT INTO programas (${COLUMNAS_ESCRIBIBLES.join(', ')}, creado_por)
       VALUES (${placeholders}, $${COLUMNAS_ESCRIBIBLES.length + 1})
       RETURNING *`,
      [...valores, req.admin.id]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAdmin(['directivo', 'editor_contenido']), async (req, res, next) => {
  try {
    const asignaciones = COLUMNAS_ESCRIBIBLES.map((c, i) => `${c} = $${i + 1}`).join(', ');
    const valores = COLUMNAS_ESCRIBIBLES.map((c) => req.body[c] ?? null);
    const { rows } = await pool.query(
      `UPDATE programas SET ${asignaciones}, actualizado_en = now()
       WHERE id = $${COLUMNAS_ESCRIBIBLES.length + 1}
       RETURNING *`,
      [...valores, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Programa no encontrado.' });
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAdmin(['directivo']), async (req, res, next) => {
  try {
    await pool.query('UPDATE programas SET activo = false WHERE id = $1', [req.params.id]);
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
