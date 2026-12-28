const crudFactory = require('../utils/crudFactory');

module.exports = crudFactory({
  tabla: 'eventos',
  columnas: [
    'titulo_es', 'titulo_en',
    'descripcion_es', 'descripcion_en',
    'fecha_evento', 'imagen_url', 'imagenes_urls', 'creado_por', 'publicado',
  ],
  soloPublicados: 'publicado',
  ordenPor: 'fecha_evento ASC',
  rolesEscritura: ['directivo', 'editor_contenido'],
});
