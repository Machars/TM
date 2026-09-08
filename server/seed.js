const bcrypt = require('bcryptjs');
const db = require('./db');
const fs = require('fs');
const path = require('path');

// 读取模块配置
const modulesConfig = JSON.parse(fs.readFileSync(
  path.join(__dirname, '../modules.config.json'), 'utf-8'
));
function moduleEnabled(name) {
  return modulesConfig[name] && modulesConfig[name].enabled;
}

console.log('🌱 开始初始化种子数据...');

const seed = db.transaction(() => {
  // ============ 权限定义 ============
  const permissions = [
    // 用户管理
    { code: 'user:read', name: '查看用户', group_name: '用户管理', description: '查看用户列表和详情' },
    { code: 'user:write', name: '编辑用户', group_name: '用户管理', description: '创建、编辑、删除用户' },
    // 角色管理
    { code: 'role:read', name: '查看角色', group_name: '角色管理', description: '查看角色列表和详情' },
    { code: 'role:write', name: '编辑角色', group_name: '角色管理', description: '创建、编辑、删除角色' },
    // 权限管理
    { code: 'permission:read', name: '查看权限', group_name: '权限管理', description: '查看权限列表' },
    { code: 'permission:write', name: '编辑权限', group_name: '权限管理', description: '创建、编辑、删除权限' },
    // 家族管理
    { code: 'family:read', name: '查看家族', group_name: '家族管理', description: '查看家族列表和详情' },
    { code: 'family:write', name: '编辑家族', group_name: '家族管理', description: '创建、编辑、解散家族' },
    { code: 'family:member:read', name: '查看成员', group_name: '家族管理', description: '查看家族成员列表' },
    { code: 'family:member:write', name: '管理成员', group_name: '家族管理', description: '审核申请、踢出成员、任命身份' },
    { code: 'family:finance:read', name: '查看财务', group_name: '家族管理', description: '查看家族财务记录' },
    { code: 'family:finance:write', name: '管理财务', group_name: '家族管理', description: '收入和支出操作' },
    { code: 'family:announcement:read', name: '查看公告', group_name: '家族管理', description: '查看家族公告' },
    { code: 'family:announcement:write', name: '发布公告', group_name: '家族管理', description: '发布和编辑家族公告' },
    { code: 'family:create:apply', name: '申请创建家族', group_name: '家族管理', description: '提交创建家族申请' },
    { code: 'family:create:approve', name: '审批创建申请', group_name: '家族管理', description: '审批用户创建家族的申请' },
  ];

  // 仓储管理权限（条件写入）
  if (moduleEnabled('warehouse')) {
    permissions.push(
      { code: 'warehouse:read', name: '查看仓储', group_name: '仓储管理', description: '查看仓库列表和详情' },
      { code: 'warehouse:write', name: '管理仓储', group_name: '仓储管理', description: '创建和管理仓库、物品、出入库' },
    );
  }

  const insertPerm = db.prepare(`
    INSERT OR IGNORE INTO permissions (code, name, group_name, description)
    VALUES (?, ?, ?, ?)
  `);

  for (const p of permissions) {
    insertPerm.run(p.code, p.name, p.group_name, p.description);
  }

  // ============ 角色创建 ============
  const insertRole = db.prepare(`
    INSERT OR IGNORE INTO roles (code, name, description, home_path) VALUES (?, ?, ?, ?)
  `);

  // 后台角色 — home_path 指向后台管理首页
  insertRole.run('admin', '超级管理员', '系统最高权限角色', '/admin/index');
  insertRole.run('keeper', '库管', '仓储管理角色，负责出入库操作', '/admin/index');

  // 前台注册角色 — home_path 指向各自模块首页
  insertRole.run('user', '普通用户', '注册用户默认角色，可浏览家族', '/families');
  // 兼容旧数据：user 角色 home_path 曾指向不存在的 /app/families
  db.prepare("UPDATE roles SET home_path = '/families' WHERE code = 'user' AND home_path = '/app/families'").run();

  // 未来模块预留角色
  insertRole.run('blogger', '博客作者', '博客模块注册用户', '/blog');
  insertRole.run('member', '论坛会员', '论坛模块注册用户', '/forum');
  insertRole.run('guest', '酒店住客', '酒店模块注册用户', '/hotel');

  const adminRole = db.prepare('SELECT id FROM roles WHERE code = ?').get('admin');
  const userRole = db.prepare("SELECT id FROM roles WHERE code = 'user'").get();
  const keeperRole = db.prepare("SELECT id FROM roles WHERE code = 'keeper'").get();

  // 给管理员分配所有权限
  const allPerms = db.prepare('SELECT id FROM permissions').all();
  const insertRp = db.prepare(`
    INSERT OR IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)
  `);
  for (const p of allPerms) {
    insertRp.run(adminRole.id, p.id);
  }

  // 分配家族浏览权限
  const familyReadPerm = db.prepare("SELECT id FROM permissions WHERE code = 'family:read'").get();
  if (familyReadPerm) {
    insertRp.run(userRole.id, familyReadPerm.id);
  }

  // 库管分配仓储权限
  if (keeperRole) {
    const whPerms = db.prepare("SELECT id FROM permissions WHERE code LIKE 'warehouse:%'").all();
    for (const p of whPerms) {
      insertRp.run(keeperRole.id, p.id);
    }
  }

  // ============ 默认管理员账号 ============
  const existingAdmin = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!existingAdmin) {
    const hashedPwd = bcrypt.hashSync('admin123', 10);
    db.prepare(`
      INSERT INTO users (username, password, nickname, role_id)
      VALUES (?, ?, ?, ?)
    `).run('admin', hashedPwd, '系统管理员', adminRole.id);
    console.log('✅ 默认管理员账号: admin / admin123');
  } else {
    console.log('ℹ️  管理员账号已存在，跳过创建');
  }

  console.log(`✅ 已初始化 ${permissions.length} 个权限`);
  console.log('✅ 已初始化 6 个角色（admin, keeper, user, blogger, member, guest）');
});

seed();
console.log('🎉 种子数据初始化完成');
