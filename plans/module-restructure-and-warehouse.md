# 模块化重构 & 仓储功能模块 — 规划方案

## 1. 现状问题

| 位置 | 问题 | 当前行数 |
|------|------|----------|
| [`client/src/api/index.js`](client/src/api/index.js) | 所有模块 API 混在一个文件 | 77 行 |
| [`client/src/router/index.js`](client/src/router/index.js) | 所有路由混在一个文件 | 161 行 |
| [`client/src/views/`](client/src/views/) | 部分有子目录（`family/`），部分散放 | 不一致 |

服务端 (`controllers/`、`routes/`、`middleware/`) 已经是模块化的，无需改动。

---

## 2. 重构后目标目录结构

### 2.1 客户端 API 层 (`client/src/api/`)

```
client/src/api/
├── request.js          # axios 实例 (不变)
├── auth.js             # 🔨 从 index.js 拆出
├── user.js             # 🔨 从 index.js 拆出
├── role.js             # 🔨 从 index.js 拆出
├── permission.js       # 🔨 从 index.js 拆出
├── family.js           # 🔨 从 index.js 拆出
├── warehouse.js        # ✨ 新增：仓储 API
└── index.js            # 桶文件，统一 re-export，保持外部引用兼容
```

**`index.js` 桶文件**：
```js
export { authApi } from './auth'
export { userApi } from './user'
export { roleApi } from './role'
export { permissionApi } from './permission'
export { familyApi } from './family'
export { warehouseApi } from './warehouse'
```

> ⚠️ 外部组件通过 `import { familyApi } from '../api'` 引用，重构后无需改动任何引用方。

### 2.2 客户端路由层 (`client/src/router/`)

```
client/src/router/
├── index.js            # 主路由入口，合并所有子模块路由
└── modules/
    ├── auth.js         # 🔨 登录、邀请接受
    ├── families.js     # 🔨 家族广场、家族详情（含所有子页面）
    ├── admin.js        # 🔨 用户/角色/权限管理
    └── warehouse.js    # ✨ 新增：仓储模块
```

**`index.js` 主路由**：只负责创建 router 实例、合并路由数组、全局守卫。

每个模块文件 export 一个 routes 数组，主文件 `[...authRoutes, ...familyRoutes, ...adminRoutes, ...warehouseRoutes, catchAll]`。

### 2.3 客户端视图层 (`client/src/views/`)

```
client/src/views/
├── auth/               # 🔨 认证相关
│   └── Login.vue       # 移动自 views/Login.vue
├── invite/             # 🔨 邀请
│   └── InviteAccept.vue # 移动自 views/InviteAccept.vue
├── profile/            # 🔨 个人中心
│   └── Profile.vue     # 移动自 views/Profile.vue
├── family/             # ✅ 已按模块组织
│   ├── FamilyHome.vue  # 移动自 views/FamilyHome.vue
│   ├── Families.vue    # 移动自 views/Families.vue
│   ├── FamilyCreate.vue        # 移动自 views/FamilyCreate.vue
│   ├── FamilyDetail.vue        # 移动自 views/FamilyDetail.vue
│   ├── FamilyApplications.vue  # 移动自 views/FamilyApplications.vue
│   ├── FamilyOverview.vue
│   ├── FamilyCulture.vue
│   ├── FamilyMembers.vue
│   ├── FamilyFinance.vue
│   ├── FamilyAnnouncements.vue
│   ├── FamilySettings.vue
│   ├── FamilyTree.vue
│   ├── FamilyTreePage.vue
│   ├── MemberProfile.vue
│   ├── MyFamilyProfile.vue
│   ├── AddMemberDialog.vue
│   ├── InviteDialog.vue
│   └── TreeNode.vue
├── admin/              # 🔨 管理后台
│   ├── Users.vue       # 移动自 views/Users.vue
│   ├── Roles.vue       # 移动自 views/Roles.vue
│   └── Permissions.vue # 移动自 views/Permissions.vue
└── warehouse/          # ✨ 新增：独立仓储模块
    ├── WarehouseList.vue       # 仓库列表
    ├── WarehouseDetail.vue     # 仓库详情 + 物品管理
    └── WarehouseForm.vue       # 新建/编辑仓库（弹窗）
```

> **路由 lazy import 路径需要同步更新**（如 `../views/Login.vue` → `../views/auth/Login.vue`）

### 2.4 服务端新增文件

```
server/
├── controllers/
│   └── warehouseController.js  # ✨ 新增
├── routes/
│   └── warehouse.js            # ✨ 新增
├── db.js                       # 🔧 追加 warehouse 建表
└── index.js                    # 🔧 注册 /api/warehouse 路由
```

---

## 3. 仓储功能模块设计（独立模块）

仓储为**独立功能模块**，不与家族绑定。任何登录用户都可以创建仓库，由创建者管理。

### 3.1 数据库表设计

```sql
-- 仓库表（独立实体，创建者即管理员）
CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,           -- 仓库编号
  description TEXT DEFAULT '',
  location TEXT DEFAULT '',            -- 仓库地址
  owner_id INTEGER NOT NULL,           -- 创建者/管理员
  status INTEGER DEFAULT 1,            -- 1=启用 0=禁用
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id) REFERENCES users(id)
);

-- 物品分类表
CREATE TABLE IF NOT EXISTS warehouse_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE
);

-- 物品表
CREATE TABLE IF NOT EXISTS warehouse_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  category_id INTEGER,
  name TEXT NOT NULL,
  code TEXT DEFAULT '',                -- 物品编号/条码
  description TEXT DEFAULT '',
  quantity REAL DEFAULT 1,             -- 数量
  unit TEXT DEFAULT '件',              -- 单位
  location TEXT DEFAULT '',            -- 存放位置（货架等）
  status TEXT DEFAULT 'normal',        -- normal / damaged / lent / lost
  value REAL DEFAULT 0,                -- 估值
  acquired_date TEXT DEFAULT '',       -- 获取日期
  keeper_name TEXT DEFAULT '',         -- 保管人姓名
  remarks TEXT DEFAULT '',
  created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES warehouse_categories(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

-- 出入库记录表
CREATE TABLE IF NOT EXISTS warehouse_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  type TEXT NOT NULL,                  -- in / out
  quantity REAL NOT NULL,
  before_quantity REAL DEFAULT 0,
  after_quantity REAL DEFAULT 0,
  description TEXT DEFAULT '',
  operator_id INTEGER NOT NULL,
  target_person TEXT DEFAULT '',       -- 领用人/归还人
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id)
);
```

### 3.2 权限设计

| 权限标识 | 说明 |
|----------|------|
| `warehouse:read` | 查看仓储列表与详情 |
| `warehouse:write` | 管理仓储（创建/编辑仓库、增删改物品、出入库） |

- **仓库创建者 (owner)**: 对自己的仓库有完全管理权（无需额外权限）
- **管理员角色 (admin)**: 系统角色带 `warehouse:write`，可管理所有仓库
- **普通用户**: 可查看所有仓库（`warehouse:read`），但只能操作自己创建的仓库

### 3.3 API 路由设计

独立路由，挂载在 `/api/warehouse`

```
# 仓库管理
GET    /api/warehouse                    # 仓库列表（分页+搜索）
GET    /api/warehouse/:id                # 仓库详情
POST   /api/warehouse                    # 创建仓库
PUT    /api/warehouse/:id                # 编辑仓库
DELETE /api/warehouse/:id                # 删除仓库

# 分类管理
GET    /api/warehouse/:id/categories     # 分类列表
POST   /api/warehouse/:id/categories     # 新建分类
PUT    /api/warehouse/:id/categories/:cid # 编辑分类
DELETE /api/warehouse/:id/categories/:cid # 删除分类

# 物品管理
GET    /api/warehouse/:id/items          # 物品列表（分页+筛选）
GET    /api/warehouse/:id/items/:itemId  # 物品详情
POST   /api/warehouse/:id/items          # 新增物品
PUT    /api/warehouse/:id/items/:itemId  # 编辑物品
DELETE /api/warehouse/:id/items/:itemId  # 删除物品

# 出入库记录
GET    /api/warehouse/:id/items/:itemId/records  # 出入库记录
POST   /api/warehouse/:id/items/:itemId/records  # 出入库操作
```

### 3.4 前端页面设计

#### 仓储入口
独立入口，放在公共布局顶部导航或作为独立菜单项：

```html
<!-- 在 PublicLayout.vue 导航中新增 -->
<el-menu-item index="/warehouse">
  📦 仓储管理
</el-menu-item>
```

#### 仓库列表页 (`WarehouseList.vue`)
- 展示所有仓库卡片/表格（名称、编号、地址、创建者、物品数）
- 搜索框、分页
- 新建仓库按钮（需 `warehouse:write` 或管理员）
- 点击进入仓库详情

#### 仓库详情页 (`WarehouseDetail.vue`)
- 仓库基本信息栏
- 左侧：分类树（全部/按分类）
- 右侧：物品表格（名称、编号、数量、单位、位置、状态、保管人、估值）
- 操作栏：新增物品、出入库、编辑物品、删除物品
- 状态筛选、搜索

#### 仓库表单 (`WarehouseForm.vue`)
- 弹窗形式，创建/编辑仓库复用
- 字段：仓库名称、编号、描述、地址

### 3.5 路由配置

```js
// router/modules/warehouse.js — 独立顶级路由
export default [
  {
    path: '/warehouse',
    component: () => import('../../components/PublicLayout.vue'),
    children: [
      {
        path: '',
        name: 'WarehouseList',
        component: () => import('../../views/warehouse/WarehouseList.vue'),
        meta: { title: '仓储管理' }
      },
      {
        path: ':id',
        name: 'WarehouseDetail',
        component: () => import('../../views/warehouse/WarehouseDetail.vue'),
        meta: { title: '仓库详情' }
      }
    ]
  }
]
```

仓储路由为独立顶级路径 `/warehouse`，不嵌套在家族路由下。

---

## 4. 实施步骤（TODO 顺序）

| 序号 | 步骤 | 说明 |
|------|------|------|
| 1 | **拆客户端 API** | `api/index.js` → `api/auth.js`、`user.js`、`role.js`、`permission.js`、`family.js`；增 `api/warehouse.js`；`index.js` 改桶文件 |
| 2 | **拆客户端路由** | `router/index.js` → `router/modules/auth.js`、`families.js`、`admin.js`、`warehouse.js` |
| 3 | **整理客户端视图目录** | `views/` 平铺文件 → 移入 `views/auth/`、`views/admin/`、`views/family/` 等；同步路由 lazy import 路径 |
| 4 | **服务端：数据库建表** | `db.js` 追加 `warehouses`、`warehouse_categories`、`warehouse_items`、`warehouse_records` 四张表 |
| 5 | **服务端：控制器** | 新建 `warehouseController.js`，实现仓库 CRUD + 分类 CRUD + 物品 CRUD + 出入库 |
| 6 | **服务端：路由** | 新建 `routes/warehouse.js`，挂载到 `/api/warehouse` |
| 7 | **服务端：注册路由 & 种子数据** | `index.js` 注册 `/api/warehouse` 路由；`seed.js` 追加仓储权限种子 |
| 8 | **前端：API 层** | 新建 `api/warehouse.js`，实现所有仓库 API 调用 |
| 9 | **前端：仓库列表页** | `views/warehouse/WarehouseList.vue` — 仓库卡片列表 + 搜索 + 新建 |
| 10 | **前端：仓库详情页** | `views/warehouse/WarehouseDetail.vue` — 分类树 + 物品表格 + 出入库 |
| 11 | **前端：仓库表单** | `views/warehouse/WarehouseForm.vue` — 创建/编辑仓库弹窗 |
| 12 | **集成：导航入口** | `PublicLayout.vue` 顶部导航加入仓储入口；路由模块加入独立仓储路由 |
| 13 | **验证** | 全链路测试：仓库 CRUD + 物品 CRUD + 出入库 + 权限控制 |

---

## 5. 架构流程图

```mermaid
graph TD
    A[PublicLayout.vue] --> B[顶部导航]
    B --> C[📦 仓储管理]
    C --> D[WarehouseList.vue - 仓库列表]
    D --> E[新建仓库]
    D --> F[点击进入仓库]
    F --> G[WarehouseDetail.vue - 仓库详情]
    G --> H[分类管理]
    G --> I[物品表格]
    I --> J[新增物品]
    I --> K[出入库操作]
    I --> L[编辑删除]
    
    D --> M[warehouseApi]
    M --> N[/api/warehouse/*]
    N --> O[warehouseController.js]
    O --> P[warehouses]
    O --> Q[warehouse_categories]
    O --> R[warehouse_items]
    O --> S[warehouse_records]
    
    T[auth中间件] --> N
    U[warehouse:read/write 权限] --> N
```

---

## 6. 影响评估

| 维度 | 影响 |
|------|------|
| **现有数据库** | 仅追加新表，不影响现有数据 |
| **现有页面** | `PublicLayout.vue` 导航栏加仓储入口；`seed.js` 加两条权限 |
| **API 兼容** | `api/index.js` 桶文件保持所有导出不变，引用方零改动 |
| **路由懒加载** | 路径变更（`../views/Login.vue` → `../views/auth/Login.vue`），需同步 |
| **git 历史** | 文件移动 + 新建，建议先 `git mv` 移动再编辑 |

---

## 7. 总结

仓储模块改为**独立模块**，不与家族绑定：
- **仓库是独立实体**：任何登录用户可创建仓库，创建者即为管理员
- **物品属于仓库**：每个仓库管理自己的物品分类和物品
- **权限控制**：`warehouse:read` 所有人可查看，`warehouse:write` 可管理所有仓库；仓库创建者对自有仓库有完整权限
- **入口独立**：在公共布局顶部导航新增「仓储管理」入口
