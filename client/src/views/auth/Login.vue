<template>
  <div class="login-page">
    <div class="login-card">
      <h1 class="title">TM {{ moduleLabel }}</h1>
      <p class="subtitle" v-if="mode === 'login'">请登录您的账号</p>
      <p class="subtitle" v-else>注册一个{{ moduleLabel }}账号</p>

      <!-- 登录模式 -->
      <el-form v-if="mode === 'login'" ref="loginFormRef" :model="form" :rules="loginRules" size="large">
        <el-form-item prop="username">
          <el-input v-model="form.username" placeholder="用户名" :prefix-icon="User" @keyup.enter="handleLogin" />
        </el-form-item>
        <el-form-item prop="password">
          <el-input v-model="form.password" type="password" show-password placeholder="密码" :prefix-icon="Lock" @keyup.enter="handleLogin" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="loading" style="width:100%" @click="handleLogin">登 录</el-button>
        </el-form-item>
      </el-form>

      <!-- 注册模式 -->
      <el-form v-else ref="registerFormRef" :model="form" :rules="registerRules" size="large">
        <el-form-item prop="username">
          <el-input v-model="form.username" placeholder="用户名（3-20位）" :prefix-icon="User" @keyup.enter="handleRegister" />
        </el-form-item>
        <el-form-item prop="password">
          <el-input v-model="form.password" type="password" show-password placeholder="密码（至少6位）" :prefix-icon="Lock" @keyup.enter="handleRegister" />
        </el-form-item>
        <el-form-item prop="nickname">
          <el-input v-model="form.nickname" placeholder="昵称（选填）" :prefix-icon="Avatar" @keyup.enter="handleRegister" />
        </el-form-item>
        <el-form-item>
          <el-button type="success" :loading="loading" style="width:100%" @click="handleRegister">注 册</el-button>
        </el-form-item>
      </el-form>

      <div class="switch-mode">
        <span v-if="mode === 'login'">
          还没有账号？<el-button link type="primary" @click="switchMode('register')">立即注册</el-button>
        </span>
        <span v-else>
          已有账号？<el-button link type="primary" @click="switchMode('login')">去登录</el-button>
        </span>
      </div>

      <p class="tip" v-if="mode === 'login'">默认账号: admin / admin123</p>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { User, Lock, Avatar } from '@element-plus/icons-vue'
import { useUserStore } from '../../stores/user'
import { authApi } from '../../api/auth'

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const mode = ref('login')
const loading = ref(false)
const loginFormRef = ref(null)
const registerFormRef = ref(null)

const form = reactive({ username: '', password: '', nickname: '' })

const currentModule = computed(() => route.query.module || 'family')
const moduleLabel = computed(() => {
  const labels = { family: '家族广场', blog: '博客', forum: '论坛', hotel: '酒店' }
  return labels[currentModule.value] || '家族广场'
})

const loginRules = {
  username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }]
}

const registerRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { min: 3, max: 20, message: '用户名长度为3-20个字符', trigger: 'blur' }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { min: 6, message: '密码长度不能少于6位', trigger: 'blur' }
  ]
}

function switchMode(m) {
  mode.value = m
  form.username = ''
  form.password = ''
  form.nickname = ''
}

// 登录/注册成功后的统一跳转：
// 优先跳 route.query.redirect（仅接受以 / 开头的站内路径，防止开放跳转），否则回默认首页
function resolveRedirect() {
  const raw = route.query.redirect
  const redirect = Array.isArray(raw) ? raw[0] : raw
  if (typeof redirect === 'string' && redirect.startsWith('/')) return redirect
  return userStore.homePath
}

async function handleLogin() {
  const valid = await loginFormRef.value.validate().catch(() => false)
  if (!valid) return
  loading.value = true
  try {
    await userStore.login(form)
    ElMessage.success('登录成功')
    router.push(resolveRedirect())
  } catch { /* handled by interceptor */ }
  finally { loading.value = false }
}

async function handleRegister() {
  const valid = await registerFormRef.value.validate().catch(() => false)
  if (!valid) return
  loading.value = true
  try {
    const res = await authApi.register({
      username: form.username,
      password: form.password,
      nickname: form.nickname || form.username,
      module: currentModule.value
    })
    const { token, user, homePath } = res.data
    userStore.token = token
    userStore.user = user
    userStore.homePath = homePath || '/'
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(user))
    localStorage.setItem('homePath', userStore.homePath)
    // 获取权限
    try {
      const me = await authApi.getMe()
      userStore.permissions = me.data.permissions.map(p => p.code)
    } catch { userStore.permissions = [] }

    ElMessage.success(res.message || '注册成功！')
    router.push(resolveRedirect())
  } catch { /* handled by interceptor */ }
  finally { loading.value = false }
}
</script>

<style scoped>
.login-page {
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
}
.login-card {
  width: 420px;
  padding: 40px;
  background: #fff;
  border-radius: 12px;
  box-shadow: 0 20px 60px rgba(0,0,0,0.15);
}
.title {
  text-align: center;
  font-size: 24px;
  margin: 0 0 8px;
  color: #303133;
}
.subtitle {
  text-align: center;
  color: #909399;
  margin: 0 0 24px;
}
.switch-mode {
  text-align: center;
  font-size: 13px;
  color: #909399;
  margin-top: 12px;
}
.tip {
  text-align: center;
  color: #c0c4cc;
  font-size: 12px;
  margin: 12px 0 0 0;
}

@media (max-width: 768px) {
  .login-page { padding: 0 16px; }
  .login-card {
    width: 100%;
    max-width: 380px;
    padding: 28px 20px;
    border-radius: 10px;
  }
  .title { font-size: 20px; }
  .subtitle { font-size: 13px; margin-bottom: 18px; }
}
</style>
