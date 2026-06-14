# 仓库模块架构调整计划

## 一、用户分析评估

### 1. 批次 — ✅ 保留，不作大改
批次是制造业溯源概念（如"某品牌某型号某批次瑕疵召回"），当前 `warehouse_batches` 表关联 `item_id` 的设计合理。暂不调整。

### 2. 安装信息归属 — ✅ 用户判断正确
当前错误地将 `installer_name`（安装师傅）和 `install_date`（安装日期）存储在 `warehouse_asset_items` 表中，这是不对的：
- **`install_location`**（安装位置）→ 属于物品位置信息，应保留在资产表中 ✔
- **`installer_name`**（安装师傅）→ 属于安装模块，仓库不应管"谁装的"
- **`install_date`**（安装日期）→ 属于安装模块，仓库不应管"什么时候装的"

**结论**：从 `warehouse_asset_items` 移除 `installer_name` 和 `install_date`，保留 `install_location`。

### 3. 出入库来源/去向 — ✅ 需要新增
当前只有 `type: 'in'/'out'`，缺乏业务语义。应预定义枚举：

| 方向 | 类型 | 标识 | 说明 |
|------|------|------|------|
| 入库 | 采购入库 | `purchase` | 关联采购单（预留） |
| 入库 | 迁移入库 | `transfer` | 从别的仓库搬迁过来 |
| 入库 | 借调入 | `borrow_in` | 从外部借入 |
| 入库 | 返厂回库 | `return_repair` | 维修完毕返回 |
| 入库 | 其他入库 | `other_in` | |
| 出库 | 销售出库 | `sale` | 卖出去（预留销售模块） |
| 出库 | 借调出 | `borrow_out` | 借给外部 |
| 出库 | 返厂维修 | `repair` | 送厂维修（预留售后模块） |
| 出库 | 报废 | `scrap` | |
| 出库 | 其他出库 | `other_out` | |

### 4. 出入库单据（单据头+明细行）— ✅ 核心架构升级
当前 `warehouse_records` 是扁平结构：一次操作一条记录、一个物品。
实际业务中一次出入库往往涉及多个物品，需要引入两层结构：

```mermaid
erDiagram
    warehouse_orders ||--o{ warehouse_order_items : contains
    warehouse_orders {
        int id PK
        int warehouse_id FK
        string order_no "单据号，如IO-20260512-0001"
        string type "in 入库 / out 出库"
        string source_type "来源类型枚举"
        string source_ref "关联单号（采购单/迁移单等）"
        string target_person "经手人"
        int operator_id FK
        string remark
        string status "draft/confirmed"
        datetime created_at
    }
    warehouse_order_items {
        int id PK
        int order_id FK
        int item_id FK
        string asset_barcode "逐件管理的条码（数量管理模式可为空）"
        real quantity "本次出入库数量"
        real unit_price "单价"
        string remark
    }
```

- 旧的 `warehouse_records` 保留为审计日志（每次出入库操作仍然写入一条库存变动记录）
- 新的出入库流程：创建订单 → 逐行添加物品 → 确认出/入库（扣减/增加库存 + 写审计日志）

---

## 二、任务清单

### 阶段1：安装字段修正

- [ ] **1.1** 数据库：从 `warehouse_asset_items` 移除 `installer_name`、`install_date` 列
  - 新增 migration 将这两列设默认值或删除（保留数据安全，可先不 DROP，改为不再写入/读取）
  - `install_location` 保留不变

- [ ] **1.2** 后端：`scanOut` 控制器不再写入 `installer_name`、`install_date`
  - 移除 `req.body` 中的对应解构
  - UPDATE 语句移除这两列

- [ ] **1.3** 后端：`updateAssetItem` 控制器移除 `installer_name`、`install_date` 支持

- [ ] **1.4** 前端 `ItemDetail.vue`：资产清单表格移除"安装人"和"安装日期"列，保留"安装位置"列

- [ ] **1.5** 前端 `ItemDetail.vue`：资产编辑弹窗移除安装人、安装日期字段，保留安装位置

- [ ] **1.6** 前端 `ItemDetail.vue`：出库安装弹窗重命名为"出库位置确认"，只保留安装位置和备注

### 阶段2：出入库来源/去向枚举 ✅ 已完成

- [x] **2.1** 后端：定义枚举常量文件 `server/constants/warehouse.js`
  ```js
  const IN_SOURCE_TYPES = { purchase: '采购入库', transfer: '迁移入库', borrow_in: '借调入', return_repair: '返厂回库', other_in: '其他入库' }
  const OUT_DEST_TYPES = { sale: '销售出库', borrow_out: '借调出', repair: '返厂维修', scrap: '报废', other_out: '其他出库' }
  ```

- [x] **2.2** 数据库：`warehouse_records` 添加 `source_type` 字段（过渡方案，后续迁移到 orders 表）

- [x] **2.3** 后端：`addRecord` / `scanIn` / `scanOut` 控制器接收并存储 `source_type`

- [x] **2.4** 前端 `WarehouseDetail.vue`：数量型出入库弹窗添加来源/去向下拉选择

- [x] **2.5** 前端 `ItemDetail.vue`：扫码出入库添加来源/去向选择

- [x] **2.6** 前端 `BarcodeScanner.vue`：支持 `sourceType` prop 传递

- [x] **API** `GET /warehouse/source-types` 返回枚举选项供前端下拉使用

### 阶段3：出入库单据架构（单据头 + 明细行）

- [ ] **3.1** 数据库：创建 `warehouse_orders` 表
  ```sql
  CREATE TABLE IF NOT EXISTS warehouse_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    warehouse_id INTEGER NOT NULL,
    order_no TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL CHECK(type IN ('in','out')),
    source_type TEXT DEFAULT '',
    source_ref TEXT DEFAULT '',
    target_person TEXT DEFAULT '',
    operator_id INTEGER NOT NULL,
    status TEXT DEFAULT 'confirmed' CHECK(status IN ('draft','confirmed','cancelled')),
    remark TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
    FOREIGN KEY (operator_id) REFERENCES users(id)
  )
  ```

- [ ] **3.2** 数据库：创建 `warehouse_order_items` 表
  ```sql
  CREATE TABLE IF NOT EXISTS warehouse_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    item_id INTEGER NOT NULL,
    asset_barcode TEXT DEFAULT '',
    quantity REAL NOT NULL DEFAULT 0,
    unit_price REAL DEFAULT 0,
    remark TEXT DEFAULT '',
    FOREIGN KEY (order_id) REFERENCES warehouse_orders(id) ON DELETE CASCADE,
    FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE CASCADE
  )
  ```

- [ ] **3.3** 后端：创建订单 CRUD API
  - `POST /warehouse/:id/orders` — 创建出入库单
  - `GET /warehouse/:id/orders` — 单据列表
  - `GET /warehouse/:id/orders/:orderId` — 单据详情（含明细行）
  - `PUT /warehouse/:id/orders/:orderId` — 编辑单据（仅 draft 状态）
  - `POST /warehouse/:id/orders/:orderId/confirm` — 确认出入库（扣减/增加库存 + 写审计日志）
  - `DELETE /warehouse/:id/orders/:orderId` — 删除单据（仅 draft 状态）

- [ ] **3.4** 后端：确认出入库逻辑（核心业务）
  - 遍历 `order_items`，逐行：
    - 库存校验（出库时检查是否够）
    - 更新 `warehouse_items.quantity`
    - 逐件管理物品：更新 `warehouse_asset_items.status`
    - 写入 `warehouse_records` 审计日志
  - 使用 `db.transaction()` 保证原子性
  - 记录 `before_quantity` / `after_quantity`

- [ ] **3.5** 前端 `WarehouseDetail.vue`：新增"创建出入库单"入口（替代当前的直接出入库弹窗）

- [ ] **3.6** 前端：创建 `OrderForm.vue` — 出入库单据表单页
  - 单据头：类型、来源/去向、经手人、备注
  - 明细表格：逐行添加物品（搜索+选择）、条码、数量、单价
  - 提交后进入确认流程

- [ ] **3.7** 前端 API 层：新增 `warehouse.js` 订单相关 API 方法

### 阶段4：前端 UI 整合

- [ ] **4.1** 路由：添加出入库单相关路由
  - `/admin/warehouse/:id/orders` — 单据列表
  - `/admin/warehouse/:id/orders/new` — 新建单据
  - `/admin/warehouse/:id/orders/:orderId` — 单据详情

- [ ] **4.2** 旧的独立出入库弹窗改为创建单据的快捷入口（过渡方案）

- [ ] **4.3** 单据详情页展示明细行 + 库存变动结果

---

## 三、执行顺序

```
阶段1（安装字段修正）→ 阶段2（枚举）→ 阶段3（单据架构）→ 阶段4（UI整合）
```

- 阶段1 和 阶段2 相对独立、影响面小，可先完成
- 阶段3 是核心架构变更，涉及新表、新 API、新业务流程
- 阶段4 依赖阶段3

---

## 四、向后兼容

- 旧的 `warehouse_records` 表保留，所有新操作仍然写入审计日志
- 旧的 `addRecord` / `scanIn` / `scanOut` API 保留，但改为内部创建隐含单据 + 自动确认
- 旧的出入库弹窗在 `WarehouseDetail.vue` 中暂时保留，但标记为"快速出入库"（相当于创建一个单行、自动确认的单据）

