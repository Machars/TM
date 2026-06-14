// 采购管理子路由 — 挂载在 /admin/purchase 下，由 admin.js 条件引入
export default [
  {
    path: 'purchase',
    redirect: '/admin/purchase/orders',
    children: [
      {
        path: 'suppliers',
        name: 'SupplierManage',
        component: () => import('../../views/purchase/SupplierManage.vue'),
        meta: { title: '供应商管理', perm: 'purchase:read' }
      },
      {
        path: 'orders',
        name: 'PurchaseOrderList',
        component: () => import('../../views/purchase/PurchaseOrderList.vue'),
        meta: { title: '采购订单', perm: 'purchase:read' }
      },
      {
        path: 'orders/new',
        name: 'PurchaseOrderNew',
        component: () => import('../../views/purchase/PurchaseOrderForm.vue'),
        meta: { title: '新建采购订单', perm: 'purchase:write' }
      },
      {
        path: 'orders/:orderId',
        name: 'PurchaseOrderDetail',
        component: () => import('../../views/purchase/PurchaseOrderForm.vue'),
        meta: { title: '采购订单详情', perm: 'purchase:read' }
      }
    ]
  }
]
