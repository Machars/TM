export default [
  {
    path: '/',
    component: () => import('../../components/PublicLayout.vue'),
    redirect: '/families',
    children: [
      {
        path: 'families',
        name: 'Families',
        component: () => import('../../views/family/Families.vue'),
        meta: { title: '家族广场', public: true }
      },
      {
        path: 'profile',
        name: 'Profile',
        component: () => import('../../views/profile/Profile.vue'),
        meta: { title: '个人中心' }
      },
      {
        path: 'families/create',
        name: 'FamilyCreate',
        component: () => import('../../views/family/FamilyCreate.vue'),
        meta: { title: '创建家族' }
      },
      {
        path: 'families/:id',
        component: () => import('../../views/family/FamilyHome.vue'),
        redirect: to => `/families/${to.params.id}/overview`,
        children: [
          {
            path: 'overview',
            name: 'FamilyOverview',
            component: () => import('../../views/family/FamilyOverview.vue'),
            meta: { title: '家族概览', public: true }
          },
          {
            path: 'culture',
            name: 'FamilyCulture',
            component: () => import('../../views/family/FamilyCulture.vue'),
            meta: { title: '家族文化', public: true }
          },
          {
            path: 'members',
            name: 'FamilyMembers',
            component: () => import('../../views/family/FamilyMembers.vue'),
            meta: { title: '族人管理' }
          },
          {
            path: 'finance',
            name: 'FamilyFinance',
            component: () => import('../../views/family/FamilyFinance.vue'),
            meta: { title: '财务管理' }
          },
          {
            path: 'announcements',
            name: 'FamilyAnnouncements',
            component: () => import('../../views/family/FamilyAnnouncements.vue'),
            meta: { title: '公告管理' }
          },
          {
            path: 'tree',
            name: 'FamilyTreePage',
            component: () => import('../../views/family/FamilyTreePage.vue'),
            meta: { title: '族谱树', public: true }
          },
          {
            path: 'my-profile',
            name: 'MyFamilyProfile',
            component: () => import('../../views/family/MyFamilyProfile.vue'),
            meta: { title: '我的档案' }
          },
          {
            path: 'settings',
            name: 'FamilySettings',
            component: () => import('../../views/family/FamilySettings.vue'),
            meta: { title: '家族设置' }
          }
        ]
      }
    ]
  }
]
