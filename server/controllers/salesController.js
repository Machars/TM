const db = require('../db');

// 生成销售单号
function generateOrderNo() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const count = db.prepare(
    "SELECT COUNT(*) as cnt FROM sales_orders WHERE order_no LIKE 'SO-' || ? || '-%'"
  ).get(date).cnt + 1;
  return `SO-${date}-${String(count).padStart(3, '0')}`;
}

// ==================== 销售单列表 ====================
exports.getOrders = (req, res) => {
  try {
    const { warehouse_id, status, keyword, page = 1, pageSize = 20 } = req.query;
    const conditions = ['1=1'];
    const params = [];

    if (warehouse_id) {
      conditions.push('so.warehouse_id = ?');
      params.push(warehouse_id);
    }
    if (status) {
      conditions.push('so.status = ?');
      params.push(status);
    }
    if (keyword) {
      conditions.push('(so.order_no LIKE ? OR so.customer_name LIKE ?)');
      params.push(`%${keyword}%`, `%${keyword}%`);
    }

    const where = conditions.join(' AND ');
    const offset = (page - 1) * pageSize;

    const list = db.prepare(`
      SELECT so.*, w.name as warehouse_name, u.nickname as operator_nickname,
        (SELECT COUNT(*) FROM sales_order_items WHERE order_id = so.id) as item_count
      FROM sales_orders so
      LEFT JOIN warehouses w ON so.warehouse_id = w.id
      LEFT JOIN users u ON so.operator_id = u.id
      WHERE ${where}
      ORDER BY so.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, pageSize, offset);

    const totalRes = db.prepare(
      `SELECT COUNT(*) as total FROM sales_orders so WHERE ${where}`
    ).get(...params);

    res.json({ code: 0, data: { list, total: totalRes.total } });
  } catch (err) {
    console.error('[sales.getOrders]', err);
    res.status(500).json({ code: 500, message: '获取销售单列表失败' });
  }
};

// ==================== 创建销售单 ====================
exports.createOrder = (req, res) => {
  try {
    const { warehouse_id, customer_name, status = 'draft', expected_date, remark, items = [] } = req.body;

    if (!warehouse_id) return res.status(400).json({ code: 400, message: '缺少仓库参数' });
    if (items.length === 0) return res.status(400).json({ code: 400, message: '请至少添加一个产品' });

    const orderNo = generateOrderNo();
    const result = db.prepare(`
      INSERT INTO sales_orders (warehouse_id, order_no, customer_name, status, expected_date, operator_id, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(warehouse_id, orderNo, customer_name || '', status, expected_date || '', req.user.id, remark || '');

    const orderId = result.lastInsertRowid;

    const insertItem = db.prepare(`
      INSERT INTO sales_order_items (order_id, product_id, item_id, quantity, unit_price, unit, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    let totalAmount = 0;
    for (const it of items) {
      const qty = it.quantity || 1;
      const up = it.unit_price || 0;
      totalAmount += qty * up;
      insertItem.run(orderId, it.product_id || null, it.item_id || null, qty, up, it.unit || '', it.remark || '');
    }

    db.prepare('UPDATE sales_orders SET total_amount = ? WHERE id = ?').run(totalAmount, orderId);

    res.json({ code: 0, data: { id: orderId, order_no: orderNo }, message: '销售单已创建' });
  } catch (err) {
    console.error('[sales.createOrder]', err);
    res.status(500).json({ code: 500, message: '创建销售单失败' });
  }
};

// ==================== 销售单详情 ====================
exports.getOrderDetail = (req, res) => {
  try {
    const { id } = req.params;
    const order = db.prepare(`
      SELECT so.*, w.name as warehouse_name, u.nickname as operator_nickname
      FROM sales_orders so
      LEFT JOIN warehouses w ON so.warehouse_id = w.id
      LEFT JOIN users u ON so.operator_id = u.id
      WHERE so.id = ?
    `).get(id);
    if (!order) return res.status(404).json({ code: 404, message: '销售单不存在' });

    const items = db.prepare(`
      SELECT soi.*, wi.name as item_name, wi.unit, wp.name as product_name
      FROM sales_order_items soi
      LEFT JOIN warehouse_items wi ON soi.item_id = wi.id
      LEFT JOIN warehouse_products wp ON soi.product_id = wp.id
      WHERE soi.order_id = ?
      ORDER BY soi.id
    `).all(id);

    res.json({ code: 0, data: { ...order, items } });
  } catch (err) {
    console.error('[sales.getOrderDetail]', err);
    res.status(500).json({ code: 500, message: '获取销售单详情失败' });
  }
};

// ==================== 更新销售单 ====================
exports.updateOrder = (req, res) => {
  try {
    const { id } = req.params;
    const { customer_name, expected_date, remark, items } = req.body;

    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '销售单不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可编辑' });

    db.prepare(`
      UPDATE sales_orders SET customer_name = COALESCE(?, customer_name),
        expected_date = COALESCE(?, expected_date),
        remark = COALESCE(?, remark),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      customer_name !== undefined ? customer_name : null,
      expected_date !== undefined ? expected_date : null,
      remark !== undefined ? remark : null,
      id
    );

    // 如果有传入 items，则替换所有明细行
    if (items && Array.isArray(items)) {
      db.prepare('DELETE FROM sales_order_items WHERE order_id = ?').run(id);
      const insertItem = db.prepare(`
        INSERT INTO sales_order_items (order_id, product_id, item_id, quantity, unit_price, unit, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      let totalAmount = 0;
      for (const it of items) {
        const qty = it.quantity || 1;
        const up = it.unit_price || 0;
        totalAmount += qty * up;
        insertItem.run(id, it.product_id || null, it.item_id || null, qty, up, it.unit || '', it.remark || '');
      }
      db.prepare('UPDATE sales_orders SET total_amount = ? WHERE id = ?').run(totalAmount, id);
    }

    res.json({ code: 0, message: '销售单已更新' });
  } catch (err) {
    console.error('[sales.updateOrder]', err);
    res.status(500).json({ code: 500, message: '更新销售单失败' });
  }
};

// ==================== 删除销售单 ====================
exports.deleteOrder = (req, res) => {
  try {
    const { id } = req.params;
    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '销售单不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可删除' });

    db.prepare('DELETE FROM sales_orders WHERE id = ?').run(id);
    res.json({ code: 0, message: '销售单已删除' });
  } catch (err) {
    console.error('[sales.deleteOrder]', err);
    res.status(500).json({ code: 500, message: '删除销售单失败' });
  }
};

// ==================== 添加明细行 ====================
exports.addOrderItem = (req, res) => {
  try {
    const { id } = req.params;
    const { product_id, item_id, quantity, unit_price, unit, remark } = req.body;

    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '销售单不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可编辑' });

    const result = db.prepare(`
      INSERT INTO sales_order_items (order_id, product_id, item_id, quantity, unit_price, unit, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, product_id || null, item_id || null, quantity || 1, unit_price || 0, unit || '', remark || '');

    res.json({ code: 0, data: { id: result.lastInsertRowid }, message: '明细行已添加' });
  } catch (err) {
    console.error('[sales.addOrderItem]', err);
    res.status(500).json({ code: 500, message: '添加明细行失败' });
  }
};

// ==================== 编辑明细行 ====================
exports.updateOrderItem = (req, res) => {
  try {
    const { id, oiId } = req.params;
    const { quantity, unit_price, remark } = req.body;

    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '销售单不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可编辑' });

    db.prepare(`
      UPDATE sales_order_items SET
        quantity = COALESCE(?, quantity),
        unit_price = COALESCE(?, unit_price),
        remark = COALESCE(?, remark)
      WHERE id = ? AND order_id = ?
    `).run(
      quantity !== undefined ? quantity : null,
      unit_price !== undefined ? unit_price : null,
      remark !== undefined ? remark : null,
      oiId, id
    );

    res.json({ code: 0, message: '明细行已更新' });
  } catch (err) {
    console.error('[sales.updateOrderItem]', err);
    res.status(500).json({ code: 500, message: '更新明细行失败' });
  }
};

// ==================== 删除明细行 ====================
exports.deleteOrderItem = (req, res) => {
  try {
    const { id, oiId } = req.params;

    const order = db.prepare('SELECT * FROM sales_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '销售单不存在' });
    if (order.status !== 'draft') return res.status(400).json({ code: 400, message: '只有草稿状态可编辑' });

    db.prepare('DELETE FROM sales_order_items WHERE id = ? AND order_id = ?').run(oiId, id);
    res.json({ code: 0, message: '明细行已删除' });
  } catch (err) {
    console.error('[sales.deleteOrderItem]', err);
    res.status(500).json({ code: 500, message: '删除明细行失败' });
  }
};

// ==================== 获取可关联的待出库销售单 ====================
exports.getPendingOrders = (req, res) => {
  try {
    const { warehouse_id } = req.query;
    const conditions = ["so.status IN ('confirmed','shipped')"];
    const params = [];
    if (warehouse_id) {
      conditions.push('so.warehouse_id = ?');
      params.push(warehouse_id);
    }

    const where = conditions.join(' AND ');
    const list = db.prepare(`
      SELECT so.*, w.name as warehouse_name, u.nickname as operator_nickname,
        (SELECT COUNT(*) FROM sales_order_items WHERE order_id = so.id) as item_count
      FROM sales_orders so
      LEFT JOIN warehouses w ON so.warehouse_id = w.id
      LEFT JOIN users u ON so.operator_id = u.id
      WHERE ${where}
      ORDER BY so.created_at DESC
    `).all(...params);

    res.json({ code: 0, data: { list } });
  } catch (err) {
    console.error('[sales.getPendingOrders]', err);
    res.status(500).json({ code: 500, message: '获取待出库销售单列表失败' });
  }
};
