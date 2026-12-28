const crudFactory = require('../utils/crudFactory');

module.exports = crudFactory({
  tabla: 'alianzas',
  columnas: [
    'nombre', 'logo_url', 'orden', 'activa',
    'descripcion_es', 'descripcion_en', 'beneficios_es', 'beneficios_en',
  ],
  soloPublicados: 'activa',
  ordenPor: 'orden ASC',
  rolesEscritura: ['directivo'],
});
