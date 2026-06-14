// 销售管理子路由 — 挂载在 /admin/sales 下，由 admin.js 条件引入
export default [
  {
    path: 'sales',
    redirect: '/admin/sales/orders',
    children: [
      {
        path: 'orders',
        name: 'SalesOrderList',
        component: () => import('../../views/sales/SalesOrderList.vue'),
        meta: { title: '销售订单', perm: 'warehouse:read' }
      },
      {
        path: 'orders/new',
        name: 'SalesOrderNew',
        component: () => import('../../views/sales/SalesOrderForm.vue'),
        meta: { title: '新建销售订单', perm: 'warehouse:write' }
      },
      {
        path: 'orders/:orderId',
        name: 'SalesOrderDetail',
        component: () => import('../../views/sales/SalesOrderForm.vue'),
        meta: { title: '销售订单详情', perm: 'warehouse:read' }
      }
    ]
  }
]
