# Backend — Instituto Profesional Beith Shalom

## Puesta en marcha local

1. `npm install`
2. Crear una base de datos PostgreSQL vacía.
3. Copiar `.env.example` a `.env` y completar `DATABASE_URL`, `JWT_SECRET`, etc.
4. Cargar el esquema: `psql "$DATABASE_URL" -f db/schema.sql`
5. Cargar el catálogo de provincias/cantones/distritos (pendiente, ver abajo).
6. Crear las 3 credenciales de directivos:
   - Definir en `.env`: `ADMIN1_EMAIL`, `ADMIN1_PASSWORD`, `ADMIN2_EMAIL`, `ADMIN2_PASSWORD`, `ADMIN3_EMAIL`, `ADMIN3_PASSWORD`.
   - Ejecutar `npm run migrate` (o `node db/seed_admins.js`).
7. `npm run dev` (con nodemon) o `npm start`.

## Qué ya está resuelto

- Esquema completo de base de datos (sedes, categorías/programas, horarios, usuarios, admins, carrito, matrículas, anuncios, blog, eventos, comentarios, alianzas, publicidad).
- Autenticación de usuarios (registro, login, Google Sign-In, recuperación de contraseña) con JWT.
- Autenticación de administradores con 3 roles (`directivo`, `editor_contenido`, `moderador`) y credenciales creadas por script, no escritas en el código.
- Carrito de matrícula: apartar cupos, detección de choque de horario, cierre por cupos agotados, temporizador de 15 min antes de login y otros 15 min para formalizar, liberación automática de cupos vencidos (tarea cada minuto).
- Formalización de matrícula web: sube identificación, registra pago (Sinpe/depósito), genera comprobante PDF, notifica al admin vía enlace de WhatsApp (`wa.me`).
- Formalización presencial/telefónica (sin cupos automáticos, ajuste manual del directivo).
- CRUD de anuncios, blog, eventos, alianzas y publicidad de terceros (lectura pública, escritura solo con credenciales).
- Comentarios con moderación (pendiente → aprobado/rechazado) y aviso al admin.

## Pendiente de tu parte (no son técnicos, son de negocio/infraestructura)

1. **Catálogo de provincias/cantones/distritos de Costa Rica**: las 7 provincias y ~84 cantones puedo completarlos con confianza, pero los ~473 distritos son un dato oficial extenso — prefiero cargarlos desde una fuente oficial (TSE/INEC) en vez de escribirlos de memoria y arriesgar un error. Decime si tenés ese listado en Excel/CSV o si lo busco y preparo el script de carga.
2. **Hosting real** (app Node + base de datos) para desplegar — lo vemos cuando quieras pasar de "local" a producción.
3. **Google Client ID** para el botón "Iniciar sesión con Google" (se crea gratis en Google Cloud Console; te guío en ese paso).
4. **SMTP** (cualquier proveedor de correo) para que la recuperación de contraseña realmente envíe el correo — por ahora el token se genera pero el envío queda pendiente de esas credenciales.
5. **Pasarela de pago** para habilitar tarjeta más adelante (Onvopay/Tilopay/etc. en Costa Rica).
6. **Datos reales**: precios, cupos totales, horarios exactos y fechas de cada curso/técnica/certificación (el contenido textual de cada modal ya lo tengo del PDF, pero cupos/precios/horarios/fechas no venían ahí).

## Notas de seguridad

- Las contraseñas se guardan con `bcrypt` (nunca en texto plano).
- El pago con tarjeta está deliberadamente bloqueado en la API hasta que exista una pasarela real — no se recibe ni almacena ningún número de tarjeta en este backend.
- Los archivos de identificación subidos se guardan fuera del control de versiones (`uploads/`, agregar a `.gitignore`).
