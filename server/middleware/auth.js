const jwt = require('jsonwebtoken');
const JWT_SECRET = process.env.JWT_SECRET || 'tm-jwt-secret-key-2026';

/**
 * JWT 认证中间件 - 验证请求头中的 Bearer Token
 */
function auth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ code: 401, message: '未登录或 token 已过期' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;          // { id, username, role_code }
    next();
  } catch (err) {
    return res.status(401).json({ code: 401, message: 'token 无效或已过期' });
  }
}

/**
 * 签发 JWT
 */
function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role_code: user.role_code },
    JWT_SECRET,
    { expiresIn: '8h' }
  );
}

module.exports = { auth, signToken, JWT_SECRET };
