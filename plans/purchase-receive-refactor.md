# 采购入库逐行收货改造方案

## 设计目标

将"一键全收"改为"逐行收货"，入库时由库管决定每行是**计数管理**（quantity）还是**计件管理**（asset）。

## 核心流程

```mermaid
flowchart TD
    A["采购员下单\n选仓库、选产品、填数量"] --> B["提交 pending\n采购单到达仓库"]
    B --> C["库管打开采购单详情\n点击「确认收货」"]
    C --> D{"弹出收货弹窗\n逐行展示采购明细"}
    D --> E["行1: 大米100斤"]
    D --> F["行2: 手机50台"]
    D --> G["行3: 空调10台"]
    E --> E1["追踪方式: 计数\n确认收货数量(支持部分收)\n→ 更新库存数量"]
    F --> F1["追踪方式: 计件\n需输入/扫描条码\n→ 逐件创建 asset_items"]
    G --> G1["追踪方式: 计件\n条码来源: 自带或自动生成\n→ 逐件创建 asset_items"]
    E1 --> H["写 warehouse_records\nsource_type=purchase"]
    F1 --> H
    G1 --> H
    H --> I{"所有行全部收齐?"}
    I -->|是| J["status → received"]
    I -->|否| K["status → partial_received"]
```

## 数据库改动

### `purchase_order_items` 增加字段

```sql
ALTER TABLE purchase_order_items ADD COLUMN tracking_mode TEXT DEFAULT '';
-- 值: '' (未设置/默认计数), 'quantity' (数量管理), 'asset' (逐件管理)
```

库管收货时填写，采购员下单时不设置（前端也不需要）。

## 后端改动

### 1. 新增 `purchase_order_items.tracking_mode` 迁移

文件: [`server/db.js`](server/db.js:639) — 在 `purchase_order_items` 建表后追加迁移语句。

### 2. 重写 `receiveOrderTX` → 逐行收货事务

文件: [`server/controllers/purchaseController.js`](server/controllers/purchaseController.js:140)

改为接收参数: `(run, orderId, operatorId, lineItems)`，其中 `lineItems` 结构:

```js
[
  {
    oi_id: 1,           // purchase_order_items.id
    tracking_mode: 'quantity' | 'asset',
    receiving_qty: 30,  // 本次收货数量(计数模式用)
    asset_barcodes: ['SN001', 'SN002', ...],  // 计件模式的条码列表
    auto_generate: false  // 是否自动生成条码
  },
  // ...
]
```

### 3. 逐行收货处理逻辑

```
对每个 lineItem:
  ├─ tracking_mode === 'quantity' (计数)
  │    ├─ 找/创建 warehouse_items 记录
  │    ├─ 更新 warehouse_items.quantity += receiving_qty
  │    └─ 写 warehouse_records (source_type='purchase')
  │
  └─ tracking_mode === 'asset' (计件)
       ├─ 找/创建 warehouse_items 记录 (tracking_mode='asset')
       ├─ 对每个 barcode:
       │    ├─ 检查 warehouse_asset_items 是否已有该条码
       │    ├─ 不存在 → INSERT warehouse_asset_items (status='in')
       │    ├─ 已存在且 out → UPDATE status='in'
       │    └─ 已存在且 in → 报错「条码已入库」
       ├─ 更新 warehouse_items.quantity += 入库件数
       └─ 每件写一条 warehouse_records (barcode=该条码)

收完所有行后:
  检查 purchase_order_items.received_quantity >= quantity 的行数
  更新 purchase_orders.status → 'received' | 'partial_received'
```

### 4. 新增 API 路由

文件: [`server/routes/purchase.js`](server/routes/purchase.js:24) — 新增:

```
POST /api/purchase/orders/:id/receive-line  逐行收货
```

原有 `POST /api/purchase/orders/:id/receive` 保留但标记为 deprecated（不再使用一键全收）。

### 5. 修改订单详情查询

[`getOrderDetail`](server/controllers/purchaseController.js:326) 的 items 查询需要多返回 `tracking_mode` 字段。

## 前端改动

### 1. API 层新增

文件: [`client/src/api/purchase.js`](client/src/api/purchase.js:19) — 新增:

```js
receiveLine(orderId, data) { return request.post(`/purchase/orders/${orderId}/receive-line`, data) }
```

### 2. 改造 PurchaseOrderForm.vue 收货交互

文件: [`client/src/views/purchase/PurchaseOrderForm.vue`](client/src/views/purchase/PurchaseOrderForm.vue)

**移除**: 顶栏「确认收货」一键按钮

**新增**: 收货弹窗 (el-dialog)，内容:

```
┌─────────────────────────────────────────────┐
│ 📥 确认收货 — 采购单 PO-20260518-0001        │
├─────────────────────────────────────────────┤
│ 明细行                   已收/总数   追踪方式  │
│ ┌─────────────────────────────────────────┐ │
│ │ 大米(斤)                 30/100   计数   │ │
│ │ 本次收货: [__50__] 斤                   │ │
│ ├─────────────────────────────────────────┤ │
│ │ 华为畅享90ProMax(台)      0/50    计件   │ │
│ │ 条码来源: ○ 手动输入  ● 自动生成        │ │
│ │ ┌ 条码输入 ──────────────────────────┐ │ │
│ │ │ [SN20260518-001] [SN20260518-002]   │ │ │
│ │ │ [+ 添加条码]                        │ │ │
│ │ └────────────────────────────────────┘ │ │
│ │ 已输入 2/50 条码                        │ │
│ ├─────────────────────────────────────────┤ │
│ │ 格力空调KFR35GW(台)      0/10    计件   │ │
│ │ 条码来源: ● 手动输入  ○ 自动生成        │ │
│ │ ┌ 扫码/输入 ───────────────────────┐   │ │
│ │ │ [扫描枪输入框____________] [确定]  │   │ │
│ │ │ 已录入: BAR001 BAR002              │   │ │
│ │ └──────────────────────────────────┘   │ │
│ │ 已输入 2/10 条码                        │ │
│ └─────────────────────────────────────────┘ │
│                                 确认收货    │
└─────────────────────────────────────────────┘
```

### 3. 条码自动生成规则

计件模式选择"自动生成"时:
- 格式: `{产品缩写}-{日期}-{序号}`，如 `HWM-20260518-0001`
- 前端调用 API 时传 `auto_generate: true` 和 `asset_count`，后端在事务中生成

### 4. 列表页「收货」按钮保留

[`PurchaseOrderList.vue`](client/src/views/purchase/PurchaseOrderList.vue:55) 的收货按钮改为跳转到订单详情页（含收货弹窗），不再一键收货。

## 改动文件清单

| 文件 | 改动类型 | 说明 |
|------|----------|------|
| `server/db.js` | 修改 | `purchase_order_items` 加 `tracking_mode` 迁移 |
| `server/controllers/purchaseController.js` | 重写 | `receiveOrderTX` → 逐行收货逻辑 |
| `server/controllers/purchaseController.js` | 新增 | `receiveLine` 控制器方法 |
| `server/controllers/purchaseController.js` | 修改 | `getOrderDetail` 返回 `tracking_mode` |
| `server/routes/purchase.js` | 新增 | `POST /orders/:id/receive-line` 路由 |
| `server/routes/purchase.js` | 保留 | `POST /orders/:id/receive` (deprecated) |
| `client/src/api/purchase.js` | 新增 | `receiveLine` API 方法 |
| `client/src/views/purchase/PurchaseOrderForm.vue` | 重写收货区块 | 逐行收货弹窗 |
