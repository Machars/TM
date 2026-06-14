const db = require('../db');

/**
 * 获取权限列表（分组）
 * GET /api/permissions
 */
function listPermissions(req, res) {
  const permissions = db.prepare('SELECT * FROM permissions ORDER BY group_name, id ASC').all();

  // 按 group_name 分组
  const grouped = {};
  for (const p of permissions) {
    const g = p.group_name || '未分组';
    if (!grouped[g]) grouped[g] = [];
    grouped[g].push(p);
  }

  res.json({ code: 0, data: { list: permissions, grouped } });
}

/**
 * 创建权限
 * POST /api/permissions
 */
function createPermission(req, res) {
  const { code, name, description, group_name } = req.body;
  if (!code || !name) {
    return res.status(400).json({ code: 400, message: '权限标识和名称不能为空' });
  }

  const exists = db.prepare('SELECT id FROM permissions WHERE code = ?').get(code);
  if (exists) {
    return res.status(400).json({ code: 400, message: '权限标识已存在' });
  }

  const result = db.prepare(`
    INSERT INTO permissions (code, name, description, group_name)
    VALUES (?, ?, ?, ?)
  `).run(code, name, description || '', group_name || '');

  res.status(201).json({ code: 0, data: { id: result.lastInsertRowid }, message: '创建成功' });
}

/**
 * 更新权限
 * PUT /api/permissions/:id
 */
function updatePermission(req, res) {
  const { id } = req.params;
  const { name, description, group_name } = req.body;

  const perm = db.prepare('SELECT * FROM permissions WHERE id = ?').get(id);
  if (!perm) {
    return res.status(404).json({ code: 404, message: '权限不存在' });
  }

  const fields = [];
  const values = [];
  if (name !== undefined) { fields.push('name = ?'); values.push(name); }
  if (description !== undefined) { fields.push('description = ?'); values.push(description); }
  if (group_name !== undefined) { fields.push('group_name = ?'); values.push(group_name); }

  if (fields.length > 0) {
    values.push(id);
    db.prepare(`UPDATE permissions SET ${fields.join(', ')} WHERE id = ?`).run(...values);
  }

  res.json({ code: 0, message: '更新成功' });
}

/**
 * 删除权限
 * DELETE /api/permissions/:id
 */
function deletePermission(req, res) {
  const { id } = req.params;

  const perm = db.prepare('SELECT * FROM permissions WHERE id = ?').get(id);
  if (!perm) {
    return res.status(404).json({ code: 404, message: '权限不存在' });
  }

  db.prepare('DELETE FROM permissions WHERE id = ?').run(id);
  res.json({ code: 0, message: '删除成功' });
}

module.exports = { listPermissions, createPermission, updatePermission, deletePermission };
