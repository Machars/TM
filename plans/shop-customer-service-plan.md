# 商城客服模块设计方案

## 1. 概述

为网上商城建立独立的客服对话系统，支持客人排队等待、客服自动分配、多入口发起对话、实时消息推送。

**核心决策：**
- 不依赖现有 `chat` 模块（chat_conversations/chat_messages），独立建表
- 复用系统现有 WebSocket 基础设施（`wsManager`）做实时消息推送
- 客服人员 = 拥有 `warehouse:write` 权限的商城管理员
- 支持排队机制：无在线客服时客人进入等待队列

## 2. 状态机设计

```
客人发起会话
    │
    ▼
┌──────────┐  客服接入   ┌──────────┐  对话结束   ┌──────────┐
│ waiting  │ ──────────► │  active  │ ──────────► │  closed  │
│ 等待中   │             │ 进行中   │             │ 已关闭   │
└──────────┘             └──────────┘             └──────────┘
     │                        │
     │ 客人取消                │ 客人/客服关闭
     ▼                        ▼
┌──────────┐             ┌──────────┐
│ cancelled│             │  closed  │
│ 已取消   │             │ 已关闭   │
└──────────┘             └──────────┘
```

## 3. 数据库设计

### 3.1 新建表：shop_cs_sessions（客服会话）

```sql
CREATE TABLE IF NOT EXISTS shop_cs_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,          -- 客人用户ID
  agent_id INTEGER,                       -- 客服用户ID（接入后赋值）
  status TEXT DEFAULT 'waiting'           -- waiting / active / closed / cancelled
    CHECK(status IN ('waiting','active','closed','cancelled')),
  subject TEXT DEFAULT '',                -- 会话主题（客人发起时填写）
  source TEXT DEFAULT 'shop_home'         -- 来源：shop_home / order_detail
    CHECK(source IN ('shop_home','order_detail')),
  order_id INTEGER,                       -- 关联的商城订单ID（从订单详情发起时）
  last_message TEXT DEFAULT '',           -- 最后一条消息摘要
  last_message_at DATETIME,               -- 最后消息时间
  customer_unread INTEGER DEFAULT 0,      -- 客人未读数
  agent_unread INTEGER DEFAULT 0,         -- 客服未读数
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME,
  FOREIGN KEY (customer_id) REFERENCES users(id),
  FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (order_id) REFERENCES shop_orders(id) ON DELETE SET NULL
);
```

### 3.2 新建表：shop_cs_messages（客服消息）

```sql
CREATE TABLE IF NOT EXISTS shop_cs_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  sender_id INTEGER NOT NULL,            -- 发送者用户ID
  sender_role TEXT DEFAULT 'customer'    -- customer / agent
    CHECK(sender_role IN ('customer','agent')),
  content TEXT NOT NULL,
  msg_type TEXT DEFAULT 'text'           -- text / system
    CHECK(msg_type IN ('text','system')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES shop_cs_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_scs_msg_session ON shop_cs_messages(session_id, created_at);
```

## 4. 后端 API 设计

### 4.1 路由注册（server/routes/shop.js 新增）

```
前缀：/api/shop/cs
所有路由需要 auth 中间件
```

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/shop/cs/sessions | 客人发起客服会话 |
| GET | /api/shop/cs/sessions | 获取我的会话列表（客人看自己的，客服看分配给自己的） |
| GET | /api/shop/cs/sessions/:id | 获取会话详情（含消息列表） |
| POST | /api/shop/cs/sessions/:id/messages | 发送消息 |
| PUT | /api/shop/cs/sessions/:id/close | 关闭会话 |
| PUT | /api/shop/cs/sessions/:id/cancel | 客人取消等待 |

**客服专用：**

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/shop/cs/agent/queue | 客服查看等待队列 |
| PUT | /api/shop/cs/agent/sessions/:id/accept | 客服接入等待中的会话 |

### 4.2 控制器逻辑（server/controllers/shopController.js 新增）

#### createCsSession — 客人发起客服会话

```
入参：{ subject, source, order_id? }
逻辑：
  1. 校验用户已登录
  2. 如果 source='order_detail'，校验 order_id 属于当前用户
  3. 查找是否有空闲客服（warehouse:write 权限）在线？暂不做在线检测
  4. INSERT shop_cs_sessions (status='waiting')
  5. INSERT 首条系统消息 "会话已创建，请等待客服接入"
  6. WebSocket 广播给所有客服：有新会话等待
  7. 返回 { id, status: 'waiting' }
```

#### getCsSessions — 获取会话列表

```
逻辑：
  - 如果用户有 warehouse:write：返回分配给自己的 + 等待中的（客服视角）
  - 否则：返回自己发起的（客人视角）
  - 关联查询对方昵称、最后消息、未读数
  - 按 updated_at DESC 排序
```

#### getCsSessionDetail — 获取会话详情

```
入参：session_id（路由参数）
逻辑：
  1. 校验当前用户是会话的客人或客服
  2. 查询 shop_cs_sessions + 对方信息
  3. 查询 shop_cs_messages（按时间正序）
  4. 如果是客服且是自己的会话，标记 agent_unread = 0
  5. 如果是客人且是自己的会话，标记 customer_unread = 0
  6. 返回 { session, messages }
```

#### sendCsMessage — 发送消息

```
入参：{ content }
逻辑：
  1. 校验用户是会话参与方
  2. 校验会话状态为 active
  3. INSERT shop_cs_messages
  4. 更新 shop_cs_sessions.last_message, last_message_at
  5. 对方未读数 +1
  6. WebSocket 推送 new_cs_message 给接收方
  7. 返回消息对象
```

#### agentGetQueue — 客服查看等待队列

```
逻辑：
  1. 校验用户有 warehouse:write 权限
  2. 查询所有 status='waiting' 的会话
  3. 关联客人昵称、订单信息（如有）
  4. 按 created_at ASC 排序（先进先出）
```

#### agentAcceptSession — 客服接入会话

```
入参：session_id
逻辑：
  1. 校验用户有 warehouse:write 权限
  2. 校验会话 status='waiting'
  3. UPDATE shop_cs_sessions SET agent_id=?, status='active'
  4. INSERT 系统消息 "客服 xxx 已接入"
  5. WebSocket 推送给客人：客服已接入
  6. 返回更新后的会话
```

#### closeCsSession — 关闭会话

```
逻辑：
  1. 校验用户是会话参与方
  2. 校验会话状态为 active
  3. UPDATE status='closed', closed_at=CURRENT_TIMESTAMP
  4. INSERT 系统消息 "会话已关闭"
  5. WebSocket 通知双方
```

#### cancelCsSession — 客人取消等待

```
逻辑：
  1. 校验用户是会话发起人（customer_id）
  2. 校验会话状态为 waiting
  3. UPDATE status='cancelled'
```

## 5. WebSocket 事件设计

复用 `server/wsManager.js`，新增以下事件类型：

| 事件类型 | 方向 | 说明 |
|----------|------|------|
| `new_cs_session` | Server→Agent | 新会话等待中，通知所有在线客服 |
| `new_cs_message` | Server→Customer/Agent | 新消息推送 |
| `cs_session_accepted` | Server→Customer | 客服已接入通知 |
| `cs_session_closed` | Server→双方 | 会话关闭通知 |
| `cs_unread_update` | Server→Customer/Agent | 未读数更新（用于角标） |

**订阅机制：** 沿用现有 WebSocket 架构，客服打开客服页面时订阅 `cs_agent` 频道，客人打开会话详情时订阅 `cs_session_{id}` 频道。

## 6. 前端设计

### 6.1 路由新增（client/src/router/modules/shop.js）

```js
// 商城客服 — 客人端
{ path: 'cs', name: 'ShopCs', component: () => import('../../views/shop/ShopCs.vue'), meta: { title: '客服中心' } }
{ path: 'cs/:sessionId', name: 'ShopCsChat', component: () => import('../../views/shop/ShopCsChat.vue'), meta: { title: '客服对话' } }
```

### 6.2 新增页面

#### ShopCs.vue — 客人客服中心

- 我发起的会话列表（状态标签：等待中/进行中/已关闭）
- 点击进入对话页面
- 「发起新会话」按钮
- 发起新会话弹窗：填写主题（必填）、选择来源（商城首页/某个订单）

#### ShopCsChat.vue — 客服对话页（客人版）

- 顶部：客服昵称 + 会话状态
- 消息列表（类似微信风格，文字消息，系统消息居中灰色）
- 底部输入框 + 发送按钮
- WebSocket 实时接收新消息
- 自动滚到底部
- 关闭会话按钮

#### ShopAgent.vue — 客服工作台（新建）

- 路由：`/admin/shop/cs`
- 仅 warehouse:write 权限可见
- 左侧：等待队列列表
- 右侧：当前活跃会话列表
- 点击等待中会话 → 接入
- 点击活跃会话 → 进入对话

#### ShopAgentChat.vue — 客服对话页（客服版）

- 路由：`/admin/shop/cs/chat/:sessionId`
- 顶部：客人昵称 + 关联订单信息（如有）
- 消息列表 + 输入框
- 快捷查看订单详情入口
- 关闭会话按钮

### 6.3 入口改造

#### ShopHome.vue — 商城首页右下角悬浮客服按钮
- 固定定位圆按钮（💬），点击跳转 `/shop/cs`（如已有会话则直接进入最新活跃会话）

#### ShopOrderDetail.vue — 订单详情页增加「联系客服」按钮
- 在订单信息区域增加按钮，点击发起关联该订单的客服会话

### 6.4 侧边菜单改造

```html
<!-- SideMenu.vue shop-sub 下新增 -->
<el-menu-item index="/shop/cs" @click="emitNav">客服中心</el-menu-item>
<!-- 后台管理菜单（warehouse:write 可见） -->
<el-menu-item v-if="hasPerm('warehouse:write')" index="/admin/shop/cs" @click="emitNav">商城客服</el-menu-item>
```

### 6.5 前端 API（client/src/api/shop.js 新增）

```js
// 客服
createCsSession(data) { return request.post('/shop/cs/sessions', data) },
getCsSessions() { return request.get('/shop/cs/sessions') },
getCsSessionDetail(sessionId) { return request.get(`/shop/cs/sessions/${sessionId}`) },
sendCsMessage(sessionId, data) { return request.post(`/shop/cs/sessions/${sessionId}/messages`, data) },
closeCsSession(sessionId) { return request.put(`/shop/cs/sessions/${sessionId}/close`) },
cancelCsSession(sessionId) { return request.put(`/shop/cs/sessions/${sessionId}/cancel`) },
// 客服专用
agentGetCsQueue() { return request.get('/shop/cs/agent/queue') },
agentAcceptCsSession(sessionId) { return request.put(`/shop/cs/agent/sessions/${sessionId}/accept`) },
```

## 7. 文件变更清单

| 文件 | 变更类型 | 说明 |
|------|----------|------|
| `server/db.js` | 修改 | 新增 shop_cs_sessions、shop_cs_messages 建表 |
| `server/controllers/shopController.js` | 修改 | 新增 8 个客服相关控制器方法 |
| `server/routes/shop.js` | 修改 | 新增客服路由组 |
| `server/wsManager.js` | 修改 | 新增客服事件广播方法 |
| `client/src/api/shop.js` | 修改 | 新增 8 个客服 API 方法 |
| `client/src/router/modules/shop.js` | 修改 | 新增客人端客服路由 |
| `client/src/router/modules/admin.js` | 修改 | 新增后台客服路由 |
| `client/src/views/shop/ShopCs.vue` | **新建** | 客人客服中心列表页 |
| `client/src/views/shop/ShopCsChat.vue` | **新建** | 客人客服对话页 |
| `client/src/views/shop/ShopAgent.vue` | **新建** | 客服工作台 |
| `client/src/views/shop/ShopAgentChat.vue` | **新建** | 客服对话页 |
| `client/src/views/shop/ShopHome.vue` | 修改 | 右下角悬浮客服按钮 |
| `client/src/views/shop/ShopOrderDetail.vue` | 修改 | 增加「联系客服」按钮 |
| `client/src/components/SideMenu.vue` | 修改 | 新增客服菜单项 |

## 8. 搭建顺序

| # | 步骤 | 说明 |
|---|------|------|
| 1 | 数据库迁移 | db.js 新增两张表 |
| 2 | 后端控制器 | shopController.js 新增客服方法 |
| 3 | 后端路由 | shop.js 新增客服路由组 |
| 4 | WebSocket 事件 | wsManager.js 新增客服广播（如需要） |
| 5 | 前端 API | shop.js 新增客服请求方法 |
| 6 | 前端路由 | shop.js + admin.js 新增路由 |
| 7 | ShopCs.vue | 客人客服中心页 |
| 8 | ShopCsChat.vue | 客人对话页（含 WebSocket） |
| 9 | ShopAgent.vue | 客服工作台 |
| 10 | ShopAgentChat.vue | 客服对话页 |
| 11 | ShopHome.vue | 悬浮客服按钮入口 |
| 12 | ShopOrderDetail.vue | 联系客服按钮 |
| 13 | SideMenu.vue | 菜单项 |
