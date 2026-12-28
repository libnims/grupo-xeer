const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const pool = require('../db/pool');
const { requireUsuario, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const carpetaSubidas = path.join(__dirname, '..', 'uploads', 'identificaciones');
fs.mkdirSync(carpetaSubidas, { recursive: true });
const carpetaComprobantes = path.join(__dirname, '..', 'uploads', 'comprobantes');
fs.mkdirSync(carpetaComprobantes, { recursive: true });

const upload = multer({
  storage: multer.diskStorage({
    destination: carpetaSubidas,
    filename: (req, file, cb) => cb(null, `${Date.now()}-${file.originalname}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024 },
});

function generarLinkWhatsappAdmin(mensaje) {
  const numero = process.env.ADMIN_WHATSAPP_NUMERO;
  return `https://wa.me/${numero}?text=${encodeURIComponent(mensaje)}`;
}

async function generarComprobantePDF(matricula, items, usuario) {
  const nombreArchivo = `matricula-${matricula.id}.pdf`;
  const rutaArchivo = path.join(carpetaComprobantes, nombreArchivo);

  await new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(rutaArchivo);
    doc.pipe(stream);

    doc.fontSize(18).text('Instituto Profesional Beith Shalom', { align: 'center' });
    doc.moveDown();
    doc.fontSize(14).text('Comprobante de matrícula', { align: 'center' });
    doc.moveDown(2);

    doc.fontSize(11);
    doc.text(`Matrícula N.º: ${matricula.id}`);
    doc.text(`Nombre: ${usuario.nombre_completo}`);
    doc.text(`Identificación adjunta: sí`);
    doc.text(`Fecha: ${new Date(matricula.creado_en).toLocaleString('es-CR')}`);
    doc.text(`Método de pago: ${matricula.metodo_pago}`);
    doc.text(`Referencia de pago: ${matricula.referencia_pago}`);
    doc.moveDown();

    doc.text('Cursos matriculados:', { underline: true });
    items.forEach((item) => {
      doc.text(`- ${item.nombre_es}  x${item.cantidad}  ₡${item.precio_unitario}`);
    });

    doc.moveDown();
    doc.text(`Subtotal: ₡${matricula.subtotal}`);
    doc.text(`IVA (13%): ₡${matricula.iva}`);
    doc.fontSize(13).text(`Total: ₡${matricula.total}`, { underline: true });

    doc.moveDown(2);
    doc.fontSize(9).text('Presentar este comprobante en la sede correspondiente el día del curso.', { align: 'center' });

    doc.end();
    stream.on('finish', resolve);
    stream.on('error', reject);
  });

  return `/uploads/comprobantes/${nombreArchivo}`;
}

// POST /api/matriculas/web  (multipart: idDocumento + campos de pago)
// Requiere sesión de usuario activa y un carrito ya vinculado a esa cuenta.
router.post('/web', requireUsuario, upload.single('idDocumento'), async (req, res, next) => {
  const cliente = await pool.connect();
  try {
    const { tokenSesion, metodoPago, referenciaPago, mensajeAdicional } = req.body;

    if (!['sinpe', 'deposito', 'tarjeta'].includes(metodoPago)) {
      return res.status(400).json({ error: 'Método de pago inválido.' });
    }
    if (metodoPago === 'tarjeta') {
      // No se procesan pagos con tarjeta hasta contratar una pasarela real.
      return res.status(400).json({
        error: 'El pago con tarjeta aún no está disponible. Por ahora usá Sinpe o depósito bancario.',
      });
    }
    if (!req.file) {
      return res.status(400).json({ error: 'Debe adjuntar una identificación vigente.' });
    }

    await cliente.query('BEGIN');

    const carritoResult = await cliente.query(
      'SELECT * FROM carritos WHERE token_sesion = $1 AND usuario_id = $2 FOR UPDATE',
      [tokenSesion, req.usuario.id]
    );
    const carrito = carritoResult.rows[0];
    if (!carrito || new Date(carrito.expira_en) < new Date() || carrito.formalizado) {
      await cliente.query('ROLLBACK');
      return res.status(410).json({
        error: 'CARRITO_VENCIDO',
        mensaje: 'El tiempo para formalizar venció. Por favor volvé a elegir tus cursos.',
      });
    }

    const itemsResult = await cliente.query(
      `SELECT ci.programa_id, ci.cantidad, ci.precio_unitario, p.nombre_es
       FROM carrito_items ci JOIN programas p ON p.id = ci.programa_id
       WHERE ci.carrito_id = $1`,
      [carrito.id]
    );
    const items = itemsResult.rows;
    if (!items.length) {
      await cliente.query('ROLLBACK');
      return res.status(400).json({ error: 'El carrito está vacío.' });
    }

    const subtotal = items.reduce((acc, i) => acc + i.cantidad * Number(i.precio_unitario), 0);
    const iva = Number((subtotal * 0.13).toFixed(2));
    const total = Number((subtotal + iva).toFixed(2));

    const matriculaResult = await cliente.query(
      `INSERT INTO matriculas
        (usuario_id, carrito_id, modalidad, mensaje_adicional, id_documento_url, metodo_pago, referencia_pago, subtotal, iva, total)
       VALUES ($1, $2, 'web', $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [req.usuario.id, carrito.id, mensajeAdicional, `/uploads/identificaciones/${req.file.filename}`, metodoPago, referenciaPago, subtotal, iva, total]
    );
    const matricula = matriculaResult.rows[0];

    for (const item of items) {
      await cliente.query(
        'INSERT INTO matricula_items (matricula_id, programa_id, cantidad, precio_unitario) VALUES ($1, $2, $3, $4)',
        [matricula.id, item.programa_id, item.cantidad, item.precio_unitario]
      );
      // El cupo ya se descontó al agregar al carrito; aquí solo se confirma.
    }

    await cliente.query('UPDATE carritos SET formalizado = true WHERE id = $1', [carrito.id]);

    await cliente.query('COMMIT');

    const usuarioResult = await pool.query('SELECT nombre_completo FROM usuarios WHERE id = $1', [req.usuario.id]);
    const comprobanteUrl = await generarComprobantePDF(matricula, items, usuarioResult.rows[0]);
    await pool.query('UPDATE matriculas SET comprobante_pdf_url = $1 WHERE id = $2', [comprobanteUrl, matricula.id]);

    const linkNotificacionAdmin = generarLinkWhatsappAdmin(
      `Nueva matrícula #${matricula.id} de ${usuarioResult.rows[0].nombre_completo} por ₡${total}. Pago: ${metodoPago} (ref: ${referenciaPago}). Pendiente de verificar comprobante.`
    );

    res.status(201).json({
      matricula: { ...matricula, comprobante_pdf_url: comprobanteUrl },
      comprobanteUrl,
      linkNotificacionAdmin,
      mensaje: 'Matrícula registrada. El pago será verificado por el equipo administrativo.',
    });
  } catch (err) {
    await cliente.query('ROLLBACK');
    next(err);
  } finally {
    cliente.release();
  }
});

// POST /api/matriculas/presencial-telefonica  (no requiere login)
router.post('/presencial-telefonica', async (req, res, next) => {
  try {
    const { modalidad, nombreCompleto, telefono, email, programaId, cantidad, mensajeAdicional } = req.body;
    if (!['presencial', 'telefonica'].includes(modalidad)) {
      return res.status(400).json({ error: 'Modalidad inválida.' });
    }

    const { rows } = await pool.query(
      `INSERT INTO matriculas (modalidad, mensaje_adicional)
       VALUES ($1, $2) RETURNING *`,
      [modalidad, `${nombreCompleto} | ${telefono} | ${email} | curso ${programaId} x${cantidad} | ${mensajeAdicional || ''}`]
    );

    // Este flujo no descuenta cupos automáticamente (petición explícita del
    // cliente): el directivo ajusta cupos manualmente desde el panel.
    const linkNotificacionAdmin = generarLinkWhatsappAdmin(
      `Solicitud de matrícula ${modalidad} de ${nombreCompleto} (${telefono}) para el curso ${programaId}.`
    );

    res.status(201).json({ matricula: rows[0], linkNotificacionAdmin });
  } catch (err) {
    next(err);
  }
});

router.get('/', requireAdmin(['directivo']), async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM matriculas ORDER BY creado_en DESC');
    res.json(rows);
  } catch (err) {
    next(err);
  }
});

router.put('/:id/estado-pago', requireAdmin(['directivo']), async (req, res, next) => {
  try {
    const { estadoPago } = req.body;
    const { rows } = await pool.query(
      'UPDATE matriculas SET estado_pago = $1 WHERE id = $2 RETURNING *',
      [estadoPago, req.params.id]
    );
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
