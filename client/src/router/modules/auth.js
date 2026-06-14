export default [
  {
    path: '/login',
    name: 'Login',
    component: () => import('../../views/auth/Login.vue'),
    meta: { title: '登录', public: true }
  },
  {
    path: '/invite/:code',
    name: 'InviteAccept',
    component: () => import('../../views/invite/InviteAccept.vue'),
    meta: { title: '家族邀请', public: true }
  }
]
