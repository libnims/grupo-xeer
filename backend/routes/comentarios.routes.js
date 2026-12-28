const express = require('express');
const pool = require('../db/pool');
const { requireUsuario, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function generarLinkWhatsappAdmin(mensaje) {
  const numero = process.env.ADMIN_WHATSAPP_NUMERO;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

// Público: solo comentarios ya aprobados.
router.get('/', async (req, res, next) => {
  try {
    const filtroEvento = req.query.eventoId ? 'AND c.evento_id = $1' : '';
    const valores = req.query.eventoId ? [req.query.eventoId] : [];
    const { rows } = await pool.query(
      `SELECT c.id, c.texto, c.imagen_url, c.creado_en, c.evento_id,
              u.nombre_completo, u.foto_perfil_url
       FROM comentarios c
       JOIN usuarios u ON u.id = c.usuario_id
       WHERE c.estado = 'aprobado' ${filtroEvento}
       ORDER BY c.creado_en DESC`,
      valores
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

// Requiere sesión: el frontend debe mostrar antes un modal explicando que
// el comentario se publicará una vez verificado su contenido.
router.post('/', requireUsuario, async (req, res, next) => {
  try {
    const { texto, imagenUrl, eventoId } = req.body;
    if (!texto || !texto.trim()) {
      return res.status(400).json({ error: 'El comentario no puede estar vacío.' });
    }

    const { rows } = await pool.query(
      `INSERT INTO comentarios (usuario_id, evento_id, texto, imagen_url)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [req.usuario.id, eventoId || null, texto, imagenUrl || null]
    );

    const linkNotificacionAdmin = generarLinkWhatsappAdmin(
      `Nuevo comentario pendiente de moderación (#${rows[0].id}) de ${req.usuario.email}.`
    );

    res.status(201).json({
      comentario: rows[0],
      linkNotificacionAdmin,
      mensaje: 'Tu comentario será publicado una vez verificado su contenido.',
    });
  } catch (err) {
    next(err);
  }
});

// Panel de moderación (directivos/moderadores)
router.get('/pendientes', requireAdmin(['directivo', 'moderador']), async (req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.*, u.nombre_completo, u.email
       FROM comentarios c JOIN usuarios u ON u.id = c.usuario_id
       WHERE c.estado = 'pendiente'
       ORDER BY c.creado_en ASC`
    );
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.put('/:id/moderar', requireAdmin(['directivo', 'moderador']), async (req, res, next) => {
  try {
    const { estado } = req.body; // 'aprobado' | 'rechazado'
    if (!['aprobado', 'rechazado'].includes(estado)) {
      return res.status(400).json({ error: 'Estado inválido.' });
    }
    const { rows } = await pool.query(
      'UPDATE comentarios SET estado = $1, revisado_por = $2 WHERE id = $3 RETURNING *',
      [estado, req.admin.id, req.params.id]
    );
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
