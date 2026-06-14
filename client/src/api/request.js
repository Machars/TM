import axios from 'axios'
import { ElMessage } from 'element-plus'
import router from '../router'

const request = axios.create({
  baseURL: '/api',
  timeout: 10000
})

// ====== 平台自适应：Capacitor 原生 APP 中读取 config.json 获取后端地址 ======
let apiBaseResolved = false
async function resolveBaseUrl() {
  if (apiBaseResolved) return
  try {
    const { Capacitor } = await import('@capacitor/core')
    if (Capacitor.isNativePlatform()) {
      const resp = await fetch('/config.json')
      if (resp.ok) {
        const config = await resp.json()
        if (config.apiBaseUrl) {
          request.defaults.baseURL = config.apiBaseUrl
        }
      }
    }
  } catch { /* 保持默认 /api */ }
  apiBaseResolved = true
}
// 立即启动解析（不阻塞其他模块加载）
resolveBaseUrl()

// 请求拦截器：自动携带 token
request.interceptors.request.use(
  config => {
    const token = localStorage.getItem('token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  },
  error => Promise.reject(error)
)

// 响应拦截器：统一错误处理
request.interceptors.response.use(
  response => {
    const { data } = response
    if (data.code !== 0) {
      ElMessage.error(data.message || '请求失败')
      return Promise.reject(new Error(data.message))
    }
    return data
  },
  error => {
    if (error.response) {
      const { status, data } = error.response
      if (status === 401) {
        ElMessage.error('登录已过期，请重新登录')
        localStorage.removeItem('token')
        localStorage.removeItem('user')
        router.push('/login')
      } else if (status === 403) {
        ElMessage.error(data.message || '无权限执行此操作')
      } else {
        ElMessage.error(data.message || `请求失败 (${status})`)
      }
    } else {
      ElMessage.error('网络错误，请检查服务器连接')
    }
    return Promise.reject(error)
  }
)

export default request
