# 商城支付模块设计方案

## 1. 概述

为商城模块增加模拟支付功能，用户下单后进入支付页面选择支付方式并确认支付，支付完成后才自动生成销售订单。

### 当前流程

```
购物车结算 → createOrder → 创建 shop_orders(pending) + 创建 sales_orders(confirmed) → 跳转订单列表
```

### 改造后流程

```
购物车结算 → createOrder → 创建 shop_orders(pending, unpaid) → 跳转支付页面
支付页面 → 选择支付方式 → 模拟支付成功 → 创建 sales_orders → 跳转订单详情
```

## 2. 数据库变更

### 2.1 `shop_orders` 表新增字段

| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `payment_status` | TEXT | `'unpaid'` | 支付状态：`unpaid`/`paid`/`refunded` |
| `payment_method` | TEXT | `''` | 支付方式：`wechat`/`alipay`/`bank_transfer`/`cash`/`family_balance` |
| `payment_time` | DATETIME | NULL | 支付完成时间 |

SQL 迁移语句：
```sql
ALTER TABLE shop_orders ADD COLUMN payment_status TEXT DEFAULT 'unpaid';
ALTER TABLE shop_orders ADD COLUMN payment_method TEXT DEFAULT '';
ALTER TABLE shop_orders ADD COLUMN payment_time DATETIME;
```

## 3. 后端改造

### 3.1 `shopController.js` — 重构 `createOrder()`

**改动内容**：下单时**不再**自动创建销售订单，仅创建商城订单（状态 `pending`，支付状态 `unpaid`）。

主要修改：
- 移除销售单创建逻辑（`INSERT INTO sales_orders` + `INSERT INTO sales_order_items`）
- 移除清空购物车逻辑（改为支付成功后清空）
- shop_orders 新增 `payment_status = 'unpaid'`

### 3.2 `shopController.js` — 新增模拟支付接口

```js
// POST /api/shop/orders/:id/pay
exports.payOrder = (req, res) => {
  // 1. 校验订单归属与状态
  //    - 订单存在且属于当前用户
  //    - order.status === 'pending' && payment_status === 'unpaid'
  // 2. 校验支付方式（wechat/alipay/bank_transfer/cash/family_balance）
  // 3. 事务内：
  //    a. 更新 shop_orders: payment_status='paid', status='confirmed',
  //       payment_method=req.body.method, payment_time=CURRENT_TIMESTAMP
  //    b. 创建 sales_orders（复用原 createOrder 中的逻辑）
  //    c. 创建 sales_order_items
  //    d. 回写 shop_orders.sales_order_id
  //    e. 清空购物车中对应商品
  // 4. 返回成功
}
```

### 3.3 支付方式枚举

| 值 | 显示名 |
|----|--------|
| `wechat` | 微信支付 |
| `alipay` | 支付宝 |
| `bank_transfer` | 银行卡转账 |
| `cash` | 现金 |
| `family_balance` | 家族余额 |

### 3.4 `shopController.js` — 调整 `cancelOrder()`

取消订单时，仅当关联的销售订单仍为 `confirmed`/`draft` 状态时才级联取消。支付成功后才会有销售订单，未支付的订单无关联销售订单。

### 3.5 路由注册 `routes/shop.js`

新增路由：
```js
router.post('/orders/:id/pay', auth, sc.payOrder);
```

## 4. 前端改造

### 4.1 新增页面 `ShopPayment.vue`

路由：`/shop/payment/:orderId`（`name: 'ShopPayment'`）

**页面布局**：
- 顶部：返回按钮 + 标题「确认支付」
- 订单摘要卡片：订单号、商品数量、总金额
- 支付方式选择：`el-radio-group` 展示 5 种支付方式（含图标）
- 底部：确认支付按钮 + 取消订单按钮

**交互流程**：
1. `onMounted` → `fetchOrder()` 加载订单详情
2. 用户选择支付方式 → 点击「确认支付」
3. 调用 `shopApi.payOrder(orderId, { method })`
4. 成功 → `ElMessage.success` → `router.replace('/shop/orders/' + orderId)`

### 4.2 改造 `ShopCart.vue`

下单成功后跳转目标变更：
```js
// 原来：router.push('/shop/orders')
// 改为：router.push(`/shop/payment/${res.data.id}`)
```

### 4.3 改造 `ShopOrders.vue`

每张订单卡片增加支付状态标签：
- 未支付（pending + unpaid）：显示橙色「待支付」标签 + 右侧「去支付」按钮
- 已支付（confirmed + paid）：显示绿色「已支付」标签
- 已取消：不变

### 4.4 改造 `ShopOrderDetail.vue`

订单信息区域新增支付信息：
- `el-descriptions-item`：支付状态（已支付/未支付/已退款）
- `el-descriptions-item`：支付方式（微信支付/支付宝/...）
- `el-descriptions-item`：支付时间

保留关联销售单显示（支付成功后才会有值）。

### 4.5 前端 API `client/src/api/shop.js`

新增方法：
```js
payOrder(id, data) { return request.post(`/shop/orders/${id}/pay`, data) },
```

### 4.6 路由注册 `client/src/router/modules/shop.js`

在 `/shop` 路由组的 `children` 中新增：
```js
{
  path: 'payment/:orderId',
  name: 'ShopPayment',
  component: () => import('../../views/shop/ShopPayment.vue'),
  meta: { title: '确认支付' }
}
```

## 5. 状态机

```
┌──────────────────────────────────────────────────────────┐
│                    商城订单状态流转                        │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  下单 ──→ pending(unpaid)                                │
│              │                                           │
│              ├──→ 支付成功 ──→ confirmed(paid)            │
│              │                  │                        │
│              │                  ├──→ 出库 ──→ shipped    │
│              │                  │            │           │
│              │                  │            └──→ completed
│              │                  │                       │
│              └──→ 取消 ──→ cancelled                     │
│                                                          │
│  关联关系：                                                │
│  shop_orders ──(sales_order_id)──→ sales_orders          │
│  sales_orders ──(source_ref)──→ warehouse_orders(out)    │
└──────────────────────────────────────────────────────────┘
```

## 6. 文件变更清单

| 文件 | 操作 | 说明 |
|------|------|------|
| `server/db.js` | 修改 | 新增 `shop_orders` 表支付字段迁移 |
| `server/controllers/shopController.js` | 修改 | 重构 `createOrder` + 新增 `payOrder` |
| `server/routes/shop.js` | 修改 | 新增支付接口路由 |
| `client/src/api/shop.js` | 修改 | 新增 `payOrder` 方法 |
| `client/src/router/modules/shop.js` | 修改 | 新增支付页面路由 |
| `client/src/views/shop/ShopPayment.vue` | 新增 | 支付页面 |
| `client/src/views/shop/ShopCart.vue` | 修改 | 下单后跳转支付页 |
| `client/src/views/shop/ShopOrders.vue` | 修改 | 显示支付状态 + 去支付按钮 |
| `client/src/views/shop/ShopOrderDetail.vue` | 修改 | 显示支付信息 |

## 7. 执行顺序

1. 数据库迁移（db.js 增加支付字段）
2. 后端改造（重构 createOrder + 新增 payOrder + 路由注册）
3. 前端 API（shop.js 新增 payOrder）
4. 前端路由（新增支付页面路由）
5. 新建 ShopPayment.vue
6. 改造 ShopCart.vue（跳转支付页）
7. 改造 ShopOrders.vue（支付状态显示）
8. 改造 ShopOrderDetail.vue（支付信息展示）
