const bcrypt = require('bcryptjs');
const db = require('../db');

/**
 * 获取用户列表（分页 + 搜索）
 * GET /api/users?page=1&pageSize=10&keyword=
 */
function listUsers(req, res) {
  const page = Math.max(1, parseInt(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize) || 10));
  const keyword = req.query.keyword || '';
  const offset = (page - 1) * pageSize;

  let where = '';
  const params = [];
  if (keyword) {
    where = 'WHERE u.username LIKE ? OR u.nickname LIKE ? OR u.email LIKE ?';
    params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
  }

  const total = db.prepare(`
    SELECT COUNT(*) AS count FROM users u ${where}
  `).get(...params).count;

  const list = db.prepare(`
    SELECT u.id, u.username, u.nickname, u.email, u.avatar, u.status,
           r.id AS role_id, r.code AS role_code, r.name AS role_name,
           u.created_at
    FROM users u
    LEFT JOIN roles r ON r.id = u.role_id
    ${where}
    ORDER BY u.id DESC
    LIMIT ? OFFSET ?
  `).all(...params, pageSize, offset);

  res.json({
    code: 0,
    data: { list, total, page, pageSize }
  });
}

/**
 * 创建用户
 * POST /api/users
 */
function createUser(req, res) {
  const { username, password, nickname, email, role_id } = req.body;

  if (!username || !password) {
    return res.status(400).json({ code: 400, message: '用户名和密码不能为空' });
  }

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (exists) {
    return res.status(400).json({ code: 400, message: '用户名已存在' });
  }

  const hashedPwd = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (username, password, nickname, email, role_id)
    VALUES (?, ?, ?, ?, ?)
  `).run(username, hashedPwd, nickname || '', email || '', role_id || null);

  res.status(201).json({
    code: 0,
    data: { id: result.lastInsertRowid },
    message: '创建用户成功'
  });
}

/**
 * 更新用户
 * PUT /api/users/:id
 */
function updateUser(req, res) {
  const { id } = req.params;
  const { nickname, email, status, role_id, password } = req.body;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) {
    return res.status(404).json({ code: 404, message: '用户不存在' });
  }

  // 不允许禁用自己
  if (status === 0 && user.id === req.user.id) {
    return res.status(400).json({ code: 400, message: '不能禁用自己' });
  }

  const fields = [];
  const values = [];

  if (nickname !== undefined) { fields.push('nickname = ?'); values.push(nickname); }
  if (email !== undefined) { fields.push('email = ?'); values.push(email); }
  if (status !== undefined) { fields.push('status = ?'); values.push(status); }
  if (role_id !== undefined) { fields.push('role_id = ?'); values.push(role_id); }
  if (password) {
    fields.push('password = ?');
    values.push(bcrypt.hashSync(password, 10));
  }

  if (fields.length > 0) {
    values.push(id);
    db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  }

  res.json({ code: 0, message: '更新成功' });
}

/**
 * 删除用户
 * DELETE /api/users/:id
 */
function deleteUser(req, res) {
  const { id } = req.params;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) {
    return res.status(404).json({ code: 404, message: '用户不存在' });
  }
  if (Number(id) === req.user.id) {
    return res.status(400).json({ code: 400, message: '不能删除自己' });
  }

  // 家族族长不能直接删除：families.owner_id 外键无级联，须先转移/解散
  const owning = db.prepare('SELECT id, name FROM families WHERE owner_id = ?').get(id);
  if (owning) {
    return res.status(400).json({
      code: 400,
      message: `该用户是家族「${owning.name}」的族长，请先解散家族或将族长转让给他人后再删除`
    });
  }

  try {
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
  } catch (err) {
    // 家族日志/公告/财务等外键无级联时给出友好提示，不再抛 500
    if (err && err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      return res.status(400).json({
        code: 400,
        message: '该用户存在家族档案/操作日志等关联数据，无法直接删除；如仅需停用账号，请使用「禁用」功能'
      });
    }
    console.error('删除用户失败:', err);
    return res.status(500).json({ code: 500, message: '删除用户失败' });
  }

  res.json({ code: 0, message: '删除成功' });
}

/**
 * 所有角色（用户表单下拉用）
 * GET /api/users/roles
 */
function getRolesOptions(_req, res) {
  const roles = db.prepare('SELECT id, code, name FROM roles WHERE status = 1').all();
  res.json({ code: 0, data: roles });
}

/**
 * 按角色编码获取用户列表（仓库出入库选人用）
 * GET /api/users/by-role/:roleCode
 */
function getUsersByRole(req, res) {
  const { roleCode } = req.params;
  const users = db.prepare(`
    SELECT u.id, u.username, u.nickname
    FROM users u
    JOIN roles r ON r.id = u.role_id
    WHERE r.code = ? AND u.status = 1
    ORDER BY u.nickname ASC
  `).all(roleCode);
  res.json({ code: 0, data: users });
}

module.exports = { listUsers, createUser, updateUser, deleteUser, getRolesOptions, getUsersByRole };
