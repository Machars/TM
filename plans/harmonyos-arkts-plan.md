# HarmonyOS NEXT 纯原生 ArkTS 方案设计文档

> **目标**: 为「TM家族」创建纯血鸿蒙 (HarmonyOS NEXT) 原生应用，使用 ArkTS + ArkUI 从零重写  
> **范围**: 家族模块 + 登录注册（不含仓库/后台管理/聊天模块）  
> **独立性**: 在 `harmony/` 目录下新建，完全不修改现有 `client/` 和 `server/` 代码  
> **后端**: 复用现有 Express API (`server/`)，鸿蒙端仅重写前端  
> **API版本**: HarmonyOS NEXT API 12+

---

## 一、系统架构总览

```mermaid
graph TD
    subgraph "鸿蒙端 (harmony/)"
        A["EntryAbility<br/>应用入口"] --> B["AppStorage<br/>全局状态"]
        B --> C["NavPathStack<br/>页面路由栈"]
        
        subgraph "Pages 页面层"
            P1["LoginPage<br/>登录/注册"]
            P2["FamilyListPage<br/>家族广场"]
            P3["FamilyHomePage<br/>家族主页 Tabs"]
            P4["FamilyCreatePage<br/>创建家族"]
            P5["FamilySettingsPage<br/>家族设置"]
            P6["FamilyTreePage<br/>族谱树"]
            P7["FamilyFinancePage<br/>财务管理"]
            P8["FamilyAnnouncementsPage<br/>公告管理"]
            P9["MemberProfilePage<br/>成员档案"]
            P10["InviteAcceptPage<br/>邀请接受"]
        end
        
        subgraph "Components 组件层"
            C1["FamilyOverviewTab<br/>家族概览"]
            C2["FamilyMembersTab<br/>成员列表"]
            C3["FamilyCultureTab<br/>家族文化"]
            C4["TreeNode<br/>族谱节点"]
            C5["AddMemberDialog<br/>添丁弹窗"]
            C6["InviteDialog<br/>邀请弹窗"]
        end
        
        subgraph "Data 数据层"
            D1["HttpClient<br/>HTTP 请求封装"]
            D2["AuthApi / FamilyApi<br/>API 模块"]
            D3["AuthStore<br/>认证状态管理"]
            D4["Preferences<br/>本地持久化"]
        end
    end
    
    subgraph "现有后端 (server/)"
        E1["Express Server<br/>:3001"]
        E2["authController<br/>familyController"]
        E3["SQLite<br/>tm.db"]
    end
    
    A --> D3
    P1 --> D2
    P2 --> D2
    D1 --> E1
    E1 --> E2
    E2 --> E3
```

---

## 二、项目目录结构

```
harmony/
├── AppScope/
│   └── app.json5                    # 应用全局配置 (bundleName, version, icon, label)
├── entry/
│   └── src/
│       └── main/
│           ├── ets/
│           │   ├── entryability/
│           │   │   └── EntryAbility.ets          # 应用入口生命周期
│           │   ├── pages/
│           │   │   ├── LoginPage.ets              # 登录注册页
│           │   │   ├── FamilyListPage.ets         # 家族广场（公开浏览）
│           │   │   ├── FamilyHomePage.ets         # 家族主页（Tab容器）
│           │   │   ├── FamilyCreatePage.ets       # 创建家族
│           │   │   ├── FamilySettingsPage.ets     # 家族设置+文化编辑
│           │   │   ├── FamilyTreePage.ets         # 族谱树（全屏交互）
│           │   │   ├── FamilyFinancePage.ets      # 财务管理
│           │   │   ├── FamilyAnnouncementsPage.ets# 公告管理
│           │   │   ├── FamilyApplicationsPage.ets # 加入申请审批
│           │   │   ├── MemberProfilePage.ets      # 成员族谱档案
│           │   │   ├── MyFamilyProfilePage.ets    # 我的族谱档案
│           │   │   └── InviteAcceptPage.ets       # 邀请链接接受
│           │   ├── components/
│           │   │   ├── FamilyOverviewTab.ets      # 家族概览 Tab 内容
│           │   │   ├── FamilyMembersTab.ets       # 成员卡片墙 Tab 内容
│           │   │   ├── FamilyCultureTab.ets       # 家族文化 Tab 内容
│           │   │   ├── TreeNode.ets               # 族谱树节点组件
│           │   │   ├── MemberCard.ets             # 成员卡片组件
│           │   │   ├── AddMemberDialog.ets        # 添丁弹窗
│           │   │   ├── InviteDialog.ets           # 邀请生成弹窗
│           │   │   ├── AnnouncementCard.ets       # 公告卡片
│           │   │   └── FinanceRecordItem.ets      # 财务记录项
│           │   ├── data/
│           │   │   ├── HttpClient.ets             # HTTP 封装 (Token 注入、错误拦截)
│           │   │   ├── AuthApi.ets                # 认证 API (login/register/me/password/profile)
│           │   │   ├── FamilyApi.ets              # 家族 API (40+ 端点)
│           │   │   ├── Models.ets                 # 数据模型定义 (interface/class)
│           │   │   └── Constants.ets              # 常量 (positionLabel, generationOrder 等)
│           │   └── store/
│           │       ├── AuthStore.ets              # 认证状态 (token, user, isLoggedIn)
│           │       └── FamilyStore.ets            # 当前家族上下文 (familyId, myMember)
│           └── resources/
│               ├── base/
│               │   ├── element/
│               │   │   ├── color.json
│               │   │   └── string.json
│               │   └── media/
│               │       └── icon.png
│               ├── rawfile/
│               │   └── config.json                # 运行时API地址配置
│               └── profile/
│                   └── main_pages.json             # 页面注册清单
├── hvigor/
│   └── hvigor-config.json5
├── hvigorfile.ts
├── build-profile.json5                            # 构建配置 (SDK版本、签名)
└── oh-package.json5                               # 依赖声明
```

---

## 三、技术选型与关键决策

| 维度 | 选型 | 说明 |
|------|------|------|
| **语言** | ArkTS (TypeScript 超集) | 鸿蒙官方语言，类 TypeScript 语法 |
| **UI 框架** | ArkUI (声明式) | `@Component` + `@State` + `@Builder` |
| **构建工具** | hvigor | 鸿蒙标准构建系统 |
| **HTTP 客户端** | `@ohos.net.http` | 系统原生 HTTP，支持 JSON/POST/PUT/DELETE |
| **本地存储** | `@ohos.data.preferences` | 键值对持久化（Token、用户信息缓存） |
| **路由导航** | `Navigation` + `NavPathStack` | 鸿蒙新版路由方案，支持页面栈管理 |
| **状态管理** | `AppStorage` + `@StorageLink` | 全局状态共享，替代 Vuex/Pinia |
| **二维码扫描** | HMS Scan Kit | 华为移动服务扫码（如后续需要） |
| **API 兼容级别** | API 12+ | HarmonyOS NEXT 最低要求 |

---

## 四、页面导航架构

```mermaid
graph TD
    A["App启动"] --> B{"已登录?"}
    B -->|否| C["LoginPage<br/>登录/注册"]
    B -->|是| D["FamilyListPage<br/>家族广场"]
    C -->|登录成功| D
    D -->|点击家族| E["FamilyHomePage<br/>家族主页"]
    D -->|创建家族| F["FamilyCreatePage"]
    E -->|设置Tab| G["FamilySettingsPage"]
    E -->|族谱Tab| H["FamilyTreePage"]
    E -->|财务Tab| I["FamilyFinancePage"]
    E -->|公告Tab| J["FamilyAnnouncementsPage"]
    E -->|申请Tab| K["FamilyApplicationsPage"]
    E -->|成员卡片| L["MemberProfilePage"]
    E -->|我的档案| M["MyFamilyProfilePage"]
    D -->|邀请链接| N["InviteAcceptPage"]
```

**核心导航策略**: 
- `FamilyHomePage` 使用 `Tabs` 组件实现底部 Tab 切换（概览/成员/文化/族谱/财务/公告/设置）
- 各个 Tab 内容懒加载，切换到对应 Tab 时才请求数据
- 弹窗类组件（AddMemberDialog、InviteDialog）作为 `@CustomDialog` 实现

---

## 五、数据模型定义

```typescript
// Models.ets

// ============ 认证相关 ============
export interface LoginRequest {
  username: string
  password: string
}

export interface RegisterRequest {
  username: string
  nickname: string
  password: string
  email?: string
}

export interface UserInfo {
  id: number
  username: string
  nickname: string
  email: string
  roleCode: string
  permissions: string[]
}

export interface LoginResponse {
  code: number
  message: string
  data: {
    token: string
    user: UserInfo
  }
}

// ============ 家族相关 ============
export interface FamilyInfo {
  id: number
  code: string
  name: string
  surname: string
  region: string
  hall_name: string
  ancestral_home: string
  generation_poem: string
  founding_ancestor: string
  migrated_from: string
  migration_time: string
  branch_name: string
  description: string
  introduction: string
  history: string
  development: string
  family_rules: string
  join_mode: 'approval' | 'free'
  max_members: number
  member_count: number
  balance: number
  status: number
  owner_nickname: string
  include_daughters: number
  include_spouses: number
  created_at: string
  announcements?: Announcement[]
  members?: FamilyMember[]   // publicDetail 可能包含
}

export interface FamilyMember {
  id: number
  user_id: number | null
  family_id: number
  real_name: string
  nickname: string
  username: string
  gender: 'male' | 'female' | ''
  generation: string
  generation_char: string
  generation_order: number
  parent_id: number | null
  style_name: string
  alias: string
  sibling_rank: number
  lineage_status: 'main' | 'married_out' | 'uxorilocal' | 'adopted'
  position: 'owner' | 'elder' | 'member'
  birth_date: string
  death_date: string
  burial_location: string
  burial_lat: number | null
  burial_lng: number | null
  education: string
  occupation: string
  biography: string
  spouse_name: string
  spouse_info: string
  marriage_info: string
  phone: string
  wechat: string
  qq: string
  address: string
  joined_at: string
  user_avatar?: string
}

export interface FinanceRecord {
  id: number
  type: 'income' | 'expense'
  amount: number
  category: string
  description: string
  operator_nickname: string
  balance_before: number
  balance_after: number
  created_at: string
}

export interface Announcement {
  id: number
  title: string
  content: string
  is_pinned: boolean
  publisher_nickname: string
  created_by_name: string
  created_at: string
}

export interface JoinApplication {
  id: number
  user_id: number
  nickname: string
  username: string
  message: string
  detail: string       // JSON 字符串
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
}

export interface OperationLog {
  id: number
  action: string
  operator_nickname: string
  target_nickname: string
  detail: string
  created_at: string
}

export interface InviteInfo {
  code: string
  family_id: number
  family_name: string
  family_surname: string
  family_avatar: string
  inviter_nickname: string
  max_uses: number
  remaining: number
  expires_at: string
}

// ============ API 通用响应 ============
export interface ApiResponse<T> {
  code: number
  message?: string
  data?: T
}

export interface PaginatedData<T> {
  list: T[]
  total: number
  page?: number
  pageSize?: number
  balance?: number   // 财务接口专用
}
```

---

## 六、HTTP 客户端设计

```typescript
// HttpClient.ets
// 核心功能:
// 1. Token 自动注入 (从 Preferences 读取)
// 2. 401 自动跳转登录页
// 3. 统一错误 Toast
// 4. 支持 GET/POST/PUT/DELETE
// 5. 从 rawfile/config.json 读取 API baseURL

// 关键方法:
class HttpClient {
  static async get<T>(url: string, params?: object): Promise<ApiResponse<T>>
  static async post<T>(url: string, data?: object): Promise<ApiResponse<T>>
  static async put<T>(url: string, data?: object): Promise<ApiResponse<T>>
  static async delete<T>(url: string, params?: object): Promise<ApiResponse<T>>
  static setToken(token: string): void
  static clearToken(): void
}
```

---

## 七、认证流程设计

```mermaid
sequenceDiagram
    actor User
    participant LoginPage
    participant AuthApi
    participant HttpClient
    participant Preferences
    participant Express
    
    User->>LoginPage: 输入账号密码
    LoginPage->>AuthApi: POST /api/auth/login
    AuthApi->>HttpClient: httpRequest()
    HttpClient->>Express: HTTP POST
    Express-->>HttpClient: { code:0, data:{ token, user } }
    HttpClient-->>AuthApi: 解析响应
    AuthApi-->>LoginPage: 登录成功
    LoginPage->>Preferences: put('token', token)
    LoginPage->>Preferences: put('userInfo', JSON.stringify(user))
    LoginPage->>HttpClient: setToken(token)
    LoginPage->>AppStorage: set('isLoggedIn', true)
    Note over LoginPage: NavPathStack.pushPathByName('FamilyList', null)
```

**自动登录检查**:
- `EntryAbility.onCreate()` → 检查 Preferences 中是否有 token
- 有 token → `AppStorage.set('isLoggedIn', true)` → 进入 FamilyListPage
- 无 token → 进入 LoginPage

---

## 八、状态管理方案

使用鸿蒙 `AppStorage` + `@StorageLink` 实现全局状态：

```typescript
// 全局状态键定义 (Constants.ets)
export const STORAGE_KEYS = {
  IS_LOGGED_IN: 'isLoggedIn',
  TOKEN: 'auth_token',
  USER_INFO: 'userInfo',
  CURRENT_FAMILY_ID: 'currentFamilyId',
  MY_MEMBER_INFO: 'myMemberInfo',
  API_BASE_URL: 'apiBaseUrl'
}
```

**状态流向**:
- `LoginPage` 登录成功 → 写入 `isLoggedIn=true`、`token`、`userInfo`
- `FamilyListPage` 点击家族 → 写入 `currentFamilyId`
- `FamilyHomePage` 加载我的身份 → 写入 `myMemberInfo`
- 各子 Tab 页面通过 `@StorageLink('currentFamilyId')` 获取家族上下文

---

## 九、页面清单与功能映射

### 9.1 LoginPage — 登录/注册

| 功能 | API | 说明 |
|------|-----|------|
| 登录 | `POST /api/auth/login` | 账号+密码，成功后存 token |
| 注册 | `POST /api/auth/register` | 用户名+昵称+密码+邮箱 |
| 自动登录 | 读取 Preferences | token 有效则跳过登录页 |

**UI**: 表单输入 + 登录/注册切换 Tab + 品牌Logo

### 9.2 FamilyListPage — 家族广场（公开浏览）

| 功能 | API | 说明 |
|------|-----|------|
| 家族列表 | `GET /api/families` | 支持搜索、分页 |
| 公开详情 | `GET /api/families/:id/public` | 游客可查看文化信息 |
| 我的家族 | `GET /api/families/my` | 登录后显示"我的家族"入口 |

**UI**: 搜索栏 + 家族卡片网格 + 底部"+创建家族"FAB按钮（登录后可见）

### 9.3 FamilyHomePage — 家族主页（Tab容器）

**核心页面**，使用 `Tabs` 组件实现 7 个 Tab：

| Tab | 对应组件 | VIP 限制 |
|-----|---------|----------|
| 概览 | FamilyOverviewTab | 游客可看公开信息 |
| 成员 | FamilyMembersTab | 家族成员 |
| 文化 | FamilyCultureTab | 所有人可见 |
| 族谱 | FamilyTreePage (子页) | 家族成员 |
| 财务 | FamilyFinancePage (子页) | `family:finance:read` |
| 公告 | FamilyAnnouncementsPage (子页) | `family:announcement:read` |
| 设置 | FamilySettingsPage (子页) | owner/elder |

**FamilyHomePage 核心逻辑**:
- `onPageShow` → `familyApi.getDetail(id)` + `familyApi.myFamily()` 获取当前用户身份
- 通过 `@Provide` 向子组件注入 `familyId`、`family`、`myMember`、`hasPerm()`
- 退出家族按钮（非族长成员可见）

### 9.4 FamilyCreatePage — 创建家族

| 功能 | API | 说明 |
|------|-----|------|
| 创建 | `POST /api/families` | 家族姓氏、名称、标识、地区、堂号等 15+ 字段 |

**UI**: 表单卡片布局，含"宗族渊源"可折叠区域（选填）

### 9.5 FamilyOverviewTab — 家族概览

| 功能 | API | 说明 |
|------|-----|------|
| 家族详情 | 从 FamilyHomePage 注入 `family` | 描述信息 |
| 键盘信息 | 同上 | 家族名称/标识/姓氏/堂号/始迁祖等 |
| 最新公告 | `GET /api/families/:id/announcements?page=1&pageSize=5` | Top 5 |
| 快捷操作 | 按身份渲染按钮 | 申请加入/退出/设置/发布公告 |

### 9.6 FamilyMembersTab — 成员列表

| 功能 | API | 说明 |
|------|-----|------|
| 成员列表 | `GET /api/families/:id/members` | 卡片墙展示 |
| 添丁 | `POST /api/families/:id/add-member` | 两种模式: 创建记录 / 关联账号 |
| 邀请 | `POST /api/families/:id/invites` | 生成邀请链接 |
| 任命/取消长老 | `PUT /api/families/:id/members/:userId` | owner 权限 |
| 转让族长 | `PUT /api/families/:id/transfer/:userId` | owner 权限 |
| 踢出成员 | `DELETE /api/families/:id/members/:userId` | owner/elder 权限 |
| 审批申请 | `GET/PUT /api/families/:id/applications` | owner/elder 权限 |
| 操作日志 | `GET /api/families/:id/logs` | 最近动态时间线 |

**UI**: 成员卡片网格 + 底部管理工具栏（添丁/邀请按钮，仅管理员可见） + 加入申请卡片列表 + 操作日志时间线

**添丁对话框关键字段**: mode(create/link), real_name, gender, generation, parent_id, style_name, sibling_rank, lineage_status, birth_date, death_date, spouse_name, education, occupation, phone, wechat, qq, address + 字辈推算提示

### 9.7 FamilyCultureTab — 家族文化

| 功能 | API | 说明 |
|------|-----|------|
| 读取文化信息 | 从 `family` prop | 只读展示 |
| 姓氏名片 | surname + region | Hero区域 |
| 始迁祖渊源 | founding_ancestor + migrated_from + migration_time | |
| 字辈谱 | generation_poem | 卷轴式排版 |
| 家族介绍 | introduction | 卡片 |
| 历史渊源 | history | 卡片 |
| 发展过程 | development | 卡片 |
| 族规族训 | family_rules | 卡片(带装饰性引号) |

### 9.8 FamilyTreePage — 族谱树

| 功能 | API | 说明 |
|------|-----|------|
| 成员数据 | `GET /api/families/:id/members` | 构建树结构 |
| 展开/收起 | 本地状态 | `expandedMap` |
| 全屏查看 | `@State isFullscreen` | 全屏+拖动+缩放 |
| 平移 | 手势 `PanGesture` | 拖拽平移 |
| 缩放 | 手势 `PinchGesture` | 双指缩放 |

**技术要点**:
- 递归渲染 `TreeNode` 组件
- 根节点识别: `!parent_id || generation === '始祖'`
- 字辈谱驱动女儿开关: `family.include_daughters` 控制 `married_out` 成员是否展开
- 全屏模式: 使用 `window.getLastWindow().setWindowLayoutFullScreen(true)`
- 手势冲突处理: `GestureGroup` 组合 Pan + Pinch

### 9.9 FamilyFinancePage — 财务管理

| 功能 | API | 说明 |
|------|-----|------|
| 财务列表 | `GET /api/families/:id/finance` | 分页 |
| 添加记录 | `POST /api/families/:id/finance` | type/amount/category/description |
| 余额显示 | 从 `family.balance` + response.data.balance | 实时更新 |

**UI**: 余额统计卡片 + 收支列表 + FAB添加按钮 + 添加弹窗(类型/金额/类别/说明)

### 9.10 FamilyAnnouncementsPage — 公告管理

| 功能 | API | 说明 |
|------|-----|------|
| 公告列表 | `GET /api/families/:id/announcements` | 分页 |
| 发布公告 | `POST /api/families/:id/announcements` | title/content/is_pinned |
| 编辑公告 | `PUT /api/families/:id/announcements/:annId` | owner/elder |
| 删除公告 | `DELETE /api/families/:id/announcements/:annId` | owner/elder |

### 9.11 FamilyApplicationsPage — 申请审批

| 功能 | API | 说明 |
|------|-----|------|
| 申请列表 | `GET /api/families/:id/applications` | 仅 pending 状态 |
| 审批通过 | `PUT /api/families/:id/applications/:appId` | action: approved |
| 审批拒绝 | `PUT /api/families/:id/applications/:appId` | action: rejected |

### 9.12 FamilySettingsPage — 家族设置

| 功能 | API | 说明 |
|------|-----|------|
| 基本信息 | `PUT /api/families/:id` | name/surname/region/hall_name 等 |
| 文化信息 | `PUT /api/families/:id` | introduction/history/development/family_rules |
| 族谱设置 | `PUT /api/families/:id` | include_daughters/include_spouses |
| 加入方式 | `PUT /api/families/:id` | join_mode (approval/free) |
| 人数上限 | `PUT /api/families/:id` | max_members |
| 解散家族 | `DELETE /api/families/:id` | 二次确认 |

**UI**: 三个卡片区域 - 基本信息(含宗族渊源字段) / 家族文化(4个textarea) / 危险操作(解散按钮)

### 9.13 MemberProfilePage — 成员族谱档案

| 功能 | API | 说明 |
|------|-----|------|
| 查看档案 | 从 props 注入 member | 全量信息展示 |
| 编辑档案 | `PUT /api/families/:id/members/:userId/profile` | owner 或本人 |
| 坟墓定位 | 浏览器 API (HarmonyOS 使用 `geoLocationManager`) | 获取坐标 |

**UI**: 姓名横幅 + 基本信息表格 + 联系方式 + 婚姻信息 + 个人传记 + 宗族印记印章

### 9.14 MyFamilyProfilePage — 我的族谱档案

| 功能 | API | 说明 |
|------|-----|------|
| 查看我的档案 | `GET /api/families/:id/members` → 筛选自己 | |
| 编辑档案 | `PUT /api/families/:id/members/:userId/profile` | 含字辈推算 |

### 9.15 InviteAcceptPage — 邀请链接接受

| 功能 | API | 说明 |
|------|-----|------|
| 获取邀请信息 | `GET /api/families/invite/:code` | 需登录 |
| 接受邀请 | `POST /api/families/invite/:code/accept` | |

---

## 十、API 接口完整清单

### 认证接口 (AuthApi.ets)
```
POST   /api/auth/login          — 登录
POST   /api/auth/register       — 注册
GET    /api/auth/me             — 获取当前用户
PUT    /api/auth/password       — 修改密码
PUT    /api/auth/profile        — 更新个人信息
```

### 家族接口 (FamilyApi.ets)
```
# 公开
GET    /api/families                   — 家族列表
GET    /api/families/:id/public        — 公开详情

# 需登录
GET    /api/families/my                — 我的家族
GET    /api/families/invite/:code      — 邀请信息
POST   /api/families/invite/:code/accept — 接受邀请
POST   /api/families                   — 创建家族
GET    /api/families/:id               — 家族详情 (需 family:read)
PUT    /api/families/:id               — 编辑家族 (owner/elder)
DELETE /api/families/:id               — 解散家族 (owner)
PUT    /api/families/members/:memberId/profile — 更新成员档案

# 成员管理
GET    /api/families/:id/members       — 成员列表 (familyRole)
POST   /api/families/:id/add-member    — 添丁 (owner/elder)
POST   /api/families/:id/applications  — 提交加入申请
POST   /api/families/:id/invites       — 创建邀请 (owner/elder)
GET    /api/families/:id/applications  — 申请列表 (owner/elder)
PUT    /api/families/:id/applications/:appId — 审批申请 (owner/elder)
DELETE /api/families/:id/members/:userId — 踢出 (owner/elder)
PUT    /api/families/:id/members/:userId/profile — 更新成员档案
PUT    /api/families/:id/members/:userId — 任命 (owner/elder)
PUT    /api/families/:id/transfer/:userId — 转让族长 (owner)
POST   /api/families/:id/leave         — 退出家族
DELETE /api/families/members/:memberId — 删除无账号成员

# 财务
GET    /api/families/:id/finance       — 财务列表 (familyRole)
POST   /api/families/:id/finance       — 添加财务 (owner/elder)

# 公告
GET    /api/families/:id/announcements — 公告列表 (familyRole)
POST   /api/families/:id/announcements — 发布公告 (owner/elder)
PUT    /api/families/:id/announcements/:annId — 编辑 (owner/elder)
DELETE /api/families/:id/announcements/:annId — 删除 (owner/elder)

# 日志
GET    /api/families/:id/logs          — 操作日志 (family:read)
```

---

## 十一、族谱树实现方案（核心技术难点）

### 11.1 渲染策略

```
递归 TreeNode 组件:
  TreeNode(node) {
    // 1. 连接线 (CSS/Border绘制)
    // 2. 节点卡片 (Avatar + 姓名 + 辈分 + 身份标签)
    // 3. Popup (hover详情)
    // 4. 配偶附属节点 (横向排列)
    // 5. 子节点容器 (垂直排列，条件渲染)
    //    └─ TreeNode(child) × N
  }
```

### 11.2 手势交互 (ArkUI Gesture API)

```typescript
// 平移手势
PanGesture({ fingers: 1, direction: PanDirection.All })
  .onActionUpdate((event) => { translateX += event.offsetX; translateY += event.offsetY })

// 缩放手势  
PinchGesture({ fingers: 2 })
  .onActionUpdate((event) => { scale = clamp(scale * event.scale, 0.3, 3) })

// 组合手势
GestureGroup(GestureMode.Parallel, panGesture, pinchGesture)
```

### 11.3 全屏模式

```typescript
// 使用窗口 API
import window from '@ohos.window'
const win = await window.getLastWindow(getContext(this))
await win.setWindowLayoutFullScreen(true)  // 隐藏状态栏+导航栏
// 退出全屏: setWindowLayoutFullScreen(false)
```

### 11.4 字辈推算逻辑

```typescript
function predictGeneration(parentId: number | null, family: FamilyInfo): GenerationPrediction {
  if (!parentId) {
    // 无父节点 = 始祖
    const firstChar = family.generation_poem?.replace(/\s/g, '')[0] || ''
    return { label: '始祖', char: firstChar, order: 1 }
  }
  const parent = members.find(m => m.id === parentId)
  const order = (parent.generation_order || 0) + 1
  const label = generationOrderToLabel(order)
  const poem = family.generation_poem?.replace(/\s/g, '') || ''
  const char = poem[order - 1] || ''
  return { label, char, order }
}
```

---

## 十二、UI 设计原则

1. **水墨中国风基调**: 暖色调 (#fdfcf8 背景, #8b5e3c 主色, #d4c5a9 边框)
2. **楷体优先**: 姓名/字辈/族规等文化元素使用楷体字体
3. **卡片式布局**: 成员卡片、公告卡片、财务记录卡片
4. **FAB 悬浮按钮**: 创建家族、添丁、添加财务等主要操作
5. **下拉刷新**: `Refresh` 组件包裹列表
6. **加载更多**: 分页列表使用 `ListItem.onReachEnd()`
7. **空状态**: 无数据时显示引导提示，避免空白页
8. **Toast 反馈**: 所有操作结果使用 `promptAction.showToast()`
9. **确认对话框**: 解散家族、踢出成员、转让族长等危险操作二次确认

---

## 十三、安全设计

| 项目 | 方案 |
|------|------|
| Token 存储 | `@ohos.data.preferences`，键值加密存储 |
| Token 传输 | HTTP Header `Authorization: Bearer <token>` |
| API 地址 | `rawfile/config.json` 运行时读取，支持动态切换 |
| 权限控制 | 前端按 `myMember.position` + `hasPerm()` 控制 UI 显隐 |
| 证书校验 | 生产环境使用 HTTPS，配置 `remoteValidation` |

---

## 十四、实施计划（共 8 步）

### 第1步: 项目初始化
- 安装 DevEco Studio (API 12+)
- 创建 HarmonyOS NEXT 空项目
- 配置 `build-profile.json5`、`oh-package.json5`
- 配置 `app.json5` (bundleName: `com.tm.family.harmony`)
- 创建目录结构

### 第2步: 数据层搭建
- [`HttpClient.ets`](harmony/entry/src/main/ets/data/HttpClient.ets) — HTTP 封装
- [`AuthApi.ets`](harmony/entry/src/main/ets/data/AuthApi.ets) — 认证 API
- [`FamilyApi.ets`](harmony/entry/src/main/ets/data/FamilyApi.ets) — 家族 API (40+ 端点)
- [`Models.ets`](harmony/entry/src/main/ets/data/Models.ets) — 全部数据模型
- [`Constants.ets`](harmony/entry/src/main/ets/data/Constants.ets) — 常量定义
- [`AuthStore.ets`](harmony/entry/src/main/ets/store/AuthStore.ets) — 认证状态管理

### 第3步: 登录注册
- [`LoginPage.ets`](harmony/entry/src/main/ets/pages/LoginPage.ets) — 登录+注册切换

### 第4步: 家族浏览与创建
- [`FamilyListPage.ets`](harmony/entry/src/main/ets/pages/FamilyListPage.ets) — 家族广场
- [`FamilyCreatePage.ets`](harmony/entry/src/main/ets/pages/FamilyCreatePage.ets) — 创建家族
- [`InviteAcceptPage.ets`](harmony/entry/src/main/ets/pages/InviteAcceptPage.ets) — 邀请接受

### 第5步: 家族主页框架
- [`FamilyHomePage.ets`](harmony/entry/src/main/ets/pages/FamilyHomePage.ets) — Tab 容器 + 身份管理
- [`FamilyOverviewTab.ets`](harmony/entry/src/main/ets/components/FamilyOverviewTab.ets) — 概览
- [`FamilyCultureTab.ets`](harmony/entry/src/main/ets/components/FamilyCultureTab.ets) — 文化展示

### 第6步: 成员管理
- [`FamilyMembersTab.ets`](harmony/entry/src/main/ets/components/FamilyMembersTab.ets) — 成员卡片墙
- [`MemberCard.ets`](harmony/entry/src/main/ets/components/MemberCard.ets) — 成员卡片
- [`AddMemberDialog.ets`](harmony/entry/src/main/ets/components/AddMemberDialog.ets) — 添丁弹窗
- [`InviteDialog.ets`](harmony/entry/src/main/ets/components/InviteDialog.ets) — 邀请弹窗
- [`MemberProfilePage.ets`](harmony/entry/src/main/ets/pages/MemberProfilePage.ets) — 档案查看/编辑
- [`MyFamilyProfilePage.ets`](harmony/entry/src/main/ets/pages/MyFamilyProfilePage.ets) — 我的档案
- [`FamilyApplicationsPage.ets`](harmony/entry/src/main/ets/pages/FamilyApplicationsPage.ets) — 申请审批

### 第7步: 族谱树
- [`FamilyTreePage.ets`](harmony/entry/src/main/ets/pages/FamilyTreePage.ets) — 树容器(平移/缩放/全屏)
- [`TreeNode.ets`](harmony/entry/src/main/ets/components/TreeNode.ets) — 递归节点组件

### 第8步: 财务+公告+设置
- [`FamilyFinancePage.ets`](harmony/entry/src/main/ets/pages/FamilyFinancePage.ets) — 财务管理
- [`FamilyAnnouncementsPage.ets`](harmony/entry/src/main/ets/pages/FamilyAnnouncementsPage.ets) — 公告管理
- [`FamilySettingsPage.ets`](harmony/entry/src/main/ets/pages/FamilySettingsPage.ets) — 家族设置(含解散)

---

## 十五、与现有系统的关系

```
TM/
├── client/           ← 现有 Vue 3 Web 前端 (不受影响)
├── server/           ← 现有 Express API (鸿蒙端直接调用)
├── harmony/          ← 新建！鸿蒙原生工程
├── plans/
│   ├── mobile-app-capacitor-plan.md    ← Android/iOS 混合方案 (已完成)
│   └── harmonyos-arkts-plan.md         ← 本文件
└── ...
```

- **零冲突**: `harmony/` 目录完全独立，不修改 `client/` 和 `server/` 任何文件
- **共享后端**: 鸿蒙端通过 HTTP 调用现有 Express API，无需新建后端
- **双轨并行**: Web版 (Vue 3)、Android版 (Capacitor)、鸿蒙版 (ArkTS) 三条产品线独立维护

---

## 十六、需要用户确认的关键决策

1. **API 地址配置**: 生产环境 API 地址是什么？开发阶段用局域网 IP？
2. **签名证书**: 是否需要我先用调试证书 (`auto-signing`)？
3. **图标资源**: 是否需要复用现有的 PWA 图标，还是重新设计？
4. **字体方案**: 鸿蒙系统内置楷体，建议直接使用系统字体而非打包字体文件
5. **最低API版本**: 建议 API 12 (HarmonyOS NEXT 5.0.0+)，是否可接受？
