const express = require('express');
const router = express.Router();
const wc = require('../controllers/warehouseController');
const { auth } = require('../middleware/auth');

// 所有仓储路由需要登录
router.use(auth);

// ==================== 全局管理（必须在 :id 参数化路由之前） ====================

// 品牌管理（全局）
router.get('/brands', wc.getBrands);
router.post('/brands', wc.createBrand);
router.put('/brands/:bid', wc.updateBrand);
router.delete('/brands/:bid', wc.deleteBrand);

// 产品管理（全局）
router.get('/products', wc.getProducts);     // 产品列表
router.post('/products', wc.createProduct);  // 新增产品
router.put('/products/:pid', wc.updateProduct);
router.delete('/products/:pid', wc.deleteProduct);

// ==================== 采购入库 ====================
router.post('/purchase/receive', wc.receivePurchaseOrder);

// ==================== 枚举 ====================
router.get('/source-types', wc.getSourceTypes);

// ==================== 仓库 CRUD ====================
router.get('/', wc.list);
router.get('/:id', wc.detail);
router.post('/', wc.create);
router.put('/:id', wc.update);
router.delete('/:id', wc.remove);

// ==================== 低库存预警 ====================
router.get('/:id/low-stock', wc.getLowStockItems);

// ==================== 分类管理 ====================
router.get('/:id/categories', wc.getCategories);
router.post('/:id/categories', wc.createCategory);
router.put('/:id/categories/:cid', wc.updateCategory);
router.delete('/:id/categories/:cid', wc.deleteCategory);

// ==================== 物品管理 ====================
router.get('/:id/items', wc.getItems);
router.get('/:id/items/barcode', wc.getItemByBarcode);  // 条码查找（必须在 :itemId 之前）
router.get('/:id/items/:itemId', wc.getItemDetail);
router.post('/:id/items', wc.createItem);
router.put('/:id/items/:itemId', wc.updateItem);
router.delete('/:id/items/:itemId', wc.deleteItem);

// ==================== 逐件资产管理 ====================
router.get('/:id/items/:itemId/assets', wc.getAssetItems);           // 资产条目列表
router.put('/:id/items/:itemId/assets/:aid', wc.updateAssetItem);    // 更新资产条目
router.post('/:id/items/:itemId/scan-in', wc.scanIn);                // 逐件扫码入库
router.post('/:id/items/:itemId/scan-out', wc.scanOut);              // 逐件扫码出库

// ==================== 出入库记录 ====================
router.get('/:id/records', wc.getAllRecords);             // 仓库全部记录
router.get('/:id/items/:itemId/records', wc.getRecords);  // 物品专属记录
router.post('/:id/items/:itemId/records', wc.addRecord);  // 数量型出入库

// ==================== 出入库单据 ====================
router.get('/:id/orders', wc.getOrders);                           // 单据列表
router.post('/:id/orders', wc.createOrder);                        // 创建单据
router.get('/:id/orders/:orderId', wc.getOrderDetail);             // 单据详情
router.put('/:id/orders/:orderId', wc.updateOrder);                // 编辑单据
router.post('/:id/orders/:orderId/confirm', wc.confirmOrder);      // 确认出入库
router.post('/:id/orders/:orderId/cancel', wc.cancelOrder);        // 作废单据
router.delete('/:id/orders/:orderId', wc.deleteOrder);             // 删除单据
router.post('/:id/orders/:orderId/items', wc.addOrderItem);        // 添加明细行
router.put('/:id/orders/:orderId/items/:oiId', wc.updateOrderItem);// 编辑明细行
router.delete('/:id/orders/:orderId/items/:oiId', wc.deleteOrderItem); // 删除明细行

// 获取可关联的出库单（借调入/迁移入库用）
router.get('/:id/pending-out-orders', wc.getPendingOutOrders);

// ==================== 批次管理 ====================
router.get('/:id/items/:itemId/batches', wc.getBatches);
router.post('/:id/items/:itemId/batches', wc.createBatch);
router.put('/:id/items/:itemId/batches/:bid', wc.updateBatch);
router.delete('/:id/items/:itemId/batches/:bid', wc.deleteBatch);

module.exports = router;
