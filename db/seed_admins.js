// Script de un solo uso para crear las credenciales de directivos.
// Uso: node db/seed_admins.js
//
// Las contraseñas se piden por variables de entorno para no dejarlas
// escritas en el código ni en el historial de git.

require('dotenv').config();
const bcrypt = require('bcrypt');
const pool = require('./pool');

const ADMINS = [
  {
    nombre_completo: process.env.ADMIN1_NOMBRE || 'Directivo Principal',
    email: process.env.ADMIN1_EMAIL,
    password: process.env.ADMIN1_PASSWORD,
    rol: 'directivo',
  },
  {
    nombre_completo: process.env.ADMIN2_NOMBRE || 'Editor de Contenido',
    email: process.env.ADMIN2_EMAIL,
    password: process.env.ADMIN2_PASSWORD,
    rol: 'editor_contenido',
  },
  {
    nombre_completo: process.env.ADMIN3_NOMBRE || 'Moderador de Comentarios',
    email: process.env.ADMIN3_EMAIL,
    password: process.env.ADMIN3_PASSWORD,
    rol: 'moderador',
  },
];

async function main() {
  for (const admin of ADMINS) {
    if (!admin.email || !admin.password) {
      console.log(`Saltando a ${admin.rol}: falta email o password en variables de entorno.`);
      continue;
    }
    const passwordHash = await bcrypt.hash(admin.password, 12);
    await pool.query(
      `INSERT INTO admin_users (nombre_completo, email, password_hash, rol)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, rol = EXCLUDED.rol`,
      [admin.nombre_completo, admin.email, passwordHash, admin.rol]
    );
    console.log(`Creado/actualizado: ${admin.email} (${admin.rol})`);
  }
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
