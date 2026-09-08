// 前端模块注册表 — 由 Vite 编译时常量 __TM_MODULES__ 驱动
// 所有模块的 routes / navItem 通过此文件统一管理

const MODULES = typeof __TM_MODULES__ !== 'undefined' ? __TM_MODULES__ : ['auth', 'admin', 'family', 'warehouse']

function enabled(name) {
  return MODULES.includes(name)
}

// ===== 导航菜单项（PublicLayout 顶部导航，仅登录用户可见） =====
// 仓储已归入后台管理，不在此处显示
export const navItems = [
  ...(enabled('match')
    ? [
        { path: '/match', to: '/match/plaza', icon: '💘', label: '相亲广场' },
        { path: '/match/me', to: '/match/me', icon: '💌', label: '我的缘分' }
      ]
    : [])
]

// ===== 路由注册器 =====
// 返回应注册的路由模块名称列表
export function getEnabledRouteModules() {
  return MODULES.filter(name => name !== 'auth' && name !== 'admin')
}

// 向后兼容导出
export { enabled }
