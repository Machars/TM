import { createRouter, createWebHistory } from 'vue-router'
import { useUserStore } from '../stores/user'
import { enabled } from '../modules/registry'
import authRoutes from './modules/auth'
import adminRoutes from './modules/admin'
import familiesRoutes from './modules/families'
import appRoutes from './modules/app'
import shopRoutes from './modules/shop'
import matchRoutes from './modules/match'

const routes = [
  ...authRoutes,
  ...familiesRoutes,
  ...appRoutes,
  ...(enabled('shop') ? shopRoutes : []),
  ...(enabled('match') ? matchRoutes : []),
  ...adminRoutes,
  {
    path: '/:pathMatch(.*)*',
    redirect: '/families'
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes
})

// 全局前置守卫
router.beforeEach((to, _from, next) => {
  document.title = to.meta.title ? `${to.meta.title} - TM家族` : 'TM 家族管理系统'

  // 公开页面直接放行
  if (to.meta.public) {
    return next()
  }

  const userStore = useUserStore()

  // 未登录 → 跳转登录页
  if (!userStore.isLoggedIn) {
    return next('/login')
  }

  // 权限检查（管理后台）
  if (to.meta.perm && !userStore.hasPermission(to.meta.perm)) {
    return next('/families')
  }

  next()
})

export default router
