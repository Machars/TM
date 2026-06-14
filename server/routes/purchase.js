const express = require('express');
const router = express.Router();
const pc = require('../controllers/purchaseController');
const { auth } = require('../middleware/auth');

// 所有采购路由需要登录
router.use(auth);

// ==================== 供应商管理 ====================
router.get('/suppliers', pc.getSuppliers);
router.get('/suppliers/:id', pc.getSupplierDetail);
router.post('/suppliers', pc.createSupplier);
router.put('/suppliers/:id', pc.updateSupplier);
router.delete('/suppliers/:id', pc.deleteSupplier);

// ==================== 枚举 ====================
router.get('/order-statuses', pc.getOrderStatuses);

// 未完成采购单（仓库入库关联用）
router.get('/pending-orders', pc.getPendingOrders);

// ==================== 采购订单 CRUD ====================
router.get('/orders', pc.getOrders);
router.post('/orders', pc.createOrder);
router.get('/orders/:id', pc.getOrderDetail);
router.put('/orders/:id', pc.updateOrder);
router.post('/orders/:id/cancel', pc.cancelOrder);
router.delete('/orders/:id', pc.deleteOrder);

// 明细行管理
router.post('/orders/:id/items', pc.addOrderItem);
router.put('/orders/:id/items/:oiId', pc.updateOrderItem);
router.delete('/orders/:id/items/:oiId', pc.deleteOrderItem);

module.exports = router;
