const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { signToken } = require('../middleware/auth');

/**
 * 登录
 * POST /api/auth/login
 * Body: { username, password }
 */
function login(req, res) {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ code: 400, message: '用户名和密码不能为空' });
  }

  const user = db.prepare(`
    SELECT u.*, r.code AS role_code, r.name AS role_name, r.home_path
    FROM users u
    LEFT JOIN roles r ON r.id = u.role_id
    WHERE u.username = ?
  `).get(username);

  if (!user) {
    return res.status(400).json({ code: 400, message: '用户名或密码错误' });
  }

  if (user.status !== 1) {
    return res.status(403).json({ code: 403, message: '账号已被禁用，请联系管理员' });
  }

  if (!bcrypt.compareSync(password, user.password)) {
    return res.status(400).json({ code: 400, message: '用户名或密码错误' });
  }

  // 记录登录日志
  db.prepare('INSERT INTO login_logs (user_id, ip) VALUES (?, ?)').run(
    user.id,
    req.ip || req.socket.remoteAddress || ''
  );

  const token = signToken(user);

  res.json({
    code: 0,
    data: {
      token,
      user: {
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        email: user.email,
        avatar: user.avatar,
        role_code: user.role_code || '',
        role_name: user.role_name || '无角色'
      },
      homePath: user.home_path || '/'
    },
    message: '登录成功'
  });
}

/**
 * 获取当前用户信息
 * GET /api/auth/me
 */
function getMe(req, res) {
  const user = db.prepare(`
    SELECT u.id, u.username, u.nickname, u.email, u.avatar, u.status,
           r.code AS role_code, r.name AS role_name, r.home_path
    FROM users u
    LEFT JOIN roles r ON r.id = u.role_id
    WHERE u.id = ?
  `).get(req.user.id);

  if (!user) {
    return res.status(404).json({ code: 404, message: '用户不存在' });
  }

  // 获取该用户所有权限
  const permissions = db.prepare(`
    SELECT p.code, p.name, p.group_name
    FROM permissions p
    JOIN role_permissions rp ON rp.permission_id = p.id
    WHERE rp.role_id = (SELECT role_id FROM users WHERE id = ?)
    UNION
    SELECT p.code, p.name, p.group_name
    FROM permissions p
    WHERE ? = 'admin'
  `).all(user.id, user.role_code || '');

  res.json({
    code: 0,
    data: {
      user,
      permissions,
      homePath: user.home_path || '/'
    }
  });
}

/**
 * 修改密码
 * PUT /api/auth/password
 */
function changePassword(req, res) {
  const { oldPassword, newPassword } = req.body;
  if (!oldPassword || !newPassword) {
    return res.status(400).json({ code: 400, message: '旧密码和新密码不能为空' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ code: 400, message: '新密码长度不能少于6位' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!bcrypt.compareSync(oldPassword, user.password)) {
    return res.status(400).json({ code: 400, message: '旧密码错误' });
  }

  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(
    bcrypt.hashSync(newPassword, 10),
    req.user.id
  );

  res.json({ code: 0, message: '密码修改成功' });
}

/**
 * 更新自己的基本资料（昵称、邮箱）
 * PUT /api/auth/profile
 */
function updateSelfProfile(req, res) {
  const { nickname, email } = req.body;
  const fields = [];
  const values = [];

  if (nickname !== undefined) {
    if (!nickname || nickname.trim().length < 1) {
      return res.status(400).json({ code: 400, message: '昵称不能为空' });
    }
    fields.push('nickname = ?');
    values.push(nickname.trim());
  }
  if (email !== undefined) {
    fields.push('email = ?');
    values.push(email.trim());
  }

  if (fields.length === 0) {
    return res.status(400).json({ code: 400, message: '没有要更新的字段' });
  }

  values.push(req.user.id);
  db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...values);

  const user = db.prepare('SELECT id, username, nickname, email, avatar FROM users WHERE id = ?').get(req.user.id);
  res.json({ code: 0, message: '资料更新成功', data: user });
}

/**
 * 注册（公开接口）
 * POST /api/auth/register
 * Body: { username, password, nickname }
 */
function register(req, res) {
  const { username, password, nickname, module } = req.body;
  if (!username || !password) {
    return res.status(400).json({ code: 400, message: '用户名和密码不能为空' });
  }
  if (password.length < 6) {
    return res.status(400).json({ code: 400, message: '密码长度不能少于6位' });
  }
  if (username.length < 3 || username.length > 20) {
    return res.status(400).json({ code: 400, message: '用户名长度为3-20个字符' });
  }

  // 检查用户名是否已存在
  const existUser = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existUser) {
    return res.status(400).json({ code: 400, message: '该用户名已被使用' });
  }

  // 读取模块配置，确定目标模块
  const modulesConfig = JSON.parse(fs.readFileSync(
    path.join(__dirname, '../../modules.config.json'), 'utf-8'
  ));
  const targetModule = module || (modulesConfig.auth && modulesConfig.auth.defaultModule) || 'family';

  const moduleCfg = modulesConfig.modules && modulesConfig.modules[targetModule];
  if (!moduleCfg) {
    return res.status(400).json({ code: 400, message: '无效的注册模块' });
  }

  // 查找该模块的默认角色
  const userRole = db.prepare(
    "SELECT id, code, name, home_path FROM roles WHERE code = ?"
  ).get(moduleCfg.defaultRole);

  if (!userRole) {
    return res.status(500).json({
      code: 500,
      message: `系统配置错误：缺少角色 '${moduleCfg.defaultRole}'`
    });
  }

  const hashedPwd = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (username, password, nickname, role_id, status)
    VALUES (?, ?, ?, ?, 1)
  `).run(username, hashedPwd, nickname || username, userRole.id);

  const userId = result.lastInsertRowid;

  // 直接签发 token，注册即登录
  const tokenUser = {
    id: userId,
    username,
    role_code: userRole.code
  };
  const token = signToken(tokenUser);

  res.json({
    code: 0,
    data: {
      token,
      user: {
        id: userId,
        username,
        nickname: nickname || username,
        email: '',
        avatar: '',
        role_code: userRole.code,
        role_name: userRole.name
      },
      homePath: userRole.home_path || '/'
    },
    message: `注册成功！欢迎加入${moduleCfg.label}`
  });
}

module.exports = { login, register, getMe, changePassword, updateSelfProfile };
