const crypto = require('crypto');
const pool = require('../db/pool');

const RESERVA_MINUTOS = Number(process.env.RESERVA_CUPO_MINUTOS || 15);
const FORMALIZACION_MINUTOS = Number(process.env.FORMALIZACION_MINUTOS || 15);

function nuevoVencimiento(minutos) {
  return new Date(Date.now() + minutos * 60 * 1000);
}

// Dos horarios chocan si comparten día de la semana y sus rangos se solapan.
function seSolapan(a, b) {
  return a.dia_semana === b.dia_semana && a.hora_inicio < b.hora_fin && b.hora_inicio < a.hora_fin;
}

async function obtenerOCrearCarrito(tokenSesion) {
  const existente = await pool.query('SELECT * FROM carritos WHERE token_sesion = $1', [tokenSesion]);

  if (existente.rows.length && new Date(existente.rows[0].expira_en) > new Date() && !existente.rows[0].formalizado) {
    return existente.rows[0];
  }

  // Si no existe, expiró o ya fue formalizado, se crea uno nuevo
  // (esto reinicia también los cupos apartados, según la regla de negocio).
  if (existente.rows.length) {
    await liberarCuposDeCarrito(existente.rows[0].id);
    await pool.query('DELETE FROM carritos WHERE id = $1', [existente.rows[0].id]);
  }

  const { rows } = await pool.query(
    'INSERT INTO carritos (token_sesion, expira_en) VALUES ($1, $2) RETURNING *',
    [tokenSesion, nuevoVencimiento(RESERVA_MINUTOS)]
  );
  return rows[0];
}

async function liberarCuposDeCarrito(carritoId) {
  const items = await pool.query('SELECT * FROM carrito_items WHERE carrito_id = $1', [carritoId]);
  for (const item of items.rows) {
    await pool.query(
      'UPDATE programas SET cupos_disponibles = cupos_disponibles + $1 WHERE id = $2',
      [item.cantidad, item.programa_id]
    );
  }
}

// POST /api/carrito  { tokenSesion }
// Crea un token de sesión anónima si el cliente no envía uno.
async function iniciarCarrito(req, res, next) {
  try {
    const tokenSesion = req.body.tokenSesion || crypto.randomUUID();
    const carrito = await obtenerOCrearCarrito(tokenSesion);
    res.json({ tokenSesion: carrito.token_sesion, expiraEn: carrito.expira_en });
  } catch (err) {
    next(err);
  }
}

// POST /api/carrito/items  { tokenSesion, programaId, cantidad }
async function agregarItem(req, res, next) {
  const cliente = await pool.connect();
  try {
    const { tokenSesion, programaId, cantidad } = req.body;
    if (!tokenSesion || !programaId || !cantidad || cantidad < 1) {
      return res.status(400).json({ error: 'Datos incompletos.' });
    }

    await cliente.query('BEGIN');

    const carrito = await obtenerOCrearCarrito(tokenSesion);

    const programaResult = await cliente.query(
      'SELECT * FROM programas WHERE id = $1 FOR UPDATE',
      [programaId]
    );
    const programa = programaResult.rows[0];
    if (!programa || !programa.activo) {
      await cliente.query('ROLLBACK');
      return res.status(404).json({ error: 'El curso no existe o ya no está disponible.' });
    }

    const itemActual = await cliente.query(
      'SELECT * FROM carrito_items WHERE carrito_id = $1 AND programa_id = $2',
      [carrito.id, programaId]
    );
    const cantidadPrevia = itemActual.rows[0]?.cantidad || 0;
    const cupoNecesario = cantidad - cantidadPrevia;

    if (cupoNecesario > programa.cupos_disponibles) {
      await cliente.query('ROLLBACK');
      return res.status(409).json({
        error: 'CUPO_CERRADO',
        mensaje: 'No hay suficientes cupos disponibles para este curso. Podés consultar por WhatsApp o correo.',
      });
    }

    // Detección de choque de horario contra los demás cursos ya en el carrito.
    const horariosNuevo = await cliente.query(
      'SELECT dia_semana, hora_inicio, hora_fin FROM programa_horarios WHERE programa_id = $1',
      [programaId]
    );
    const horariosCarrito = await cliente.query(
      `SELECT ph.dia_semana, ph.hora_inicio, ph.hora_fin, p.nombre_es
       FROM carrito_items ci
       JOIN programa_horarios ph ON ph.programa_id = ci.programa_id
       JOIN programas p ON p.id = ci.programa_id
       WHERE ci.carrito_id = $1 AND ci.programa_id != $2`,
      [carrito.id, programaId]
    );

    for (const h1 of horariosNuevo.rows) {
      for (const h2 of horariosCarrito.rows) {
        if (seSolapan(h1, h2)) {
          await cliente.query('ROLLBACK');
          return res.status(409).json({
            error: 'CHOQUE_HORARIO',
            mensaje: `El horario de este curso choca con "${h2.nombre_es}", que ya está en tu carrito.`,
          });
        }
      }
    }

    if (cantidad === 0) {
      await cliente.query('DELETE FROM carrito_items WHERE carrito_id = $1 AND programa_id = $2', [carrito.id, programaId]);
    } else {
      await cliente.query(
        `INSERT INTO carrito_items (carrito_id, programa_id, cantidad, precio_unitario)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (carrito_id, programa_id)
         DO UPDATE SET cantidad = EXCLUDED.cantidad`,
        [carrito.id, programaId, cantidad, programa.precio_unitario]
      );
    }

    await cliente.query(
      'UPDATE programas SET cupos_disponibles = cupos_disponibles - $1 WHERE id = $2',
      [cupoNecesario, programaId]
    );

    // Primer ítem agregado por un visitante anónimo => arranca el reloj de 15 min.
    await cliente.query(
      'UPDATE carritos SET expira_en = $1 WHERE id = $2 AND expira_en < now()',
      [nuevoVencimiento(RESERVA_MINUTOS), carrito.id]
    );

    await cliente.query('COMMIT');

    res.json({
      tokenSesion,
      expiraEn: carrito.expira_en,
      avisoTiempo: `Tenés ${RESERVA_MINUTOS} minutos para registrarte o iniciar sesión y así conservar este cupo.`,
    });
  } catch (err) {
    await cliente.query('ROLLBACK');
    next(err);
  } finally {
    cliente.release();
  }
}

// GET /api/carrito/:tokenSesion
async function verCarrito(req, res, next) {
  try {
    const carrito = await obtenerOCrearCarrito(req.params.tokenSesion);
    const { rows } = await pool.query(
      `SELECT ci.programa_id, ci.cantidad, ci.precio_unitario, p.nombre_es, p.nombre_en
       FROM carrito_items ci
       JOIN programas p ON p.id = ci.programa_id
       WHERE ci.carrito_id = $1`,
      [carrito.id]
    );

    const subtotal = rows.reduce((acc, r) => acc + r.cantidad * Number(r.precio_unitario), 0);
    const iva = Number((subtotal * 0.13).toFixed(2));
    const total = Number((subtotal + iva).toFixed(2));

    res.json({
      items: rows,
      subtotal,
      iva,
      total,
      expiraEn: carrito.expira_en,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/carrito/:tokenSesion/vincular-usuario  (tras login/registro)
// Extiende otros 15 min para formalizar, según la regla de negocio.
async function vincularUsuario(req, res, next) {
  try {
    const carrito = await obtenerOCrearCarrito(req.params.tokenSesion);
    await pool.query(
      'UPDATE carritos SET usuario_id = $1, expira_en = $2 WHERE id = $3',
      [req.usuario.id, nuevoVencimiento(FORMALIZACION_MINUTOS), carrito.id]
    );
    res.json({
      expiraEn: nuevoVencimiento(FORMALIZACION_MINUTOS),
      avisoTiempo: `Tenés ${FORMALIZACION_MINUTOS} minutos para formalizar tu matrícula.`,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { iniciarCarrito, agregarItem, verCarrito, vincularUsuario, liberarCuposDeCarrito };
