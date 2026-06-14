# 可插拔模块化架构 — 实施规划

## 1. 背景与目标

### 1.1 愿景

将 TM 系统从"家族族谱管理工具"升级为**多模块可插拔平台**，支持按需启用/禁用功能模块，按场景打包部署。

| 模块 | 定位 | 状态 |
|------|------|------|
| 认证与用户管理 (`auth`) | 平台内核，必选 | ✅ 已实现 |
| 角色权限管理 (`admin`) | 平台内核，必选 | ✅ 已实现 |
| 家族社交 (`family`) | 核心业务，社交属性 | ✅ 已实现 |
| 仓储管理 (`warehouse`) | 业务模块，商业属性 | ✅ 已实现 |
| OA 办公 (`oa`) | 业务模块，商业属性 | 📋 规划中 |
| 网上商城 (`shop`) | 业务模块，商业属性 | 📋 规划中 |

### 1.2 核心需求

1. **模块开关**: 配置文件一行控制模块启用/禁用
2. **条件打包**: 前端只打包已启用模块的代码
3. **条件部署**: Docker 镜像按版本包含不同模块
4. **数据库按需建表**: 未启用模块不建表
5. **权限按需注册**: 未启用模块的权限不出现在管理后台
6. **导航菜单动态化**: 菜单由模块自声明，不再硬编码
7. **未来移动端兼容**: 后端保持纯 RESTful API，不依赖 Web 前端

---

## 2. 现状评估

### 2.1 已有优势

上次重构 (`module-restructure-and-warehouse`) 已经完成了模块化拆分的基础工作：

| 层面 | 现状 | 评价 |
|------|------|------|
| 前端 API 层 | `api/auth.js` `api/warehouse.js` 等 6 个独立文件 + `index.js` barrel | ✅ 完美 |
| 前端路由 | `router/modules/auth\|admin\|families\|warehouse.js` | ✅ 完美 |
| 前端视图 | `views/auth/` `views/warehouse/` `views/family/` | ✅ 完美 |
| 服务端控制器 | `controllers/warehouseController.js` 等独立文件 | ✅ 完美 |
| 服务端路由 | `routes/warehouse.js` 等独立文件 | ✅ 完美 |
| 权限数据 | 种子数据按模块分组 (`warehouse:read/write`) | ✅ 完美 |

### 2.2 需要改造的地方

| 位置 | 问题 | 影响 |
|------|------|------|
| [`server/index.js`](server/index.js) | 每个模块手动 `app.use()` / 手动建表 | 新增模块需改代码 |
| [`server/db.js`](server/db.js) | 所有表定义在一个文件 | 模块建表耦合 |
| [`server/seed.js`](server/seed.js) | 所有权限硬编码 | 未启用模块的权限也会写入 |
| [`client/src/router/index.js`](client/src/router/index.js) | 无条件 import 所有模块路由 | 无效模块的路由也被注册 |
| [`client/src/components/PublicLayout.vue`](client/src/components/PublicLayout.vue) | 导航菜单硬编码仓储入口 | 未启用模块的菜单也会显示 |
| [`client/src/api/index.js`](client/src/api/index.js) | barrel 无条件导出所有模块 | 构建时全部打包 |

---

## 3. 目标架构

### 3.1 最终目录结构

```
TM/
├── modules.config.json              # ★ 顶层统一模块开关
├── server/
│   ├── core/                        # ★ 平台内核（不动）
│   │   ├── db.js                    # 数据库连接 + 迁移调度器
│   │   ├── middleware/              # auth / permission / familyRole
│   │   └── index.js                # Express 实例创建
│   ├── modules/                     # ★ 业务模块目录
│   │   ├── auth/
│   │   │   ├── manifest.js          # 模块元信息
│   │   │   ├── controller.js        # (从 controllers/authController.js)
│   │   │   ├── routes.js            # (从 routes/auth.js)
│   │   │   └── migrations.js        # 数据库建表语句
│   │   ├── admin/
│   │   │   ├── manifest.js
│   │   │   ├── controller.js        # userController + roleController + permissionController
│   │   │   ├── routes.js
│   │   │   └── migrations.js
│   │   ├── family/
│   │   │   ├── manifest.js
│   │   │   ├── controller.js        # (从 controllers/familyController.js)
│   │   │   ├── routes.js            # (从 routes/families.js)
│   │   │   └── migrations.js
│   │   └── warehouse/
│   │       ├── manifest.js
│   │       ├── controller.js        # (从 controllers/warehouseController.js)
│   │       ├── routes.js            # (从 routes/warehouse.js)
│   │       └── migrations.js
│   ├── seed.js                      # ★ 改造：只写入启用模块的权限
│   └── index.js                     # ★ 改造：扫描 modules/ 自动挂载
├── client/
│   ├── src/
│   │   ├── core/                    # ★ 平台内核（不动）
│   │   │   ├── api/
│   │   │   │   └── request.js       # axios 实例
│   │   │   ├── components/
│   │   │   │   └── Layout.vue       # 管理后台 Layout
│   │   │   ├── stores/
│   │   │   │   └── user.js
│   │   │   └── router/
│   │   │       └── index.js         # ★ 改造：动态注册启用模块路由
│   │   ├── modules/                 # ★ 前端模块目录
│   │   │   ├── auth/
│   │   │   │   ├── index.js         # 统一导出: routes + navItem
│   │   │   │   ├── api.js           # (从 core/api/auth.js)
│   │   │   │   └── views/           # (从 core/views/auth/)
│   │   │   ├── admin/
│   │   │   │   ├── index.js
│   │   │   │   ├── api/             # user.js / role.js / permission.js
│   │   │   │   └── views/           # Users.vue / Roles.vue / Permissions.vue
│   │   │   ├── family/
│   │   │   │   ├── index.js
│   │   │   │   ├── api.js           # (从 core/api/family.js)
│   │   │   │   └── views/           # 全部 family 页面
│   │   │   └── warehouse/
│   │   │       ├── index.js
│   │   │       ├── api.js           # (从 core/api/warehouse.js)
│   │   │       └── views/           # WarehouseList / WarehouseDetail / WarehouseForm
│   │   ├── components/
│   │   │   └── PublicLayout.vue     # ★ 改造：导航菜单由模块动态提供
│   │   ├── App.vue
│   │   └── main.js
│   └── vite.config.js               # ★ 改造：条件编译
└── docker/
    ├── Dockerfile.family             # 家族版
    ├── Dockerfile.business           # 商业版（家族+仓储）
    └── Dockerfile.enterprise         # 企业版（全模块）
```

### 3.2 "内核"与"模块"的划分原则

| 内核 (`core/`) | 模块 (`modules/`) |
|----------------|-------------------|
| 用户认证、JWT | 家族管理 |
| 权限框架 | 仓储管理 |
| 路由注册框架 | OA |
| 数据库连接 | 商城 |
| 通用组件 (Layout) | 各模块专属页面 |
| **永远存在** | **可选** |

---

## 4. 核心设计

### 4.1 模块 Manifest

每个模块一个 `manifest.js`，系统通过它了解模块的一切：

```js
// server/modules/warehouse/manifest.js 示例
module.exports = {
  name: 'warehouse',
  displayName: '仓储管理',
  description: '仓库物品管理与出入库追踪',
  version: '1.0.0',

  // 权限声明（仅该模块需要的权限）
  permissions: [
    { code: 'warehouse:read', name: '查看仓储', group_name: '仓储管理' },
    { code: 'warehouse:write', name: '管理仓储', group_name: '仓储管理' }
  ],

  // 数据库迁移
  migrations: require('./migrations'),

  // 路由注册
  register: (app) => {
    app.use('/api/warehouse', require('./routes'))
  },

  // 前端信息（供构建时注入）
  frontend: {
    navItem: {
      path: '/warehouse',
      icon: '📦',
      label: '仓储管理',
      permission: 'warehouse:read'
    },
    routesModule: 'client/src/modules/warehouse'
  }
}
```

### 4.2 配置文件 `modules.config.json`

```json
{
  "auth":     { "enabled": true, "required": true,  "displayName": "认证管理" },
  "admin":    { "enabled": true, "required": true,  "displayName": "后台管理" },
  "family":   { "enabled": true, "required": false, "displayName": "家族社交" },
  "warehouse":{ "enabled": true, "required": false, "displayName": "仓储管理" },
  "oa":       { "enabled": false,"required": false, "displayName": "OA办公" },
  "shop":     { "enabled": false,"required": false, "displayName": "网上商城" }
}
```

- `enabled: false` → 模块不加载、不建表、不显示
- `required: true` → 不可被禁用
- 部署时由环境变量 `TM_MODULES` 覆盖（格式: `auth,admin,family`）

### 4.3 服务端模块扫描器

```js
// server/modules/index.js
const fs = require('fs')
const path = require('path')
const config = require('../../modules.config.json')

function getEnabledModules() {
  // 环境变量优先
  const env = process.env.TM_MODULES
  if (env) return env.split(',').map(s => s.trim())

  return Object.entries(config)
    .filter(([, cfg]) => cfg.enabled)
    .map(([name]) => name)
}

function registerAll(app) {
  const modulesDir = path.join(__dirname)
  for (const name of getEnabledModules()) {
    const manifestPath = path.join(modulesDir, name, 'manifest.js')
    if (fs.existsSync(manifestPath)) {
      const manifest = require(manifestPath)
      manifest.register(app)
      console.log(`[模块] ✅ ${manifest.displayName} 已加载`)
    }
  }
}

function runMigrations(db) {
  for (const name of getEnabledModules()) {
    const manifestPath = path.join(__dirname, name, 'manifest.js')
    if (fs.existsSync(manifestPath)) {
      const manifest = require(manifestPath)
      if (manifest.migrations) {
        manifest.migrations(db)
        console.log(`[DB] ✅ ${manifest.displayName} 表已就绪`)
      }
    }
  }
}

function getAllPermissions() {
  const perms = []
  for (const name of getEnabledModules()) {
    const manifestPath = path.join(__dirname, name, 'manifest.js')
    if (fs.existsSync(manifestPath)) {
      const manifest = require(manifestPath)
      if (manifest.permissions) perms.push(...manifest.permissions)
    }
  }
  return perms
}

module.exports = { registerAll, runMigrations, getAllPermissions, getEnabledModules }
```

### 4.4 服务端入口改造

```js
// server/index.js 改造前后对比

// ❌ 改造前:
// app.use('/api/auth', require('./routes/auth'))
// app.use('/api/users', require('./routes/users'))
// app.use('/api/roles', require('./routes/roles'))
// app.use('/api/permissions', require('./routes/permissions'))
// app.use('/api/families', require('./routes/families'))
// app.use('/api/warehouse', require('./routes/warehouse'))    // 每次都加载

// ✅ 改造后:
const moduleRegistry = require('./modules')
moduleRegistry.registerAll(app)      // 自动扫描 modules/ 目录
moduleRegistry.runMigrations(db)     // 自动建表
```

### 4.5 种子数据改造

```js
// server/seed.js 改造前后对比

// ❌ 改造前: 硬编码所有权限
// const permissions = [
//   { code: 'user:read', ... },
//   { code: 'warehouse:read', ... },  // 仓储备注关闭了也会写入
//   ...
// ]

// ✅ 改造后: 只写入启用模块的权限
const moduleRegistry = require('./modules')
const permissions = moduleRegistry.getAllPermissions()
```

### 4.6 前端路由动态注册

```js
// client/src/router/index.js 改造思路

// Vite 编译时注入启用模块列表
// vite.config.js: define: { __TM_MODULES__: JSON.stringify(enabledModules) }

const enabledModules = __TM_MODULES__  // 编译时常量

// 各模块统一通过 index.js 导出: export default { routes, navItem }
const moduleRoutes = []

if (enabledModules.includes('auth')) {
  moduleRoutes.push(...(await import('../modules/auth')).default.routes)
}
if (enabledModules.includes('admin')) {
  moduleRoutes.push(...(await import('../modules/admin')).default.routes)
}
if (enabledModules.includes('family')) {
  moduleRoutes.push(...(await import('../modules/family')).default.routes)
}
if (enabledModules.includes('warehouse')) {
  moduleRoutes.push(...(await import('../modules/warehouse')).default.routes)
}

const routes = [
  ...moduleRoutes,
  { path: '/:pathMatch(.*)*', redirect: '/' }
]
```

### 4.7 导航菜单动态化

```js
// client/src/components/PublicLayout.vue 改造思路

import { navItems } from '../modules/registry'

// ❌ 改造前:
// <el-menu-item index="/warehouse">
//   <el-icon><Box /></el-icon> 仓储管理
// </el-menu-item>

// ✅ 改造后:
// <el-menu-item
//   v-for="item in navItems"
//   :key="item.path"
//   :index="item.path"
// >
//   {{ item.icon }} {{ item.label }}
// </el-menu-item>
```

### 4.8 前端模块注册表

```js
// client/src/modules/registry.js
import auth from './auth'
import admin from './admin'
import family from './family'
import warehouse from './warehouse'

const allModules = { auth, admin, family, warehouse }

const enabled = typeof __TM_MODULES__ !== 'undefined'
  ? __TM_MODULES__
  : Object.keys(allModules)

export const navItems = enabled
  .filter(name => allModules[name]?.navItem)
  .map(name => allModules[name].navItem)

export function registerRoutes(addRoute) {
  enabled.forEach(name => {
    if (allModules[name]?.routes) {
      allModules[name].routes.forEach(route => addRoute(route))
    }
  })
}
```

### 4.9 单个前端模块导出格式

```js
// client/src/modules/warehouse/index.js 示例

export default {
  navItem: {
    path: '/warehouse',
    icon: '📦',
    label: '仓储管理'
  },
  routes: [
    {
      path: '/warehouse',
      component: () => import('../../components/PublicLayout.vue'),
      meta: { title: '仓储管理' },
      children: [
        { path: '', name: 'WarehouseList', component: () => import('./views/WarehouseList.vue'), meta: { title: '仓储管理' } },
        { path: ':id', name: 'WarehouseDetail', component: () => import('./views/WarehouseDetail.vue'), meta: { title: '仓库详情' } }
      ]
    }
  ]
}
```

---

## 5. 打包部署方案

### 5.1 版本矩阵

| 版本 | 模块 | Docker 构建参数 | 目标用户 |
|------|------|-----------------|----------|
| **家族版** | auth + admin + family | `TM_MODULES=auth,admin,family` | 普通家族 |
| **商业版** | 家族版 + warehouse + shop | `TM_MODULES=auth,admin,family,warehouse,shop` | 宗亲会 |
| **企业版** | 全部模块 | `TM_MODULES=auth,admin,family,warehouse,oa,shop` | 大型宗亲组织 |

### 5.2 Dockerfile 示例

```dockerfile
# docker/Dockerfile.family
ARG TM_MODULES=auth,admin,family

# 前端构建
FROM node:20-alpine AS client-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
COPY modules.config.json ../
RUN TM_MODULES=$TM_MODULES npx vite build

# 服务端
FROM node:20-alpine
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --production
COPY server/ ./
COPY --from=client-build /app/client/dist ./public
ENV TM_MODULES=$TM_MODULES
EXPOSE 3001
CMD ["node", "index.js"]
```

---

## 6. 实施路线图

### 阶段一：配置开关（最小改动，不改目录结构）

**目标**: 仅通过 `modules.config.json` 控制模块可见性，不改动植物理文件位置。

| 步骤 | 内容 | 影响文件数 |
|------|------|-----------|
| 1.1 | 创建 `modules.config.json` | 1 新文件 |
| 1.2 | 改造 `client/src/router/index.js` — 根据配置动态注册路由 | 1 |
| 1.3 | 改造 `client/vite.config.js` — 注入 `__TM_MODULES__` define | 1 |
| 1.4 | 改造 `PublicLayout.vue` — 导航菜单动态渲染 | 1 |
| 1.5 | 创建 `client/src/modules/registry.js` | 1 新文件 |
| 1.6 | 改造 `server/index.js` — 条件加载路由 | 1 |
| 1.7 | 改造 `server/seed.js` — 条件写入权限 | 1 |
| 1.8 | 验证: `warehouse.enabled = false` 后仓储完全不可见 | — |

### 阶段二：目录迁移（物理隔离）

**目标**: 将模块文件从 `controllers/` / `routes/` / `views/` 迁移到 `modules/` 目录。

| 步骤 | 内容 |
|------|------|
| 2.1 | 创建 `server/modules/auth|admin|family|warehouse/` |
| 2.2 | 迁移控制器、路由到对应模块目录 |
| 2.3 | 每个模块创建 `manifest.js` |
| 2.4 | 迁移建表语句到各模块 `migrations.js` |
| 2.5 | 实现 `server/modules/index.js` 扫描器 |
| 2.6 | 前端模块创建统一 `index.js` 导出 |
| 2.7 | 清理旧目录空壳文件 |

### 阶段三：Docker 打包部署

| 步骤 | 内容 |
|------|------|
| 3.1 | 编写多版本 Dockerfile |
| 3.2 | `docker-compose.yml` 示例 |
| 3.3 | 各版本镜像构建验证 |
| 3.4 | 部署文档 |

---

## 7. 首次切换验证清单

```
1. 设置 warehouse.enabled = false
2. node server/index.js → 控制台无 "[模块] 仓储管理 已加载"
3. node server/seed.js → 权限表无 warehouse:read/write
4. cd client && npm run dev → 导航无 📦 仓储管理
5. 手动访问 /warehouse → 404
6. 恢复 warehouse.enabled = true → 一切恢复
```

---

## 8. 风险与注意事项

| 风险 | 缓解措施 |
|------|----------|
| 模块间交叉引用 | 通过 `core/` 共享层解耦；模块之间不直接 import |
| 数据库迁移顺序 | `manifest.js` 可声明 `dependsOn: ['auth']`，按拓扑排序执行 |
| 前端 chunk 分裂 | Vite Tree Shaking + `manualChunks` 按模块分组 |
| 已有代码兼容 | 阶段一只加开关不动结构；阶段二保留路径别名过渡 |

---

## 9. 移动端前瞻

当前所有 API 已是纯 RESTful + JWT 认证，移动端只需：

- 选择框架（推荐 UniApp 一套代码多端）
- 调用相同的 `/api/*` 端点
- 无需改动任何服务端代码

---

## 10. 长远远景

```
         ┌─────────────────────────────────────────┐
         │           TM 平台内核                      │
         │  Auth │ RBAC │ 通知 │ 文件 │ 支付         │
         └──────────────┬──────────────────────────┘
                        │
     ┌──────────────────┼──────────────────┐
     ▼                  ▼                  ▼
┌─────────┐      ┌──────────┐       ┌──────────┐
│ 家族社交 │      │ 仓储管理  │       │ OA 办公  │
│ 族谱    │      │ 库存     │       │ 审批流   │
│ 公告    │      │ 出入库   │       │ 日程     │
│ 财务    │      │ 盘点     │       │ 文档     │
│ 文化    │      │          │       │ 考勤     │
└────┬─────┘      └────┬─────┘       └────┬─────┘
     │                 │                  │
     └─────────────────┼──────────────────┘
                       │
              ┌────────┴────────┐
              ▼                 ▼
        ┌──────────┐    ┌──────────────┐
        │ 网上商城  │    │ 更多模块...   │
        │ 商品管理  │    │ 活动管理      │
        │ 订单管理  │    │ 公益基金      │
        │ 支付集成  │    │ 宗祠祭祀      │
        └──────────┘    └──────────────┘
```

最终形态：**宗亲文化数字化一站式平台**，家族是入口，商业是延伸，按需组合、灵活部署。
