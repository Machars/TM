// APP端路由模块
export default [
  {
    path: '/app',
    component: () => import('../../components/AppLayout.vue'),
    redirect: '/app/home',
    children: [
      {
        path: 'home',
        name: 'AppHome',
        component: () => import('../../views/app/AppHome.vue'),
        meta: { title: '我的家族' }
      },
      {
        path: 'chat',
        name: 'ChatList',
        component: () => import('../../views/app/ChatList.vue'),
        meta: { title: '消息' }
      },
      {
        path: 'chat/:convId',
        name: 'ChatRoom',
        component: () => import('../../views/app/ChatRoom.vue'),
        meta: { title: '聊天' }
      },
      {
        path: 'chat/:convId/settings',
        name: 'ChatGroupSettings',
        component: () => import('../../views/app/ChatGroupSettings.vue'),
        meta: { title: '群聊设置' }
      },
      {
        path: 'my',
        name: 'AppProfile',
        component: () => import('../../views/app/AppProfile.vue'),
        meta: { title: '个人中心' }
      }
    ]
  }
]
