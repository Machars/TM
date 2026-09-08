// 相亲广场路由（顶级入口，登录后可用；页面内自带"我的缘分"跳转）
export default [
  {
    path: '/match',
    component: () => import('../../components/PublicLayout.vue'),
    redirect: '/match/plaza',
    children: [
      {
        path: 'plaza',
        name: 'MatchPlaza',
        component: () => import('../../views/match/MatchPlaza.vue'),
        meta: { title: '相亲广场' }
      },
      {
        path: 'me',
        name: 'MatchMe',
        component: () => import('../../views/match/MatchMe.vue'),
        meta: { title: '我的缘分' }
      },
      {
        path: 'family-reviews',
        name: 'MatchReviews',
        component: () => import('../../views/match/MatchReviews.vue'),
        meta: { title: '族内评价' }
      },
      {
        path: 'events',
        name: 'MatchEvents',
        component: () => import('../../views/match/MatchEvents.vue'),
        meta: { title: '联谊活动' }
      }
    ]
  }
]
