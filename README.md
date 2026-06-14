# TM 家族管理系统

> 面向华人家族/宗族的数字化管理系统，支持族谱树、成员管理、财务公告、权限角色等完整功能。

## 技术栈

| 层级 | 技术 |
|------|------|
| 前端框架 | Vue 3 (Composition API) + Vite |
| UI 组件库 | Element Plus |
| 状态管理 | Pinia |
| 路由 | Vue Router 4 |
| HTTP 客户端 | Axios |
| 后端框架 | Express.js |
| 数据库 | SQLite (better-sqlite3) |
| 认证 | JWT (jsonwebtoken + bcryptjs) |

## 项目结构

```
TM/
├── package.json              # 根 monorepo 脚本
├── server/                   # 后端服务 (Express + SQLite)
│   ├── index.js              # 服务入口
│   ├── db.js                 # 数据库初始化 & 表结构
│   ├── seed.js               # 种子数据（默认管理员账号）
│   ├── controllers/          # 控制器
│   │   ├── authController.js       # 登录/注册/密码/个人资料
│   │   ├── userController.js       # 用户 CRUD（管理后台）
│   │   ├── roleController.js       # 角色管理
│   │   ├── permissionController.js # 权限管理
│   │   └── familyController.js     # 家族核心业务（族谱/成员/财务/公告）
│   ├── middleware/           # 中间件
│   │   ├── auth.js           # JWT 认证
│   │   ├── permission.js     # 权限校验
│   │   └── familyRole.js     # 家族角色校验
│   └── routes/               # 路由定义
│       ├── auth.js
│       ├── users.js
│       ├── roles.js
│       ├── permissions.js
│       └── families.js
└── client/                   # 前端 (Vue 3 + Vite)
    └── src/
        ├── api/              # API 封装 (axios)
        ├── components/       # 布局组件 (PublicLayout / Layout)
        ├── router/           # 路由配置
        ├── stores/           # Pinia 状态 (user)
        └── views/            # 页面
            ├── Login.vue           # 登录/注册
            ├── Profile.vue         # 个人中心（昵称/邮箱/密码）
            ├── Families.vue        # 家族广场
            ├── FamilyCreate.vue    # 创建家族
            ├── FamilyHome.vue      # 家族主页（子路由容器）
            ├── FamilyDetail.vue    # 家族详情（旧版）
            ├── InviteAccept.vue    # 邀请链接接受页
            ├── Users.vue           # 用户管理（后台）
            ├── Roles.vue           # 角色管理（后台）
            ├── Permissions.vue     # 权限管理（后台）
            └── family/             # 家族子页面
                ├── FamilyOverview.vue      # 家族概览
                ├── FamilyCulture.vue       # 家族文化
                ├── FamilyTreePage.vue      # 族谱树页面
                ├── FamilyTree.vue          # 族谱树组件
                ├── TreeNode.vue            # 族谱树节点（递归）
                ├── FamilyMembers.vue       # 族人管理
                ├── MyFamilyProfile.vue     # 我的档案 Tab
                ├── MemberProfile.vue       # 成员档案弹窗
                ├── AddMemberDialog.vue     # 添丁对话框
                ├── InviteDialog.vue        # 邀请对话框
                ├── FamilyFinance.vue       # 财务管理
                ├── FamilyAnnouncements.vue # 公告管理
                └── FamilySettings.vue      # 家族设置
```

## 快速开始

### 环境要求

- Node.js >= 18
- npm >= 9

### 安装

```bash
# 安装所有依赖
npm run install:all
```

### 初始化数据库

```bash
npm run seed
```

执行后自动创建数据库并初始化：
- **超级管理员**: `admin` / `admin123`
- **普通角色**: `user` — 注册用户的默认角色

### 启动开发环境

```bash
# 同时启动前端 (5173) 和后端 (3001)
npm run dev
```

或分别启动：

```bash
npm run dev:server   # 后端 http://localhost:3001
npm run dev:client   # 前端 http://localhost:5173
```

### 生产构建

```bash
npm run build        # 构建前端到 client/dist
npm start            # 启动生产服务 http://localhost:3001
```

## 功能模块

### 1. 用户系统

| 功能 | 说明 |
|------|------|
| 注册 | `POST /api/auth/register` — 注册即登录 |
| 登录 | `POST /api/auth/login` — JWT 认证，8 小时有效 |
| 个人中心 | `/profile` — 编辑昵称、邮箱，修改密码 |
| 权限控制 | 基于角色 + 权限码的 RBAC 体系 |

### 2. 家族管理

| 功能 | 说明 |
|------|------|
| 创建家族 | `/families/create` — 创建者自动成为族长 |
| 家族广场 | `/families` — 浏览所有家族 |
| 家族主页 | `/families/:id` — 含 7 个子 Tab |
| 加入申请 | 含个人档案信息提交（姓名/祖父/父亲/字辈等） |
| 审批 | 族长/长老审批加入申请 |
| 邀请链接 | 生成邀请码，支持过期时间和使用次数限制 |

### 3. 族谱树 🌳

| 功能 | 说明 |
|------|------|
| 可视化树 | 递归渲染族谱树，支持展开/折叠 |
| 添丁 | 支持"纯族谱记录"和"关联已有账号"两种模式 |
| 字辈推算 | 选父节点后自动推算辈分（如"四世"）和字辈字 |
| 循环防护 | 后端 `wouldCreateCycle()` + 前端 `ancestorIds` 双重检测 |
| 编辑档案 | 族长/管理员/本人都可编辑成员档案 |
| 我的档案 | 家族导航「👤 我的档案」Tab，快速编辑自己的族谱信息 |
| 世系状态 | 支持：本支、外嫁、招赘、过继 |

### 4. 财务管理 💰

- 收支记录（收入/支出分类）
- 操作前后余额追溯
- 按分类筛选

### 5. 公告管理 📢

- 发布/编辑/删除公告
- 置顶功能
- 操作日志记录

### 6. 权限管理（后台）

| 权限组 | 权限码 |
|--------|--------|
| 用户管理 | `user:read`、`user:write` |
| 角色管理 | `role:read`、`role:write` |
| 权限管理 | `permission:read`、`permission:write` |
| 家族管理 | `family:read`、`family:write`、`family:member:read`、`family:member:write`、`family:finance:read`、`family:finance:write`、`family:announcement:read`、`family:announcement:write`、`family:create:apply`、`family:create:approve` |

### 7. 家族角色

| 角色 | 说明 |
|------|------|
| 族长 (owner) | 最高权限，可管理成员、任命长老、转让族长 |
| 长老 (elder) | 协助管理，审批申请 |
| 成员 (member) | 可编辑自己的族谱档案 |

## API 概览

| 路由 | 方法 | 说明 |
|------|------|------|
| `/api/auth/register` | POST | 注册 |
| `/api/auth/login` | POST | 登录 |
| `/api/auth/me` | GET | 获取当前用户信息 |
| `/api/auth/password` | PUT | 修改密码 |
| `/api/auth/profile` | PUT | 更新个人资料（昵称/邮箱） |
| `/api/families` | GET/POST | 家族列表 / 创建 |
| `/api/families/:id` | GET/PUT/DELETE | 家族详情/编辑/解散 |
| `/api/families/:id/public` | GET | 公开家族信息 |
| `/api/families/:id/members` | GET | 成员列表 |
| `/api/families/:id/members/:userId/profile` | PUT | 更新成员档案（族长/本人） |
| `/api/families/:id/add-member` | POST | 添丁 |
| `/api/families/:id/applications` | GET/POST | 加入申请列表 / 提交申请 |
| `/api/families/:id/applications/:appId` | PUT | 审批申请 |
| `/api/families/:id/invites` | POST | 创建邀请 |
| `/api/families/invite/:code` | GET | 获取邀请信息 |
| `/api/families/invite/:code/accept` | POST | 接受邀请 |
| `/api/families/:id/finance` | GET/POST | 财务记录 |
| `/api/families/:id/announcements` | GET/POST | 公告 |
| `/api/families/:id/logs` | GET | 操作日志 |
| `/api/families/members/:memberId/profile` | PUT | 更新非账号成员档案 |
| `/api/users` | GET/POST | 用户管理（需 `user:read`） |
| `/api/roles` | GET/POST | 角色管理 |
| `/api/permissions` | GET | 权限列表 |

API 统一响应格式：
```json
{ "code": 0, "message": "操作成功", "data": {} }
```

## 数据库表

| 表名 | 说明 |
|------|------|
| `users` | 用户账号 |
| `roles` | 角色 |
| `permissions` | 权限定义 |
| `role_permissions` | 角色-权限关联 |
| `families` | 家族（含宗族文化字段） |
| `family_members` | 家族成员（含族谱字段） |
| `family_applications` | 加入/创建申请 |
| `family_invites` | 邀请码 |
| `family_finance` | 财务记录 |
| `family_announcements` | 公告 |
| `family_logs` | 操作日志 |
| `login_logs` | 登录日志 |
