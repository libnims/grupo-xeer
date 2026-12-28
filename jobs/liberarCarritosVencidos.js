const pool = require('../db/pool');
const { liberarCuposDeCarrito } = require('../controllers/carrito.controller');

// Ejecutar periódicamente (ej. cada minuto, con setInterval en server.js
// o un cron externo) para que los cupos "apartados" por carritos que
// vencieron sin formalizarse vuelvan a estar disponibles para otros usuarios.
async function liberarCarritosVencidos() {
  const { rows } = await pool.query(
    'SELECT id FROM carritos WHERE expira_en < now() AND formalizado = false'
  );

  for (const carrito of rows) {
    await liberarCuposDeCarrito(carrito.id);
    await pool.query('DELETE FROM carrito_items WHERE carrito_id = $1', [carrito.id]);
    await pool.query('DELETE FROM carritos WHERE id = $1', [carrito.id]);
  }
}

module.exports = liberarCarritosVencidos;
