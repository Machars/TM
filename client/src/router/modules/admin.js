import { enabled } from '../../modules/registry'
import warehouseChildren from './warehouse'
import purchaseChildren from './purchase'
import salesChildren from './sales'

export default [
  {
    path: '/admin',
    component: () => import('../../components/Layout.vue'),
    redirect: '/admin/index',
    children: [
      {
        path: 'index',
        name: 'AdminIndex',
        component: () => import('../../views/admin/AdminIndex.vue'),
        meta: { title: '后台管理' }
      },
      {
        path: 'users',
        name: 'Users',
        component: () => import('../../views/admin/Users.vue'),
        meta: { title: '用户管理', perm: 'user:read' }
      },
      {
        path: 'roles',
        name: 'Roles',
        component: () => import('../../views/admin/Roles.vue'),
        meta: { title: '角色管理', perm: 'role:read' }
      },
      {
        path: 'permissions',
        name: 'Permissions',
        component: () => import('../../views/admin/Permissions.vue'),
        meta: { title: '权限管理', perm: 'permission:read' }
      },
      ...(enabled('warehouse') ? warehouseChildren : []),
      ...(enabled('purchase') ? purchaseChildren : []),
      ...(enabled('sales') ? salesChildren : []),
      {
        path: 'shop',
        name: 'ShopAdmin',
        component: () => import('../../views/shop/ShopAdmin.vue'),
        meta: { title: '商城管理', perm: 'warehouse:write' }
      }
    ]
  }
]


