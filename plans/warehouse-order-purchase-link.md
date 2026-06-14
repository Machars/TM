# 仓库 OrderForm — 采购单关联入库改造方案

## 交互流程

```mermaid
flowchart TD
    A[新建入库单] --> B[选择类型: 入库单]
    B --> C[选择来源: 采购入库]
    C --> D{关联单号: 点击选择按钮}
    D --> E[弹出: 未完成采购单列表弹窗]
    E --> F[选择某个采购单 → 确认]
    F --> G[source_ref 填入订单号, 清空已有明细行]
    G --> H[点击 '+ 添加物品']
    H --> I[弹出: 添加物品弹窗]
    I --> J[物品下拉: 只显示该采购单的产品]
    J --> K[选择物品 → 显示计数/计件 勾选项]
    K --> L{计件?}
    L -- 计数 --> M[填写数量/单价 → 添加]
    L -- 计件 --> N[扫码输入框自动聚焦, 每扫一个码保存一行临时记录]
    N --> O[点击保存 → 关闭弹窗]
    M --> O
    O --> P[明细表: 每行一个条码/物品, 含条码列和删除按钮]
```

## 改造文件清单

### 1. 后端新增 API

| 文件 | 操作 |
|------|------|
| [`server/controllers/purchaseController.js`](server/controllers/purchaseController.js) | 新增 `getPendingOrders` — 返回状态为 pending/partial_received 的采购单（简化列表，按 warehouse_id 过滤） |
| [`server/routes/purchase.js`](server/routes/purchase.js) | 注册 `GET /purchase/pending-orders` |

**`getPendingOrders` API 设计**：
- 请求: `GET /api/purchase/pending-orders?warehouse_id=1`
- 响应: `{ code: 0, data: { list: [{ id, order_no, supplier_name, status, item_count, created_at }] } }`
- 查询条件: `po.status IN ('pending', 'partial_received') AND po.warehouse_id = ?`

### 2. 前端 API 层

| 文件 | 操作 |
|------|------|
| [`client/src/api/purchase.js`](client/src/api/purchase.js) | 新增 `getPendingOrders(params)` |

### 3. 前端 OrderForm.vue — 关联采购单弹窗

改造 [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue)：

#### 3.1 单据头「关联单号」字段改造

```
原: <el-input v-model="header.source_ref" placeholder="采购单号/迁移单号等" />

新: <el-input v-model="header.source_ref" placeholder="采购单号/迁移单号等" :disabled="!!header.source_ref">
       <template #append>
         <el-button @click="openPODialog" :disabled="header.source_type !== 'purchase'">
           选择
         </el-button>
       </template>
     </el-input>
     <el-button v-if="header.source_ref" text type="danger" @click="clearPO">
       清除关联
     </el-button>
```

#### 3.2 采购单选择弹窗

```html
<el-dialog v-model="poDialogVisible" title="选择未完成采购单" width="650px">
  <el-table :data="pendingOrders" @row-click="onPOSelected" highlight-current-row>
    <el-table-column prop="order_no" label="采购单号" width="180" />
    <el-table-column prop="supplier_name" label="供应商" />
    <el-table-column prop="status" label="状态" width="90">
      <template #default="{ row }">
        <el-tag :type="row.status === 'pending' ? 'warning' : 'info'">
          {{ row.status === 'pending' ? '待收货' : '部分收货' }}
        </el-tag>
      </template>
    </el-table-column>
    <el-table-column prop="item_count" label="品种数" width="70" />
    <el-table-column prop="created_at" label="创建时间" width="110" />
  </el-table>
</el-dialog>
```

#### 3.3 `onPOSelected` 行为

1. 设置 `header.source_ref = row.order_no`
2. 保存 `selectedPOId = row.id`
3. 调用 `purchaseApi.getOrderDetail(row.id)` 获取采购单详情，缓存 `poItems`（采购单明细行列表）
4. 清空 `items.value = []`（已有明细行）
5. 关闭弹窗

#### 3.4 添加物品弹窗 — 按采购单过滤

当 `selectedPOId` 存在时，物品下拉不再 remote search 仓库物品，而是直接展示采购单内未收齐的产品：

```html
<el-form-item v-if="selectedPOId" label="采购单品">
  <el-select v-model="addItemForm.po_item_id" placeholder="选择采购单产品">
    <el-option v-for="pi in poItems" :key="pi.id"
      :label="`${pi.product_name} (${pi.unit}) 待收:${pi.quantity - pi.received_quantity}/${pi.quantity}`"
      :value="pi.id"
    />
  </el-select>
</el-form-item>
```

选中采购单产品后显示：
- **计数/计件 勾选框**: `<el-switch v-model="addItemForm.is_asset" active-text="计件" inactive-text="计数" />`
- **计数模式**: 数量输入框（max=剩余待收数量）+ 单价
- **计件模式**: 扫码区域（见下节）

**非采购单场景**（selectedPOId 为空）：保持现有 remote search 仓库物品逻辑不变。

#### 3.5 计件模式 — 扫码逐行保存

```html
<template v-if="addItemForm.is_asset">
  <!-- 已扫条码列表（临时行） -->
  <div v-for="(bc, idx) in scannedBarcodes" :key="idx"
    style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
    <el-tag type="success">{{ bc }}</el-tag>
    <el-button text type="danger" size="small" @click="scannedBarcodes.splice(idx,1)">删除</el-button>
  </div>
  
  <!-- 扫码输入框（自动聚焦） -->
  <el-form-item label="扫码">
    <el-input
      ref="barcodeInput"
      v-model="currentBarcode"
      placeholder="扫描或输入条码，回车保存"
      @keyup.enter="addBarcode"
    >
      <template #append>
        <el-button @click="addBarcode">保存</el-button>
      </template>
    </el-input>
  </el-form-item>
  <div style="color:#909399;font-size:12px">
    已扫描 {{ scannedBarcodes.length }} / 待收 {{ addItemForm.max_qty }}
  </div>
</template>
```

**JS 逻辑**：
```js
const currentBarcode = ref('')
const scannedBarcodes = ref([])
const barcodeInput = ref(null)

function addBarcode() {
  const bc = currentBarcode.value.trim()
  if (!bc) return
  if (scannedBarcodes.value.includes(bc)) {
    ElMessage.warning('该条码已扫描')
    return
  }
  if (scannedBarcodes.value.length >= addItemForm.max_qty) {
    ElMessage.warning(`最多扫描 ${addItemForm.max_qty} 个条码`)
    return
  }
  scannedBarcodes.value.push(bc)
  currentBarcode.value = ''
  // 重新聚焦
  nextTick(() => barcodeInput.value?.focus())
}
```

#### 3.6 `doAddItem` — 保存到明细表

**计件模式**：每个条码一行
```js
for (const bc of scannedBarcodes.value) {
  items.value.push({
    item_id: poItem.warehouse_item_id,  // 或新建关联
    item_name: poItem.product_name,
    unit: poItem.unit,
    tracking_mode: 'asset',
    asset_barcode: bc,
    quantity: 1,
    unit_price: addItemForm.unit_price,
    remark: addItemForm.remark
  })
}
```

**计数模式**：一行
```js
items.value.push({
  item_id: poItem.warehouse_item_id,
  item_name: poItem.product_name,
  unit: poItem.unit,
  tracking_mode: 'quantity',
  asset_barcode: '',
  quantity: addItemForm.quantity,
  unit_price: addItemForm.unit_price,
  remark: addItemForm.remark
})
```

#### 3.7 明细表显示调整

现有明细表已支持 asset_barcode 列（lines 100-114），无需大改。只需确保：
- 计件行（tracking_mode='asset'）在资产条码列显示条码，数量列固定显示 ×1
- 计数行正常显示

#### 3.8 「清除关联」按钮

```js
function clearPO() {
  header.source_ref = ''
  selectedPOId.value = null
  poItems.value = []
  items.value = []
}
```

### 4. 非采购单兼容性

当 `header.source_type !== 'purchase'` 或未选择采购单时：
- 关联单号保持普通文本输入框（现有行为）
- 添加物品保持现有 remote search 仓库物品逻辑
- 不显示计数/计件开关（因为仓库物品已有 tracking_mode 属性）

## 实施步骤

| # | 内容 | 文件 |
|---|------|------|
| 1 | 后端 API: `getPendingOrders` | [`server/controllers/purchaseController.js`](server/controllers/purchaseController.js) |
| 2 | 路由注册 `GET /purchase/pending-orders` | [`server/routes/purchase.js`](server/routes/purchase.js) |
| 3 | 前端 API: `getPendingOrders` | [`client/src/api/purchase.js`](client/src/api/purchase.js) |
| 4 | OrderForm 单据头: 关联采购单弹窗 + 清除按钮 | [`client/src/views/warehouse/OrderForm.vue`](client/src/views/warehouse/OrderForm.vue) |
| 5 | OrderForm 添加物品弹窗: 采购单模式（过滤产品 + 计数/计件 + 扫码） | 同上 |
| 6 | OrderForm JS: 所有新逻辑（onPOSelected, addBarcode, doAddItem, clearPO） | 同上 |
| 7 | 构建验证 | 全量 |
