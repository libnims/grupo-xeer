require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const programasRoutes = require('./routes/programas.routes');
const sedesRoutes = require('./routes/sedes.routes');
const ubicacionesRoutes = require('./routes/ubicaciones.routes');
const carritoRoutes = require('./routes/carrito.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const matriculasRoutes = require('./routes/matriculas.routes');
const anunciosRoutes = require('./routes/anuncios.routes');
const blogRoutes = require('./routes/blog.routes');
const eventosRoutes = require('./routes/eventos.routes');
const comentariosRoutes = require('./routes/comentarios.routes');
const alianzasRoutes = require('./routes/alianzas.routes');
const publicidadRoutes = require('./routes/publicidad.routes');
const adminAuthRoutes = require('./routes/adminAuth.routes');
const contactoRoutes = require('./routes/contacto.routes');
const liberarCarritosVencidos = require('./jobs/liberarCarritosVencidos');

const app = express();

app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_ORIGIN, credentials: true }));
app.use(express.json({ limit: '5mb' }));

// Límite general para mitigar abuso/fuerza bruta sobre la API pública.
const limitadorGeneral = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
});
app.use(limitadorGeneral);

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.use('/api/programas', programasRoutes);
app.use('/api/sedes', sedesRoutes);
app.use('/api/ubicaciones', ubicacionesRoutes);
app.use('/api/carrito', carritoRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/matriculas', matriculasRoutes);
app.use('/api/anuncios', anunciosRoutes);
app.use('/api/blog', blogRoutes);
app.use('/api/eventos', eventosRoutes);
app.use('/api/comentarios', comentariosRoutes);
app.use('/api/alianzas', alianzasRoutes);
app.use('/api/publicidad', publicidadRoutes);
app.use('/api/admin/auth', adminAuthRoutes);
app.use('/api/contacto', contactoRoutes);

// Manejador de errores centralizado
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    error: err.publicMessage || 'Ocurrió un error inesperado.',
  });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`API de Beith Shalom escuchando en el puerto ${PORT}`);
});

// Libera cada minuto los cupos de carritos vencidos y no formalizados.
setInterval(() => {
  liberarCarritosVencidos().catch((err) => console.error('Error liberando carritos vencidos:', err));
}, 60 * 1000);
