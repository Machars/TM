import { defineStore } from 'pinia'
import { authApi } from '../api'
import router from '../router'

export const useUserStore = defineStore('user', {
  state: () => ({
    token: localStorage.getItem('token') || '',
    user: JSON.parse(localStorage.getItem('user') || 'null'),
    permissions: [],
    homePath: localStorage.getItem('homePath') || '/'
  }),

  getters: {
    isLoggedIn: (state) => !!state.token,
    username: (state) => state.user?.username || '',
    roleCode: (state) => state.user?.role_code || '',
    nickname: (state) => state.user?.nickname || state.user?.username || ''
  },

  actions: {
    async login(credentials) {
      const res = await authApi.login(credentials)
      const { token, user, homePath } = res.data
      this.token = token
      this.user = user
      this.homePath = homePath || '/'
      localStorage.setItem('token', token)
      localStorage.setItem('user', JSON.stringify(user))
      localStorage.setItem('homePath', this.homePath)

      // 获取完整权限列表
      try {
        const me = await authApi.getMe()
        this.permissions = me.data.permissions.map(p => p.code)
      } catch {
        this.permissions = []
      }

      return res
    },

    async fetchUserInfo() {
      if (!this.token) return
      try {
        const res = await authApi.getMe()
        this.user = res.data.user
        this.permissions = res.data.permissions.map(p => p.code)
        this.homePath = res.data.homePath || '/'
        localStorage.setItem('user', JSON.stringify(this.user))
        localStorage.setItem('homePath', this.homePath)
      } catch {
        this.logout()
      }
    },

    logout() {
      this.token = ''
      this.user = null
      this.permissions = []
      this.homePath = '/'
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      localStorage.removeItem('homePath')
      router.push('/login')
    },

    hasPermission(perm) {
      if (this.roleCode === 'admin') return true
      return this.permissions.includes(perm)
    }
  }
})
