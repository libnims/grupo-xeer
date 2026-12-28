const crudFactory = require('../utils/crudFactory');

module.exports = crudFactory({
  tabla: 'anuncios',
  columnas: [
    'titulo_es', 'titulo_en',
    'contenido_html_es', 'contenido_html_en',
    'imagen_url', 'publicado', 'creado_por',
  ],
  soloPublicados: 'publicado',
  rolesEscritura: ['directivo', 'editor_contenido'],
});
