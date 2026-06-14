# 阶段5：登录路由架构 — 角色 home_path + 模块感知注册

## 目标

1. **登录后路由**：不再硬编码 `admin → /admin, 其他人 → /`，改为基于角色 `home_path` 字段动态跳转
2. **注册模块感知**：用户注册时通过 `module` 参数确定归属模块 → 自动分配对应角色 → 跳转对应首页
3. **未来兼容**：支持模块独立部署 + 一个用户拥有多个模块角色

---

## 整体架构

```
注册入口 (URL ?module=xxx)
  → POST /api/auth/register { module: "blog" }
  → modules.config.json[blog].defaultRole → "blogger"
  → roles 表查找 blogger → home_path: "/blog"
  → 创建用户 + 分配角色
  → 返回 { token, user, homePath: "/blog" }

登录
  → POST /api/auth/login
  → 查询用户角色 → roles.home_path
  → 返回 { token, user, homePath }

前端
  → userStore 存储 homePath
  → Login.vue: router.push(homePath)  —— 替代当前 if/else
```

### 完整流程图

```mermaid
flowchart TD
    A[用户访问系统] --> B{已登录?}
    B -->|否| C[Login.vue]
    
    C --> D{URL参数}
    D -->|?module=blog| E1[显示博客主题注册页]
    D -->|?module=forum| E2[显示论坛主题注册页]
    D -->|无参数| E3[默认家族主题注册页]
    
    E1 --> F[填写信息 + module='blog']
    E2 --> F
    E3 --> F[默认 module='family']
    
    F --> G[POST /api/auth/register]
    G --> H[查找 modules.config.modules[module].defaultRole]
    H --> I[创建用户 + 分配角色]
    I --> J[返回 token + user + homePath]
    
    C --> K[输入账号密码]
    K --> L[POST /api/auth/login]
    L --> M[查询 user.role_id → roles.home_path]
    M --> N[返回 token + user + homePath]
    
    J --> O[userStore.setHomePath]
    N --> O
    O --> P[router.push homePath]
    
    P --> Q{homePath}
    Q -->|/admin/index| R[Layout.vue 后台管理]
    Q -->|/app/families| S[AppLayout.vue 家族广场]
    Q -->|/blog| T[博客系统 未来]
    Q -->|/forum| U[论坛系统 未来]
```

---

## 详细变更清单

### 5.1 数据库 — roles 表添加 home_path 字段

**文件**: [`server/db.js`](server/db.js) 第 22–29 行

```sql
CREATE TABLE IF NOT EXISTS roles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  home_path TEXT DEFAULT '',       -- ← 新增：该角色登录后默认跳转路径
  status INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

需要执行 `ALTER TABLE roles ADD COLUMN home_path TEXT DEFAULT '';` 做兼容迁移（SQLite 不支持 `ADD COLUMN IF NOT EXISTS`，但 `db.exec` 可捕获错误忽略）。

---

### 5.2 modules.config.json — 增加模块→默认角色映射

**文件**: [`modules.config.json`](modules.config.json)

```json
{
  "auth": {
    "defaultModule": "family"
  },
  "modules": {
    "family":    { "defaultRole": "user",    "label": "家族广场", "homePath": "/app/families" },
    "blog":      { "defaultRole": "blogger", "label": "博客",     "homePath": "/blog" },
    "forum":     { "defaultRole": "member",  "label": "论坛",     "homePath": "/forum" },
    "hotel":     { "defaultRole": "guest",   "label": "酒店",     "homePath": "/hotel" }
  },
  "admin":     { "enabled": true, "required": true,  "displayName": "后台管理" },
  "family":    { "enabled": true, "required": false, "displayName": "家族社交" },
  "warehouse": { "enabled": true, "required": false, "displayName": "仓储管理" },
  "chat":      { "enabled": true, "required": false, "displayName": "家族聊天" },
  "app":       { "enabled": true, "required": false, "displayName": "APP端" },
  "oa":        { "enabled": false,"required": false, "displayName": "OA办公" },
  "shop":      { "enabled": false,"required": false, "displayName": "网上商城" }
}
```

**说明**: `modules` 对象中的 key 就是注册时 URL 参数 `?module=xxx` 的值。每个模块声明 `defaultRole`（注册时分配的角色 code）和 `homePath`（前端可直接使用，保证与角色 home_path 一致）。

---

### 5.3 seed.js — 更新角色数据

**文件**: [`server/seed.js`](server/seed.js) 第 58–93 行

```js
// ============ 角色创建 ============
const insertRole = db.prepare(`
  INSERT OR IGNORE INTO roles (code, name, description, home_path) VALUES (?, ?, ?, ?)
`);

// 后台角色 — home_path 指向后台管理首页
insertRole.run('admin',  '超级管理员', '系统最高权限角色', '/admin/index');
insertRole.run('keeper', '库管',       '仓储管理角色',     '/admin/index');

// 前台注册角色 — home_path 指向各自模块首页
insertRole.run('user',    '普通用户', '注册用户默认角色，可浏览家族', '/app/families');
insertRole.run('blogger', '博客作者', '博客模块注册用户',           '/blog');
insertRole.run('member',  '论坛会员', '论坛模块注册用户',           '/forum');
insertRole.run('guest',   '酒店住客', '酒店模块注册用户',           '/hotel');
```

**注意**: `blogger`/`member`/`guest` 角色当前只在种子数据中创建，不分配任何权限（未来各自模块独立后在模块内权限自治）。

---

### 5.4 authController — 三个接口改造

**文件**: [`server/controllers/authController.js`](server/controllers/authController.js)

#### 5.4.1 login() — 返回 homePath

第 16–21 行 SQL 查询增加 `r.home_path`:

```js
const user = db.prepare(`
  SELECT u.*, r.code AS role_code, r.name AS role_name, r.home_path
  FROM users u
  LEFT JOIN roles r ON r.id = u.role_id
  WHERE u.username = ?
`).get(username);
```

第 47–55 行响应增加 `homePath`:

```js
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
```

#### 5.4.2 getMe() — 返回 homePath

第 66–72 行 SQL 查询增加 `r.home_path`:

```js
const user = db.prepare(`
  SELECT u.id, u.username, u.nickname, u.email, u.avatar, u.status,
         r.code AS role_code, r.name AS role_name, r.home_path
  FROM users u
  LEFT JOIN roles r ON r.id = u.role_id
  WHERE u.id = ?
`).get(req.user.id);
```

第 90–96 行响应增加 `homePath`:

```js
res.json({
  code: 0,
  data: {
    user,
    permissions,
    homePath: user.home_path || '/'
  }
});
```

#### 5.4.3 register() — 支持 module 参数

替换第 162–218 行。核心逻辑：

```js
function register(req, res) {
  const { username, password, nickname, module } = req.body;
  // ... 原有校验不变 ...

  // 1. 确定目标模块（默认从 modules.config.json 读取）
  const modulesConfig = JSON.parse(fs.readFileSync(
    path.join(__dirname, '../../modules.config.json'), 'utf-8'
  ));
  const targetModule = module || modulesConfig.auth?.defaultModule || 'family';
  
  const moduleCfg = modulesConfig.modules?.[targetModule];
  if (!moduleCfg) {
    return res.status(400).json({ code: 400, message: '无效的注册模块' });
  }

  // 2. 查找该模块的默认角色
  const userRole = db.prepare(
    "SELECT id, code, name, home_path FROM roles WHERE code = ?"
  ).get(moduleCfg.defaultRole);
  
  if (!userRole) {
    return res.status(500).json({ 
      code: 500, 
      message: `系统配置错误：缺少角色 '${moduleCfg.defaultRole}'` 
    });
  }

  // 3. 创建用户
  const hashedPwd = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (username, password, nickname, role_id, status)
    VALUES (?, ?, ?, ?, 1)
  `).run(username, hashedPwd, nickname || username, userRole.id);

  const userId = result.lastInsertRowid;

  // 4. 签发 token + 返回 homePath
  const tokenUser = { id: userId, username, role_code: userRole.code };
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
```

需要在文件顶部增加 `const fs = require('fs')` 和 `const path = require('path')`。

---

### 5.5 前端 userStore — 存储 homePath + 用 homePath 跳转

**文件**: [`client/src/stores/user.js`](client/src/stores/user.js)

```js
state: () => ({
  token: localStorage.getItem('token') || '',
  user: JSON.parse(localStorage.getItem('user') || 'null'),
  permissions: [],
  homePath: localStorage.getItem('homePath') || '/'    // ← 新增
}),

actions: {
  async login(credentials) {
    const res = await authApi.login(credentials)
    const { token, user, homePath } = res.data
    this.token = token
    this.user = user
    this.homePath = homePath || '/'      // ← 存储
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
    localStorage.setItem('homePath', this.homePath)

    // 获取权限
    try {
      const me = await authApi.getMe()
      this.permissions = me.data.permissions.map(p => p.code)
    } catch {
      this.permissions = []
    }
    return res
  },

  async fetchUserInfo() {
    if (!this.token) return
    try {
      const res = await authApi.getMe()
      this.user = res.data.user
      this.permissions = res.data.permissions.map(p => p.code)
      this.homePath = res.data.homePath || '/'   // ← 存储
      localStorage.setItem('user', JSON.stringify(this.user))
      localStorage.setItem('homePath', this.homePath)
    } catch {
      this.logout()
    }
  },

  logout() {
    this.token = ''
    this.user = null
    this.permissions = []
    this.homePath = '/'
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('homePath')
    router.push('/login')
  },
}
```

---

### 5.6 Login.vue — 用 homePath 替换硬编码跳转

**文件**: [`client/src/views/auth/Login.vue`](client/src/views/auth/Login.vue) 第 92–135 行

#### handleLogin() — 替换第 99–103 行

```js
async function handleLogin() {
  const valid = await loginFormRef.value.validate().catch(() => false)
  if (!valid) return
  loading.value = true
  try {
    await userStore.login(form)
    ElMessage.success('登录成功')
    router.push(userStore.homePath)    // ← 替换 if/else，直接用 homePath
  } catch { /* handled by interceptor */ }
  finally { loading.value = false }
}
```

#### handleRegister() — 替换第 109–135 行

```js
async function handleRegister() {
  const valid = await registerFormRef.value.validate().catch(() => false)
  if (!valid) return
  loading.value = true
  try {
    const res = await authApi.register({
      username: form.username,
      password: form.password,
      nickname: form.nickname || form.username,
      module: route.query.module || ''    // ← 从 URL 参数读取 module
    })
    const { token, user, homePath } = res.data
    userStore.token = token
    userStore.user = user
    userStore.homePath = homePath || '/'
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
    localStorage.setItem('homePath', userStore.homePath)
    // 获取权限
    try {
      const me = await authApi.getMe()
      userStore.permissions = me.data.permissions.map(p => p.code)
    } catch { userStore.permissions = [] }

    ElMessage.success(res.message || '注册成功！')
    router.push(userStore.homePath)   // ← 替换硬编码 '/families'
  } catch { /* handled by interceptor */ }
  finally { loading.value = false }
}
```

同时需要从 `vue-router` 引入 `useRoute`:

```js
import { useRouter, useRoute } from 'vue-router'
const route = useRoute()
```

---

### 5.7 Login.vue — 根据 module 参数切换 UI 主题（可选增强）

注册模式时，根据 `route.query.module` 动态改变：

- **标题/副标题**: `TM 博客系统 — 注册一个新账号`
- **背景色**: 不同模块不同渐变色
- **默认模块**: 不带 module 参数时默认 "家族广场"

```js
const moduleLabel = computed(() => {
  const map = {
    family: '家族广场',
    blog: '博客',
    forum: '论坛',
    hotel: '酒店'
  }
  return map[route.query.module] || '家族广场'
})
```

```html
<h1 class="title">TM {{ moduleLabel }}</h1>
<p class="subtitle" v-if="mode === 'login'">请登录您的账号</p>
<p class="subtitle" v-else>注册一个{{ moduleLabel }}账号</p>
```

---

## 角色与模块映射总结

| 角色 code | home_path | 来源 | 说明 |
|-----------|-----------|------|------|
| `admin` | `/admin/index` | 管理员创建 | 超级管理员，`hasPermission` 全部返回 true |
| `keeper` | `/admin/index` | 管理员创建 | 库管，AdminIndex 检查 warehouse:read 权限后进入 |
| `user` | `/app/families` | 家族广场注册 | 普通用户默认角色 |
| `blogger` | `/blog` | 博客注册 | 未来博客模块默认角色 |
| `member` | `/forum` | 论坛注册 | 未来论坛模块默认角色 |
| `guest` | `/hotel` | 酒店注册 | 未来酒店模块默认角色 |

### 两类用户的完整生命周期

```
管理员创建的用户（admin/keeper）:
  管理员在后台创建 → 手动指定角色 → 用户登录 → homePath='/admin/index'
  → AdminIndex.vue 权限检查 → 进入对应管理页面

自主注册的用户:
  访问 /login?mode=register&module=blog → 填写信息 → POST /api/auth/register
  → module='blog' → 分配 blogger 角色 → homePath='/blog' → 跳转博客首页
```

---

## 未来多角色支持的设计预留

当需要支持"一个用户拥有多个模块角色"时，需要引入 **user_roles 多对多中间表**：

```sql
CREATE TABLE IF NOT EXISTS user_roles (
  user_id INTEGER NOT NULL,
  role_id INTEGER NOT NULL,
  is_primary INTEGER DEFAULT 0,   -- 1=主角色(登录时默认跳转)
  PRIMARY KEY (user_id, role_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
);
```

此时 `users.role_id` 废弃，改为从 `user_roles` 中读取 `is_primary=1` 的记录确定登录跳转目标。前端可以做一个"模块切换器"让用户在不同角色之间切换。

**当前阶段不实现多角色**，但以下设计决策为未来做了预留：
- `home_path` 绑定在角色上（而非用户上），多角色时每个角色自带 home_path
- 注册接口的 `module` 参数仅确定初始角色，不阻止后续追加
- `modules.config.json` 中的 `defaultRole` 是单角色的，未来可扩展为 `defaultRoles: ["blogger"]`
