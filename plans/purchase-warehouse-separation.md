# 采购与仓库职责分离方案

## 设计决策

| 决策点 | 选择 |
|--------|------|
| 入库关联采购单 | **可选** — 调拨、赠送等自由入库不强制关联 |
| tracking_mode | **库管入库时决定** — 计数/计件由收货人根据实物判断 |
| 入库交互 | **方案B** — 从采购单详情页进入，弹出逐行入库弹窗，调仓库 API |

## 架构原则

```
采购 -> 只下单 (pending) -> 不碰库存
仓库 -> 入库/出库 (唯一库存入口) -> 可选关联采购单 -> 自动回写 received_qty + 状态
```

---

## 实施步骤

### 步骤1：采购模块 — 移除所有库存写操作

| 文件 | 操作 |
|------|------|
| `server/controllers/purchaseController.js` | 删除 `receiveLineTX`(140-264) |
| `server/controllers/purchaseController.js` | 删除 `receiveOrder`(432-466) |
| `server/controllers/purchaseController.js` | 删除 `receiveLine`(468-497) |
| `server/routes/purchase.js` | 删除 `POST /orders/:id/receive` |
| `server/routes/purchase.js` | 删除 `POST /orders/:id/receive-line` |
| `client/src/api/purchase.js` | 删除 `receiveOrder()` 和 `receiveLine()` |
| `client/src/views/purchase/PurchaseOrderList.vue` | 移除「收货」按钮(55-60) + `handleReceive`(174-181) |
| `client/src/views/purchase/PurchaseOrderForm.vue` | 移除逐行收货弹窗(215-285) |
| `client/src/views/purchase/PurchaseOrderForm.vue` | 移除 `receiveVisible`/`receiveLines`/`openReceiveDialog`/`resetReceive`/`autoBarcodePreview`/`doReceiveLine`(563-638) |
| `client/src/views/purchase/PurchaseOrderForm.vue` | 改按钮：「保存并待收货」→「提交采购单」，`handlePending` 不再调用 `receiveOrder`，仅设置 pending |
| `client/src/views/purchase/PurchaseOrderForm.vue` | 移除 `receiving` ref 及相关调用 |

### 步骤2：仓库模块 — 新增「关联采购单入库」API

**新增 API**：`POST /api/warehouse/purchase/receive`

参数：
```js
{
  order_id: 1,
  lines: [
    {
      oi_id: 5,
      tracking_mode: 'quantity' | 'asset',
      receiving_qty: 20,           // 计数模式
      asset_barcodes: ['BC001', ...], // 计件模式
      batch_no: '',                // 可选
    }
  ]
}
```

后端逻辑（放在 `warehouseController.js` 新函数 `receivePurchaseOrder`）：
1. 校验 `purchase_orders` 存在且状态可收货
2. 遍历 `lines`，校验每行的 `received_quantity + receiving_qty <= quantity`
3. 调用已有的库存写入逻辑（计数→`addRecord` 模式，计件→`scanIn` 模式）
4. 每行入库后：`UPDATE purchase_order_items SET received_quantity += ?, tracking_mode = ?, item_id = ?`
5. 更新 `purchase_orders.status`：全部收齐→`received`，部分→`partial_received`

**重要**：不重复 `receiveLineTX` 的代码，而是重构为可复用的核心逻辑。

### 步骤3：前端 — 采购单详情页「入库」按钮

`PurchaseOrderForm.vue`（只读状态）：
- 「📥 逐行收货」按钮 → 改为「📥 入库」按钮
- 点击打开逐行入库弹窗（复用之前已有的弹窗模板逻辑，但调 `warehouseApi.receivePurchaseOrder()`）
- 弹窗内容：逐行显示，每行可选择计数/计件

### 步骤4：前端 API 层

`client/src/api/warehouse.js` 新增：
```js
receivePurchaseOrder(data) {
  return request.post('/warehouse/purchase/receive', data)
}
```

`client/src/api/purchase.js` 删除：
- `receiveOrder(id)`
- `receiveLine(id, data)`

---

## 采购单状态流转

```
draft ──(采购员提交)──→ pending ──(仓库入库,自动)──→ partial_received ──(仓库入库,自动)──→ received
```

`received` 和 `partial_received` 由仓库入库 API 自动设置，无需人工操作。
