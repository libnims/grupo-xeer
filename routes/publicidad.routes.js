const crudFactory = require('../utils/crudFactory');

module.exports = crudFactory({
  tabla: 'anuncios_publicitarios',
  columnas: [
    'nombre_empresa', 'logo_url', 'descripcion',
    'sitio_web_url', 'whatsapp_numero', 'activo', 'creado_por',
  ],
  soloPublicados: 'activo',
  rolesEscritura: ['directivo'],
});
