import request from './request'

export const warehouseApi = {
  // 仓库管理
  getList(params) { return request.get('/warehouse', { params }) },
  getDetail(id) { return request.get(`/warehouse/${id}`) },
  create(data) { return request.post('/warehouse', data) },
  update(id, data) { return request.put(`/warehouse/${id}`, data) },
  remove(id) { return request.delete(`/warehouse/${id}`) },

  // 低库存预警
  getLowStockItems(warehouseId) { return request.get(`/warehouse/${warehouseId}/low-stock`) },

  // 分类管理
  getCategories(warehouseId) { return request.get(`/warehouse/${warehouseId}/categories`) },
  createCategory(warehouseId, data) { return request.post(`/warehouse/${warehouseId}/categories`, data) },
  updateCategory(warehouseId, catId, data) { return request.put(`/warehouse/${warehouseId}/categories/${catId}`, data) },
  deleteCategory(warehouseId, catId) { return request.delete(`/warehouse/${warehouseId}/categories/${catId}`) },

  // 物品管理
  getItems(warehouseId, params) { return request.get(`/warehouse/${warehouseId}/items`, { params }) },
  getItemByBarcode(warehouseId, params) { return request.get(`/warehouse/${warehouseId}/items/barcode`, { params }) },
  getItemDetail(warehouseId, itemId) { return request.get(`/warehouse/${warehouseId}/items/${itemId}`) },
  createItem(warehouseId, data) { return request.post(`/warehouse/${warehouseId}/items`, data) },
  updateItem(warehouseId, itemId, data) { return request.put(`/warehouse/${warehouseId}/items/${itemId}`, data) },
  deleteItem(warehouseId, itemId) { return request.delete(`/warehouse/${warehouseId}/items/${itemId}`) },

  // 逐件资产管理
  getAssetItems(warehouseId, itemId, params) { return request.get(`/warehouse/${warehouseId}/items/${itemId}/assets`, { params }) },
  updateAssetItem(warehouseId, itemId, assetId, data) { return request.put(`/warehouse/${warehouseId}/items/${itemId}/assets/${assetId}`, data) },
  scanIn(warehouseId, itemId, data) { return request.post(`/warehouse/${warehouseId}/items/${itemId}/scan-in`, data) },
  scanOut(warehouseId, itemId, data) { return request.post(`/warehouse/${warehouseId}/items/${itemId}/scan-out`, data) },

  // 出入库记录
  getAllRecords(warehouseId, params) { return request.get(`/warehouse/${warehouseId}/records`, { params }) },
  getRecords(warehouseId, itemId, params) { return request.get(`/warehouse/${warehouseId}/items/${itemId}/records`, { params }) },
  addRecord(warehouseId, itemId, data) { return request.post(`/warehouse/${warehouseId}/items/${itemId}/records`, data) },

  // 批次管理
  getBatches(warehouseId, itemId) { return request.get(`/warehouse/${warehouseId}/items/${itemId}/batches`) },
  createBatch(warehouseId, itemId, data) { return request.post(`/warehouse/${warehouseId}/items/${itemId}/batches`, data) },
  updateBatch(warehouseId, itemId, batchId, data) { return request.put(`/warehouse/${warehouseId}/items/${itemId}/batches/${batchId}`, data) },
  deleteBatch(warehouseId, itemId, batchId) { return request.delete(`/warehouse/${warehouseId}/items/${itemId}/batches/${batchId}`) },

  // 品牌管理（全局）
  getBrands(params) { return request.get('/warehouse/brands', { params }) },
  createBrand(data) { return request.post('/warehouse/brands', data) },
  updateBrand(brandId, data) { return request.put(`/warehouse/brands/${brandId}`, data) },
  deleteBrand(brandId) { return request.delete(`/warehouse/brands/${brandId}`) },

  // 产品管理（全局）
  getProducts(params) { return request.get('/warehouse/products', { params }) },
  createProduct(data) { return request.post('/warehouse/products', data) },
  updateProduct(productId, data) { return request.put(`/warehouse/products/${productId}`, data) },
  deleteProduct(productId) { return request.delete(`/warehouse/products/${productId}`) },

  // 枚举
  getSourceTypes() { return request.get('/warehouse/source-types') },

  // 关联采购单入库
  receivePurchaseOrder(data) { return request.post('/warehouse/purchase/receive', data) },

  // 出入库单据
  getOrders(warehouseId, params) { return request.get(`/warehouse/${warehouseId}/orders`, { params }) },
  createOrder(warehouseId, data) { return request.post(`/warehouse/${warehouseId}/orders`, data) },
  getOrderDetail(warehouseId, orderId) { return request.get(`/warehouse/${warehouseId}/orders/${orderId}`) },
  updateOrder(warehouseId, orderId, data) { return request.put(`/warehouse/${warehouseId}/orders/${orderId}`, data) },
  confirmOrder(warehouseId, orderId) { return request.post(`/warehouse/${warehouseId}/orders/${orderId}/confirm`) },
  cancelOrder(warehouseId, orderId) { return request.post(`/warehouse/${warehouseId}/orders/${orderId}/cancel`) },
  deleteOrder(warehouseId, orderId) { return request.delete(`/warehouse/${warehouseId}/orders/${orderId}`) },
  addOrderItem(warehouseId, orderId, data) { return request.post(`/warehouse/${warehouseId}/orders/${orderId}/items`, data) },
  updateOrderItem(warehouseId, orderId, oiId, data) { return request.put(`/warehouse/${warehouseId}/orders/${orderId}/items/${oiId}`, data) },
  deleteOrderItem(warehouseId, orderId, oiId) { return request.delete(`/warehouse/${warehouseId}/orders/${orderId}/items/${oiId}`) },

  // 获取可关联的出库单（借调入/迁移入库用）
  getPendingOutOrders(warehouseId) { return request.get(`/warehouse/${warehouseId}/pending-out-orders`) }
}
