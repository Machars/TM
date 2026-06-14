const db = require('../db');

/**
 * RBAC 权限中间件生成器
 * @param  {...string} requiredPermissions 需要的权限标识，如 'user:read'
 * @returns Express middleware
 *
 * 超级管理员 (admin) 角色拥有所有权限，无需额外检查
 */
function requirePermission(...requiredPermissions) {
  return (req, res, next) => {
    // 超级管理员拥有所有权限
    if (req.user.role_code === 'admin') {
      return next();
    }

    if (requiredPermissions.length === 0) {
      return next();
    }

    // 查询当前用户角色拥有的权限
    const userPerms = db.prepare(`
      SELECT p.code FROM permissions p
      JOIN role_permissions rp ON rp.permission_id = p.id
      JOIN roles r ON r.id = rp.role_id
      JOIN users u ON u.role_id = r.id
      WHERE u.id = ? AND r.status = 1
    `).all(req.user.id).map(p => p.code);

    // 检查是否拥有所有必需的权限
    const hasAll = requiredPermissions.every(p => userPerms.includes(p));
    if (!hasAll) {
      return res.status(403).json({
        code: 403,
        message: '无权限执行此操作'
      });
    }

    next();
  };
}

module.exports = { requirePermission };
