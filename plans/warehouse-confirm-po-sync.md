# 仓库 OrderForm 入库联动采购单 — 第二轮改造

## 问题诊断

用户反馈三个问题，均源自同一根因：**仓库 OrderForm 通过 `confirmOrderTX` 确认入库时不会回写采购单**。

| 问题 | 根因 |
|------|------|
| 1. 超收（10件→8+3=11） | `confirmOrderTX` 不校验采购单待收量 |
| 2. 收满后采购单未自动完成 | `confirmOrderTX` 不更新 `purchase_orders.status` |
| 3. 采购单详情看不到入库物品 | 采购单与仓库单无关联记录 |

### 现有两条入库路径对比

| | 路径A: 采购单页「入库」按钮 | 路径B: 仓库 OrderForm |
|---|---|---|
| 入口 | `PurchaseOrderForm.vue` | `OrderForm.vue` |
| API | `receivePurchaseOrder` | `createOrder` → `confirmOrderTX` |
| 校验超收 | ✅ `addQty > remaining` 检查 | ❌ 无 |
| 回写 received_quantity | ✅ | ❌ |
| 更新采购单状态 | ✅ 自动 `received`/`partial_received` | ❌ |
| 关联粒度 | `oi_id`（精确匹配） | `source_ref`（仅存单号字符串） |

---

## 关联模型设计

### 方案：给 `warehouse_order_items` 加 `po_item_id` 列

现有 `warehouse_order_items` 表无 `po_item_id` 列，无法建立精确映射。

```mermaid
flowchart LR
    A[warehouse_order_items] -->|po_item_id| B[purchase_order_items.id]
    B --> C[purchase_order_items.quantity]
    B --> D[purchase_order_items.received_quantity]
    B --> E[purchase_order_items.product_id]
    B --> F[purchase_orders.id]
    F --> G[purchase_orders.status]
```

---

## 实施步骤

### Step 1: 数据库 — `warehouse_order_items` 加列

**文件**: [`server/db.js`](server/db.js)，在 ALTER TABLE 区域（约第643行附近）增加：

```sql
ALTER TABLE warehouse_order_items ADD COLUMN po_item_id INTEGER
```

参照现有 ALTER TABLE 的保护模式（try/catch 忽略"列已存在"错误）。

---

### Step 2: 前端 `doAddItem` — 传递 `po_item_id`

**文件**: [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue)

在采购单模式的 `items.value.push()` 两处（计件模式约第559行，计数模式约第579行）各增加：

```js
po_item_id: pi.id  // purchase_order_items.id
```

**改动位置**:
- 计件模式 (asset)：第559行 `items.value.push({` 块内增加 `po_item_id: pi.id,`
- 计数模式 (quantity)：第579行 `items.value.push({` 块内增加 `po_item_id: pi.id,`

---

### Step 3: 前端 `handleSaveDraft` / `handleConfirmAndGo` — 提交时带 `po_item_id`

**文件**: [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue)

- `handleSaveDraft`（约第652行）: 在 `items.value.map(it => ({...}))` 内增加 `po_item_id: it.po_item_id || undefined`
- `handleConfirmAndGo`（约第716行）: 同上
- `handleSaveDraft` 的草稿更新路径（约第679-687行）：`addOrderItem` 调用也需要带上 `po_item_id`

---

### Step 4: 后端 `createOrder` — 存储 `po_item_id`

**文件**: [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js)，约第1238-1241行

INSERT 语句从6参数改为7参数：

```js
const insertItem = db.prepare(`
  INSERT INTO warehouse_order_items (order_id, item_id, asset_barcode, quantity, unit_price, remark, po_item_id)
  VALUES (?, ?, ?, ?, ?, ?, ?)
`);
```

在 `insertItem.run()` 处（约第1271行）增加 `it.po_item_id || null` 参数。

---

### Step 5: 后端 `addOrderItem` — 存储 `po_item_id`

**文件**: [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js)，约第1446、1485-1488行

- 解构参数增加 `po_item_id`（约第1446行）
- INSERT 语句从6参数改为7参数（约第1485-1488行）

---

### Step 6: 后端 `confirmOrderTX` — 核心改造（入库时联动采购单）

**文件**: [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js)，`confirmOrderTX` 函数（约第1124-1208行）

在当前 `for (const line of items)` 循环结束之后、`// 更新订单状态`（约第1205行）之前，增加采购单联动逻辑：

```js
// ========== 采购单联动（仅入库 + 来源为采购） ==========
if (order.type === 'in' && order.source_type === 'purchase' && order.source_ref) {
  const po = run.prepare('SELECT * FROM purchase_orders WHERE order_no = ?').get(order.source_ref);
  if (po) {
    for (const line of items) {
      if (!line.po_item_id) continue;  // 非采购单明细行跳过

      // 获取采购单明细行
      const oi = run.prepare(
        'SELECT * FROM purchase_order_items WHERE id = ? AND order_id = ?'
      ).get(line.po_item_id, po.id);
      if (!oi) continue;

      // 校验超收
      const remaining = oi.quantity - (oi.received_quantity || 0);
      if (line.quantity > remaining) {
        // 获取产品名称用于友好提示
        const product = run.prepare('SELECT name FROM warehouse_products WHERE id = ?').get(oi.product_id);
        const productName = product?.name || '产品#' + oi.product_id;
        throw new Error(
          `采购单品「${productName}」入库数量(${line.quantity})超过待收数量(${remaining})`
        );
      }

      // 回写 received_quantity 和 item_id
      run.prepare(`
        UPDATE purchase_order_items
        SET received_quantity = received_quantity + ?, item_id = ?
        WHERE id = ?
      `).run(line.quantity, line.item_id, line.po_item_id);
    }

    // 自动更新采购单状态
    const allItems = run.prepare('SELECT * FROM purchase_order_items WHERE order_id = ?').all(po.id);
    const allReceived = allItems.every(it => (it.received_quantity || 0) >= it.quantity);
    run.prepare('UPDATE purchase_orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(allReceived ? 'received' : 'partial_received', po.id);
  }
}
```

**设计要点**:
- 放在库存更新循环之后执行（先完成库存操作，再做采购单同步）
- 通过 `line.po_item_id` 精确关联到 `purchase_order_items.id`
- 超收时抛出异常回滚整个事务
- 语句全用 `run.prepare()` 确保在事务上下文中执行

---

### Step 7: 采购单详情API — 返回入库记录

**文件**: [`server/controllers/purchaseController.js`](server/controllers/purchaseController.js)，`getOrderDetail` 函数（约第229-263行）

在 `res.json()` 返回前（约第258行），增加 `warehouse_receipts` 查询：

```js
// 查询关联的仓库入库记录
const warehouseReceipts = db.prepare(`
  SELECT wo.order_no, wo.status as wo_status, wo.created_at as receipt_time,
         woi.item_id, woi.asset_barcode, woi.quantity as receipt_qty,
         wi.name as item_name, wi.unit
  FROM warehouse_orders wo
  JOIN warehouse_order_items woi ON woi.order_id = wo.id
  LEFT JOIN warehouse_items wi ON woi.item_id = wi.id
  WHERE wo.source_type = 'purchase'
    AND wo.source_ref = ?
    AND wo.status = 'confirmed'
  ORDER BY wo.created_at DESC, woi.id
`).all(order.order_no);

res.json({ code: 0, data: { ...order, items, warehouse_receipts: warehouseReceipts } });
```

---

### Step 8: 采购单详情页 — 展示入库物品列表

**文件**: [`client/src/views/purchase/PurchaseOrderForm.vue`](client/src/views/purchase/PurchaseOrderForm.vue)

在采购明细表格之后（约第150-154行 `</el-table>` / `</div>` 之间）、添加产品弹窗之前，增加「入库记录」卡片区域：

```html
<!-- 入库记录（仅非草稿状态显示） -->
<div v-if="order && order.status !== 'draft' && warehouseReceipts.length > 0" class="pof-card">
  <h3>📥 入库记录</h3>
  <el-table :data="warehouseReceipts" stripe size="small">
    <el-table-column prop="order_no" label="入库单号" width="180" />
    <el-table-column prop="item_name" label="物品" min-width="140" />
    <el-table-column prop="asset_barcode" label="资产条码" width="160" />
    <el-table-column prop="receipt_qty" label="数量" width="80" align="center">
      <template #default="{ row }">{{ row.receipt_qty }} {{ row.unit }}</template>
    </el-table-column>
    <el-table-column prop="receipt_time" label="入库时间" width="160" />
  </el-table>
</div>
<div v-else-if="order && order.status !== 'draft' && warehouseReceipts.length === 0" class="pof-card" style="text-align:center;color:#909399;padding:20px">
  暂无入库记录
</div>
```

**JS 部分**: 增加 `warehouseReceipts` 响应式变量，在 `fetchOrder()` 中从 `data.warehouse_receipts || []` 赋值。

---

### Step 9: 构建验证

前端构建确认无报错。

---

## 改动文件清单

| # | 文件 | 改动类型 |
|---|------|---------|
| 1 | [`server/db.js`](server/db.js) | ALTER TABLE 加列 |
| 2 | [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue) | `doAddItem` + `handleSaveDraft` + `handleConfirmAndGo` 加 `po_item_id` |
| 3 | [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js) | `createOrder` INSERT 加列 + 参数 |
| 4 | [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js) | `addOrderItem` INSERT 加列 + 解构参数 |
| 5 | [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js) | `confirmOrderTX` 增加采购单联动块 |
| 6 | [`server/controllers/purchaseController.js`](server/controllers/purchaseController.js) | `getOrderDetail` 查询入库记录 |
| 7 | [`client/src/views/purchase/PurchaseOrderForm.vue`](client/src/views/purchase/PurchaseOrderForm.vue) | 展示入库物品列表 + `warehouseReceipts` 变量 |

## 数据流总览

```mermaid
sequenceDiagram
    actor U as 仓库操作员
    participant OF as OrderForm.vue
    participant API as warehouseController
    participant DB as SQLite
    participant PO as purchase_orders

    U->>OF: 选择采购单 → 选择产品 → 扫码/填数量
    OF->>OF: doAddItem 存储 po_item_id
    U->>OF: 点击「确认入库」
    OF->>API: createOrder(status=confirmed)
    API->>DB: INSERT warehouse_orders + items (含 po_item_id)
    API->>API: confirmOrderTX
    Note over API: 逐行更新库存 + 审计日志
    API->>DB: UPDATE purchase_order_items.received_quantity
    API->>DB: 全收齐 → status='received'
    API->>DB: 未收齐 → status='partial_received'
    API-->>OF: 成功

    U->>OF: 查看采购单详情
    OF->>API: getOrderDetail
    API->>DB: JOIN warehouse_orders + items
    API-->>OF: items + warehouse_receipts
    OF->>OF: 渲染入库记录表格
```
