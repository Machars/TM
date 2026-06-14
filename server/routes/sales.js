const express = require('express');
const router = express.Router();
const sc = require('../controllers/salesController');
const { auth } = require('../middleware/auth');

router.use(auth);

router.get('/orders', sc.getOrders);
router.post('/orders', sc.createOrder);
router.get('/orders/:id', sc.getOrderDetail);
router.put('/orders/:id', sc.updateOrder);
router.delete('/orders/:id', sc.deleteOrder);
router.post('/orders/:id/items', sc.addOrderItem);
router.put('/orders/:id/items/:oiId', sc.updateOrderItem);
router.delete('/orders/:id/items/:oiId', sc.deleteOrderItem);
router.get('/pending-orders', sc.getPendingOrders);

module.exports = router;
