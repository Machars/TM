# 仓储四表分离重构计划

## 设计目标

将当前 [`warehouse_items`](../server/db.js:373) 单表拆分为四个职责清晰的表：

| 层 | 表 | 作用域 | 职责 |
|----|-----|--------|------|
| ① | `warehouse_brands` | 全局 | 品牌库：格力、华为、公牛... |
| ② | `warehouse_products` | 按仓库 | 产品目录（型号级定义） |
| ③ | `warehouse_items` | 按仓库 | 某仓库某产品的库存状态 |
| ④ | `warehouse_asset_items` | 按仓库 | 逐件资产实物（已有，基本不变） |

## 数据流

```
warehouse_brands (全局)
       │
       ▼
warehouse_products (仓库+品牌+分类+型号信息)
       │
       ▼
warehouse_items (仓库+产品引用+库存数量/库位/状态...)
       │
       └── warehouse_asset_items (逐件条码，asset模式)
       └── warehouse_records (出入库记录)
       └── warehouse_batches (批次)
```

## ER 图

```mermaid
erDiagram
    warehouses ||--o{ warehouse_products : "1:N 每个仓库的产品目录"
    warehouse_brands ||--o{ warehouse_products : "1:N 品牌下产品"
    warehouse_categories ||--o{ warehouse_products : "1:N 分类下产品"
    warehouse_products ||--o{ warehouse_items : "1:N 产品库存记录"
    warehouses ||--o{ warehouse_items : "1:N"
    warehouse_items ||--o{ warehouse_asset_items : "1:N 逐件"
    warehouse_items ||--o{ warehouse_records : "1:N"
    warehouse_items ||--o{ warehouse_batches : "1:N"

    warehouse_brands {
        int id PK
        string name "品牌名称"
        string description "品牌描述"
        string logo_url "logo地址"
    }

    warehouse_products {
        int id PK
        int warehouse_id FK
        int brand_id FK
        int category_id FK
        string name "产品名称"
        string model "型号"
        string spec "规格"
        string description "描述"
        string image_url "图片"
        string barcode "SKU条码"
        string unit "基本单位"
        string measure_type "计量方式"
        string created_at
    }

    warehouse_items {
        int id PK
        int warehouse_id FK
        int product_id FK "替代原category_id/name/brand..."
        real quantity "当前库存"
        string location "库位"
        string shelf_no "货架号"
        string status "状态"
        real value "估值"
        real min_stock "最低库存"
        string sub_unit "子单位"
        real sub_unit_ratio "换算率"
        string keeper_name "保管人"
        string acquired_date "获取日期"
        string tracking_mode "管理方式"
        string remarks "备注"
    }
```

## 实施步骤

### 第一步：数据库变更（server/db.js）

1. **创建 `warehouse_brands` 表**
   ```sql
   CREATE TABLE IF NOT EXISTS warehouse_brands (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     name TEXT NOT NULL,
     description TEXT DEFAULT '',
     logo_url TEXT DEFAULT '',
     created_at DATETIME DEFAULT CURRENT_TIMESTAMP
   );
   ```

2. **创建 `warehouse_products` 表**
   ```sql
   CREATE TABLE IF NOT EXISTS warehouse_products (
     id INTEGER PRIMARY KEY AUTOINCREMENT,
     warehouse_id INTEGER NOT NULL,
     brand_id INTEGER,
     category_id INTEGER,
     name TEXT NOT NULL,
     model TEXT DEFAULT '',
     spec TEXT DEFAULT '',
     description TEXT DEFAULT '',
     image_url TEXT DEFAULT '',
     barcode TEXT DEFAULT '',
     unit TEXT DEFAULT '件',
     measure_type TEXT DEFAULT 'count',
     created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
     FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
     FOREIGN KEY (brand_id) REFERENCES warehouse_brands(id) ON DELETE SET NULL,
     FOREIGN KEY (category_id) REFERENCES warehouse_categories(id) ON DELETE SET NULL
   );
   ```

3. **修改 `warehouse_items`**：添加 `product_id` 字段，保留旧字段以便迁移
   ```sql
   ALTER TABLE warehouse_items ADD COLUMN product_id INTEGER;
   ```

4. **旧数据自动迁移**（在 db.js 初始化后执行）：
   - 步骤 A：提取所有唯一品牌名 → INSERT INTO warehouse_brands
   - 步骤 B：提取所有唯一的 (warehouse_id, brand, model, name) 组合 → INSERT INTO warehouse_products
   - 步骤 C：更新 warehouse_items.product_id 关联到对应 product
   - 步骤 D：验证迁移完整性（所有 item 都有 product_id）
   - 注：旧字段（brand, model, spec, image_url, measure_type, category_id 在 item 表上）暂时保留，待前端完全切换后再清理

### 第二步：后端 — 品牌管理 API

**路由**（新增）：
```
GET    /api/warehouse/brands          — 品牌列表
POST   /api/warehouse/brands          — 新增品牌
PUT    /api/warehouse/brands/:bid     — 编辑品牌
DELETE /api/warehouse/brands/:bid     — 删除品牌（检查是否有产品引用）
```

**控制器函数**：`getBrands`, `createBrand`, `updateBrand`, `deleteBrand`

### 第三步：后端 — 产品管理 API

**路由**（新增，仓库作用域）：
```
GET    /api/warehouse/:id/products          — 产品列表
GET    /api/warehouse/:id/products/:pid     — 产品详情
POST   /api/warehouse/:id/products          — 新增产品
PUT    /api/warehouse/:id/products/:pid     — 编辑产品
DELETE /api/warehouse/:id/products/:pid     — 删除产品（检查是否有库存引用）
```

**控制器函数**：`getProducts`, `getProductDetail`, `createProduct`, `updateProduct`, `deleteProduct`

### 第四步：后端 — 物品管理 API 修改

**修改 `getItems`**：
- 查询改为 JOIN `warehouse_products` 和 `warehouse_brands`，提取品牌/型号/规格/计量方式
- 返回格式保持兼容：仍然返回 brand, model, spec, measure_type, image_url 等字段（从 product 连表获取）
- 搜索 keyword 增加匹配 brand.name, product.model, product.spec

**修改 `createItem`**：
- 入参新增 `product_id`（必填或从已有产品选择）
- 或者支持两种模式：选已有产品 OR 输入产品信息自动创建 product 再创建 item
- 推荐：前端先选产品 → 传 product_id → 创建 item

**修改 `updateItem`**：
- 产品关联字段（brand/model/spec 等）改为在 product 层面修改
- item 层面只更新库存相关字段

**修改 `getItemDetail`**：JOIN products 和 brands 获取完整信息

### 第五步：前端 — 品牌管理页面

**新建文件**：`client/src/views/warehouse/BrandManage.vue`
- 品牌列表表格（名称、描述、logo）
- 新增/编辑对话框
- 删除确认（提示：删除品牌会级联置空产品品牌引用）
- 路由：`/warehouse/brands`

### 第六步：前端 — 产品管理功能

**方案**：不单独创建产品管理页面，将产品管理集成到 `WarehouseDetail.vue` 中：
- 在仓库详情页增加"产品目录"Tab 或 section
- 产品卡片/表格：显示品牌·型号·规格·图片
- 产品表单：选择品牌、分类、填写型号规格、上传图片、设置计量方式和基本单位
- 产品可以绑定 SKU 条码（逐件管理模式下共用此条码？还是资产条码独立？→ 资产条码独立，SKU 条码属于产品）

### 第七步：前端 — WarehouseDetail.vue 改造

**物品表单变更**：
- 移除品牌/型号/规格/图片/计量方式字段（这些移到产品）
- 新增"产品选择器"：下拉搜索已有产品，或点击"+"新建产品
- 保留：库存、库位、状态、估值、保管人、最低库存、管理方式等

**表格列变更**：
- "物品信息"列展示逻辑不变，但数据来源改为 item.product.brand / item.product.model 等

**详情弹窗变更**：
- 展示关联产品完整信息（品牌、型号、规格、图片）

### 第八步：前后端联调 & 构建验证

- 更新前端 API 文件（`client/src/api/warehouse.js`）
- `npm run build` 构建验证
- 后端语法检查

## 迁移策略

旧数据迁移在 `server/db.js` 中自动执行，伪代码：

```javascript
// 迁移函数
function migrateToFourTable() {
  // 1. 提取品牌
  const brands = db.prepare(
    "SELECT DISTINCT brand FROM warehouse_items WHERE brand != '' AND brand IS NOT NULL"
  ).all();
  for (const b of brands) {
    db.prepare("INSERT OR IGNORE INTO warehouse_brands (name) VALUES (?)").run(b.brand);
  }

  // 2. 为每个仓库的每种物品创建 product
  const items = db.prepare("SELECT * FROM warehouse_items WHERE product_id IS NULL").all();
  for (const item of items) {
    const brandRow = db.prepare("SELECT id FROM warehouse_brands WHERE name = ?").get(item.brand);
    const result = db.prepare(`
      INSERT INTO warehouse_products (warehouse_id, brand_id, category_id, name, model, spec, description, image_url, barcode, unit, measure_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(item.warehouse_id, brandRow?.id || null, item.category_id, item.name, item.model, item.spec, item.description || '', item.image_url, item.barcode || '', item.unit, item.measure_type);

    // 3. 关联
    db.prepare("UPDATE warehouse_items SET product_id = ? WHERE id = ?").run(result.lastInsertRowid, item.id);
  }
}
```

## 文件变更清单

| 文件 | 操作 |
|------|------|
| `server/db.js` | 新增 brands/products 建表 + 数据迁移 + item.product_id |
| `server/controllers/warehouseController.js` | 新增品牌CRUD + 产品CRUD + 修改物品CRUD |
| `server/routes/warehouse.js` | 新增品牌路由 + 产品路由 |
| `client/src/api/warehouse.js` | 新增品牌API + 产品API + 物品API适配 |
| `client/src/views/warehouse/BrandManage.vue` | **新建** — 品牌管理页面 |
| `client/src/views/warehouse/WarehouseDetail.vue` | 物品表单/表格/详情改造为引用产品 |
| `client/src/router/modules/warehouse.js` | 新增品牌管理路由 |

## 注意事项

1. **向后兼容**：旧字段保留在 warehouse_items 表中，迁移后不影响已有功能
2. **删除保护**：删除产品前检查是否被 warehouse_items 引用
3. **分类归属**：分类从 product 层面关联还是 item 层面？→ 产品层面（同一产品在同一仓库属于同一分类）
4. **逐件管理**：asset_items 仍然关联 item_id，不变
5. **SKU 条码**：产品级别有一个 SKU 条码（型号共用），逐件资产各有独立条码
