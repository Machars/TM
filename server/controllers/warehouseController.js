const db = require('../db');
const { IN_SOURCE_TYPES, OUT_DEST_TYPES, IN_SOURCE_OPTIONS, OUT_DEST_OPTIONS } = require('../constants/warehouse');

// ==================== 仓库 CRUD ====================

exports.list = (req, res) => {
  try {
    const { page = 1, pageSize = 10, keyword = '' } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE 1=1';
    const params = [];

    if (keyword) {
      where += ' AND (w.name LIKE ? OR w.code LIKE ? OR w.location LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }

    const countSql = `SELECT COUNT(*) as total FROM warehouses w ${where}`;
    const { total } = db.prepare(countSql).get(...params);

    const dataSql = `
      SELECT w.*, u.nickname as owner_nickname,
        (SELECT COUNT(*) FROM warehouse_items wi WHERE wi.warehouse_id = w.id) as item_count,
        (SELECT COUNT(*) FROM warehouse_items wi WHERE wi.warehouse_id = w.id AND wi.min_stock > 0 AND wi.quantity <= wi.min_stock) as low_stock_count
      FROM warehouses w
      LEFT JOIN users u ON w.owner_id = u.id
      ${where}
      ORDER BY w.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const list = db.prepare(dataSql).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[warehouse.list]', err);
    res.status(500).json({ code: 500, message: '获取仓库列表失败' });
  }
};

exports.detail = (req, res) => {
  try {
    const { id } = req.params;
    const warehouse = db.prepare(`
      SELECT w.*, u.nickname as owner_nickname
      FROM warehouses w
      LEFT JOIN users u ON w.owner_id = u.id
      WHERE w.id = ?
    `).get(id);

    if (!warehouse) {
      return res.status(404).json({ code: 404, message: '仓库不存在' });
    }

    const itemCount = db.prepare('SELECT COUNT(*) as count FROM warehouse_items WHERE warehouse_id = ?').get(id).count;
    const categoryCount = db.prepare('SELECT COUNT(*) as count FROM warehouse_categories WHERE warehouse_id = ?').get(id).count;
    const lowStockCount = db.prepare('SELECT COUNT(*) as count FROM warehouse_items WHERE warehouse_id = ? AND min_stock > 0 AND quantity <= min_stock').get(id).count;

    res.json({
      code: 0,
      data: { ...warehouse, item_count: itemCount, category_count: categoryCount, low_stock_count: lowStockCount }
    });
  } catch (err) {
    console.error('[warehouse.detail]', err);
    res.status(500).json({ code: 500, message: '获取仓库详情失败' });
  }
};

exports.create = (req, res) => {
  try {
    const { name, code, location = '', description = '', owner_id } = req.body;
    if (!name || !code) {
      return res.status(400).json({ code: 400, message: '仓库名称和编码不能为空' });
    }

    const existing = db.prepare('SELECT id FROM warehouses WHERE code = ?').get(code);
    if (existing) {
      return res.status(400).json({ code: 400, message: '仓库编码已存在' });
    }

    const result = db.prepare(`
      INSERT INTO warehouses (name, code, location, description, owner_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(name, code, location, description, owner_id || req.user.id);

    res.json({ code: 0, message: '仓库创建成功', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('[warehouse.create]', err);
    res.status(500).json({ code: 500, message: '创建仓库失败' });
  }
};

exports.update = (req, res) => {
  try {
    const { id } = req.params;
    const { name, code, location, description, owner_id } = req.body;

    const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(id);
    if (!warehouse) {
      return res.status(404).json({ code: 404, message: '仓库不存在' });
    }

    if (code && code !== warehouse.code) {
      const existing = db.prepare('SELECT id FROM warehouses WHERE code = ? AND id != ?').get(code, id);
      if (existing) return res.status(400).json({ code: 400, message: '仓库编码已存在' });
    }

    db.prepare(`
      UPDATE warehouses SET
        name = COALESCE(?, name), code = COALESCE(?, code),
        location = COALESCE(?, location), description = COALESCE(?, description),
        owner_id = COALESCE(?, owner_id)
      WHERE id = ?
    `).run(name || null, code || null, location !== undefined ? location : null,
      description !== undefined ? description : null,
      owner_id !== undefined ? owner_id : null, id);

    res.json({ code: 0, message: '仓库更新成功' });
  } catch (err) {
    console.error('[warehouse.update]', err);
    res.status(500).json({ code: 500, message: '更新仓库失败' });
  }
};

exports.remove = (req, res) => {
  try {
    const { id } = req.params;
    const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(id);
    if (!warehouse) return res.status(404).json({ code: 404, message: '仓库不存在' });
    const itemCount = db.prepare('SELECT COUNT(*) as cnt FROM warehouse_items WHERE warehouse_id = ?').get(id).cnt;
    if (itemCount > 0) return res.status(400).json({ code: 400, message: `仓库下有 ${itemCount} 件物品，请先清空` });
    db.prepare('DELETE FROM warehouses WHERE id = ?').run(id);
    res.json({ code: 0, message: '仓库已删除' });
  } catch (err) {
    console.error('[warehouse.remove]', err);
    res.status(500).json({ code: 500, message: '删除仓库失败' });
  }
};

// ==================== 低库存预警 ====================

exports.getLowStockItems = (req, res) => {
  try {
    const { id } = req.params;
    const list = db.prepare(`
      SELECT wi.*, wc.name as category_name,
        wp.name as product_name, wp.model, wp.spec, wb.name as brand
      FROM warehouse_items wi
      LEFT JOIN warehouse_categories wc ON wi.category_id = wc.id
      LEFT JOIN warehouse_products wp ON wi.product_id = wp.id
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      WHERE wi.warehouse_id = ? AND wi.min_stock > 0 AND wi.quantity <= wi.min_stock
      ORDER BY wi.quantity ASC
    `).all(id);
    res.json({ code: 0, data: list });
  } catch (err) {
    console.error('[warehouse.getLowStockItems]', err);
    res.status(500).json({ code: 500, message: '获取低库存物品失败' });
  }
};

// ==================== 分类管理 ====================

exports.getCategories = (req, res) => {
  try {
    const { id } = req.params;
    const list = db.prepare(`
      SELECT c.*, (SELECT COUNT(*) FROM warehouse_items wi WHERE wi.category_id = c.id) as item_count
      FROM warehouse_categories c WHERE c.warehouse_id = ?
      ORDER BY c.sort_order ASC, c.id ASC
    `).all(id);
    res.json({ code: 0, data: list });
  } catch (err) {
    console.error('[warehouse.getCategories]', err);
    res.status(500).json({ code: 500, message: '获取分类列表失败' });
  }
};

exports.createCategory = (req, res) => {
  try {
    const { id } = req.params;
    const { name, description = '', sort_order = 0 } = req.body;
    if (!name) return res.status(400).json({ code: 400, message: '分类名称不能为空' });
    const result = db.prepare('INSERT INTO warehouse_categories (warehouse_id, name, description, sort_order) VALUES (?, ?, ?, ?)').run(id, name, description, sort_order);
    res.json({ code: 0, message: '分类创建成功', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('[warehouse.createCategory]', err);
    res.status(500).json({ code: 500, message: '创建分类失败' });
  }
};

exports.updateCategory = (req, res) => {
  try {
    const { id, cid } = req.params;
    const { name, description, sort_order } = req.body;
    const cat = db.prepare('SELECT * FROM warehouse_categories WHERE id = ? AND warehouse_id = ?').get(cid, id);
    if (!cat) return res.status(404).json({ code: 404, message: '分类不存在' });
    db.prepare(`UPDATE warehouse_categories SET name = COALESCE(?, name), description = COALESCE(?, description), sort_order = COALESCE(?, sort_order) WHERE id = ?`)
      .run(name || null, description !== undefined ? description : null, sort_order !== undefined ? sort_order : null, cid);
    res.json({ code: 0, message: '分类更新成功' });
  } catch (err) {
    console.error('[warehouse.updateCategory]', err);
    res.status(500).json({ code: 500, message: '更新分类失败' });
  }
};

exports.deleteCategory = (req, res) => {
  try {
    const { id, cid } = req.params;
    const cat = db.prepare('SELECT * FROM warehouse_categories WHERE id = ? AND warehouse_id = ?').get(cid, id);
    if (!cat) return res.status(404).json({ code: 404, message: '分类不存在' });
    db.prepare('DELETE FROM warehouse_categories WHERE id = ?').run(cid);
    res.json({ code: 0, message: '分类已删除' });
  } catch (err) {
    console.error('[warehouse.deleteCategory]', err);
    res.status(500).json({ code: 500, message: '删除分类失败' });
  }
};

// ==================== 物品管理 ====================

/**
 * 同步物品库存：逐件管理模式从 asset_items 计数
 */
function syncItemQuantity(warehouseId, itemId) {
  const item = db.prepare('SELECT tracking_mode FROM warehouse_items WHERE id = ?').get(itemId);
  if (!item || item.tracking_mode !== 'asset') return;

  const inCount = db.prepare(
    "SELECT COUNT(*) as cnt FROM warehouse_asset_items WHERE warehouse_id = ? AND item_id = ? AND status = 'in'"
  ).get(warehouseId, itemId).cnt;

  db.prepare('UPDATE warehouse_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(inCount, itemId);
}

exports.getItems = (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, pageSize = 10, keyword = '', category_id = '', status = '', low_stock = '' } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE wi.warehouse_id = ?';
    const params = [id];

    if (keyword) {
      where += ' AND (wi.name LIKE ? OR wi.code LIKE ? OR wp.name LIKE ? OR wp.model LIKE ? OR wp.spec LIKE ? OR wb.name LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }
    if (category_id) { where += ' AND wp.category_id = ?'; params.push(Number(category_id)); }
    if (status) { where += ' AND wi.status = ?'; params.push(status); }
    if (low_stock === '1') { where += ' AND wi.min_stock > 0 AND wi.quantity <= wi.min_stock'; }

    const countSql = `SELECT COUNT(*) as total FROM warehouse_items wi LEFT JOIN warehouse_products wp ON wi.product_id = wp.id LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id ${where}`;
    const { total } = db.prepare(countSql).get(...params);

    const dataSql = `
      SELECT wi.*, wc.name as category_name, u.nickname as creator_nickname,
        wp.name as product_name, wp.model, wp.spec, wp.image_url, wp.measure_type, wp.unit as product_unit,
        wb.name as brand,
        CASE WHEN wi.min_stock > 0 AND wi.quantity <= wi.min_stock THEN 1 ELSE 0 END as is_low_stock
      FROM warehouse_items wi
      LEFT JOIN warehouse_products wp ON wi.product_id = wp.id
      LEFT JOIN warehouse_categories wc ON wp.category_id = wc.id
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      LEFT JOIN users u ON wi.created_by = u.id
      ${where}
      ORDER BY wi.updated_at DESC
      LIMIT ? OFFSET ?
    `;
    const list = db.prepare(dataSql).all(...params, Number(pageSize), offset);

    // 兼容旧字段名（前端可能引用 brand/model/spec/measure_type/user_url 等）
    const mapped = list.map(row => ({
      ...row,
      // 名称用回 wi.name（保持向后兼容），product_name 保留产品原名称
      category_name: row.category_name || '',
      brand: row.brand || '',
      model: row.model || '',
      spec: row.spec || '',
      image_url: row.image_url || '',
      measure_type: row.measure_type || 'count',
      unit: row.product_unit || row.unit || '件'
    }));

    res.json({ code: 0, data: { list: mapped, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[warehouse.getItems]', err);
    res.status(500).json({ code: 500, message: '获取物品列表失败' });
  }
};

exports.getItemByBarcode = (req, res) => {
  try {
    const { id } = req.params;
    const { barcode } = req.query;

    if (!barcode) {
      return res.status(400).json({ code: 400, message: '请提供条码' });
    }

    // 先在逐件资产表中查找
    const assetItem = db.prepare(`
      SELECT a.*, wi.name as item_name, wi.code as item_code, wi.tracking_mode,
        wp.unit, wc.name as category_name
      FROM warehouse_asset_items a
      LEFT JOIN warehouse_items wi ON a.item_id = wi.id
      LEFT JOIN warehouse_products wp ON wi.product_id = wp.id
      LEFT JOIN warehouse_categories wc ON wp.category_id = wc.id
      WHERE a.warehouse_id = ? AND a.asset_barcode = ?
    `).get(id, barcode);

    if (assetItem) {
      return res.json({
        code: 0,
        data: {
          ...assetItem,
          found_by: 'asset',
          item: {
            id: assetItem.item_id,
            name: assetItem.item_name,
            code: assetItem.item_code,
            unit: assetItem.unit,
            category_name: assetItem.category_name,
            tracking_mode: assetItem.tracking_mode
          }
        }
      });
    }

    // 再按物品自身 SKU 条码查找（数量管理模式，条码属于 item 个体）
    const item = db.prepare(`
      SELECT wi.*, wc.name as category_name, wb.name as brand, wp.model, wp.spec, wp.unit as product_unit
      FROM warehouse_items wi
      LEFT JOIN warehouse_products wp ON wi.product_id = wp.id
      LEFT JOIN warehouse_categories wc ON wp.category_id = wc.id
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      WHERE wi.warehouse_id = ? AND wi.barcode = ?
    `).get(id, barcode);

    if (item) {
      return res.json({
        code: 0,
        data: {
          ...item,
          found_by: 'sku',
          item: {
            id: item.id,
            name: item.name,
            code: item.code,
            unit: item.product_unit || item.unit,
            category_name: item.category_name,
            tracking_mode: item.tracking_mode
          }
        }
      });
    }

    res.json({ code: 0, data: null });
  } catch (err) {
    console.error('[warehouse.getItemByBarcode]', err);
    res.status(500).json({ code: 500, message: '查找条码失败' });
  }
};

exports.getItemDetail = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const item = db.prepare(`
      SELECT wi.*, wc.name as category_name, u.nickname as creator_nickname,
        wp.name as product_name, wp.model, wp.spec, wp.image_url, wp.measure_type, wp.unit as product_unit,
        wb.name as brand
      FROM warehouse_items wi
      LEFT JOIN warehouse_products wp ON wi.product_id = wp.id
      LEFT JOIN warehouse_categories wc ON wp.category_id = wc.id
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      LEFT JOIN users u ON wi.created_by = u.id
      WHERE wi.id = ? AND wi.warehouse_id = ?
    `).get(itemId, id);

    if (!item) {
      return res.status(404).json({ code: 404, message: '物品不存在' });
    }

    const recordCount = db.prepare('SELECT COUNT(*) as cnt FROM warehouse_records WHERE item_id = ?').get(itemId).cnt;

    const mapped = {
      ...item,
      brand: item.brand || '',
      model: item.model || '',
      spec: item.spec || '',
      image_url: item.image_url || '',
      measure_type: item.measure_type || 'count',
      unit: item.product_unit || item.unit || '件',
      is_low_stock: item.min_stock > 0 && item.quantity <= item.min_stock,
      record_count: recordCount
    };

    const assetItems = db.prepare(`
      SELECT * FROM warehouse_asset_items WHERE warehouse_id = ? AND item_id = ?
      ORDER BY status ASC, id ASC
    `).all(id, itemId);

    const batches = db.prepare(`
      SELECT * FROM warehouse_batches WHERE item_id = ?
      ORDER BY expiry_date ASC, id ASC
    `).all(itemId);

    res.json({ code: 0, data: { ...mapped, asset_items: assetItems, batches } });
  } catch (err) {
    console.error('[warehouse.getItemDetail]', err);
    res.status(500).json({ code: 500, message: '获取物品详情失败' });
  }
};

exports.createItem = (req, res) => {
  try {
    const { id } = req.params;
    const {
      product_id,
      quantity = 0,
      location = '',
      status = 'normal', acquired_date = '',
      keeper_name = '', remarks = '',
      min_stock = 0,
      sub_unit = '', sub_unit_ratio = 1,
      shelf_no = '', tracking_mode = 'quantity'
    } = req.body;

    if (!product_id) {
      return res.status(400).json({ code: 400, message: '请选择产品型号' });
    }

    const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(id);
    if (!warehouse) {
      return res.status(404).json({ code: 404, message: '仓库不存在' });
    }

    // 产品名称和单位从产品型号继承（不再支持自动创建 product）
    const product = db.prepare('SELECT name, unit FROM warehouse_products WHERE id = ?').get(product_id);
    if (!product) {
      return res.status(404).json({ code: 404, message: '产品型号不存在' });
    }
    const itemName = product.name;
    const itemUnit = req.body.unit || product.unit || '件';

    // 逐件管理模式初始 quantity 从 asset_items 计算，创建时不强制
    const result = db.prepare(`
      INSERT INTO warehouse_items
        (warehouse_id, product_id, name, code, description, quantity,
         unit, location, status, acquired_date, keeper_name, remarks, created_by,
         min_stock, sub_unit, sub_unit_ratio, shelf_no, tracking_mode)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, product_id, itemName, '', '',
      tracking_mode === 'asset' ? 0 : quantity,
      itemUnit,
      location, status, acquired_date, keeper_name, remarks, req.user.id,
      min_stock, sub_unit, sub_unit_ratio, shelf_no, tracking_mode);

    res.json({ code: 0, message: '物品添加成功', data: { id: result.lastInsertRowid, product_id: product_id, name: itemName } });
  } catch (err) {
    console.error('[warehouse.createItem]', err);
    res.status(500).json({ code: 500, message: '添加物品失败' });
  }
};

exports.updateItem = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const {
      product_id, name, code, description,
      quantity, unit, location, status,
      acquired_date, keeper_name, remarks,
      min_stock,
      sub_unit, sub_unit_ratio,
      shelf_no, tracking_mode
    } = req.body;

    const item = db.prepare('SELECT * FROM warehouse_items WHERE id = ? AND warehouse_id = ?').get(itemId, id);
    if (!item) {
      return res.status(404).json({ code: 404, message: '物品不存在' });
    }

    db.prepare(`
      UPDATE warehouse_items SET
        product_id = COALESCE(?, product_id), name = COALESCE(?, name),
        code = COALESCE(?, code), description = COALESCE(?, description),
        quantity = COALESCE(?, quantity), unit = COALESCE(?, unit),
        location = COALESCE(?, location), status = COALESCE(?, status),
        acquired_date = COALESCE(?, acquired_date),
        keeper_name = COALESCE(?, keeper_name), remarks = COALESCE(?, remarks),
        min_stock = COALESCE(?, min_stock),
        sub_unit = COALESCE(?, sub_unit), sub_unit_ratio = COALESCE(?, sub_unit_ratio),
        shelf_no = COALESCE(?, shelf_no), tracking_mode = COALESCE(?, tracking_mode),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      product_id !== undefined ? product_id : null, name || null,
      code !== undefined ? code : null, description !== undefined ? description : null,
      quantity !== undefined ? quantity : null, unit !== undefined ? unit : null,
      location !== undefined ? location : null, status || null,
      acquired_date !== undefined ? acquired_date : null,
      keeper_name !== undefined ? keeper_name : null, remarks !== undefined ? remarks : null,
      min_stock !== undefined ? min_stock : null,
      sub_unit !== undefined ? sub_unit : null, sub_unit_ratio !== undefined ? sub_unit_ratio : null,
      shelf_no !== undefined ? shelf_no : null, tracking_mode !== undefined ? tracking_mode : null,
      itemId
    );

    res.json({ code: 0, message: '物品更新成功' });
  } catch (err) {
    console.error('[warehouse.updateItem]', err);
    res.status(500).json({ code: 500, message: '更新物品失败' });
  }
};

exports.deleteItem = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const item = db.prepare('SELECT * FROM warehouse_items WHERE id = ? AND warehouse_id = ?').get(itemId, id);
    if (!item) {
      return res.status(404).json({ code: 404, message: '物品不存在' });
    }
    db.prepare('DELETE FROM warehouse_items WHERE id = ?').run(itemId);
    res.json({ code: 0, message: '物品已删除' });
  } catch (err) {
    console.error('[warehouse.deleteItem]', err);
    res.status(500).json({ code: 500, message: '删除物品失败' });
  }
};

// ==================== 逐件资产管理 ====================

// 获取物品的所有资产条目
exports.getAssetItems = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const { status: filterStatus = '', page = 1, pageSize = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE warehouse_id = ? AND item_id = ?';
    const params = [id, itemId];
    if (filterStatus) { where += ' AND status = ?'; params.push(filterStatus); }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM warehouse_asset_items ${where}`).get(...params);
    const list = db.prepare(`
      SELECT a.*
      FROM warehouse_asset_items a
      ${where}
      ORDER BY a.status ASC, a.shelf_no ASC, a.id ASC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[warehouse.getAssetItems]', err);
    res.status(500).json({ code: 500, message: '获取资产列表失败' });
  }
};

// 更新单个资产条目（手动设置库位/备注/状态）
exports.updateAssetItem = (req, res) => {
  try {
    const { id, itemId, aid } = req.params;
    const { status, shelf_no, install_location, remark } = req.body;

    const asset = db.prepare('SELECT * FROM warehouse_asset_items WHERE id = ? AND warehouse_id = ? AND item_id = ?')
      .get(aid, id, itemId);
    if (!asset) {
      return res.status(404).json({ code: 404, message: '资产条目不存在' });
    }

    db.prepare(`
      UPDATE warehouse_asset_items SET
        status = COALESCE(?, status), shelf_no = COALESCE(?, shelf_no),
        install_location = COALESCE(?, install_location), remark = COALESCE(?, remark),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(status || null, shelf_no !== undefined ? shelf_no : null,
      install_location !== undefined ? install_location : null,
      remark !== undefined ? remark : null, aid);

    syncItemQuantity(id, itemId);
    res.json({ code: 0, message: '资产条目更新成功' });
  } catch (err) {
    console.error('[warehouse.updateAssetItem]', err);
    res.status(500).json({ code: 500, message: '更新资产条目失败' });
  }
};

// ==================== 逐件扫码出入库 ====================

/**
 * 逐件扫码入库：每扫一个条码就入库一件
 * - 如果 asset_barcode 已存在且状态为 out/damaged/lost，则改为 in
 * - 如果 asset_barcode 不存在，则自动创建资产条目
 */
exports.scanIn = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const { asset_barcode, shelf_no = '', remark = '', description = '', source_type = '' } = req.body;

    if (!asset_barcode) {
      return res.status(400).json({ code: 400, message: '请扫描/输入资产条码' });
    }

    const item = db.prepare('SELECT * FROM warehouse_items WHERE id = ? AND warehouse_id = ?').get(itemId, id);
    if (!item) {
      return res.status(404).json({ code: 404, message: '物品不存在' });
    }

    let assetRecord;
    let action = 'created';

    const runAll = db.transaction(() => {
      // 查找是否已有该条码的资产记录
      const existing = db.prepare(
        'SELECT * FROM warehouse_asset_items WHERE warehouse_id = ? AND asset_barcode = ?'
      ).get(id, asset_barcode);

      if (existing) {
        if (existing.item_id !== Number(itemId)) {
          throw new Error('该资产条码已绑定到其他物品: ' + existing.item_id);
        }
        if (existing.status === 'in') {
          throw new Error('该资产条码已在库中，请勿重复入库');
        }
        // 重新入库
        db.prepare(`UPDATE warehouse_asset_items SET status = 'in', shelf_no = COALESCE(?, shelf_no), remark = COALESCE(?, remark), updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
          .run(shelf_no || null, remark || null, existing.id);
        assetRecord = existing;
        action = 'reinstated';
      } else {
        // 新资产入库
        const result = db.prepare(`
          INSERT INTO warehouse_asset_items (warehouse_id, item_id, asset_barcode, status, shelf_no, remark)
          VALUES (?, ?, ?, 'in', ?, ?)
        `).run(id, itemId, asset_barcode, shelf_no, remark);
        assetRecord = { id: result.lastInsertRowid, asset_barcode };
      }

      // 写入出入库记录
      const beforeQty = item.quantity;
      const afterQty = beforeQty + 1;

      const recResult = db.prepare(`
        INSERT INTO warehouse_records (warehouse_id, item_id, type, quantity, before_quantity, after_quantity, description, operator_id, barcode, remark, source_type)
        VALUES (?, ?, 'in', 1, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, itemId, beforeQty, afterQty, description || '', req.user.id, asset_barcode, remark, source_type);

      // 更新资产条目的 last_record_id
      db.prepare('UPDATE warehouse_asset_items SET last_record_id = ? WHERE id = ?')
        .run(recResult.lastInsertRowid, assetRecord.id);

      // 更新物品库存
      db.prepare('UPDATE warehouse_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(afterQty, itemId);
    });

    runAll();

    const newQty = item.quantity + 1;
    let lowStockWarn = '';
    if (item.min_stock > 0 && newQty <= item.min_stock) {
      lowStockWarn = `⚠️ 库存 ${newQty} 低于最低 ${item.min_stock}`;
    }

    res.json({
      code: 0,
      message: `入库成功 - ${asset_barcode}` + (lowStockWarn ? ' - ' + lowStockWarn : ''),
      data: {
        asset_id: assetRecord.id,
        action,
        before_quantity: item.quantity,
        after_quantity: newQty,
        low_stock_warn: lowStockWarn
      }
    });
  } catch (err) {
    console.error('[warehouse.scanIn]', err);
    if (err.message && err.message.includes('已在库中') || err.message && err.message.includes('已绑定')) {
      return res.status(400).json({ code: 400, message: err.message });
    }
    res.status(500).json({ code: 500, message: '扫码入库失败' });
  }
};

/**
 * 逐件扫码出库：扫到条码就把该资产标记为 out
 */
exports.scanOut = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const { asset_barcode, target_person = '', install_location = '', description = '', remark = '', source_type = '' } = req.body;

    if (!asset_barcode) {
      return res.status(400).json({ code: 400, message: '请扫描/输入资产条码' });
    }

    const item = db.prepare('SELECT * FROM warehouse_items WHERE id = ? AND warehouse_id = ?').get(itemId, id);
    if (!item) {
      return res.status(404).json({ code: 404, message: '物品不存在' });
    }

    const assetItem = db.prepare(
      "SELECT * FROM warehouse_asset_items WHERE warehouse_id = ? AND asset_barcode = ? AND item_id = ? AND status = 'in'"
    ).get(id, asset_barcode, itemId);

    if (!assetItem) {
      return res.status(400).json({ code: 400, message: '该资产条码不在库中或不属于此物品' });
    }

    const runAll = db.transaction(() => {
      const beforeQty = item.quantity;
      const afterQty = Math.max(0, beforeQty - 1);

      // 标记出库，记录位置信息
      db.prepare(`UPDATE warehouse_asset_items SET status = 'out', install_location = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
        .run(install_location, assetItem.id);

      const recResult = db.prepare(`
        INSERT INTO warehouse_records (warehouse_id, item_id, type, quantity, before_quantity, after_quantity, description, operator_id, target_person, barcode, remark, source_type)
        VALUES (?, ?, 'out', 1, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, itemId, beforeQty, afterQty, description || '', req.user.id, target_person, asset_barcode, remark, source_type);

      db.prepare('UPDATE warehouse_asset_items SET last_record_id = ? WHERE id = ?')
        .run(recResult.lastInsertRowid, assetItem.id);

      db.prepare('UPDATE warehouse_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(afterQty, itemId);
    });

    runAll();

    const newQty = Math.max(0, item.quantity - 1);
    let lowStockWarn = '';
    if (item.min_stock > 0 && newQty <= item.min_stock) {
      lowStockWarn = `⚠️ 库存 ${newQty} 低于最低 ${item.min_stock}`;
    }

    res.json({
      code: 0,
      message: `出库成功 - ${asset_barcode}` + (lowStockWarn ? ' - ' + lowStockWarn : ''),
      data: {
        before_quantity: item.quantity,
        after_quantity: newQty,
        low_stock_warn: lowStockWarn
      }
    });
  } catch (err) {
    console.error('[warehouse.scanOut]', err);
    res.status(500).json({ code: 500, message: '扫码出库失败' });
  }
};

// ==================== 出入库记录 ====================

// 仓库全部记录
exports.getAllRecords = (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, pageSize = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    const { total } = db.prepare('SELECT COUNT(*) as total FROM warehouse_records WHERE warehouse_id = ?').get(id);
    const list = db.prepare(`
      SELECT wr.*, wi.name as item_name, u.nickname as operator_nickname
      FROM warehouse_records wr
      LEFT JOIN warehouse_items wi ON wr.item_id = wi.id
      LEFT JOIN users u ON wr.operator_id = u.id
      WHERE wr.warehouse_id = ?
      ORDER BY wr.created_at DESC
      LIMIT ? OFFSET ?
    `).all(id, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[warehouse.getAllRecords]', err);
    res.status(500).json({ code: 500, message: '获取出入库记录失败' });
  }
};

// 物品专属记录
exports.getRecords = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const { page = 1, pageSize = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    const { total } = db.prepare(
      'SELECT COUNT(*) as total FROM warehouse_records WHERE warehouse_id = ? AND item_id = ?'
    ).get(id, itemId);

    const list = db.prepare(`
      SELECT wr.*, u.nickname as operator_nickname
      FROM warehouse_records wr
      LEFT JOIN users u ON wr.operator_id = u.id
      WHERE wr.warehouse_id = ? AND wr.item_id = ?
      ORDER BY wr.created_at DESC
      LIMIT ? OFFSET ?
    `).all(id, itemId, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[warehouse.getRecords]', err);
    res.status(500).json({ code: 500, message: '获取出入库记录失败' });
  }
};

// 数量型出入库（非逐件）
exports.addRecord = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const { type, quantity = 0, target_person = '', description = '', batch_no = '', source_type = '' } = req.body;

    const item = db.prepare('SELECT * FROM warehouse_items WHERE id = ? AND warehouse_id = ?').get(itemId, id);
    if (!item) {
      return res.status(404).json({ code: 404, message: '物品不存在' });
    }

    if (item.tracking_mode === 'asset') {
      return res.status(400).json({ code: 400, message: '逐件管理物品请使用扫码出入库' });
    }

    if (!type || (type !== 'in' && type !== 'out')) {
      return res.status(400).json({ code: 400, message: '请指定类型（in/out）' });
    }

    const qty = Number(quantity);
    if (!qty || qty <= 0) {
      return res.status(400).json({ code: 400, message: '请输入有效数量' });
    }

    const beforeQty = item.quantity;
    const afterQty = type === 'in' ? beforeQty + qty : Math.max(0, beforeQty - qty);

    const result = db.prepare(`
      INSERT INTO warehouse_records (warehouse_id, item_id, type, quantity, before_quantity, after_quantity, description, operator_id, target_person, batch_no, source_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, itemId, type, qty, beforeQty, afterQty, description || '', req.user.id, target_person, batch_no, source_type);

    db.prepare('UPDATE warehouse_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(afterQty, itemId);

    let lowStockWarn = '';
    if (item.min_stock > 0 && afterQty <= item.min_stock) {
      lowStockWarn = `⚠️ 库存 ${afterQty} 低于最低 ${item.min_stock}`;
    }

    res.json({
      code: 0,
      message: (type === 'in' ? '入库' : '出库') + '成功' + (lowStockWarn ? ' - ' + lowStockWarn : ''),
      data: {
        id: result.lastInsertRowid,
        before_quantity: beforeQty,
        after_quantity: afterQty,
        low_stock_warn: lowStockWarn
      }
    });
  } catch (err) {
    console.error('[warehouse.addRecord]', err);
    res.status(500).json({ code: 500, message: '操作失败' });
  }
};

// ==================== 批次管理 ====================

exports.getBatches = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const batches = db.prepare('SELECT * FROM warehouse_batches WHERE item_id = ? ORDER BY expiry_date ASC, id ASC').all(itemId);
    res.json({ code: 0, data: batches });
  } catch (err) {
    console.error('[warehouse.getBatches]', err);
    res.status(500).json({ code: 500, message: '获取批次列表失败' });
  }
};

exports.createBatch = (req, res) => {
  try {
    const { id, itemId } = req.params;
    const { batch_no, quantity = 0, unit = '件', unit_price = 0, production_date = '', expiry_date = '', remark = '' } = req.body;
    if (!batch_no) return res.status(400).json({ code: 400, message: '批次号不能为空' });
    const result = db.prepare('INSERT INTO warehouse_batches (item_id, batch_no, quantity, unit, unit_price, production_date, expiry_date, remark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(itemId, batch_no, quantity, unit, unit_price, production_date, expiry_date, remark);
    res.json({ code: 0, message: '批次创建成功', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('[warehouse.createBatch]', err);
    res.status(500).json({ code: 500, message: '创建批次失败' });
  }
};

exports.updateBatch = (req, res) => {
  try {
    const { id, itemId, bid } = req.params;
    const { batch_no, quantity, unit, unit_price, production_date, expiry_date, remark } = req.body;
    const batch = db.prepare('SELECT * FROM warehouse_batches WHERE id = ? AND item_id = ?').get(bid, itemId);
    if (!batch) return res.status(404).json({ code: 404, message: '批次不存在' });
    db.prepare(`UPDATE warehouse_batches SET batch_no = COALESCE(?, batch_no), quantity = COALESCE(?, quantity), unit = COALESCE(?, unit), unit_price = COALESCE(?, unit_price), production_date = COALESCE(?, production_date), expiry_date = COALESCE(?, expiry_date), remark = COALESCE(?, remark) WHERE id = ?`)
      .run(batch_no || null, quantity !== undefined ? quantity : null, unit !== undefined ? unit : null, unit_price !== undefined ? unit_price : null, production_date !== undefined ? production_date : null, expiry_date !== undefined ? expiry_date : null, remark !== undefined ? remark : null, bid);
    res.json({ code: 0, message: '批次更新成功' });
  } catch (err) {
    console.error('[warehouse.updateBatch]', err);
    res.status(500).json({ code: 500, message: '更新批次失败' });
  }
};

exports.deleteBatch = (req, res) => {
  try {
    const { id, itemId, bid } = req.params;
    const batch = db.prepare('SELECT * FROM warehouse_batches WHERE id = ? AND item_id = ?').get(bid, itemId);
    if (!batch) return res.status(404).json({ code: 404, message: '批次不存在' });
    db.prepare('DELETE FROM warehouse_batches WHERE id = ?').run(bid);
    res.json({ code: 0, message: '批次已删除' });
  } catch (err) {
    console.error('[warehouse.deleteBatch]', err);
    res.status(500).json({ code: 500, message: '删除批次失败' });
  }
};

// ==================== 品牌管理 ====================

exports.getBrands = (req, res) => {
  try {
    const { page = 1, pageSize = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);
    const { total } = db.prepare('SELECT COUNT(*) as total FROM warehouse_brands').get();
    const list = db.prepare('SELECT * FROM warehouse_brands ORDER BY id DESC LIMIT ? OFFSET ?').all(Number(pageSize), offset);
    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[warehouse.getBrands]', err);
    res.status(500).json({ code: 500, message: '获取品牌列表失败' });
  }
};

exports.createBrand = (req, res) => {
  try {
    const { name, description = '', logo_url = '' } = req.body;
    if (!name) return res.status(400).json({ code: 400, message: '品牌名称不能为空' });
    const result = db.prepare('INSERT INTO warehouse_brands (name, description, logo_url) VALUES (?, ?, ?)').run(name, description, logo_url);
    res.json({ code: 0, message: '品牌创建成功', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('[warehouse.createBrand]', err);
    res.status(500).json({ code: 500, message: '创建品牌失败' });
  }
};

exports.updateBrand = (req, res) => {
  try {
    const { bid } = req.params;
    const { name, description, logo_url } = req.body;
    const brand = db.prepare('SELECT * FROM warehouse_brands WHERE id = ?').get(bid);
    if (!brand) return res.status(404).json({ code: 404, message: '品牌不存在' });
    db.prepare(`UPDATE warehouse_brands SET name = COALESCE(?, name), description = COALESCE(?, description), logo_url = COALESCE(?, logo_url) WHERE id = ?`)
      .run(name || null, description !== undefined ? description : null, logo_url !== undefined ? logo_url : null, bid);
    res.json({ code: 0, message: '品牌更新成功' });
  } catch (err) {
    console.error('[warehouse.updateBrand]', err);
    res.status(500).json({ code: 500, message: '更新品牌失败' });
  }
};

exports.deleteBrand = (req, res) => {
  try {
    const { bid } = req.params;
    const brand = db.prepare('SELECT * FROM warehouse_brands WHERE id = ?').get(bid);
    if (!brand) return res.status(404).json({ code: 404, message: '品牌不存在' });
    db.prepare('DELETE FROM warehouse_brands WHERE id = ?').run(bid);
    res.json({ code: 0, message: '品牌已删除' });
  } catch (err) {
    console.error('[warehouse.deleteBrand]', err);
    res.status(500).json({ code: 500, message: '删除品牌失败' });
  }
};

// ==================== 产品管理（全局） ====================

exports.getProducts = (req, res) => {
  try {
    const { keyword = '', brand_id = '', category_id = '', page = 1, pageSize = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE 1=1';
    const params = [];
    if (keyword) { where += ' AND (wp.name LIKE ? OR wp.model LIKE ? OR wp.spec LIKE ?)'; params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`); }
    if (brand_id) { where += ' AND wp.brand_id = ?'; params.push(Number(brand_id)); }
    if (category_id) { where += ' AND wp.category_id = ?'; params.push(Number(category_id)); }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM warehouse_products wp ${where}`).get(...params);
    const list = db.prepare(`
      SELECT wp.*, wb.name as brand_name, wc.name as category_name,
        (SELECT COUNT(*) FROM warehouse_items wi WHERE wi.product_id = wp.id) as item_count
      FROM warehouse_products wp
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      LEFT JOIN warehouse_categories wc ON wp.category_id = wc.id
      ${where}
      ORDER BY wp.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[warehouse.getProducts]', err);
    res.status(500).json({ code: 500, message: '获取产品列表失败' });
  }
};

exports.createProduct = (req, res) => {
  try {
    const { name, brand_id, category_id, model = '', spec = '', description = '', image_url = '', unit = '件', measure_type = 'count', params = [] } = req.body;
    if (!name) return res.status(400).json({ code: 400, message: '产品名称不能为空' });

    // 去重：同一名称+型号视为同一产品，不允许重复创建
    const existing = db.prepare(
      'SELECT id FROM warehouse_products WHERE name = ? AND model = ?'
    ).get(name, model);
    if (existing) {
      return res.status(400).json({ code: 400, message: `产品「${name}${model ? ' ' + model : ''}」已存在，请勿重复创建` });
    }

    const result = db.prepare(`
      INSERT INTO warehouse_products (brand_id, category_id, name, model, spec, description, image_url, unit, measure_type)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(brand_id || null, category_id || null, name, model, spec, description, image_url, unit, measure_type);

    // 插入产品参数
    if (params && params.length > 0) {
      const insertParam = db.prepare('INSERT INTO warehouse_product_params (product_id, param_key, param_value, sort_order) VALUES (?, ?, ?, ?)');
      for (let i = 0; i < params.length; i++) {
        const p = params[i];
        if (p.key) insertParam.run(result.lastInsertRowid, p.key, p.value || '', p.sort_order || i);
      }
    }

    res.json({ code: 0, message: '产品创建成功', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('[warehouse.createProduct]', err);
    res.status(500).json({ code: 500, message: '创建产品失败' });
  }
};

exports.updateProduct = (req, res) => {
  try {
    const { pid } = req.params;
    const { name, brand_id, category_id, model, spec, description, image_url, unit, measure_type, params } = req.body;

    const product = db.prepare('SELECT * FROM warehouse_products WHERE id = ?').get(pid);
    if (!product) return res.status(404).json({ code: 404, message: '产品不存在' });

    // 去重：若修改名称或型号，检查是否与已有产品冲突
    const newName = name !== undefined ? name : product.name;
    const newModel = model !== undefined ? model : product.model;
    if (newName !== product.name || newModel !== product.model) {
      const conflict = db.prepare(
        'SELECT id FROM warehouse_products WHERE name = ? AND model = ? AND id != ?'
      ).get(newName, newModel, pid);
      if (conflict) {
        return res.status(400).json({ code: 400, message: `产品「${newName}${newModel ? ' ' + newModel : ''}」已存在，请勿重复` });
      }
    }

    db.prepare(`
      UPDATE warehouse_products SET
        name = COALESCE(?, name), brand_id = COALESCE(?, brand_id), category_id = COALESCE(?, category_id),
        model = COALESCE(?, model), spec = COALESCE(?, spec), description = COALESCE(?, description),
        image_url = COALESCE(?, image_url),
        unit = COALESCE(?, unit), measure_type = COALESCE(?, measure_type)
      WHERE id = ?
    `).run(name || null, brand_id !== undefined ? brand_id : null, category_id !== undefined ? category_id : null,
      model !== undefined ? model : null, spec !== undefined ? spec : null, description !== undefined ? description : null,
      image_url !== undefined ? image_url : null,
      unit !== undefined ? unit : null, measure_type !== undefined ? measure_type : null, pid);

    // 更新产品参数（全量替换：先删后插）
    if (params !== undefined) {
      db.prepare('DELETE FROM warehouse_product_params WHERE product_id = ?').run(pid);
      if (params && params.length > 0) {
        const insertParam = db.prepare('INSERT INTO warehouse_product_params (product_id, param_key, param_value, sort_order) VALUES (?, ?, ?, ?)');
        for (let i = 0; i < params.length; i++) {
          const p = params[i];
          if (p.key) insertParam.run(pid, p.key, p.value || '', p.sort_order || i);
        }
      }
    }

    res.json({ code: 0, message: '产品更新成功' });
  } catch (err) {
    console.error('[warehouse.updateProduct]', err);
    res.status(500).json({ code: 500, message: '更新产品失败' });
  }
};

exports.deleteProduct = (req, res) => {
  try {
    const { pid } = req.params;
    const product = db.prepare('SELECT * FROM warehouse_products WHERE id = ?').get(pid);
    if (!product) return res.status(404).json({ code: 404, message: '产品不存在' });
    const refCount = db.prepare('SELECT COUNT(*) as cnt FROM warehouse_items WHERE product_id = ?').get(pid).cnt;
    if (refCount > 0) return res.status(400).json({ code: 400, message: `该产品被 ${refCount} 条库存记录引用，请先删除对应物品` });
    db.prepare('DELETE FROM warehouse_products WHERE id = ?').run(pid);
    res.json({ code: 0, message: '产品已删除' });
  } catch (err) {
    console.error('[warehouse.deleteProduct]', err);
    res.status(500).json({ code: 500, message: '删除产品失败' });
  }
};

// ==================== 枚举 ====================

// 获取出入库来源/去向类型选项
exports.getSourceTypes = (req, res) => {
  res.json({
    code: 0,
    data: {
      in: IN_SOURCE_OPTIONS,
      out: OUT_DEST_OPTIONS
    }
  });
};

// ==================== 出入库单据 ====================

/**
 * 生成单据号：IO/OO-YYYYMMDD-NNNN
 */
function generateOrderNo(type) {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dateStr = `${y}${m}${d}`;
  const prefix = type === 'in' ? 'IO' : 'OO';
  const { cnt } = db.prepare(
    `SELECT COUNT(*) + 1 as cnt FROM warehouse_orders WHERE order_no LIKE ?`
  ).get(`${prefix}-${dateStr}-%`);
  const seq = String(cnt).padStart(4, '0');
  return `${prefix}-${dateStr}-${seq}`;
}

/**
 * 确认出入库 — 核心业务逻辑
 * 使用事务：逐行扣减/增加库存 + 写审计日志
 */
function confirmOrderTX(run, orderId, operatorId) {
  const order = run.prepare('SELECT * FROM warehouse_orders WHERE id = ?').get(orderId);
  if (!order) throw new Error('单据不存在');
  if (order.status !== 'draft') throw new Error('只有草稿状态可确认');

  const items = run.prepare('SELECT * FROM warehouse_order_items WHERE order_id = ?').all(orderId);
  if (items.length === 0) throw new Error('单据无明细行');

  for (const line of items) {
    const item = run.prepare('SELECT * FROM warehouse_items WHERE id = ? AND warehouse_id = ?')
      .get(line.item_id, order.warehouse_id);
    if (!item) throw new Error(`物品 #${line.item_id} 不存在`);

    const beforeQty = item.quantity;
    const afterQty = order.type === 'in'
      ? beforeQty + line.quantity
      : Math.max(0, beforeQty - line.quantity);

    if (order.type === 'out') {
      if (item.tracking_mode === 'asset') {
        // 逐件管理：必须有条码且资产在库
        if (!line.asset_barcode) {
          throw new Error(`物品「${item.name || '#' + item.id}」为逐件管理，明细行缺少资产条码`);
        }
        const assetItem = run.prepare(
          "SELECT * FROM warehouse_asset_items WHERE warehouse_id = ? AND asset_barcode = ? AND item_id = ? AND status = 'in'"
        ).get(order.warehouse_id, line.asset_barcode, line.item_id);
        if (!assetItem) {
          throw new Error(`资产条码「${line.asset_barcode}」不在库中或不属于物品「${item.name || '#' + item.id}」`);
        }
        run.prepare(`UPDATE warehouse_asset_items SET status = 'out', updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
          .run(assetItem.id);

        // 记录上一次 record_id
        const recOut = run.prepare(`
          INSERT INTO warehouse_records (warehouse_id, item_id, type, quantity, before_quantity, after_quantity, description, operator_id, barcode, remark, source_type)
          VALUES (?, ?, 'out', 1, ?, ?, ?, ?, ?, ?, ?)
        `).run(order.warehouse_id, line.item_id, beforeQty, afterQty,
          '单据出库: ' + order.order_no, operatorId, line.asset_barcode, line.remark || '', order.source_type);
        run.prepare('UPDATE warehouse_asset_items SET last_record_id = ? WHERE id = ?')
          .run(recOut.lastInsertRowid, assetItem.id);
      } else if (beforeQty < line.quantity) {
        throw new Error(`物品「${item.name || '#' + item.id}」库存不足 (${beforeQty} < ${line.quantity})`);
      } else {
        // 数量型出库审计日志
        run.prepare(`
          INSERT INTO warehouse_records (warehouse_id, item_id, type, quantity, before_quantity, after_quantity, description, operator_id, target_person, remark, source_type)
          VALUES (?, ?, 'out', ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(order.warehouse_id, line.item_id, line.quantity, beforeQty, afterQty,
          '单据出库: ' + order.order_no, operatorId, order.target_person, line.remark || '', order.source_type);
      }
    } else {
      // 入库：数量型审计日志
      run.prepare(`
        INSERT INTO warehouse_records (warehouse_id, item_id, type, quantity, before_quantity, after_quantity, description, operator_id, target_person, remark, source_type)
        VALUES (?, ?, 'in', ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(order.warehouse_id, line.item_id, line.quantity, beforeQty, afterQty,
        '单据入库: ' + order.order_no, operatorId, order.target_person, line.remark || '', order.source_type);

      // 如果有关联资产条码，入库时创建/更新资产记录
      if (item.tracking_mode === 'asset' && line.asset_barcode) {
        const existingAsset = run.prepare(
          "SELECT * FROM warehouse_asset_items WHERE warehouse_id = ? AND asset_barcode = ?"
        ).get(order.warehouse_id, line.asset_barcode);
        if (existingAsset) {
          if (existingAsset.status !== 'in') {
            run.prepare(`UPDATE warehouse_asset_items SET status = 'in', updated_at = CURRENT_TIMESTAMP WHERE id = ?`)
              .run(existingAsset.id);
          }
        } else {
          run.prepare(`INSERT INTO warehouse_asset_items (warehouse_id, item_id, asset_barcode, status) VALUES (?, ?, ?, 'in')`)
            .run(order.warehouse_id, line.item_id, line.asset_barcode);
        }
      }
    }

    // 更新物品库存
    run.prepare('UPDATE warehouse_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(afterQty, line.item_id);

    // 数量型物品入库：无条码则自动生成 Code128 条形码
    if (order.type === 'in' && item.tracking_mode !== 'asset' && !item.barcode) {
      const barcode = `TM${String(order.warehouse_id).padStart(4, '0')}${String(line.item_id).padStart(6, '0')}${Date.now().toString(36).toUpperCase()}`
      run.prepare('UPDATE warehouse_items SET barcode = ? WHERE id = ?')
        .run(barcode, line.item_id)
    }
  }

  // ========== 采购单联动（仅入库 + 来源为采购） ==========
  if (order.type === 'in' && order.source_type === 'purchase' && order.source_ref) {
    const po = run.prepare('SELECT * FROM purchase_orders WHERE order_no = ?').get(order.source_ref);
    if (po) {
      for (const line of items) {
        if (!line.po_item_id) continue;

        // 获取采购单明细行
        const oi = run.prepare(
          'SELECT * FROM purchase_order_items WHERE id = ? AND order_id = ?'
        ).get(line.po_item_id, po.id);
        if (!oi) continue;

        // 校验超收
        const remaining = oi.quantity - (oi.received_quantity || 0);
        if (line.quantity > remaining) {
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

  // ========== 销售单联动（出库 + 来源为 sale） ==========
  if (order.type === 'out' && order.source_type === 'sale' && order.source_ref) {
    const so = run.prepare('SELECT * FROM sales_orders WHERE order_no = ?').get(order.source_ref);
    if (so) {
      for (const line of items) {
        if (!line.so_item_id) continue;

        const oi = run.prepare(
          'SELECT * FROM sales_order_items WHERE id = ? AND order_id = ?'
        ).get(line.so_item_id, so.id);
        if (!oi) continue;

        // 校验超发
        const remaining = oi.quantity - (oi.shipped_quantity || 0);
        if (line.quantity > remaining) {
          const product = run.prepare('SELECT name FROM warehouse_products WHERE id = ?').get(oi.product_id);
          const productName = product?.name || '产品#' + oi.product_id;
          throw new Error(
            `销售单品「${productName}」出库数量(${line.quantity})超过待发数量(${remaining})`
          );
        }

        // 回写 shipped_quantity 和 item_id
        run.prepare(`
          UPDATE sales_order_items
          SET shipped_quantity = shipped_quantity + ?, item_id = ?
          WHERE id = ?
        `).run(line.quantity, line.item_id, line.so_item_id);
      }

      // 自动更新销售单状态
      const allItems = run.prepare('SELECT * FROM sales_order_items WHERE order_id = ?').all(so.id);
      const allShipped = allItems.every(it => (it.shipped_quantity || 0) >= it.quantity);
      run.prepare('UPDATE sales_orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(allShipped ? 'shipped' : 'shipped', so.id);
    }
  }

  // 更新订单状态
  run.prepare("UPDATE warehouse_orders SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
    .run(orderId);
}

// -------------------- 单据 CRUD --------------------

// 创建出入库单
exports.createOrder = (req, res) => {
  try {
    const { id } = req.params;
    const {
      type, source_type = '', source_ref = '',
      target_person = '', remark = '', status = 'draft',
      items = []
    } = req.body;

    if (!type || (type !== 'in' && type !== 'out')) {
      return res.status(400).json({ code: 400, message: '请指定类型（in/out）' });
    }

    const orderNo = generateOrderNo(type);

    const runAll = db.transaction(() => {
      // 始终以 draft 状态插入；若需确认，由 confirmOrderTX 负责更新状态
      const result = db.prepare(`
        INSERT INTO warehouse_orders (warehouse_id, order_no, type, source_type, source_ref, target_person, operator_id, status, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?)
      `).run(id, orderNo, type, source_type, source_ref, target_person, req.user.id, remark);

      const orderId = result.lastInsertRowid;

      // 批量插入明细行（支持 product_id 回退查找/创建 warehouse_item）
      const insertItem = db.prepare(`
        INSERT INTO warehouse_order_items (order_id, item_id, asset_barcode, quantity, unit_price, remark, po_item_id, out_order_item_id, so_item_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const it of items) {
        if (!it.quantity) continue;
        let whItemId = it.item_id || null;

        // 若 item_id 为空但提供了 product_id，尝试查找或创建 warehouse_item
        if (!whItemId && it.product_id) {
          let whItem = db.prepare(
            'SELECT * FROM warehouse_items WHERE warehouse_id = ? AND product_id = ?'
          ).get(id, it.product_id);
          if (whItem) {
            whItemId = whItem.id;
          } else {
            // 自动创建 warehouse_item
            const product = db.prepare('SELECT * FROM warehouse_products WHERE id = ?').get(it.product_id);
            if (product) {
              const brandName = db.prepare('SELECT name FROM warehouse_brands WHERE id = ?').get(product.brand_id)?.name || '';
              const result = db.prepare(`
                INSERT INTO warehouse_items (warehouse_id, category_id, product_id, name, brand, model, spec, unit, measure_type, tracking_mode, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              `).run(id, product.category_id, product.id, product.name,
                brandName, product.model || '', product.spec || '',
                product.unit || it.unit || '件', product.measure_type || 'count',
                it.tracking_mode || 'quantity', req.user.id);
              whItemId = result.lastInsertRowid;
            }
          }
        }

        if (!whItemId) continue;
        insertItem.run(orderId, whItemId, it.asset_barcode || '', it.quantity, it.unit_price || 0, it.remark || '', it.po_item_id || null, it.out_order_item_id || null, it.so_item_id || null);
      }

      // 如果 status 已确认，立即执行确认逻辑
      if (status === 'confirmed') {
        confirmOrderTX(db, orderId, req.user.id);
      }

      return orderId;
    });

    const newOrderId = runAll();
    res.json({ code: 0, message: '单据已创建', data: { id: newOrderId, order_no: orderNo } });
  } catch (err) {
    console.error('[warehouse.createOrder]', err);
    res.status(500).json({ code: 500, message: err.message || '创建单据失败' });
  }
};

// 单据列表
exports.getOrders = (req, res) => {
  try {
    const { id } = req.params;
    const { page = 1, pageSize = 20, type = '', status = '' } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE o.warehouse_id = ?';
    const params = [id];
    if (type) { where += ' AND o.type = ?'; params.push(type); }
    if (status) { where += ' AND o.status = ?'; params.push(status); }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM warehouse_orders o ${where}`).get(...params);

    const list = db.prepare(`
      SELECT o.*, u.nickname as operator_nickname,
        (SELECT COUNT(*) FROM warehouse_order_items oi WHERE oi.order_id = o.id) as item_count
      FROM warehouse_orders o
      LEFT JOIN users u ON o.operator_id = u.id
      ${where}
      ORDER BY o.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[warehouse.getOrders]', err);
    res.status(500).json({ code: 500, message: '获取单据列表失败' });
  }
};

// 单据详情（含明细行）
exports.getOrderDetail = (req, res) => {
  try {
    const { id, orderId } = req.params;

    const order = db.prepare(`
      SELECT o.*, u.nickname as operator_nickname
      FROM warehouse_orders o
      LEFT JOIN users u ON o.operator_id = u.id
      WHERE o.id = ? AND o.warehouse_id = ?
    `).get(orderId, id);
    if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });

    const items = db.prepare(`
      SELECT oi.*, wi.name as item_name, wi.unit, wi.tracking_mode, wi.quantity as stock_qty
      FROM warehouse_order_items oi
      LEFT JOIN warehouse_items wi ON oi.item_id = wi.id
      WHERE oi.order_id = ?
      ORDER BY oi.id
    `).all(orderId);

    res.json({ code: 0, data: { ...order, items } });
  } catch (err) {
    console.error('[warehouse.getOrderDetail]', err);
    res.status(500).json({ code: 500, message: '获取单据详情失败' });
  }
};

// 编辑单据（仅草稿状态）
exports.updateOrder = (req, res) => {
  try {
    const { id, orderId } = req.params;
    const { source_type, source_ref, target_person, remark } = req.body;

    const order = db.prepare('SELECT * FROM warehouse_orders WHERE id = ? AND warehouse_id = ?').get(orderId, id);
    if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可编辑' });

    db.prepare(`
      UPDATE warehouse_orders SET
        source_type = COALESCE(?, source_type),
        source_ref = COALESCE(?, source_ref),
        target_person = COALESCE(?, target_person),
        remark = COALESCE(?, remark),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      source_type !== undefined ? source_type : null,
      source_ref !== undefined ? source_ref : null,
      target_person !== undefined ? target_person : null,
      remark !== undefined ? remark : null,
      orderId
    );

    res.json({ code: 0, message: '单据已更新' });
  } catch (err) {
    console.error('[warehouse.updateOrder]', err);
    res.status(500).json({ code: 500, message: '更新单据失败' });
  }
};

// 确认单据
exports.confirmOrder = (req, res) => {
  try {
    const { id, orderId } = req.params;

    const order = db.prepare('SELECT * FROM warehouse_orders WHERE id = ? AND warehouse_id = ?').get(orderId, id);
    if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
    if (order.status === 'confirmed') return res.status(400).json({ code: 400, message: '单据已确认，请勿重复操作' });
    if (order.status === 'cancelled') return res.status(400).json({ code: 400, message: '已作废的单据不可确认' });

    const runAll = db.transaction(() => {
      confirmOrderTX(db, orderId, req.user.id);
    });

    runAll();
    res.json({ code: 0, message: '出入库确认成功' });
  } catch (err) {
    console.error('[warehouse.confirmOrder]', err);
    res.status(500).json({ code: 500, message: err.message || '确认单据失败' });
  }
};

// 作废单据
exports.cancelOrder = (req, res) => {
  try {
    const { id, orderId } = req.params;

    const order = db.prepare('SELECT * FROM warehouse_orders WHERE id = ? AND warehouse_id = ?').get(orderId, id);
    if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
    if (order.status === 'cancelled') return res.status(400).json({ code: 400, message: '单据已作废' });

    db.prepare("UPDATE warehouse_orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(orderId);

    res.json({ code: 0, message: '单据已作废' });
  } catch (err) {
    console.error('[warehouse.cancelOrder]', err);
    res.status(500).json({ code: 500, message: '作废单据失败' });
  }
};

// 删除单据（仅草稿/已作废）
exports.deleteOrder = (req, res) => {
  try {
    const { id, orderId } = req.params;

    const order = db.prepare('SELECT * FROM warehouse_orders WHERE id = ? AND warehouse_id = ?').get(orderId, id);
    if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
    if (order.status === 'confirmed') return res.status(400).json({ code: 400, message: '已确认的单据不可删除' });

    db.prepare('DELETE FROM warehouse_orders WHERE id = ?').run(orderId);
    res.json({ code: 0, message: '单据已删除' });
  } catch (err) {
    console.error('[warehouse.deleteOrder]', err);
    res.status(500).json({ code: 500, message: '删除单据失败' });
  }
};

// -------------------- 单据明细行管理 --------------------

// 添加明细行
exports.addOrderItem = (req, res) => {
  try {
    const { id, orderId } = req.params;
    const { item_id, product_id, po_item_id = null, out_order_item_id = null, so_item_id = null, tracking_mode = 'quantity', asset_barcode = '', quantity = 0, unit_price = 0, remark = '' } = req.body;

    const order = db.prepare('SELECT * FROM warehouse_orders WHERE id = ? AND warehouse_id = ?').get(orderId, id);
    if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可添加明细' });

    if (!quantity || quantity <= 0) {
      return res.status(400).json({ code: 400, message: '请填写有效数量' });
    }

    // 解析 item_id：优先直接用，其次通过 product_id 查找/创建
    let whItemId = item_id || null;
    if (!whItemId && product_id) {
      let whItem = db.prepare('SELECT * FROM warehouse_items WHERE warehouse_id = ? AND product_id = ?').get(id, product_id);
      if (whItem) {
        whItemId = whItem.id;
      } else {
        const product = db.prepare('SELECT * FROM warehouse_products WHERE id = ?').get(product_id);
        if (product) {
          const brandName = db.prepare('SELECT name FROM warehouse_brands WHERE id = ?').get(product.brand_id)?.name || '';
          const result = db.prepare(`
            INSERT INTO warehouse_items (warehouse_id, category_id, product_id, name, brand, model, spec, unit, measure_type, tracking_mode, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(id, product.category_id, product.id, product.name,
            brandName, product.model || '', product.spec || '',
            product.unit || '件', product.measure_type || 'count', tracking_mode, req.user.id);
          whItemId = result.lastInsertRowid;
        }
      }
    }

    if (!whItemId) {
      return res.status(400).json({ code: 400, message: '请选择物品' });
    }

    // 验证物品属于该仓库
    const item = db.prepare('SELECT * FROM warehouse_items WHERE id = ? AND warehouse_id = ?').get(whItemId, id);
    if (!item) return res.status(404).json({ code: 404, message: '物品不存在' });

    const result = db.prepare(`
      INSERT INTO warehouse_order_items (order_id, item_id, asset_barcode, quantity, unit_price, remark, po_item_id, out_order_item_id, so_item_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(orderId, whItemId, asset_barcode, quantity, unit_price, remark, po_item_id || null, out_order_item_id || null, so_item_id || null);

    res.json({ code: 0, message: '明细行已添加', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('[warehouse.addOrderItem]', err);
    res.status(500).json({ code: 500, message: '添加明细行失败' });
  }
};

// 编辑明细行
exports.updateOrderItem = (req, res) => {
  try {
    const { id, orderId, oiId } = req.params;
    const { asset_barcode, quantity, unit_price, remark } = req.body;

    const order = db.prepare('SELECT * FROM warehouse_orders WHERE id = ? AND warehouse_id = ?').get(orderId, id);
    if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可编辑明细' });

    const line = db.prepare('SELECT * FROM warehouse_order_items WHERE id = ? AND order_id = ?').get(oiId, orderId);
    if (!line) return res.status(404).json({ code: 404, message: '明细行不存在' });

    db.prepare(`
      UPDATE warehouse_order_items SET
        asset_barcode = COALESCE(?, asset_barcode),
        quantity = COALESCE(?, quantity),
        unit_price = COALESCE(?, unit_price),
        remark = COALESCE(?, remark)
      WHERE id = ?
    `).run(
      asset_barcode !== undefined ? asset_barcode : null,
      quantity !== undefined ? quantity : null,
      unit_price !== undefined ? unit_price : null,
      remark !== undefined ? remark : null,
      oiId
    );

    res.json({ code: 0, message: '明细行已更新' });
  } catch (err) {
    console.error('[warehouse.updateOrderItem]', err);
    res.status(500).json({ code: 500, message: '更新明细行失败' });
  }
};

// 删除明细行
exports.deleteOrderItem = (req, res) => {
  try {
    const { id, orderId, oiId } = req.params;

    const order = db.prepare('SELECT * FROM warehouse_orders WHERE id = ? AND warehouse_id = ?').get(orderId, id);
    if (!order) return res.status(404).json({ code: 404, message: '单据不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可删除明细' });

    db.prepare('DELETE FROM warehouse_order_items WHERE id = ? AND order_id = ?').run(oiId, orderId);
    res.json({ code: 0, message: '明细行已删除' });
  } catch (err) {
    console.error('[warehouse.deleteOrderItem]', err);
    res.status(500).json({ code: 500, message: '删除明细行失败' });
  }
};

// ==================== 关联采购单入库 ====================

/**
 * POST /api/warehouse/purchase/receive
 * 仓库侧逐行入库，关联采购单，自动回写 received_quantity 和状态
 */
exports.receivePurchaseOrder = (req, res) => {
  try {
    const { order_id, lines } = req.body;

    if (!order_id || !Array.isArray(lines) || lines.length === 0) {
      return res.status(400).json({ code: 400, message: '请提供采购单ID和入库明细' });
    }

    // 校验采购单
    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(order_id);
    if (!order) return res.status(404).json({ code: 404, message: '采购单不存在' });
    if (order.status !== 'pending' && order.status !== 'partial_received') {
      return res.status(400).json({ code: 400, message: '当前采购单状态不可入库' });
    }

    const warehouseId = order.warehouse_id;
    const operatorId = req.user.id;

    let warnings = [];

    const runTx = db.transaction(() => {
      for (const line of lines) {
        const { oi_id, tracking_mode, receiving_qty = 0, asset_barcodes = [], batch_no = '' } = line;

        // 校验明细行归属
        const oi = db.prepare('SELECT * FROM purchase_order_items WHERE id = ? AND order_id = ?').get(oi_id, order_id);
        if (!oi) throw new Error(`明细行 #${oi_id} 不属于该采购单`);

        const remaining = oi.quantity - (oi.received_quantity || 0);

        let addQty;
        if (tracking_mode === 'asset') {
          addQty = asset_barcodes.length;
        } else {
          addQty = Number(receiving_qty);
        }

        if (!addQty || addQty <= 0) throw new Error(`明细行 #${oi_id} 入库数量无效`);
        if (addQty > remaining) {
          throw new Error(`明细行 #${oi_id} 入库数量(${addQty})超过待收数量(${remaining})`);
        }

        // 查找或创建 warehouse_item（优先 item_id，其次 product_id+warehouse_id）
        let whItemId = oi.item_id;
        let whItem;
        let product;

        if (whItemId) {
          whItem = db.prepare('SELECT * FROM warehouse_items WHERE id = ? AND warehouse_id = ?').get(whItemId, warehouseId);
        }
        if (!whItem && oi.product_id) {
          // 回退查找：by product_id + warehouse_id（修复库存翻倍 bug 的关键）
          whItem = db.prepare('SELECT * FROM warehouse_items WHERE warehouse_id = ? AND product_id = ?').get(warehouseId, oi.product_id);
        }
        if (!whItem && oi.product_id) {
          // 自动创建 warehouse_item
          product = db.prepare(`
            SELECT wp.*, wb.name as brand_name
            FROM warehouse_products wp
            LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
            WHERE wp.id = ?
          `).get(oi.product_id);
          if (!product) throw new Error(`产品 #${oi.product_id} 不存在`);

          const insertResult = db.prepare(`
            INSERT INTO warehouse_items (warehouse_id, category_id, product_id, name, brand, model, spec, unit, measure_type, tracking_mode, created_by)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(warehouseId, product.category_id, product.id, product.name,
            product.brand_name || '', product.model || '', product.spec || '',
            product.unit || oi.unit || '件', product.measure_type || 'count', tracking_mode, operatorId);

          whItemId = insertResult.lastInsertRowid;
          whItem = { id: whItemId, quantity: 0, min_stock: 0, tracking_mode };
        } else if (whItem) {
          whItemId = whItem.id;
          // 如果库管入库时改了 tracking_mode，同步更新
          if (tracking_mode && whItem.tracking_mode !== tracking_mode) {
            db.prepare('UPDATE warehouse_items SET tracking_mode = ? WHERE id = ?').run(tracking_mode, whItemId);
            whItem.tracking_mode = tracking_mode;
          }
        } else {
          throw new Error(`明细行 #${oi_id} 未关联产品，无法确定仓库物品`);
        }

        const itemName = product?.name || whItem?.name || `明细#${oi_id}`;

        if (tracking_mode === 'quantity') {
          // 计数模式：直接增减库存
          const beforeQty = whItem.quantity;
          const afterQty = beforeQty + addQty;

          db.prepare(`
            INSERT INTO warehouse_records (warehouse_id, item_id, type, quantity, before_quantity, after_quantity, description, operator_id, batch_no, source_type)
            VALUES (?, ?, 'in', ?, ?, ?, ?, ?, ?, ?)
          `).run(warehouseId, whItemId, addQty, beforeQty, afterQty,
            `采购入库: ${order.order_no} - ${itemName}`, operatorId, batch_no, 'purchase');

          db.prepare('UPDATE warehouse_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
            .run(afterQty, whItemId);

          // 低库存警告
          if (whItem.min_stock > 0 && afterQty <= whItem.min_stock) {
            warnings.push(`⚠️「${itemName}」库存 ${afterQty} 仍低于最低 ${whItem.min_stock}`);
          }
        } else {
          // 计件模式：逐条码入库
          let runningQty = whItem.quantity;
          for (const barcode of asset_barcodes) {
            if (!barcode || !barcode.trim()) throw new Error(`明细行 #${oi_id} 包含空条码`);

            const existing = db.prepare(
              'SELECT * FROM warehouse_asset_items WHERE warehouse_id = ? AND asset_barcode = ?'
            ).get(warehouseId, barcode);
            if (existing) throw new Error(`条码「${barcode}」已存在于仓库中`);

            const beforeQty = runningQty;
            const afterQty = beforeQty + 1;

            const assetResult = db.prepare(`
              INSERT INTO warehouse_asset_items (warehouse_id, item_id, asset_barcode, status)
              VALUES (?, ?, ?, 'in')
            `).run(warehouseId, whItemId, barcode);

            const recResult = db.prepare(`
              INSERT INTO warehouse_records (warehouse_id, item_id, type, quantity, before_quantity, after_quantity, description, operator_id, barcode, source_type)
              VALUES (?, ?, 'in', 1, ?, ?, ?, ?, ?, ?)
            `).run(warehouseId, whItemId, beforeQty, afterQty,
              `采购入库: ${order.order_no} - ${itemName}`, operatorId, barcode, 'purchase');

            db.prepare('UPDATE warehouse_asset_items SET last_record_id = ? WHERE id = ?')
              .run(recResult.lastInsertRowid, assetResult.lastInsertRowid);

            db.prepare('UPDATE warehouse_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
              .run(afterQty, whItemId);

            runningQty = afterQty;
          }
        }

        // 回写 purchase_order_items
        db.prepare(`
          UPDATE purchase_order_items
          SET received_quantity = received_quantity + ?, tracking_mode = ?, item_id = ?
          WHERE id = ?
        `).run(addQty, tracking_mode, whItemId, oi_id);
      }

      // 刷新采购单状态
      const allItems = db.prepare('SELECT * FROM purchase_order_items WHERE order_id = ?').all(order_id);
      const allReceived = allItems.every(it => (it.received_quantity || 0) >= it.quantity);
      const newStatus = allReceived ? 'received' : 'partial_received';

      db.prepare('UPDATE purchase_orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(newStatus, order_id);
    });

    runTx();

    res.json({
      code: 0,
      message: '采购入库成功' + (warnings.length > 0 ? ' - ' + warnings.join('；') : ''),
      data: { warnings }
    });
  } catch (err) {
    console.error('[warehouse.receivePurchaseOrder]', err);
    if (err.message && (err.message.includes('明细行') || err.message.includes('条码') || err.message.includes('产品') || err.message.includes('采购单'))) {
      return res.status(400).json({ code: 400, message: err.message });
    }
    res.status(500).json({ code: 500, message: '采购入库失败' });
  }
};

// ---------- 入库借用：获取可关联的出库单（借调入/迁移入库用） ----------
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
