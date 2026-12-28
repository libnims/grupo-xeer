const express = require('express');
const { requireUsuario } = require('../middleware/auth');
const {
  iniciarCarrito,
  agregarItem,
  verCarrito,
  vincularUsuario,
} = require('../controllers/carrito.controller');

const router = express.Router();

router.post('/', iniciarCarrito);
router.post('/items', agregarItem);
router.get('/:tokenSesion', verCarrito);
router.post('/:tokenSesion/vincular-usuario', requireUsuario, vincularUsuario);

module.exports = router;
