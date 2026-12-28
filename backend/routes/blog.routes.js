const crudFactory = require('../utils/crudFactory');

module.exports = crudFactory({
  tabla: 'blog_posts',
  columnas: [
    'titulo_es', 'titulo_en',
    'contenido_html_es', 'contenido_html_en',
    'imagen_url', 'autor_admin_id', 'publicado',
  ],
  soloPublicados: 'publicado',
  ordenPor: 'publicado_en DESC',
  rolesEscritura: ['directivo', 'editor_contenido'],
});
