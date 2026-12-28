-- =========================================================
-- BEITH SHALOM - INSTITUTO PROFESIONAL
-- Esquema de base de datos (PostgreSQL)
-- =========================================================

-- ---------------------------------------------------------
-- UBICACIONES (Costa Rica: provincia > cantón > distrito)
-- ---------------------------------------------------------
CREATE TABLE provincias (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE cantones (
    id SERIAL PRIMARY KEY,
    provincia_id INTEGER NOT NULL REFERENCES provincias(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL
);

CREATE TABLE distritos (
    id SERIAL PRIMARY KEY,
    canton_id INTEGER NOT NULL REFERENCES cantones(id) ON DELETE CASCADE,
    nombre VARCHAR(100) NOT NULL
);

-- ---------------------------------------------------------
-- SEDES DEL INSTITUTO
-- ---------------------------------------------------------
CREATE TABLE sedes (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    direccion VARCHAR(255),
    activa BOOLEAN NOT NULL DEFAULT true,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------
-- CATEGORÍAS DE OFERTA ACADÉMICA
-- Un solo árbol para: Carreras Profesionales, Carreras
-- Técnicas, Certificaciones, Cursos y Talleres.
-- ---------------------------------------------------------
CREATE TYPE tipo_oferta AS ENUM (
    'carrera_profesional',
    'carrera_tecnica',
    'certificacion',
    'curso_taller'
);

-- Nivel superior de agrupación visible en el navbar
-- (ej. "Faciales y Estéticos" / "Corporales y Terapéuticos"
-- dentro de Cursos y Talleres; para las otras divisiones
-- este nivel es 1:1 con el tipo_oferta)
CREATE TABLE categorias (
    id SERIAL PRIMARY KEY,
    tipo tipo_oferta NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    slug VARCHAR(150) NOT NULL UNIQUE,
    orden INTEGER NOT NULL DEFAULT 0,
    activa BOOLEAN NOT NULL DEFAULT true
);

-- Cada tarjeta / subcategoría real con la que interactúa el
-- usuario (abre modal, agrega al carrito, etc.)
CREATE TABLE programas (
    id SERIAL PRIMARY KEY,
    categoria_id INTEGER NOT NULL REFERENCES categorias(id) ON DELETE CASCADE,
    sede_id INTEGER REFERENCES sedes(id) ON DELETE SET NULL,
    slug VARCHAR(150) NOT NULL UNIQUE,
    orden INTEGER NOT NULL DEFAULT 0,
    activo BOOLEAN NOT NULL DEFAULT true,

    -- Contenido del modal (bilingüe ES/EN)
    nombre_es VARCHAR(200) NOT NULL,
    nombre_en VARCHAR(200),
    titulacion_es TEXT,
    titulacion_en TEXT,
    modalidad_es VARCHAR(150),
    modalidad_en VARCHAR(150),
    descripcion_es TEXT,
    descripcion_en TEXT,
    salida_laboral_es TEXT,
    salida_laboral_en TEXT,
    requisitos_es TEXT,
    requisitos_en TEXT,
    lugar_es VARCHAR(200),
    lugar_en VARCHAR(200),
    fecha_inicio DATE,
    fecha_fin DATE,
    horario_es VARCHAR(200),
    horario_en VARCHAR(200),
    informacion_adicional_es TEXT,
    informacion_adicional_en TEXT,
    contenido_programa_es TEXT,
    contenido_programa_en TEXT,

    -- Cupos y precio
    cupos_totales INTEGER NOT NULL DEFAULT 0,
    cupos_disponibles INTEGER NOT NULL DEFAULT 0,
    precio_unitario NUMERIC(10, 2) NOT NULL DEFAULT 0,

    creado_por INTEGER, -- admin_users.id
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Horario estructurado del programa, usado para detectar
-- choques de horario entre dos programas en el carrito.
CREATE TABLE programa_horarios (
    id SERIAL PRIMARY KEY,
    programa_id INTEGER NOT NULL REFERENCES programas(id) ON DELETE CASCADE,
    dia_semana SMALLINT NOT NULL CHECK (dia_semana BETWEEN 0 AND 6), -- 0=domingo
    hora_inicio TIME NOT NULL,
    hora_fin TIME NOT NULL
);

-- ---------------------------------------------------------
-- USUARIOS (estudiantes/público registrado)
-- ---------------------------------------------------------
CREATE TABLE usuarios (
    id SERIAL PRIMARY KEY,
    nombre_completo VARCHAR(200) NOT NULL,
    telefono VARCHAR(30) NOT NULL,
    email VARCHAR(200) NOT NULL UNIQUE,
    password_hash VARCHAR(255), -- NULL si el usuario entró solo por Google
    google_id VARCHAR(100) UNIQUE,
    provincia_id INTEGER REFERENCES provincias(id),
    canton_id INTEGER REFERENCES cantones(id),
    distrito_id INTEGER REFERENCES distritos(id),
    direccion_exacta TEXT,
    foto_perfil_url TEXT,
    reset_token VARCHAR(255),
    reset_token_expira TIMESTAMPTZ,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------
-- ADMINISTRADORES / DIRECTIVOS
-- ---------------------------------------------------------
CREATE TYPE rol_admin AS ENUM ('directivo', 'editor_contenido', 'moderador');

CREATE TABLE admin_users (
    id SERIAL PRIMARY KEY,
    nombre_completo VARCHAR(200) NOT NULL,
    email VARCHAR(200) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    rol rol_admin NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT true,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------
-- CARRITO / RESERVA DE CUPOS (previo a login)
-- Se identifica por un token de sesión anónima guardado en
-- una cookie/localStorage del navegador, no por usuario_id.
-- ---------------------------------------------------------
CREATE TABLE carritos (
    id SERIAL PRIMARY KEY,
    token_sesion VARCHAR(100) NOT NULL UNIQUE,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    expira_en TIMESTAMPTZ NOT NULL, -- ahora + 15 min, se renueva según reglas de negocio
    formalizado BOOLEAN NOT NULL DEFAULT false,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE carrito_items (
    id SERIAL PRIMARY KEY,
    carrito_id INTEGER NOT NULL REFERENCES carritos(id) ON DELETE CASCADE,
    programa_id INTEGER NOT NULL REFERENCES programas(id) ON DELETE CASCADE,
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10, 2) NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (carrito_id, programa_id)
);

-- ---------------------------------------------------------
-- MATRÍCULAS FORMALIZADAS
-- ---------------------------------------------------------
CREATE TYPE modalidad_matricula AS ENUM ('web', 'presencial', 'telefonica');
CREATE TYPE metodo_pago AS ENUM ('sinpe', 'deposito', 'tarjeta');
CREATE TYPE estado_pago AS ENUM ('pendiente', 'verificado', 'rechazado');

CREATE TABLE matriculas (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    carrito_id INTEGER REFERENCES carritos(id) ON DELETE SET NULL,
    modalidad modalidad_matricula NOT NULL,
    mensaje_adicional TEXT,
    id_documento_url TEXT, -- imagen del identificación subida (solo flujo web)
    metodo_pago metodo_pago,
    referencia_pago VARCHAR(150), -- # transacción Sinpe / # comprobante depósito
    estado_pago estado_pago NOT NULL DEFAULT 'pendiente',
    subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
    iva NUMERIC(10, 2) NOT NULL DEFAULT 0,
    total NUMERIC(10, 2) NOT NULL DEFAULT 0,
    comprobante_pdf_url TEXT,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE matricula_items (
    id SERIAL PRIMARY KEY,
    matricula_id INTEGER NOT NULL REFERENCES matriculas(id) ON DELETE CASCADE,
    programa_id INTEGER NOT NULL REFERENCES programas(id),
    cantidad INTEGER NOT NULL CHECK (cantidad > 0),
    precio_unitario NUMERIC(10, 2) NOT NULL
);

-- ---------------------------------------------------------
-- ANUNCIOS (administrativos)
-- ---------------------------------------------------------
CREATE TABLE anuncios (
    id SERIAL PRIMARY KEY,
    titulo_es VARCHAR(200) NOT NULL,
    titulo_en VARCHAR(200),
    contenido_html_es TEXT NOT NULL, -- permite estilos/fuentes personalizados
    contenido_html_en TEXT,
    imagen_url TEXT,
    publicado BOOLEAN NOT NULL DEFAULT true,
    creado_por INTEGER REFERENCES admin_users(id),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------
-- BLOG
-- ---------------------------------------------------------
CREATE TABLE blog_posts (
    id SERIAL PRIMARY KEY,
    titulo_es VARCHAR(200) NOT NULL,
    titulo_en VARCHAR(200),
    contenido_html_es TEXT NOT NULL,
    contenido_html_en TEXT,
    imagen_url TEXT,
    autor_admin_id INTEGER REFERENCES admin_users(id),
    publicado BOOLEAN NOT NULL DEFAULT true,
    publicado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------
-- EVENTOS
-- ---------------------------------------------------------
CREATE TABLE eventos (
    id SERIAL PRIMARY KEY,
    titulo_es VARCHAR(200) NOT NULL,
    titulo_en VARCHAR(200),
    descripcion_es TEXT,
    descripcion_en TEXT,
    fecha_evento TIMESTAMPTZ,
    imagen_url TEXT,
    creado_por INTEGER REFERENCES admin_users(id),
    publicado BOOLEAN NOT NULL DEFAULT true,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------
-- COMENTARIOS (moderados)
-- ---------------------------------------------------------
CREATE TYPE estado_comentario AS ENUM ('pendiente', 'aprobado', 'rechazado');

CREATE TABLE comentarios (
    id SERIAL PRIMARY KEY,
    usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    evento_id INTEGER REFERENCES eventos(id) ON DELETE CASCADE, -- NULL = comentario general
    texto TEXT NOT NULL,
    imagen_url TEXT,
    estado estado_comentario NOT NULL DEFAULT 'pendiente',
    revisado_por INTEGER REFERENCES admin_users(id),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------
-- ALIANZAS COMERCIALES (carrusel)
-- ---------------------------------------------------------
CREATE TABLE alianzas (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    logo_url TEXT NOT NULL,
    orden INTEGER NOT NULL DEFAULT 0,
    activa BOOLEAN NOT NULL DEFAULT true
);

-- ---------------------------------------------------------
-- ANUNCIOS PUBLICITARIOS DE TERCEROS (aside pagado)
-- ---------------------------------------------------------
CREATE TABLE anuncios_publicitarios (
    id SERIAL PRIMARY KEY,
    nombre_empresa VARCHAR(150) NOT NULL,
    logo_url TEXT NOT NULL,
    descripcion TEXT,
    sitio_web_url TEXT,
    whatsapp_numero VARCHAR(30), -- usado si no tiene sitio_web_url
    activo BOOLEAN NOT NULL DEFAULT true,
    creado_por INTEGER REFERENCES admin_users(id),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------
-- ÍNDICES DE APOYO
-- ---------------------------------------------------------
CREATE INDEX idx_programas_categoria ON programas(categoria_id);
CREATE INDEX idx_programas_sede ON programas(sede_id);
CREATE INDEX idx_carrito_items_carrito ON carrito_items(carrito_id);
CREATE INDEX idx_matricula_items_matricula ON matricula_items(matricula_id);
CREATE INDEX idx_comentarios_estado ON comentarios(estado);
