-- =========================================================
-- Migración 002
-- Ejecutar después de db/schema.sql:
--   psql "$DATABASE_URL" -f db/migration_002_extensiones.sql
-- =========================================================

-- Galería de fotos para eventos (ej. graduaciones)
ALTER TABLE eventos
  ADD COLUMN IF NOT EXISTS imagenes_urls TEXT[] NOT NULL DEFAULT '{}';

-- Detalle de cada alianza comercial: tipo de alianza y beneficios
-- para estudiantes (lo que se muestra en el modal al hacer clic en el logo).
ALTER TABLE alianzas
  ADD COLUMN IF NOT EXISTS descripcion_es TEXT,
  ADD COLUMN IF NOT EXISTS descripcion_en TEXT,
  ADD COLUMN IF NOT EXISTS beneficios_es TEXT,
  ADD COLUMN IF NOT EXISTS beneficios_en TEXT;

-- Solicitudes de información desde el formulario de contacto
-- (se guardan además de enviarse por correo, para que los directivos
-- tengan un respaldo aunque el correo falle).
CREATE TABLE IF NOT EXISTS solicitudes_informacion (
    id SERIAL PRIMARY KEY,
    nombre_completo VARCHAR(200) NOT NULL,
    email VARCHAR(200) NOT NULL,
    telefono VARCHAR(30),
    programa_interes VARCHAR(200),
    mensaje TEXT,
    correo_enviado BOOLEAN NOT NULL DEFAULT false,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);
