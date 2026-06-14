// 网上商城子路由 — 前台挂载在 /shop 下，后台挂载在 /admin/shop 下
export default [
  {
    path: '/shop',
    component: () => import('../../components/Layout.vue'),
    children: [
      {
        path: '',
        name: 'ShopHome',
        component: () => import('../../views/shop/ShopHome.vue'),
        meta: { title: '网上商城' }
      },
      {
        path: 'product/:productId',
        name: 'ShopProductDetail',
        component: () => import('../../views/shop/ShopProductDetail.vue'),
        meta: { title: '商品详情' }
      },
      {
        path: 'cart',
        name: 'ShopCart',
        component: () => import('../../views/shop/ShopCart.vue'),
        meta: { title: '购物车' }
      },
      {
        path: 'orders',
        name: 'ShopOrders',
        component: () => import('../../views/shop/ShopOrders.vue'),
        meta: { title: '我的订单' }
      },
      {
        path: 'orders/:orderId',
        name: 'ShopOrderDetail',
        component: () => import('../../views/shop/ShopOrderDetail.vue'),
        meta: { title: '订单详情' }
      },
      {
        path: 'payment/:orderId',
        name: 'ShopPayment',
        component: () => import('../../views/shop/ShopPayment.vue'),
        meta: { title: '确认支付' }
      },
      {
        path: 'cs',
        name: 'ShopCs',
        component: () => import('../../views/shop/ShopCs.vue'),
        meta: { title: '客服中心' }
      },
      {
        path: 'cs/:sessionId',
        name: 'ShopCsChat',
        component: () => import('../../views/shop/ShopCsChat.vue'),
        meta: { title: '客服对话' }
      }
    ]
  },
  // 后台管理子路由
  {
    path: '/admin/shop',
    component: () => import('../../components/Layout.vue'),
    children: [
      {
        path: 'products',
        name: 'ShopAdminProducts',
        component: () => import('../../views/shop/ShopAdmin.vue'),
        meta: { title: '商城管理', perm: 'warehouse:write' }
      },
      {
        path: 'cs',
        name: 'ShopAgent',
        component: () => import('../../views/shop/ShopAgent.vue'),
        meta: { title: '商城客服', perm: 'warehouse:write' }
      },
      {
        path: 'cs/chat/:sessionId',
        name: 'ShopAgentChat',
        component: () => import('../../views/shop/ShopAgentChat.vue'),
        meta: { title: '客服对话', perm: 'warehouse:write' }
      }
    ]
  }
]
