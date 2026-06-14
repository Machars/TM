const db = require('../db');
const { ORDER_STATUS } = require('../constants/purchase');
const { IN_SOURCE_TYPES } = require('../constants/warehouse');

// ==================== 单据号生成 ====================

function generateOrderNo() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dateStr = `${y}${m}${d}`;
  const prefix = 'PO';
  const { cnt } = db.prepare(
    `SELECT COUNT(*) + 1 as cnt FROM purchase_orders WHERE order_no LIKE ?`
  ).get(`${prefix}-${dateStr}-%`);
  const seq = String(cnt).padStart(4, '0');
  return `${prefix}-${dateStr}-${seq}`;
}

// ==================== 供应商管理 ====================

exports.getSuppliers = (req, res) => {
  try {
    const { page = 1, pageSize = 20, keyword = '' } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE 1=1';
    const params = [];
    if (keyword) {
      where += ' AND (name LIKE ? OR contact_person LIKE ? OR phone LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM purchase_suppliers ${where}`).get(...params);
    const list = db.prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM purchase_orders WHERE supplier_id = s.id) as order_count
      FROM purchase_suppliers s
      ${where}
      ORDER BY s.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[purchase.getSuppliers]', err);
    res.status(500).json({ code: 500, message: '获取供应商列表失败' });
  }
};

exports.getSupplierDetail = (req, res) => {
  try {
    const { id } = req.params;
    const supplier = db.prepare('SELECT * FROM purchase_suppliers WHERE id = ?').get(id);
    if (!supplier) return res.status(404).json({ code: 404, message: '供应商不存在' });

    const orders = db.prepare(`
      SELECT id, order_no, status, expected_date, total_amount, created_at
      FROM purchase_orders WHERE supplier_id = ? ORDER BY created_at DESC LIMIT 20
    `).all(id);

    res.json({ code: 0, data: { ...supplier, recent_orders: orders } });
  } catch (err) {
    console.error('[purchase.getSupplierDetail]', err);
    res.status(500).json({ code: 500, message: '获取供应商详情失败' });
  }
};

exports.createSupplier = (req, res) => {
  try {
    const { name, contact_person = '', phone = '', email = '', address = '', remark = '' } = req.body;
    if (!name) return res.status(400).json({ code: 400, message: '供应商名称不能为空' });

    const result = db.prepare(`
      INSERT INTO purchase_suppliers (name, contact_person, phone, email, address, remark)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(name, contact_person, phone, email, address, remark);

    res.json({ code: 0, message: '供应商创建成功', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('[purchase.createSupplier]', err);
    res.status(500).json({ code: 500, message: '创建供应商失败' });
  }
};

exports.updateSupplier = (req, res) => {
  try {
    const { id } = req.params;
    const { name, contact_person, phone, email, address, remark } = req.body;

    const supplier = db.prepare('SELECT * FROM purchase_suppliers WHERE id = ?').get(id);
    if (!supplier) return res.status(404).json({ code: 404, message: '供应商不存在' });

    db.prepare(`
      UPDATE purchase_suppliers SET
        name = COALESCE(?, name),
        contact_person = COALESCE(?, contact_person),
        phone = COALESCE(?, phone),
        email = COALESCE(?, email),
        address = COALESCE(?, address),
        remark = COALESCE(?, remark),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(name || null,
      contact_person !== undefined ? contact_person : null,
      phone !== undefined ? phone : null,
      email !== undefined ? email : null,
      address !== undefined ? address : null,
      remark !== undefined ? remark : null,
      id);

    res.json({ code: 0, message: '供应商更新成功' });
  } catch (err) {
    console.error('[purchase.updateSupplier]', err);
    res.status(500).json({ code: 500, message: '更新供应商失败' });
  }
};

exports.deleteSupplier = (req, res) => {
  try {
    const { id } = req.params;
    const supplier = db.prepare('SELECT * FROM purchase_suppliers WHERE id = ?').get(id);
    if (!supplier) return res.status(404).json({ code: 404, message: '供应商不存在' });

    const refCount = db.prepare('SELECT COUNT(*) as cnt FROM purchase_orders WHERE supplier_id = ?').get(id).cnt;
    if (refCount > 0) return res.status(400).json({ code: 400, message: `该供应商关联了 ${refCount} 个采购订单，无法删除` });

    db.prepare('DELETE FROM purchase_suppliers WHERE id = ?').run(id);
    res.json({ code: 0, message: '供应商已删除' });
  } catch (err) {
    console.error('[purchase.deleteSupplier]', err);
    res.status(500).json({ code: 500, message: '删除供应商失败' });
  }
};

// ==================== 采购订单 CRUD ====================

/** 创建采购订单 */
exports.createOrder = (req, res) => {
  try {
    const {
      warehouse_id, supplier_id = null,
      expected_date = '', remark = '',
      status = 'draft', items = []
    } = req.body;

    if (!warehouse_id) return res.status(400).json({ code: 400, message: '请选择入库仓库' });
    if (!items || items.length === 0) return res.status(400).json({ code: 400, message: '请至少添加一个采购明细' });

    const warehouse = db.prepare('SELECT * FROM warehouses WHERE id = ?').get(warehouse_id);
    if (!warehouse) return res.status(404).json({ code: 404, message: '仓库不存在' });

    const orderNo = generateOrderNo();

    const runAll = db.transaction(() => {
      let totalAmount = 0;
      for (const it of items) {
        totalAmount += (it.quantity || 0) * (it.unit_price || 0);
      }

      const result = db.prepare(`
        INSERT INTO purchase_orders (warehouse_id, order_no, supplier_id, status, expected_date, operator_id, total_amount, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(warehouse_id, orderNo, supplier_id || null, status, expected_date, req.user.id, totalAmount, remark);

      const orderId = result.lastInsertRowid;

      const insertItem = db.prepare(`
        INSERT INTO purchase_order_items (order_id, product_id, item_id, quantity, unit_price, unit, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const it of items) {
        if (!it.product_id || !it.quantity) continue;
        insertItem.run(orderId, it.product_id, it.item_id || null, it.quantity, it.unit_price || 0, it.unit || '件', it.remark || '');
      }

      // 注意：采购员提交 pending 状态后，由库管通过逐行收货 API 完成入库
      // 此处不再自动执行收货，避免跳过 tracking_mode 区分

      return orderId;
    });

    const newOrderId = runAll();
    res.json({ code: 0, message: '采购单已创建', data: { id: newOrderId, order_no: orderNo } });
  } catch (err) {
    console.error('[purchase.createOrder]', err);
    res.status(500).json({ code: 500, message: err.message || '创建采购单失败' });
  }
};

/** 采购订单列表 */
exports.getOrders = (req, res) => {
  try {
    const { page = 1, pageSize = 20, status = '', supplier_id = '', warehouse_id = '' } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE 1=1';
    const params = [];
    if (status) { where += ' AND po.status = ?'; params.push(status); }
    if (supplier_id) { where += ' AND po.supplier_id = ?'; params.push(Number(supplier_id)); }
    if (warehouse_id) { where += ' AND po.warehouse_id = ?'; params.push(Number(warehouse_id)); }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM purchase_orders po ${where}`).get(...params);

    const list = db.prepare(`
      SELECT po.*,
        ps.name as supplier_name,
        u.nickname as operator_nickname,
        w.name as warehouse_name,
        (SELECT COUNT(*) FROM purchase_order_items WHERE order_id = po.id) as item_count
      FROM purchase_orders po
      LEFT JOIN purchase_suppliers ps ON po.supplier_id = ps.id
      LEFT JOIN users u ON po.operator_id = u.id
      LEFT JOIN warehouses w ON po.warehouse_id = w.id
      ${where}
      ORDER BY po.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[purchase.getOrders]', err);
    res.status(500).json({ code: 500, message: '获取采购单列表失败' });
  }
};

/** 采购订单详情 */
exports.getOrderDetail = (req, res) => {
  try {
    const { id } = req.params;

    const order = db.prepare(`
      SELECT po.*,
        ps.name as supplier_name, ps.contact_person as supplier_contact, ps.phone as supplier_phone,
        u.nickname as operator_nickname,
        w.name as warehouse_name
      FROM purchase_orders po
      LEFT JOIN purchase_suppliers ps ON po.supplier_id = ps.id
      LEFT JOIN users u ON po.operator_id = u.id
      LEFT JOIN warehouses w ON po.warehouse_id = w.id
      WHERE po.id = ?
    `).get(id);
    if (!order) return res.status(404).json({ code: 404, message: '采购单不存在' });

    const items = db.prepare(`
      SELECT poi.*, wp.name as product_name, wp.model, wp.spec, wp.measure_type,
        wb.name as brand_name,
        wi.name as item_name, wi.quantity as stock_qty, wi.tracking_mode as item_tracking_mode
      FROM purchase_order_items poi
      LEFT JOIN warehouse_products wp ON poi.product_id = wp.id
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      LEFT JOIN warehouse_items wi ON poi.item_id = wi.id
      WHERE poi.order_id = ?
      ORDER BY poi.id
    `).all(id);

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
  } catch (err) {
    console.error('[purchase.getOrderDetail]', err);
    res.status(500).json({ code: 500, message: '获取采购单详情失败' });
  }
};

/** 编辑采购单（仅草稿/待收货） */
exports.updateOrder = (req, res) => {
  try {
    const { id } = req.params;
    const { supplier_id, expected_date, remark } = req.body;

    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '采购单不存在' });
    if (order.status === 'received' || order.status === 'cancelled') {
      return res.status(400).json({ code: 400, message: '已收货/已取消的采购单不可编辑' });
    }

    db.prepare(`
      UPDATE purchase_orders SET
        supplier_id = COALESCE(?, supplier_id),
        expected_date = COALESCE(?, expected_date),
        remark = COALESCE(?, remark),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      supplier_id !== undefined ? supplier_id : null,
      expected_date !== undefined ? expected_date : null,
      remark !== undefined ? remark : null,
      id
    );

    // 重新计算总额
    const items = db.prepare('SELECT * FROM purchase_order_items WHERE order_id = ?').all(id);
    let totalAmount = 0;
    for (const it of items) totalAmount += (it.quantity || 0) * (it.unit_price || 0);
    db.prepare('UPDATE purchase_orders SET total_amount = ? WHERE id = ?').run(totalAmount, id);

    res.json({ code: 0, message: '采购单已更新' });
  } catch (err) {
    console.error('[purchase.updateOrder]', err);
    res.status(500).json({ code: 500, message: '更新采购单失败' });
  }
};

/** 取消采购单 */
exports.cancelOrder = (req, res) => {
  try {
    const { id } = req.params;

    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '采购单不存在' });
    if (order.status === 'received') return res.status(400).json({ code: 400, message: '已完全收货的采购单不可取消' });
    if (order.status === 'cancelled') return res.status(400).json({ code: 400, message: '采购单已取消' });

    db.prepare("UPDATE purchase_orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(id);

    res.json({ code: 0, message: '采购单已取消' });
  } catch (err) {
    console.error('[purchase.cancelOrder]', err);
    res.status(500).json({ code: 500, message: '取消采购单失败' });
  }
};

/** 删除采购单（仅草稿/已取消） */
exports.deleteOrder = (req, res) => {
  try {
    const { id } = req.params;

    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '采购单不存在' });
    if (order.status === 'received' || order.status === 'partial_received' || order.status === 'pending') {
      return res.status(400).json({ code: 400, message: '已收货/待收货状态的采购单不可删除' });
    }

    db.prepare('DELETE FROM purchase_orders WHERE id = ?').run(id);
    res.json({ code: 0, message: '采购单已删除' });
  } catch (err) {
    console.error('[purchase.deleteOrder]', err);
    res.status(500).json({ code: 500, message: '删除采购单失败' });
  }
};

// ==================== 采购明细行管理 ====================

/** 添加明细行 */
exports.addOrderItem = (req, res) => {
  try {
    const { id } = req.params;
    const { product_id, item_id, quantity = 0, unit_price = 0, unit = '件', remark = '' } = req.body;

    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '采购单不存在' });
    if (order.status === 'received' || order.status === 'cancelled') {
      return res.status(400).json({ code: 400, message: '已收货/已取消的采购单不可添加明细' });
    }

    if (!product_id || !quantity || quantity <= 0) {
      return res.status(400).json({ code: 400, message: '请选择产品并填写有效数量' });
    }

    const result = db.prepare(`
      INSERT INTO purchase_order_items (order_id, product_id, item_id, quantity, unit_price, unit, remark)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(id, product_id, item_id || null, quantity, unit_price, unit, remark);

    // 更新订单总额
    const items = db.prepare('SELECT * FROM purchase_order_items WHERE order_id = ?').all(id);
    let totalAmount = 0;
    for (const it of items) totalAmount += (it.quantity || 0) * (it.unit_price || 0);
    db.prepare('UPDATE purchase_orders SET total_amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(totalAmount, id);

    res.json({ code: 0, message: '明细行已添加', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('[purchase.addOrderItem]', err);
    res.status(500).json({ code: 500, message: '添加明细行失败' });
  }
};

/** 更新明细行 */
exports.updateOrderItem = (req, res) => {
  try {
    const { id, oiId } = req.params;
    const { quantity, unit_price, unit, remark } = req.body;

    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '采购单不存在' });
    if (order.status === 'received' || order.status === 'cancelled') {
      return res.status(400).json({ code: 400, message: '已收货/已取消的采购单不可编辑明细' });
    }

    const line = db.prepare('SELECT * FROM purchase_order_items WHERE id = ? AND order_id = ?').get(oiId, id);
    if (!line) return res.status(404).json({ code: 404, message: '明细行不存在' });

    db.prepare(`
      UPDATE purchase_order_items SET
        quantity = COALESCE(?, quantity),
        unit_price = COALESCE(?, unit_price),
        unit = COALESCE(?, unit),
        remark = COALESCE(?, remark)
      WHERE id = ?
    `).run(
      quantity !== undefined ? quantity : null,
      unit_price !== undefined ? unit_price : null,
      unit !== undefined ? unit : null,
      remark !== undefined ? remark : null,
      oiId
    );

    // 更新订单总额
    const items = db.prepare('SELECT * FROM purchase_order_items WHERE order_id = ?').all(id);
    let totalAmount = 0;
    for (const it of items) totalAmount += (it.quantity || 0) * (it.unit_price || 0);
    db.prepare('UPDATE purchase_orders SET total_amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(totalAmount, id);

    res.json({ code: 0, message: '明细行已更新' });
  } catch (err) {
    console.error('[purchase.updateOrderItem]', err);
    res.status(500).json({ code: 500, message: '更新明细行失败' });
  }
};

/** 删除明细行 */
exports.deleteOrderItem = (req, res) => {
  try {
    const { id, oiId } = req.params;

    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    if (!order) return res.status(404).json({ code: 404, message: '采购单不存在' });
    if (order.status === 'received' || order.status === 'cancelled') {
      return res.status(400).json({ code: 400, message: '已收货/已取消的采购单不可删除明细' });
    }

    db.prepare('DELETE FROM purchase_order_items WHERE id = ? AND order_id = ?').run(oiId, id);

    // 更新订单总额
    const items = db.prepare('SELECT * FROM purchase_order_items WHERE order_id = ?').all(id);
    let totalAmount = 0;
    for (const it of items) totalAmount += (it.quantity || 0) * (it.unit_price || 0);
    db.prepare('UPDATE purchase_orders SET total_amount = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(totalAmount, id);

    res.json({ code: 0, message: '明细行已删除' });
  } catch (err) {
    console.error('[purchase.deleteOrderItem]', err);
    res.status(500).json({ code: 500, message: '删除明细行失败' });
  }
};

// ==================== 枚举 ====================

exports.getOrderStatuses = (_req, res) => {
  res.json({
    code: 0,
    data: Object.entries(ORDER_STATUS).map(([value, label]) => ({ value, label }))
  });
};

/** 未完成采购单列表（供仓库入库关联用） */
exports.getPendingOrders = (req, res) => {
  try {
    const { warehouse_id = '' } = req.query;

    let where = "WHERE po.status IN ('pending','partial_received')";
    const params = [];
    if (warehouse_id) { where += ' AND po.warehouse_id = ?'; params.push(Number(warehouse_id)); }

    const total = db.prepare(`SELECT COUNT(*) as total FROM purchase_orders po ${where}`).get(...params).total;
    const list = db.prepare(`
      SELECT po.id, po.order_no, po.status, po.created_at,
        ps.name as supplier_name,
        (SELECT COUNT(*) FROM purchase_order_items WHERE order_id = po.id) as item_count
      FROM purchase_orders po
      LEFT JOIN purchase_suppliers ps ON po.supplier_id = ps.id
      ${where}
      ORDER BY po.created_at DESC
      LIMIT 50
    `).all(...params);

    res.json({ code: 0, data: { list, total } });
  } catch (err) {
    console.error('[purchase.getPendingOrders]', err);
    res.status(500).json({ code: 500, message: '获取未完成采购单失败' });
  }
};
