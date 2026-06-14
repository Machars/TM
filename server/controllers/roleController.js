const db = require('../db');

/**
 * 获取角色列表
 * GET /api/roles
 */
function listRoles(req, res) {
  const roles = db.prepare('SELECT * FROM roles ORDER BY id ASC').all();

  // 附带每个角色的权限
  const data = roles.map(role => {
    const permissions = db.prepare(`
      SELECT p.* FROM permissions p
      JOIN role_permissions rp ON rp.permission_id = p.id
      WHERE rp.role_id = ?
    `).all(role.id);
    return { ...role, permissions };
  });

  res.json({ code: 0, data });
}

/**
 * 创建角色
 * POST /api/roles
 * Body: { code, name, description, permission_ids: [] }
 */
function createRole(req, res) {
  const { code, name, description, permission_ids } = req.body;

  if (!code || !name) {
    return res.status(400).json({ code: 400, message: '角色标识和名称不能为空' });
  }

  const exists = db.prepare('SELECT id FROM roles WHERE code = ?').get(code);
  if (exists) {
    return res.status(400).json({ code: 400, message: '角色标识已存在' });
  }

  const insert = db.prepare('INSERT INTO roles (code, name, description) VALUES (?, ?, ?)');
  const bindPerm = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');

  const txn = db.transaction(() => {
    const result = insert.run(code, name, description || '');
    const roleId = result.lastInsertRowid;
    if (permission_ids && permission_ids.length > 0) {
      for (const pid of permission_ids) {
        bindPerm.run(roleId, pid);
      }
    }
    return roleId;
  });

  const roleId = txn();
  res.status(201).json({ code: 0, data: { id: roleId }, message: '创建角色成功' });
}

/**
 * 更新角色
 * PUT /api/roles/:id
 */
function updateRole(req, res) {
  const { id } = req.params;
  const { name, description, status, permission_ids } = req.body;

  const role = db.prepare('SELECT * FROM roles WHERE id = ?').get(id);
  if (!role) {
    return res.status(404).json({ code: 404, message: '角色不存在' });
  }

  if (role.code === 'admin') {
    return res.status(400).json({ code: 400, message: '不能修改超级管理员角色' });
  }

  const txn = db.transaction(() => {
    const fields = [];
    const values = [];
    if (name !== undefined) { fields.push('name = ?'); values.push(name); }
    if (description !== undefined) { fields.push('description = ?'); values.push(description); }
    if (status !== undefined) { fields.push('status = ?'); values.push(status); }
    if (fields.length > 0) {
      values.push(id);
      db.prepare(`UPDATE roles SET ${fields.join(', ')} WHERE id = ?`).run(...values);
    }

    // 更新权限关联
    if (permission_ids !== undefined) {
      db.prepare('DELETE FROM role_permissions WHERE role_id = ?').run(id);
      const ins = db.prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)');
      for (const pid of permission_ids) {
        ins.run(id, pid);
      }
    }
  });

  txn();
  res.json({ code: 0, message: '更新成功' });
}

/**
 * 删除角色
 * DELETE /api/roles/:id
 */
function deleteRole(req, res) {
  const { id } = req.params;

  const role = db.prepare('SELECT * FROM roles WHERE id = ?').get(id);
  if (!role) {
    return res.status(404).json({ code: 404, message: '角色不存在' });
  }
  if (role.code === 'admin') {
    return res.status(400).json({ code: 400, message: '不能删除超级管理员角色' });
  }

  // 检查是否有用户正在使用该角色
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users WHERE role_id = ?').get(id).count;
  if (userCount > 0) {
    return res.status(400).json({ code: 400, message: `有 ${userCount} 个用户正在使用该角色，请先解除关联` });
  }

  db.prepare('DELETE FROM roles WHERE id = ?').run(id);
  res.json({ code: 0, message: '删除成功' });
}

module.exports = { listRoles, createRole, updateRole, deleteRole };
