import request from './request'

export const shopApi = {
  // 商城前台
  getProducts(params) { return request.get('/shop/products', { params }) },
  getProductDetail(id) { return request.get(`/shop/products/${id}`) },

  // 购物车
  getCartItems() { return request.get('/shop/cart') },
  addToCart(data) { return request.post('/shop/cart', data) },
  updateCartItem(ciId, data) { return request.put(`/shop/cart/${ciId}`, data) },
  removeCartItem(ciId) { return request.delete(`/shop/cart/${ciId}`) },
  clearCart() { return request.post('/shop/cart/clear') },

  // 订单
  createOrder(data) { return request.post('/shop/orders', data) },
  payOrder(id, data) { return request.post(`/shop/orders/${id}/pay`, data) },
  getOrders(params) { return request.get('/shop/orders', { params }) },
  getOrderDetail(id) { return request.get(`/shop/orders/${id}`) },
  cancelOrder(id) { return request.post(`/shop/orders/${id}/cancel`) },

  // 客服
  createCsSession(data) { return request.post('/shop/cs/sessions', data) },
  getCsSessions() { return request.get('/shop/cs/sessions') },
  getCsSessionDetail(sessionId) { return request.get(`/shop/cs/sessions/${sessionId}`) },
  sendCsMessage(sessionId, data) { return request.post(`/shop/cs/sessions/${sessionId}/messages`, data) },
  closeCsSession(sessionId) { return request.put(`/shop/cs/sessions/${sessionId}/close`) },
  cancelCsSession(sessionId) { return request.put(`/shop/cs/sessions/${sessionId}/cancel`) },
  // 客服专用
  agentGetCsQueue() { return request.get('/shop/cs/agent/queue') },
  agentAcceptCsSession(sessionId) { return request.put(`/shop/cs/agent/sessions/${sessionId}/accept`) },

  // 后台管理
  adminGetProducts(params) { return request.get('/shop/admin/products', { params }) },
  adminUpdateProduct(id, data) { return request.put(`/shop/admin/products/${id}`, data) },
  adminGetOrders(params) { return request.get('/shop/admin/orders', { params }) }
}
