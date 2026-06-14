import request from './request'

export const purchaseApi = {
  // =========== 供应商管理 ===========
  getSuppliers(params) { return request.get('/purchase/suppliers', { params }) },
  getSupplierDetail(id) { return request.get(`/purchase/suppliers/${id}`) },
  createSupplier(data) { return request.post('/purchase/suppliers', data) },
  updateSupplier(id, data) { return request.put(`/purchase/suppliers/${id}`, data) },
  deleteSupplier(id) { return request.delete(`/purchase/suppliers/${id}`) },

  // =========== 枚举 ===========
  getOrderStatuses() { return request.get('/purchase/order-statuses') },

  // 未完成采购单（仓库入库关联用）
  getPendingOrders(params) { return request.get('/purchase/pending-orders', { params }) },

  // =========== 采购订单 ===========
  getOrders(params) { return request.get('/purchase/orders', { params }) },
  createOrder(data) { return request.post('/purchase/orders', data) },
  getOrderDetail(id) { return request.get(`/purchase/orders/${id}`) },
  updateOrder(id, data) { return request.put(`/purchase/orders/${id}`, data) },
  cancelOrder(id) { return request.post(`/purchase/orders/${id}/cancel`) },
  deleteOrder(id) { return request.delete(`/purchase/orders/${id}`) },

  // 明细行
  addOrderItem(orderId, data) { return request.post(`/purchase/orders/${orderId}/items`, data) },
  updateOrderItem(orderId, oiId, data) { return request.put(`/purchase/orders/${orderId}/items/${oiId}`, data) },
  deleteOrderItem(orderId, oiId) { return request.delete(`/purchase/orders/${orderId}/items/${oiId}`) }
}
