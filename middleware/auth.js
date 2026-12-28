const jwt = require('jsonwebtoken');

function extraerToken(req) {
  const header = req.headers.authorization || '';
  const [tipo, token] = header.split(' ');
  return tipo === 'Bearer' ? token : null;
}

// Exige un usuario (estudiante) autenticado. La sesión expira a los
// N minutos de inactividad (ver JWT_EXPIRES_IN); el frontend debe
// refrescar el token en cada acción para que la sesión "activa" no caduque,
// y dejar que expire sola si no hay actividad.
function requireUsuario(req, res, next) {
  const token = extraerToken(req);
  if (!token) {
    return res.status(401).json({ error: 'Debe iniciar sesión.' });
  }
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    if (payload.tipo !== 'usuario') throw new Error('tipo inválido');
    req.usuario = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Sesión inválida o expirada.' });
  }
}

// Exige un administrador autenticado, opcionalmente con un rol específico.
function requireAdmin(rolesPermitidos = []) {
  return (req, res, next) => {
    const token = extraerToken(req);
    if (!token) {
      return res.status(401).json({ error: 'Acceso solo para administradores.' });
    }
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      if (payload.tipo !== 'admin') throw new Error('tipo inválido');
      if (rolesPermitidos.length && !rolesPermitidos.includes(payload.rol)) {
        return res.status(403).json({ error: 'No tiene permisos para esta acción.' });
      }
      req.admin = payload;
      next();
    } catch (err) {
      return res.status(401).json({ error: 'Sesión de administrador inválida o expirada.' });
    }
  };
}

module.exports = { requireUsuario, requireAdmin };
