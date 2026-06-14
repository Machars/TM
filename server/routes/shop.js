const express = require('express');
const router = express.Router();
const sc = require('../controllers/shopController');
const { auth } = require('../middleware/auth');

// 商城前台（需要登录）
router.get('/products', auth, sc.getProducts);
router.get('/products/:id', auth, sc.getProductDetail);

router.get('/cart', auth, sc.getCartItems);
router.post('/cart', auth, sc.addToCart);
router.put('/cart/:ciId', auth, sc.updateCartItem);
router.delete('/cart/:ciId', auth, sc.removeCartItem);
router.post('/cart/clear', auth, sc.clearCart);

router.post('/orders', auth, sc.createOrder);
router.get('/orders', auth, sc.getOrders);
router.get('/orders/:id', auth, sc.getOrderDetail);
router.post('/orders/:id/cancel', auth, sc.cancelOrder);
router.post('/orders/:id/pay', auth, sc.payOrder);

// 商城客服
router.post('/cs/sessions', auth, sc.createCsSession);
router.get('/cs/sessions', auth, sc.getCsSessions);
router.get('/cs/sessions/:id', auth, sc.getCsSessionDetail);
router.post('/cs/sessions/:id/messages', auth, sc.sendCsMessage);
router.put('/cs/sessions/:id/close', auth, sc.closeCsSession);
router.put('/cs/sessions/:id/cancel', auth, sc.cancelCsSession);
// 客服专用
router.get('/cs/agent/queue', auth, sc.agentGetCsQueue);
router.put('/cs/agent/sessions/:id/accept', auth, sc.agentAcceptCsSession);

// 后台管理（需要登录，权限中间件在调用处控制）
router.get('/admin/products', auth, sc.adminGetAllProducts);
router.put('/admin/products/:id', auth, sc.adminUpdateProduct);
router.get('/admin/orders', auth, sc.adminGetOrders);

module.exports = router;
