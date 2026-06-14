// 仓储子路由 — 挂载在 /admin/warehouse 下，由 admin.js 条件引入
export default [
  {
    path: 'warehouse',
    redirect: '/admin/warehouse/list',
    children: [
      {
        path: 'list',
        name: 'WarehouseList',
        component: () => import('../../views/warehouse/WarehouseList.vue'),
        meta: { title: '仓储管理', perm: 'warehouse:read' }
      },
      {
        path: 'new',
        name: 'WarehouseNew',
        component: () => import('../../views/warehouse/WarehouseForm.vue'),
        meta: { title: '新建仓库', perm: 'warehouse:write' }
      },
      {
        path: 'brands',
        name: 'BrandManage',
        component: () => import('../../views/warehouse/BrandManage.vue'),
        meta: { title: '品牌管理', perm: 'warehouse:read' }
      },
      {
        path: 'categories',
        name: 'CategoryManage',
        component: () => import('../../views/warehouse/CategoryManage.vue'),
        meta: { title: '分类管理', perm: 'warehouse:read' }
      },
      {
        path: 'products',
        name: 'ProductManage',
        component: () => import('../../views/warehouse/ProductManage.vue'),
        meta: { title: '产品管理', perm: 'warehouse:read' }
      },
      {
        path: ':id/edit',
        name: 'WarehouseEdit',
        component: () => import('../../views/warehouse/WarehouseForm.vue'),
        meta: { title: '编辑仓库', perm: 'warehouse:write' }
      },
      {
        path: ':id',
        name: 'WarehouseDetail',
        component: () => import('../../views/warehouse/WarehouseDetail.vue'),
        meta: { title: '仓库详情', perm: 'warehouse:read' }
      },
      {
        path: ':id/items/:itemId',
        name: 'ItemDetail',
        component: () => import('../../views/warehouse/ItemDetail.vue'),
        meta: { title: '物品详情', perm: 'warehouse:read' }
      },
      {
        path: ':id/orders',
        name: 'OrderList',
        component: () => import('../../views/warehouse/OrderList.vue'),
        meta: { title: '出入库单据', perm: 'warehouse:read' }
      },
      {
        path: ':id/orders/new',
        name: 'OrderNew',
        component: () => import('../../views/warehouse/OrderForm.vue'),
        meta: { title: '新建出入库单', perm: 'warehouse:write' }
      },
      {
        path: ':id/orders/:orderId',
        name: 'OrderDetail',
        component: () => import('../../views/warehouse/OrderForm.vue'),
        meta: { title: '单据详情', perm: 'warehouse:read' }
      }
    ]
  }
]
