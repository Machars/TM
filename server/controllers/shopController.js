const db = require('../db');

// 生成商城订单号
function generateShopOrderNo() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const count = db.prepare(
    "SELECT COUNT(*) as cnt FROM shop_orders WHERE order_no LIKE 'MALL-' || ? || '-%'"
  ).get(date).cnt + 1;
  return `MALL-${date}-${String(count).padStart(3, '0')}`;
}

// 生成销售单号（复用 sales 逻辑）
function generateSalesOrderNo() {
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const count = db.prepare(
    "SELECT COUNT(*) as cnt FROM sales_orders WHERE order_no LIKE 'SO-' || ? || '-%'"
  ).get(date).cnt + 1;
  return `SO-${date}-${String(count).padStart(3, '0')}`;
}

// ==================== 商品列表（商城前台） ====================

exports.getProducts = (req, res) => {
  try {
    const { keyword = '', page = 1, pageSize = 20, category_id = '', brand_id = '' } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE wp.on_shelf = 1';
    const params = [];

    if (keyword) {
      where += ' AND (wp.name LIKE ? OR wp.model LIKE ? OR wp.spec LIKE ? OR wp.shop_description LIKE ?)';
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw, kw);
    }
    if (category_id) { where += ' AND wp.category_id = ?'; params.push(Number(category_id)); }
    if (brand_id) { where += ' AND wp.brand_id = ?'; params.push(Number(brand_id)); }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM warehouse_products wp ${where}`).get(...params);

    const list = db.prepare(`
      SELECT wp.*, wb.name as brand_name, wc.name as category_name,
        COALESCE((SELECT SUM(wi.quantity) FROM warehouse_items wi WHERE wi.product_id = wp.id), 0) as stock_qty
      FROM warehouse_products wp
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      LEFT JOIN warehouse_categories wc ON wp.category_id = wc.id
      ${where}
      ORDER BY wp.shop_sort_order ASC, wp.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[shop.getProducts]', err);
    res.status(500).json({ code: 500, message: '获取商城商品列表失败' });
  }
};

// ==================== 商品详情 ====================

exports.getProductDetail = (req, res) => {
  try {
    const { id } = req.params;
    const product = db.prepare(`
      SELECT wp.*, wb.name as brand_name, wc.name as category_name,
        COALESCE((SELECT SUM(wi.quantity) FROM warehouse_items wi WHERE wi.product_id = wp.id), 0) as stock_qty
      FROM warehouse_products wp
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      LEFT JOIN warehouse_categories wc ON wp.category_id = wc.id
      WHERE wp.id = ? AND wp.on_shelf = 1
    `).get(id);

    if (!product) return res.status(404).json({ code: 404, message: '商品不存在或已下架' });

    // 获取产品参数
    const params = db.prepare(
      'SELECT * FROM warehouse_product_params WHERE product_id = ? ORDER BY sort_order, id'
    ).all(id);

    // 获取可用仓库库存明细
    const stocks = db.prepare(`
      SELECT wi.id, wi.warehouse_id, w.name as warehouse_name, wi.quantity, wi.unit
      FROM warehouse_items wi
      JOIN warehouses w ON wi.warehouse_id = w.id
      WHERE wi.product_id = ? AND wi.quantity > 0
      ORDER BY w.name
    `).all(id);

    res.json({ code: 0, data: { ...product, params, stocks } });
  } catch (err) {
    console.error('[shop.getProductDetail]', err);
    res.status(500).json({ code: 500, message: '获取商品详情失败' });
  }
};

// ==================== 购物车 ====================

exports.getCartItems = (req, res) => {
  try {
    const items = db.prepare(`
      SELECT sci.*, wp.name as product_name, wp.model, wp.spec, wp.image_url,
        wp.sale_price, wp.unit, wb.name as brand_name,
        COALESCE((SELECT SUM(wi.quantity) FROM warehouse_items wi WHERE wi.product_id = sci.product_id), 0) as stock_qty
      FROM shop_cart_items sci
      JOIN warehouse_products wp ON sci.product_id = wp.id
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      WHERE sci.user_id = ? AND wp.on_shelf = 1
      ORDER BY sci.created_at DESC
    `).all(req.user.id);

    res.json({ code: 0, data: items });
  } catch (err) {
    console.error('[shop.getCartItems]', err);
    res.status(500).json({ code: 500, message: '获取购物车失败' });
  }
};

exports.addToCart = (req, res) => {
  try {
    const { product_id, quantity = 1 } = req.body;

    if (!product_id) return res.status(400).json({ code: 400, message: '请选择商品' });

    const product = db.prepare(
      'SELECT * FROM warehouse_products WHERE id = ? AND on_shelf = 1'
    ).get(product_id);
    if (!product) return res.status(404).json({ code: 404, message: '商品不存在或已下架' });

    const existing = db.prepare(
      'SELECT * FROM shop_cart_items WHERE user_id = ? AND product_id = ?'
    ).get(req.user.id, product_id);

    if (existing) {
      db.prepare('UPDATE shop_cart_items SET quantity = quantity + ? WHERE id = ?')
        .run(Number(quantity), existing.id);
    } else {
      db.prepare('INSERT INTO shop_cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)')
        .run(req.user.id, product_id, Number(quantity));
    }

    res.json({ code: 0, message: '已加入购物车' });
  } catch (err) {
    console.error('[shop.addToCart]', err);
    res.status(500).json({ code: 500, message: '加入购物车失败' });
  }
};

exports.updateCartItem = (req, res) => {
  try {
    const { ciId } = req.params;
    const { quantity } = req.body;

    const item = db.prepare(
      'SELECT * FROM shop_cart_items WHERE id = ? AND user_id = ?'
    ).get(ciId, req.user.id);
    if (!item) return res.status(404).json({ code: 404, message: '购物车条目不存在' });

    if (quantity <= 0) {
      db.prepare('DELETE FROM shop_cart_items WHERE id = ?').run(ciId);
      res.json({ code: 0, message: '已从购物车移除' });
    } else {
      db.prepare('UPDATE shop_cart_items SET quantity = ? WHERE id = ?').run(Number(quantity), ciId);
      res.json({ code: 0, message: '购物车已更新' });
    }
  } catch (err) {
    console.error('[shop.updateCartItem]', err);
    res.status(500).json({ code: 500, message: '更新购物车失败' });
  }
};

exports.removeCartItem = (req, res) => {
  try {
    const { ciId } = req.params;
    const item = db.prepare(
      'SELECT * FROM shop_cart_items WHERE id = ? AND user_id = ?'
    ).get(ciId, req.user.id);
    if (!item) return res.status(404).json({ code: 404, message: '购物车条目不存在' });

    db.prepare('DELETE FROM shop_cart_items WHERE id = ?').run(ciId);
    res.json({ code: 0, message: '已从购物车移除' });
  } catch (err) {
    console.error('[shop.removeCartItem]', err);
    res.status(500).json({ code: 500, message: '移除购物车失败' });
  }
};

exports.clearCart = (req, res) => {
  try {
    db.prepare('DELETE FROM shop_cart_items WHERE user_id = ?').run(req.user.id);
    res.json({ code: 0, message: '购物车已清空' });
  } catch (err) {
    console.error('[shop.clearCart]', err);
    res.status(500).json({ code: 500, message: '清空购物车失败' });
  }
};

// ==================== 下单（仅创建订单，不创建销售单） ====================

exports.createOrder = (req, res) => {
  try {
    const {
      receiver_name = '', receiver_phone = '', receiver_address = '',
      remark = '', items = []
    } = req.body;

    if (!items || items.length === 0) {
      return res.status(400).json({ code: 400, message: '请至少选择一个商品' });
    }

    // 校验商品是否存在
    const productIds = items.map(it => it.product_id);
    const products = db.prepare(
      `SELECT id, name, sale_price, unit FROM warehouse_products WHERE id IN (${productIds.map(() => '?').join(',')}) AND on_shelf = 1`
    ).all(...productIds);

    if (products.length !== productIds.length) {
      return res.status(400).json({ code: 400, message: '部分商品已下架，请刷新后重试' });
    }

    const productMap = {};
    for (const p of products) { productMap[p.id] = p; }

    // 查找每个产品对应的仓库库存（优先库存最多的）
    const warehouseItems = db.prepare(`
      SELECT wi.*, w.id as wid FROM warehouse_items wi
      JOIN warehouses w ON wi.warehouse_id = w.id
      WHERE wi.product_id IN (${productIds.map(() => '?').join(',')}) AND wi.quantity > 0
      ORDER BY wi.quantity DESC
    `).all(...productIds);

    const itemByProduct = {};
    for (const wi of warehouseItems) {
      if (!itemByProduct[wi.product_id]) {
        itemByProduct[wi.product_id] = wi;
      }
    }

    // 校验库存
    for (const it of items) {
      const p = productMap[it.product_id];
      if (!p) return res.status(400).json({ code: 400, message: `商品「${it.product_name}」已下架` });
      const wi = itemByProduct[it.product_id];
      if (!wi) return res.status(400).json({ code: 400, message: `商品「${p.name}」库存不足` });
    }

    const runAll = db.transaction(() => {
      // 1. 创建商城订单（状态 pending，支付状态 unpaid）
      const mallOrderNo = generateShopOrderNo();
      let totalAmount = 0;

      const mallOrderResult = db.prepare(`
        INSERT INTO shop_orders (order_no, user_id, status, payment_status, receiver_name, receiver_phone, receiver_address, total_amount, remark)
        VALUES (?, ?, 'pending', 'unpaid', ?, ?, ?, 0, ?)
      `).run(mallOrderNo, req.user.id, receiver_name, receiver_phone, receiver_address, remark);

      const mallOrderId = mallOrderResult.lastInsertRowid;

      // 2. 插入商城订单明细
      const insertMallItem = db.prepare(`
        INSERT INTO shop_order_items (order_id, product_id, item_id, quantity, unit_price, unit, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

      for (const it of items) {
        const p = productMap[it.product_id];
        const wi = itemByProduct[it.product_id];

        const qty = Number(it.quantity) || 1;
        const up = p.sale_price || 0;
        totalAmount += qty * up;

        insertMallItem.run(mallOrderId, p.id, wi.id, qty, up, p.unit || '件', it.remark || '');
      }

      // 更新商城订单总额
      db.prepare('UPDATE shop_orders SET total_amount = ? WHERE id = ?').run(totalAmount, mallOrderId);

      return { id: mallOrderId, order_no: mallOrderNo, total_amount: totalAmount };
    });

    const result = runAll();

    res.json({
      code: 0,
      message: '下单成功！请完成支付',
      data: result
    });
  } catch (err) {
    console.error('[shop.createOrder]', err);
    res.status(500).json({ code: 500, message: '下单失败: ' + (err.message || '') });
  }
};

// ==================== 模拟支付 ====================

exports.payOrder = (req, res) => {
  try {
    const { id } = req.params;
    const { method = 'wechat' } = req.body;

    const validMethods = ['wechat', 'alipay', 'bank_transfer', 'cash', 'family_balance'];
    if (!validMethods.includes(method)) {
      return res.status(400).json({ code: 400, message: '不支持的支付方式' });
    }

    // 校验订单归属与状态
    const order = db.prepare(
      'SELECT * FROM shop_orders WHERE id = ? AND user_id = ?'
    ).get(id, req.user.id);
    if (!order) return res.status(404).json({ code: 404, message: '订单不存在' });
    if (order.status !== 'pending') return res.status(400).json({ code: 400, message: '订单状态不允许支付' });
    if (order.payment_status !== 'unpaid') return res.status(400).json({ code: 400, message: '订单已支付或已退款' });

    // 获取订单明细
    const items = db.prepare(`
      SELECT soi.*, wp.name as product_name, wi.warehouse_id
      FROM shop_order_items soi
      JOIN warehouse_products wp ON soi.product_id = wp.id
      JOIN warehouse_items wi ON soi.item_id = wi.id
      WHERE soi.order_id = ?
    `).all(id);

    if (items.length === 0) return res.status(400).json({ code: 400, message: '订单无明细' });

    const runAll = db.transaction(() => {
      // 1. 更新支付状态
      db.prepare(`
        UPDATE shop_orders SET
          payment_status = 'paid',
          payment_method = ?,
          payment_time = CURRENT_TIMESTAMP,
          status = 'confirmed',
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(method, id);

      // 2. 确定主要仓库
      const primaryWarehouseId = items[0].warehouse_id;

      // 3. 创建销售订单
      const salesOrderNo = generateSalesOrderNo();
      const receiverName = order.receiver_name || ('用户#' + order.user_id);
      const salesResult = db.prepare(`
        INSERT INTO sales_orders (warehouse_id, order_no, customer_name, status, total_amount, expected_date, operator_id, remark)
        VALUES (?, ?, ?, 'confirmed', ?, date('now', '+3 days'), ?, ?)
      `).run(primaryWarehouseId, salesOrderNo, receiverName, order.total_amount, order.user_id,
        '商城订单自动生成 · ' + order.order_no + ' · 支付方式: ' + method);

      const salesOrderId = salesResult.lastInsertRowid;

      // 4. 插入销售单明细
      const insertSalesItem = db.prepare(`
        INSERT INTO sales_order_items (order_id, product_id, item_id, quantity, unit_price, unit, remark)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      for (const oi of items) {
        insertSalesItem.run(salesOrderId, oi.product_id, oi.item_id, oi.quantity, oi.unit_price, oi.unit,
          '商城订单 · ' + order.order_no);
      }

      // 5. 回写商城订单的 sales_order_id
      db.prepare('UPDATE shop_orders SET sales_order_id = ? WHERE id = ?').run(salesOrderId, id);

      // 6. 清空购物车中已支付商品
      const productIds = items.map(it => it.product_id);
      db.prepare(
        `DELETE FROM shop_cart_items WHERE user_id = ? AND product_id IN (${productIds.map(() => '?').join(',')})`
      ).run(order.user_id, ...productIds);

      return { sales_order_no: salesOrderNo };
    });

    const result = runAll();

    res.json({
      code: 0,
      message: '支付成功！已生成销售单，等待出库',
      data: { ...result, payment_method: method }
    });
  } catch (err) {
    console.error('[shop.payOrder]', err);
    res.status(500).json({ code: 500, message: '支付失败: ' + (err.message || '') });
  }
};

// ==================== 商城订单列表 ====================

exports.getOrders = (req, res) => {
  try {
    const { page = 1, pageSize = 20, status = '' } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE so.user_id = ?';
    const params = [req.user.id];
    if (status) { where += ' AND so.status = ?'; params.push(status); }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM shop_orders so ${where}`).get(...params);

    const list = db.prepare(`
      SELECT so.*, sal.order_no as sales_order_no, sal.status as sales_status,
        (SELECT COUNT(*) FROM shop_order_items WHERE order_id = so.id) as item_count
      FROM shop_orders so
      LEFT JOIN sales_orders sal ON so.sales_order_id = sal.id
      ${where}
      ORDER BY so.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[shop.getOrders]', err);
    res.status(500).json({ code: 500, message: '获取订单列表失败' });
  }
};

// ==================== 商城订单详情 ====================

exports.getOrderDetail = (req, res) => {
  try {
    const { id } = req.params;
    const order = db.prepare(`
      SELECT so.*, sal.order_no as sales_order_no, sal.status as sales_status,
        u.nickname as user_nickname
      FROM shop_orders so
      LEFT JOIN sales_orders sal ON so.sales_order_id = sal.id
      LEFT JOIN users u ON so.user_id = u.id
      WHERE so.id = ? AND so.user_id = ?
    `).get(id, req.user.id);

    if (!order) return res.status(404).json({ code: 404, message: '订单不存在' });

    const items = db.prepare(`
      SELECT soi.*, wp.name as product_name, wp.model, wp.spec, wp.image_url,
        wb.name as brand_name,
        COALESCE((SELECT SUM(wi.quantity) FROM warehouse_items wi WHERE wi.product_id = soi.product_id), 0) as stock_qty
      FROM shop_order_items soi
      JOIN warehouse_products wp ON soi.product_id = wp.id
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      WHERE soi.order_id = ?
      ORDER BY soi.id
    `).all(id);

    res.json({ code: 0, data: { ...order, items } });
  } catch (err) {
    console.error('[shop.getOrderDetail]', err);
    res.status(500).json({ code: 500, message: '获取订单详情失败' });
  }
};

// ==================== 取消商城订单 ====================

exports.cancelOrder = (req, res) => {
  try {
    const { id } = req.params;

    const order = db.prepare('SELECT * FROM shop_orders WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!order) return res.status(404).json({ code: 404, message: '订单不存在' });
    if (order.status === 'shipped' || order.status === 'completed') {
      return res.status(400).json({ code: 400, message: '已发货/已完成的订单不可取消' });
    }
    if (order.status === 'cancelled') {
      return res.status(400).json({ code: 400, message: '订单已取消' });
    }

    const runAll = db.transaction(() => {
      db.prepare("UPDATE shop_orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(id);

      // 同时取消关联的销售单（如果未出库）
      if (order.sales_order_id) {
        const salesOrder = db.prepare("SELECT * FROM sales_orders WHERE id = ? AND status IN ('confirmed','draft')").get(order.sales_order_id);
        if (salesOrder) {
          db.prepare("UPDATE sales_orders SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(order.sales_order_id);
        }
      }
    });

    runAll();
    res.json({ code: 0, message: '订单已取消' });
  } catch (err) {
    console.error('[shop.cancelOrder]', err);
    res.status(500).json({ code: 500, message: '取消订单失败' });
  }
};

// ==================== 后台管理：商品上架管理 ====================

exports.adminGetAllProducts = (req, res) => {
  try {
    const { keyword = '', page = 1, pageSize = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE 1=1';
    const params = [];
    if (keyword) {
      where += ' AND (wp.name LIKE ? OR wp.model LIKE ? OR wp.spec LIKE ?)';
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM warehouse_products wp ${where}`).get(...params);

    const list = db.prepare(`
      SELECT wp.*, wb.name as brand_name, wc.name as category_name,
        COALESCE((SELECT SUM(wi.quantity) FROM warehouse_items wi WHERE wi.product_id = wp.id), 0) as stock_qty
      FROM warehouse_products wp
      LEFT JOIN warehouse_brands wb ON wp.brand_id = wb.id
      LEFT JOIN warehouse_categories wc ON wp.category_id = wc.id
      ${where}
      ORDER BY wp.id DESC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[shop.adminGetAllProducts]', err);
    res.status(500).json({ code: 500, message: '获取产品列表失败' });
  }
};

exports.adminUpdateProduct = (req, res) => {
  try {
    const { id } = req.params;
    const { sale_price, on_shelf, shop_sort_order, shop_description } = req.body;

    const product = db.prepare('SELECT * FROM warehouse_products WHERE id = ?').get(id);
    if (!product) return res.status(404).json({ code: 404, message: '产品不存在' });

    db.prepare(`
      UPDATE warehouse_products SET
        sale_price = COALESCE(?, sale_price),
        on_shelf = COALESCE(?, on_shelf),
        shop_sort_order = COALESCE(?, shop_sort_order),
        shop_description = COALESCE(?, shop_description)
      WHERE id = ?
    `).run(
      sale_price !== undefined ? sale_price : null,
      on_shelf !== undefined ? on_shelf : null,
      shop_sort_order !== undefined ? shop_sort_order : null,
      shop_description !== undefined ? shop_description : null,
      id
    );

    res.json({ code: 0, message: '商品上架信息已更新' });
  } catch (err) {
    console.error('[shop.adminUpdateProduct]', err);
    res.status(500).json({ code: 500, message: '更新商品信息失败' });
  }
};

// ==================== 后台管理：所有订单 ====================

exports.adminGetOrders = (req, res) => {
  try {
    const { page = 1, pageSize = 20, status = '', keyword = '' } = req.query;
    const offset = (Number(page) - 1) * Number(pageSize);

    let where = 'WHERE 1=1';
    const params = [];
    if (status) { where += ' AND so.status = ?'; params.push(status); }
    if (keyword) {
      where += ' AND (so.order_no LIKE ? OR so.receiver_name LIKE ? OR so.receiver_phone LIKE ?)';
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }

    const { total } = db.prepare(`SELECT COUNT(*) as total FROM shop_orders so ${where}`).get(...params);

    const list = db.prepare(`
      SELECT so.*, u.nickname as user_nickname, sal.order_no as sales_order_no, sal.status as sales_status,
        (SELECT COUNT(*) FROM shop_order_items WHERE order_id = so.id) as item_count
      FROM shop_orders so
      LEFT JOIN users u ON so.user_id = u.id
      LEFT JOIN sales_orders sal ON so.sales_order_id = sal.id
      ${where}
      ORDER BY so.created_at DESC
      LIMIT ? OFFSET ?
    `).all(...params, Number(pageSize), offset);

    res.json({ code: 0, data: { list, total, page: Number(page), pageSize: Number(pageSize) } });
  } catch (err) {
    console.error('[shop.adminGetOrders]', err);
    res.status(500).json({ code: 500, message: '获取订单列表失败' });
  }
};

// ==================== 商城客服 ====================

let csWsManager = null;
function getCsWsManager() {
  if (!csWsManager) {
    try { csWsManager = require('../wsManager'); } catch { csWsManager = null; }
  }
  return csWsManager;
}

// 通知所有有 warehouse:write 权限的在线客服
function notifyAgents(event) {
  const wsm = getCsWsManager();
  if (!wsm) return;

  // 查找所有拥有 warehouse:write 权限的角色
  const roleIds = db.prepare(`
    SELECT rp.role_id FROM role_permissions rp
    JOIN permissions p ON rp.permission_id = p.id
    WHERE p.code = 'warehouse:write'
  `).all().map(r => r.role_id);

  if (roleIds.length === 0) return;

  const agents = db.prepare(`
    SELECT DISTINCT u.id FROM users u
    WHERE u.role_id IN (${roleIds.map(() => '?').join(',')}) AND u.status = 1
  `).all(...roleIds);

  for (const a of agents) {
    wsm.sendToUser(a.id, event);
  }
}

// POST /api/shop/cs/sessions — 客人发起客服会话
exports.createCsSession = (req, res) => {
  try {
    const { subject, source, order_id } = req.body;

    // 校验来源
    const validSources = ['shop_home', 'order_detail'];
    if (!source || !validSources.includes(source)) {
      return res.status(400).json({ code: 400, message: '无效的来源类型' });
    }

    // 如果关联订单，校验归属
    if (order_id) {
      const order = db.prepare('SELECT id, order_no FROM shop_orders WHERE id = ? AND user_id = ?')
        .get(order_id, req.user.id);
      if (!order) return res.status(400).json({ code: 400, message: '订单不存在' });
    }

    const result = db.transaction(() => {
      const sessionResult = db.prepare(`
        INSERT INTO shop_cs_sessions (customer_id, status, subject, source, order_id)
        VALUES (?, 'waiting', ?, ?, ?)
      `).run(req.user.id, subject || '', source, order_id || null);

      const sessionId = sessionResult.lastInsertRowid;

      // 系统消息
      db.prepare(`
        INSERT INTO shop_cs_messages (session_id, sender_id, sender_role, content, msg_type)
        VALUES (?, ?, 'customer', ?, 'system')
      `).run(sessionId, req.user.id, subject ? `会话已创建: ${subject}，请等待客服接入` : '会话已创建，请等待客服接入');

      return sessionId;
    })();

    const session = db.prepare('SELECT * FROM shop_cs_sessions WHERE id = ?').get(result);

    // WebSocket 通知客服
    notifyAgents({ type: 'new_cs_session', session });

    res.json({ code: 0, message: '已发起客服会话，请等待接入', data: session });
  } catch (err) {
    console.error('[shop.createCsSession]', err);
    res.status(500).json({ code: 500, message: '发起客服会话失败' });
  }
};

// GET /api/shop/cs/sessions — 获取我的会话列表
exports.getCsSessions = (req, res) => {
  try {
    const hasWhPerm = db.prepare(`
      SELECT 1 FROM users u
      JOIN role_permissions rp ON u.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE u.id = ? AND p.code = 'warehouse:write'
    `).get(req.user.id);

    let sessions;

    if (hasWhPerm) {
      // 客服视角：自己接入的 + 等待中的
      sessions = db.prepare(`
        SELECT s.*, u.nickname as customer_nickname, u.username as customer_username,
          so.order_no as related_order_no
        FROM shop_cs_sessions s
        LEFT JOIN users u ON s.customer_id = u.id
        LEFT JOIN shop_orders so ON s.order_id = so.id
        WHERE s.status = 'waiting' OR s.agent_id = ?
        ORDER BY s.status = 'waiting' DESC, s.updated_at DESC
      `).all(req.user.id);
    } else {
      // 客人视角：自己发起的
      sessions = db.prepare(`
        SELECT s.*, u2.nickname as agent_nickname, u2.username as agent_username,
          so.order_no as related_order_no
        FROM shop_cs_sessions s
        LEFT JOIN users u2 ON s.agent_id = u2.id
        LEFT JOIN shop_orders so ON s.order_id = so.id
        WHERE s.customer_id = ?
        ORDER BY s.updated_at DESC
      `).all(req.user.id);
    }

    res.json({ code: 0, data: sessions });
  } catch (err) {
    console.error('[shop.getCsSessions]', err);
    res.status(500).json({ code: 500, message: '获取客服会话列表失败' });
  }
};

// GET /api/shop/cs/sessions/:id — 获取会话详情（含消息）
exports.getCsSessionDetail = (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const session = db.prepare(`
      SELECT s.*,
        u1.nickname as customer_nickname, u1.username as customer_username,
        u2.nickname as agent_nickname, u2.username as agent_username,
        so.order_no as related_order_no
      FROM shop_cs_sessions s
      LEFT JOIN users u1 ON s.customer_id = u1.id
      LEFT JOIN users u2 ON s.agent_id = u2.id
      LEFT JOIN shop_orders so ON s.order_id = so.id
      WHERE s.id = ?
    `).get(id);

    if (!session) return res.status(404).json({ code: 404, message: '会话不存在' });

    const hasWhPerm = db.prepare(`
      SELECT 1 FROM users u
      JOIN role_permissions rp ON u.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE u.id = ? AND p.code = 'warehouse:write'
    `).get(userId);

    // 权限校验
    if (session.customer_id !== userId && session.agent_id !== userId && !hasWhPerm) {
      return res.status(403).json({ code: 403, message: '无权访问此会话' });
    }

    const messages = db.prepare(`
      SELECT m.*, u.nickname as sender_nickname, u.username as sender_username
      FROM shop_cs_messages m
      LEFT JOIN users u ON m.sender_id = u.id
      WHERE m.session_id = ?
      ORDER BY m.created_at ASC
    `).all(id);

    // 标记未读为 0
    if (session.agent_id === userId) {
      db.prepare('UPDATE shop_cs_sessions SET agent_unread = 0 WHERE id = ?').run(id);
    } else if (session.customer_id === userId) {
      db.prepare('UPDATE shop_cs_sessions SET customer_unread = 0 WHERE id = ?').run(id);
    }

    res.json({ code: 0, data: { session, messages } });
  } catch (err) {
    console.error('[shop.getCsSessionDetail]', err);
    res.status(500).json({ code: 500, message: '获取会话详情失败' });
  }
};

// POST /api/shop/cs/sessions/:id/messages — 发送消息
exports.sendCsMessage = (req, res) => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const userId = req.user.id;

    if (!content || !content.trim()) {
      return res.status(400).json({ code: 400, message: '消息内容不能为空' });
    }

    const session = db.prepare('SELECT * FROM shop_cs_sessions WHERE id = ?').get(id);
    if (!session) return res.status(404).json({ code: 404, message: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ code: 400, message: '会话未在进行中' });

    const hasWhPerm = db.prepare(`
      SELECT 1 FROM users u
      JOIN role_permissions rp ON u.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE u.id = ? AND p.code = 'warehouse:write'
    `).get(userId);

    const isCustomer = session.customer_id === userId;
    const isAgent = session.agent_id === userId || (hasWhPerm && session.status === 'waiting');

    if (!isCustomer && !isAgent) {
      return res.status(403).json({ code: 403, message: '无权在此会话发送消息' });
    }

    const senderRole = isCustomer ? 'customer' : 'agent';
    const msgContent = content.trim();

    const result = db.transaction(() => {
      const msgResult = db.prepare(`
        INSERT INTO shop_cs_messages (session_id, sender_id, sender_role, content, msg_type)
        VALUES (?, ?, ?, ?, 'text')
      `).run(id, userId, senderRole, msgContent);

      // 更新会话摘要
      const preview = msgContent.length > 50 ? msgContent.slice(0, 50) + '...' : msgContent;
      db.prepare(`
        UPDATE shop_cs_sessions SET
          last_message = ?,
          last_message_at = CURRENT_TIMESTAMP,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(preview, id);

      // 对方未读+1
      if (isCustomer) {
        db.prepare('UPDATE shop_cs_sessions SET agent_unread = agent_unread + 1 WHERE id = ?').run(id);
      } else {
        db.prepare('UPDATE shop_cs_sessions SET customer_unread = customer_unread + 1 WHERE id = ?').run(id);
      }

      return msgResult.lastInsertRowid;
    })();

    const message = db.prepare(`
      SELECT m.*, u.nickname as sender_nickname, u.username as sender_username
      FROM shop_cs_messages m
      LEFT JOIN users u ON m.sender_id = u.id
      WHERE m.id = ?
    `).get(result);

    // WebSocket 推送给对方
    const wsm = getCsWsManager();
    if (wsm) {
      const receiverId = isCustomer ? session.agent_id : session.customer_id;
      if (receiverId) {
        wsm.sendToUser(receiverId, { type: 'new_cs_message', sessionId: Number(id), message });
      }
    }

    res.json({ code: 0, data: message });
  } catch (err) {
    console.error('[shop.sendCsMessage]', err);
    res.status(500).json({ code: 500, message: '发送消息失败' });
  }
};

// PUT /api/shop/cs/sessions/:id/close — 关闭会话
exports.closeCsSession = (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const session = db.prepare('SELECT * FROM shop_cs_sessions WHERE id = ?').get(id);
    if (!session) return res.status(404).json({ code: 404, message: '会话不存在' });
    if (session.status !== 'active') return res.status(400).json({ code: 400, message: '会话未在进行中' });

    const isCustomer = session.customer_id === userId;
    const isAgent = session.agent_id === userId;
    if (!isCustomer && !isAgent) {
      return res.status(403).json({ code: 403, message: '无权关闭此会话' });
    }

    db.transaction(() => {
      db.prepare(`
        UPDATE shop_cs_sessions SET status = 'closed', closed_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(id);

      db.prepare(`
        INSERT INTO shop_cs_messages (session_id, sender_id, sender_role, content, msg_type)
        VALUES (?, ?, ?, '会话已关闭', 'system')
      `).run(id, userId, isCustomer ? 'customer' : 'agent');
    })();

    // WebSocket 通知对方
    const wsm = getCsWsManager();
    if (wsm) {
      const receiverId = isCustomer ? session.agent_id : session.customer_id;
      if (receiverId) {
        wsm.sendToUser(receiverId, { type: 'cs_session_closed', sessionId: Number(id) });
      }
    }

    res.json({ code: 0, message: '会话已关闭' });
  } catch (err) {
    console.error('[shop.closeCsSession]', err);
    res.status(500).json({ code: 500, message: '关闭会话失败' });
  }
};

// PUT /api/shop/cs/sessions/:id/cancel — 客人取消等待
exports.cancelCsSession = (req, res) => {
  try {
    const { id } = req.params;

    const session = db.prepare('SELECT * FROM shop_cs_sessions WHERE id = ? AND customer_id = ?')
      .get(id, req.user.id);
    if (!session) return res.status(404).json({ code: 404, message: '会话不存在' });
    if (session.status !== 'waiting') return res.status(400).json({ code: 400, message: '只能取消等待中的会话' });

    db.prepare(`
      UPDATE shop_cs_sessions SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(id);

    // WebSocket 通知客服取消
    notifyAgents({ type: 'cs_session_cancelled', sessionId: Number(id) });

    res.json({ code: 0, message: '已取消等待' });
  } catch (err) {
    console.error('[shop.cancelCsSession]', err);
    res.status(500).json({ code: 500, message: '取消会话失败' });
  }
};

// GET /api/shop/cs/agent/queue — 客服查看等待队列
exports.agentGetCsQueue = (req, res) => {
  try {
    const hasWhPerm = db.prepare(`
      SELECT 1 FROM users u
      JOIN role_permissions rp ON u.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE u.id = ? AND p.code = 'warehouse:write'
    `).get(req.user.id);

    if (!hasWhPerm) return res.status(403).json({ code: 403, message: '权限不足' });

    const queue = db.prepare(`
      SELECT s.*, u.nickname as customer_nickname, u.username as customer_username,
        so.order_no as related_order_no
      FROM shop_cs_sessions s
      LEFT JOIN users u ON s.customer_id = u.id
      LEFT JOIN shop_orders so ON s.order_id = so.id
      WHERE s.status = 'waiting'
      ORDER BY s.created_at ASC
    `).all();

    const active = db.prepare(`
      SELECT s.*, u.nickname as customer_nickname, u.username as customer_username,
        so.order_no as related_order_no
      FROM shop_cs_sessions s
      LEFT JOIN users u ON s.customer_id = u.id
      LEFT JOIN shop_orders so ON s.order_id = so.id
      WHERE s.agent_id = ? AND s.status = 'active'
      ORDER BY s.updated_at DESC
    `).all(req.user.id);

    const closed = db.prepare(`
      SELECT s.*, u.nickname as customer_nickname, u.username as customer_username,
        so.order_no as related_order_no
      FROM shop_cs_sessions s
      LEFT JOIN users u ON s.customer_id = u.id
      LEFT JOIN shop_orders so ON s.order_id = so.id
      WHERE s.agent_id = ? AND s.status IN ('closed', 'cancelled')
      ORDER BY s.closed_at DESC
      LIMIT 20
    `).all(req.user.id);

    res.json({ code: 0, data: { queue, active, closed } });
  } catch (err) {
    console.error('[shop.agentGetCsQueue]', err);
    res.status(500).json({ code: 500, message: '获取等待队列失败' });
  }
};

// PUT /api/shop/cs/agent/sessions/:id/accept — 客服接入会话
exports.agentAcceptCsSession = (req, res) => {
  try {
    const { id } = req.params;

    const hasWhPerm = db.prepare(`
      SELECT 1 FROM users u
      JOIN role_permissions rp ON u.role_id = rp.role_id
      JOIN permissions p ON rp.permission_id = p.id
      WHERE u.id = ? AND p.code = 'warehouse:write'
    `).get(req.user.id);

    if (!hasWhPerm) return res.status(403).json({ code: 403, message: '权限不足' });

    const session = db.prepare('SELECT * FROM shop_cs_sessions WHERE id = ?').get(id);
    if (!session) return res.status(404).json({ code: 404, message: '会话不存在' });
    if (session.status !== 'waiting') return res.status(400).json({ code: 400, message: '会话已被接入或已关闭' });

    const agentInfo = db.prepare('SELECT nickname, username FROM users WHERE id = ?').get(req.user.id);

    db.transaction(() => {
      db.prepare(`
        UPDATE shop_cs_sessions SET agent_id = ?, status = 'active', updated_at = CURRENT_TIMESTAMP WHERE id = ?
      `).run(req.user.id, id);

      db.prepare(`
        INSERT INTO shop_cs_messages (session_id, sender_id, sender_role, content, msg_type)
        VALUES (?, ?, 'agent', ?, 'system')
      `).run(id, req.user.id, `客服 ${agentInfo.nickname || agentInfo.username} 已接入`);
    })();

    const updated = db.prepare(`
      SELECT s.*, u.nickname as customer_nickname, u.username as customer_username
      FROM shop_cs_sessions s
      LEFT JOIN users u ON s.customer_id = u.id
      WHERE s.id = ?
    `).get(id);

    // WebSocket 通知客人
    const wsm = getCsWsManager();
    if (wsm) {
      wsm.sendToUser(session.customer_id, {
        type: 'cs_session_accepted',
        sessionId: Number(id),
        session: updated
      });
    }

    // 通知其他客服该会话已被接走
    notifyAgents({ type: 'cs_session_taken', sessionId: Number(id) });

    res.json({ code: 0, message: '已接入会话', data: updated });
  } catch (err) {
    console.error('[shop.agentAcceptCsSession]', err);
    res.status(500).json({ code: 500, message: '接入会话失败' });
  }
};
