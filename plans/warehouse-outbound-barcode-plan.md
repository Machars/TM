# 出库单改进 & 销售模块 & 条形码生成 — 实施计划

## 概述

本计划涵盖三个主要需求：
1. **出库单选择物品弹窗为空** — 修复非采购单模式下物品下拉不显示的问题
2. **不同出入库类型对应不同流程** — 入库和出库都有差异化流程
3. **入库条形码生成与打印** — 入库时生成 Code128 条形码，支持打印张贴

---

## 数据结构流程图

```mermaid
graph TD
    subgraph 出库单
    OA[出库单 OrderForm] --> OB{source_type?}
    OB -->|borrow_out| OC[物品选择弹窗]
    OB -->|sale| OD[销售订单选择弹窗]
    OB -->|repair| OE[扫码模式弹窗]
    OB -->|scrap| OE
    OB -->|other_out| OC
    OC --> OC1[el-select: 仓库全部物品]
    OC --> OC2[数量/条码输入]
    OD --> OD1[选择未完成销售单]
    OD1 --> OD2[销售单产品列表]
    OD2 --> OD3[计数/计件切换]
    OE --> OE1[条码输入]
    OE1 --> OE2[数量=1 自动填入]
    end

    subgraph 入库单
    IA[入库单 OrderForm] --> IB{source_type?}
    IB -->|purchase| IC[采购单选择弹窗 - 已有]
    IB -->|borrow_in| ID[出库单选择弹窗 - 新增]
    IB -->|transfer| ID
    IB -->|return_repair| IE[物品选择弹窗]
    IB -->|other_in| IE
    ID --> ID1[选择已确认的借调/调拨出库单]
    ID1 --> ID2[出库单产品列表]
    ID2 --> ID3[计数/计件切换]
    IE --> IE1[el-select: 仓库全部物品]
    IE --> IE2[数量/条码输入]
    end

    subgraph 条形码生成
    F[入库确认] --> G{物品 tracking_mode?}
    G -->|quantity| H{barcode 列为空?}
    H -->|是| I[生成 Code128 条形码]
    H -->|否| J[保持现有条码]
    I --> K[保存到 warehouse_items.barcode]
    K --> L[前端展示+打印按钮]
    G -->|asset| M[条码已有-跳过]
    end
```

---

## 第一部分：入库类型差异化 — 借调入/迁移入库关联出库单

### 业务场景
- **借调入（borrow_in）**：A仓库做「借调出」出库单确认后，B仓库做「借调入」入库单时关联该出库单
- **迁移入库（transfer）**：A仓库做迁移出库单确认后，B仓库做迁移入库单时关联该出库单

```mermaid
sequenceDiagram
    participant A as A仓
    participant B as B仓
    A->>A: 创建出库单 borrow_out 确认
    B->>B: 创建入库单 borrow_in
    B->>Server: GET /warehouse/:id/pending-out-orders
    Server-->>B: 返回可关联的出库单列表
    B->>B: 选择出库单，加载产品列表
    B->>B: 选择产品，填入数量/条码
    B->>Server: 确认入库
    Server->>Server: confirmOrderTX 回写出库单 linked_in_quantity
```

### 1.1 数据库：新增两列
**文件**: [`server/db.js`](server/db.js:647)

```sql
-- 入库单明细关联出库单明细（借调入/迁移入库场景）
ALTER TABLE warehouse_order_items ADD COLUMN out_order_item_id INTEGER;
-- 出库单明细行跟踪已入库量（防止重复入库/超量入库）
ALTER TABLE warehouse_order_items ADD COLUMN linked_in_quantity REAL DEFAULT 0;
```

### 1.2 后端：新增「获取可关联的出库单」API
**文件**: [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js)

新增 `getPendingOutOrders`：
```js
exports.getPendingOutOrders = (req, res) => {
  try {
    const { id } = req.params;
    const list = db.prepare(`
      SELECT wo.*, w.name as warehouse_name, u.nickname as operator_nickname,
        (SELECT COUNT(*) FROM warehouse_order_items WHERE order_id = wo.id) as item_count
      FROM warehouse_orders wo
      LEFT JOIN warehouses w ON wo.warehouse_id = w.id
      LEFT JOIN users u ON wo.operator_id = u.id
      WHERE wo.type = 'out' AND wo.status = 'confirmed'
        AND (wo.source_type = 'borrow_out' OR wo.source_type = 'transfer')
        AND wo.warehouse_id != ?
      ORDER BY wo.created_at DESC
    `).all(id);
    res.json({ code: 0, data: { list } });
  } catch (err) {
    console.error('[warehouse.getPendingOutOrders]', err);
    res.status(500).json({ code: 500, message: '获取出库单列表失败' });
  }
};
```

### 1.3 路由注册
**文件**: [`server/routes/warehouse.js`](server/routes/warehouse.js:74)

```js
router.get('/:id/pending-out-orders', wc.getPendingOutOrders);
```

### 1.4 前端 API
**文件**: [`client/src/api/warehouse.js`](client/src/api/warehouse.js:74)

```js
getPendingOutOrders(warehouseId) { return request.get(`/warehouse/${warehouseId}/pending-out-orders`) }
```

### 1.5 前端：出库单选择弹窗（入库用）
**文件**: [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue:314)

在采购单选择弹窗后面新增出库单选择弹窗：
```html
<!-- 出库单选择弹窗（入库借调入/迁移关联用） -->
<el-dialog v-model="outOrderDialogVisible" title="选择已确认的出库单" width="700px" :close-on-click-modal="false">
  <el-table :data="pendingOutOrders" @row-click="onOutOrderSelected" highlight-current-row style="cursor:pointer">
    <el-table-column prop="order_no" label="出库单号" width="180" />
    <el-table-column prop="warehouse_name" label="来源仓库" min-width="140" />
    <el-table-column prop="source_type" label="类型" width="80" />
    <el-table-column prop="item_count" label="品种数" width="70" align="center" />
    <el-table-column prop="created_at" label="创建时间" width="110" />
  </el-table>
  <div v-if="pendingOutOrders.length === 0" style="text-align:center;padding:40px;color:#909399">
    暂无可关联的出库单
  </div>
  <template #footer>
    <el-button @click="outOrderDialogVisible = false">取消</el-button>
  </template>
</el-dialog>
```

状态变量：
```js
const outOrderDialogVisible = ref(false)
const pendingOutOrders = ref([])
const selectedOutOrderId = ref(null)
const outOrderItems = ref([])
```

### 1.6 `openAddItemDialog` 增加入库类型判断
```js
function openAddItemDialog() {
  // 重置表单...（同上）
  
  // ---- 入库类型判断 ----
  if (header.type === 'in') {
    const st = header.source_type
    if ((st === 'borrow_in' || st === 'transfer') && !selectedOutOrderId.value) {
      // 先弹出出库单选择弹窗
      openOutOrderDialog()
      return
    }
    if (selectedOutOrderId.value) {
      // 已关联出库单，类似采购单模式
      addItemMode.value = 'out-order'
      // 已有出库单产品列表，聚焦输入框
    } else if (selectedPOId.value) {
      addItemMode.value = 'po'
      nextTick(() => barcodeInput.value?.focus())
    } else {
      addItemMode.value = 'select'
      searchItems('')
    }
    addItemVisible.value = true
    return
  }

  // ---- 出库类型判断 ----
  const st = header.source_type
  if (st === 'repair' || st === 'scrap') {
    addItemMode.value = 'scan'
    // 打开时也要加载物品列表
    searchItems('')
  } else if (st === 'sale') {
    addItemMode.value = 'sale'
    openSaleOrderDialog()
    return
  } else {
    addItemMode.value = 'select'
    searchItems('')
  }
  addItemVisible.value = true
}
```

### 1.7 后端 `createOrder`/`addOrderItem` 支持 `out_order_item_id`
**文件**: [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js:1297)

```js
// createOrder INSERT
const insertItem = db.prepare(`
  INSERT INTO warehouse_order_items (order_id, item_id, asset_barcode, quantity, unit_price, remark, po_item_id, out_order_item_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

// addOrderItem
const { item_id, product_id, po_item_id = null, out_order_item_id = null, tracking_mode = 'quantity', ... } = req.body;
const result = db.prepare(`
  INSERT INTO warehouse_order_items (order_id, item_id, asset_barcode, quantity, unit_price, remark, po_item_id, out_order_item_id)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`).run(...)
```

### 1.8 `confirmOrderTX` 出库单联动块
**文件**: [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js:1263)

在采购单联动块之后新增：
```js
// ========== 出库单联动（入库借调入/迁移 — 回写 linked_in_quantity） ==========
if (order.type === 'in' && (order.source_type === 'borrow_in' || order.source_type === 'transfer') && order.source_ref) {
  const outOrder = run.prepare(
    "SELECT * FROM warehouse_orders WHERE order_no = ? AND type = 'out'"
  ).get(order.source_ref);
  if (outOrder) {
    if (outOrder.status !== 'confirmed') {
      throw new Error(`出库单「${order.source_ref}」尚未确认，无法入库`);
    }
    for (const line of items) {
      if (!line.out_order_item_id) continue;
      const ooi = run.prepare('SELECT * FROM warehouse_order_items WHERE id = ? AND order_id = ?')
        .get(line.out_order_item_id, outOrder.id);
      if (!ooi) continue;
      // 汇总其他入库单已关联此出库行的数量（防止重复入库）
      const linkedInQty = run.prepare(
        `SELECT COALESCE(SUM(quantity), 0) as total FROM warehouse_order_items 
         WHERE out_order_item_id = ? AND id != ?`
      ).get(line.out_order_item_id, line.id).total;
      const remaining = ooi.quantity - linkedInQty;
      if (line.quantity > remaining) {
        const item = run.prepare('SELECT name FROM warehouse_items WHERE id = ?').get(line.item_id);
        throw new Error(`出库单品「${item?.name || '#' + line.item_id}」入库数量(${line.quantity})超过待入数量(${remaining})`);
      }
      run.prepare(`UPDATE warehouse_order_items SET linked_in_quantity = linked_in_quantity + ? WHERE id = ?`)
        .run(line.quantity, line.out_order_item_id);
    }
    // 检查是否全部入库完毕
    const allOutItems = run.prepare('SELECT * FROM warehouse_order_items WHERE order_id = ?').all(outOrder.id);
    const allCompleted = allOutItems.every(it => (it.linked_in_quantity || 0) >= it.quantity);
    if (allCompleted) {
      run.prepare(`UPDATE warehouse_orders SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
        .run(outOrder.id);
    }
  }
}
```

### 1.9 前端 `handleSaveDraft`/`handleConfirmAndGo` 携带 `out_order_item_id`
**文件**: [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue:654)

```js
items: items.value.map(it => ({
  item_id: it.item_id,
  product_id: it.product_id || undefined,
  po_item_id: it.po_item_id || undefined,
  out_order_item_id: it.out_order_item_id || undefined,
  tracking_mode: it.tracking_mode || 'quantity',
  // ...
}))
```

---

## 第二部分：修复出库单物品选择（物品列表为空）

### 根因
[`searchItems`](client/src/views/warehouse/OrderForm.vue:496) 在 `query` 为空时直接 `return`，而 `el-select` 使用 `remote` 模式时不主动加载数据。

### 2.1 修改 `searchItems` — 移除空查询检查
**文件**: [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue:496)

```js
async function searchItems(query) {
  itemSearching.value = true
  try {
    const res = await warehouseApi.getItems(warehouseId, { keyword: query || '', pageSize: 200 })
    searchItemOptions.value = res.data.list || []
  } catch { /* handled */ } finally { itemSearching.value = false }
}
```

### 2.2 修改 `el-select` 模板 — 去掉 `remote` 属性
**文件**: [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue:243)

改为纯 `filterable`，本地过滤：
```html
<el-select
  v-model="addItemForm.item_id"
  placeholder="搜索物品名称"
  filterable
  style="width:100%"
  @change="onItemSelected"
>
```

### 2.3 `openAddItemDialog` 自动预加载
在 `addItemVisible.value = true` 前调用 `searchItems('')`（已在 1.6 整合）。

---

## 第三部分：出入库类型差异化流程

### 模式汇总

| type | source_type | addItemMode | 行为 |
|------|------------|-------------|------|
| in | purchase | po | 采购单选择→产品列表→计数/计件 |
| in | borrow_in | out-order | 出库单选择→产品列表→计数/计件 |
| in | transfer | out-order | 出库单选择→产品列表→计数/计件 |
| in | return_repair | select | 仓库全部物品→数量/条码 |
| in | other_in | select | 仓库全部物品→数量/条码 |
| out | borrow_out | select | 仓库全部物品→数量/条码 |
| out | sale | sale | 销售单选择→产品列表→计数/计件 |
| out | repair | scan | 选物品+扫条码→数量固定=1 |
| out | scrap | scan | 选物品+扫条码→数量固定=1 |
| out | other_out | select | 仓库全部物品→数量/条码 |

### 3.1 模式状态变量
```js
const addItemMode = ref('select')  // select | scan | po | sale | out-order
```

### 3.2 弹窗模板分支设计
- `v-if="selectedPOId"` → 采购单模式（已有）
- `v-else-if="addItemMode === 'sale'"` → 销售单模式（复用 PO 模式结构）
- `v-else-if="addItemMode === 'out-order'"` → 出库单关联模式（复用 PO 模式结构）
- `v-else-if="addItemMode === 'scan'"` → 扫码模式（选物品+输条码）
- `v-else` → 通用物品选择模式（原有 `v-else` 分支）

### 3.3 `doAddItem` 扫码模式扩展
```js
if (addItemMode.value === 'scan') {
  if (!addItemForm.item_id) { ElMessage.warning('请选择物品'); return }
  if (!addItemForm.asset_barcode.trim()) { ElMessage.warning('请扫描/输入条码'); return }
  const s = selectedSearchItem.value
  const dup = items.value.find(it => it.asset_barcode === addItemForm.asset_barcode.trim())
  if (dup) { ElMessage.warning('该条码已在明细中'); return }
  
  items.value.push({
    item_id: s.id,
    item_name: s.name,
    unit: s.unit || '件',
    tracking_mode: s.tracking_mode || 'quantity',
    stock_qty: s.quantity,
    asset_barcode: addItemForm.asset_barcode.trim(),
    quantity: 1,
    unit_price: 0,
    remark: addItemForm.remark || ''
  })
  addItemVisible.value = false
  // 重置扫码输入框
  addItemForm.asset_barcode = ''
  addItemForm.item_id = null
  selectedSearchItem.value = null
  nextTick(() => barcodeInput.value?.focus())
  ElMessage.success('已添加明细行')
  return
}
```

---

## 第四部分：简单销售模块

### 4.1 数据库建表
**文件**: [`server/db.js`](server/db.js:647)

```sql
CREATE TABLE IF NOT EXISTS sales_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  order_no TEXT NOT NULL UNIQUE,
  customer_name TEXT DEFAULT '',
  status TEXT DEFAULT 'draft',
  total_amount REAL DEFAULT 0,
  expected_date TEXT DEFAULT '',
  operator_id INTEGER,
  remark TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS sales_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  product_id INTEGER,
  item_id INTEGER,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL DEFAULT 0,
  unit TEXT DEFAULT '',
  shipped_quantity REAL DEFAULT 0,
  remark TEXT DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES sales_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES warehouse_products(id) ON DELETE SET NULL,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE SET NULL
);
```

### 4.2 销售模块后端控制器
**新建文件**: `server/controllers/salesController.js`

- `generateOrderNo()` — `SO-20260520-001` 格式
- `getOrders(req, res)` — 列表（分页，按仓库筛选）
- `createOrder(req, res)` — 创建（草稿/确认 + 明细行）
- `getOrderDetail(req, res)` — 详情（含明细行）
- `updateOrder(req, res)` — 更新
- `cancelOrder(req, res)` — 作废
- `deleteOrder(req, res)` — 删除
- `addOrderItem / updateOrderItem / deleteOrderItem` — 明细行 CRUD
- `getPendingOrders(req, res)` — 未出库完成的销售单

### 4.3 路由
**新建文件**: `server/routes/sales.js`

```js
const router = require('express').Router();
const sc = require('../controllers/salesController');
router.get('/orders', sc.getOrders);
router.post('/orders', sc.createOrder);
router.get('/orders/:id', sc.getOrderDetail);
router.put('/orders/:id', sc.updateOrder);
router.post('/orders/:id/cancel', sc.cancelOrder);
router.delete('/orders/:id', sc.deleteOrder);
router.post('/orders/:id/items', sc.addOrderItem);
router.put('/orders/:id/items/:oiId', sc.updateOrderItem);
router.delete('/orders/:id/items/:oiId', sc.deleteOrderItem);
router.get('/pending-orders', sc.getPendingOrders);
module.exports = router;
```

在 [`server/index.js`] 注册：`app.use('/api/sales', require('./routes/sales'))`

### 4.4 前端 API
**新建文件**: `client/src/api/sales.js`

```js
import request from './request'
export const salesApi = {
  getOrders(params) { return request.get('/sales/orders', { params }) },
  createOrder(data) { return request.post('/sales/orders', data) },
  getOrderDetail(id) { return request.get(`/sales/orders/${id}`) },
  updateOrder(id, data) { return request.put(`/sales/orders/${id}`, data) },
  cancelOrder(id) { return request.post(`/sales/orders/${id}/cancel`) },
  deleteOrder(id) { return request.delete(`/sales/orders/${id}`) },
  addOrderItem(orderId, data) { return request.post(`/sales/orders/${orderId}/items`, data) },
  updateOrderItem(orderId, oiId, data) { return request.put(`/sales/orders/${orderId}/items/${oiId}`, data) },
  deleteOrderItem(orderId, oiId) { return request.delete(`/sales/orders/${orderId}/items/${oiId}`) },
  getPendingOrders(params) { return request.get('/sales/pending-orders', { params }) }
}
```

### 4.5 前端页面
**新建文件**: `client/src/views/sales/SalesOrderList.vue`
- 表格：单号、客户、金额、状态、日期
- 搜索过滤 + 新建按钮

**新建文件**: `client/src/views/sales/SalesOrderForm.vue`
- 客户名称、预期日期、备注
- 产品选择（从仓库物品）→ 明细行表格
- 显示 `shipped_quantity`（已出库量）
- 草稿保存 / 确认

### 4.6 路由 + 菜单
- **新建**: `client/src/router/modules/sales.js`
- **注册**: [`client/src/router/index.js`](client/src/router/index.js)
- **菜单**: [`modules.config.json`](modules.config.json) + [`SideMenu.vue`](client/src/components/SideMenu.vue)

### 4.7 出库单关联销售订单
**文件**: [`server/db.js`](server/db.js) — `ALTER TABLE warehouse_order_items ADD COLUMN so_item_id INTEGER;`

**前端** — 出库单 `source_type === 'sale'` 时弹出销售单选择弹窗（复用 PO 模式结构）。

**后端** — [`confirmOrderTX`](server/controllers/warehouseController.js) 在出库分支新增销售单联动块：
```js
if (order.type === 'out' && order.source_type === 'sale' && order.source_ref) {
  const so = run.prepare('SELECT * FROM sales_orders WHERE order_no = ?').get(order.source_ref);
  if (so) {
    for (const line of items) {
      if (!line.so_item_id) continue;
      const sl = run.prepare('SELECT * FROM sales_order_items WHERE id = ? AND order_id = ?')
        .get(line.so_item_id, so.id);
      if (!sl) continue;
      const remaining = sl.quantity - (sl.shipped_quantity || 0);
      if (line.quantity > remaining) {
        throw new Error(`销售单品出库数量(${line.quantity})超过待出数量(${remaining})`);
      }
      run.prepare('UPDATE sales_order_items SET shipped_quantity = shipped_quantity + ? WHERE id = ?')
        .run(line.quantity, line.so_item_id);
    }
    const allItems = run.prepare('SELECT * FROM sales_order_items WHERE order_id = ?').all(so.id);
    const allShipped = allItems.every(it => (it.shipped_quantity || 0) >= it.quantity);
    run.prepare('UPDATE sales_orders SET status = ? WHERE id = ?')
      .run(allShipped ? 'shipped' : 'confirmed', so.id);
  }
}
```

---

## 第五部分：入库条形码生成

### 5.1 安装 jsbarcode
```bash
cd client && npm install jsbarcode
```

### 5.2 前端条形码组件
**新建文件**: `client/src/components/BarcodeDisplay.vue`

```vue
<template>
  <div class="barcode-wrapper">
    <svg ref="barcodeSvg"></svg>
    <div class="barcode-text">{{ code }}</div>
    <el-button size="small" @click="printBarcode">🖨️ 打印条码</el-button>
  </div>
</template>
<script setup>
import { ref, onMounted } from 'vue'
import JsBarcode from 'jsbarcode'

const props = defineProps({ code: { type: String, required: true } })
const barcodeSvg = ref(null)

onMounted(() => {
  if (barcodeSvg.value && props.code) {
    JsBarcode(barcodeSvg.value, props.code, {
      format: 'CODE128',
      width: 2,
      height: 60,
      displayValue: true,
      fontSize: 14,
      margin: 10
    })
  }
})

function printBarcode() {
  const svgHtml = barcodeSvg.value?.parentElement?.innerHTML || ''
  const win = window.open('', '_blank')
  win.document.write(`<html><body style="text-align:center;padding:20px">${svgHtml}</body></html>`)
  win.document.close()
  win.print()
}
</script>
```

### 5.3 入库确认时自动生成条码
**文件**: [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js:1195)

在 `confirmOrderTX` 入库分支末尾增加：
```js
// 数量型物品入库：无条码则自动生成 Code128 条形码
if (order.type === 'in' && item.tracking_mode !== 'asset' && !item.barcode) {
  const barcode = `TM${order.warehouse_id}${String(line.item_id).padStart(6, '0')}${Date.now().toString(36).toUpperCase()}`
  run.prepare('UPDATE warehouse_items SET barcode = ? WHERE id = ?')
    .run(barcode, line.item_id)
}
```

### 5.4 前端展示与打印
- 在 [`ItemDetail.vue`](client/src/views/warehouse/ItemDetail.vue) 的物品信息卡片中，显示条码（使用 `BarcodeDisplay` 组件）
- 在 [`WarehouseDetail.vue`](client/src/views/warehouse/WarehouseDetail.vue) 的物品列表中，条码列可点击预览/打印
- 入库单确认后，列表页或详情页提示可打印条形码

---

## 实施步骤清单（按执行顺序）

### 第一步：入库类型差异化 — 借调入/迁移入库关联出库单
- [ ] 1.1 [`server/db.js`](server/db.js) — `warehouse_order_items` 加 `out_order_item_id` + `linked_in_quantity` 列
- [ ] 1.2 [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js) — 新增 `getPendingOutOrders` API
- [ ] 1.3 [`server/routes/warehouse.js`](server/routes/warehouse.js) — 注册 `GET /:id/pending-out-orders`
- [ ] 1.4 [`client/src/api/warehouse.js`](client/src/api/warehouse.js) — 新增 `getPendingOutOrders`
- [ ] 1.5 [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue) — 新增出库单选择弹窗 + 状态变量
- [ ] 1.6 [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js) — `createOrder`/`addOrderItem` INSERT 加 `out_order_item_id`
- [ ] 1.7 [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js) — `confirmOrderTX` 出库单联动块

### 第二步：出库物品选择修复
- [ ] 2.1 修改 [`searchItems`](client/src/views/warehouse/OrderForm.vue:496) — 移除空查询检查
- [ ] 2.2 修改 [`el-select`](client/src/views/warehouse/OrderForm.vue:243) — 去掉 `remote` 和 `remote-method`

### 第三步：出入库类型差异化流程（前端整合）
- [ ] 3.1 新增 `addItemMode` 状态变量（select/scan/po/sale/out-order）
- [ ] 3.2 修改 `openAddItemDialog` — 整合入库+出库所有类型判断
- [ ] 3.3 重写添加物品弹窗模板 — 多模式分支
- [ ] 3.4 修改 `doAddItem` — 支持扫码模式 + 出库单关联模式
- [ ] 3.5 `handleSaveDraft`/`handleConfirmAndGo` 携带 `out_order_item_id`

### 第四步：销售模块（数据库+后端）
- [ ] 4.1 [`server/db.js`](server/db.js) — 建 `sales_orders` + `sales_order_items` 表
- [ ] 4.2 新建 `server/controllers/salesController.js` — 全部 CRUD + getPendingOrders
- [ ] 4.3 新建 `server/routes/sales.js` — 路由
- [ ] 4.4 [`server/index.js`] — 挂载 `/api/sales`

### 第五步：销售模块（前端）
- [ ] 5.1 新建 `client/src/api/sales.js` — API 封装
- [ ] 5.2 [`client/src/api/index.js`] — 导出 `salesApi`
- [ ] 5.3 新建 `client/src/views/sales/SalesOrderList.vue` — 列表页
- [ ] 5.4 新建 `client/src/views/sales/SalesOrderForm.vue` — 表单页
- [ ] 5.5 新建 `client/src/router/modules/sales.js` — 路由
- [ ] 5.6 [`client/src/router/index.js`] — 注册路由
- [ ] 5.7 [`modules.config.json`](modules.config.json) + [`SideMenu.vue`](client/src/components/SideMenu.vue) — 菜单

### 第六步：出库单关联销售订单
- [ ] 6.1 [`server/db.js`](server/db.js) — `warehouse_order_items` 加 `so_item_id`
- [ ] 6.2 [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue) — 销售单选择弹窗
- [ ] 6.3 [`server/controllers/warehouseController.js`](server/controllers/warehouseController.js) — `confirmOrderTX` 销售单联动块

### 第七步：入库条形码生成
- [ ] 7.1 `cd client && npm install jsbarcode`
- [ ] 7.2 新建 `client/src/components/BarcodeDisplay.vue`
- [ ] 7.3 [`confirmOrderTX`](server/controllers/warehouseController.js:1195) — 入库时自动生成条码
- [ ] 7.4 [`ItemDetail.vue`](client/src/views/warehouse/ItemDetail.vue) — 显示 + 打印按钮
- [ ] 7.5 [`WarehouseDetail.vue`](client/src/views/warehouse/WarehouseDetail.vue) — 条码列可预览

### 第八步：构建验证
- [ ] 8.1 `npm run build` — 确认零错误

---

## 架构决策记录

| 决策 | 理由 |
|------|------|
| 物品选择去 remote 化 | 仓库物品量级不大（< 500），本地 filterable 响应更快 |
| 销售模块独立建表 | 销售有独立业务生命周期，不宜与出库单耦合 |
| 条形码存 warehouse_items.barcode | 一个物品一个条码，入库时生成，之后出入库扫同一个 |
| 返厂/报废用扫码模式 | 这两种业务通常逐件操作，扫码最自然 |
| 借调入关联出库单 | A仓出→B仓入，入库单必须关联来源出库单，linked_in_quantity 防重复入库 |
| 三向关联列 | po_item_id=采购, so_item_id=销售, out_order_item_id=出库单，各不冲突 |
