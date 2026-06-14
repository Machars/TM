import request from './request'

export const salesApi = {
  // 销售单
  getOrders(params) { return request.get('/sales/orders', { params }) },
  createOrder(data) { return request.post('/sales/orders', data) },
  getOrderDetail(id) { return request.get(`/sales/orders/${id}`) },
  updateOrder(id, data) { return request.put(`/sales/orders/${id}`, data) },
  deleteOrder(id) { return request.delete(`/sales/orders/${id}`) },
  // 明细行
  addOrderItem(orderId, data) { return request.post(`/sales/orders/${orderId}/items`, data) },
  updateOrderItem(orderId, oiId, data) { return request.put(`/sales/orders/${orderId}/items/${oiId}`, data) },
  deleteOrderItem(orderId, oiId) { return request.delete(`/sales/orders/${orderId}/items/${oiId}`) },
  // 获取可关联的待出库销售单
  getPendingOrders(params) { return request.get('/sales/pending-orders', { params }) }
}
