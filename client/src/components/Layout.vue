<template>
  <el-container class="layout">
    <!-- 桌面端侧边栏 -->
    <el-aside width="220px" class="aside desktop-aside">
      <div class="logo">
        <h2>TM 权限系统</h2>
      </div>
      <side-menu @navigate="handleMenuNav" />
    </el-aside>

    <el-container>
      <!-- 顶栏：移动端加汉堡按钮 -->
      <el-header class="header">
        <div class="header-left">
          <el-button class="mobile-hamburger" :icon="Menu" circle @click="sidebarVisible = true" />
          <el-breadcrumb separator="/" class="breadcrumb">
            <el-breadcrumb-item :to="{ path: '/' }">首页</el-breadcrumb-item>
            <el-breadcrumb-item v-if="currentTitle">{{ currentTitle }}</el-breadcrumb-item>
          </el-breadcrumb>
        </div>
        <div class="header-right">
          <span class="nickname">{{ userStore.nickname }}</span>
          <el-tag v-if="userStore.roleCode" size="small" type="warning">{{ userStore.user?.role_name }}</el-tag>
          <el-button text @click="changePwdVisible = true">修改密码</el-button>
          <el-button type="danger" text @click="handleLogout">退出</el-button>
        </div>
      </el-header>

      <el-main class="main">
        <router-view />
      </el-main>
    </el-container>

    <!-- 移动端侧边栏抽屉 -->
    <el-drawer
      v-model="sidebarVisible"
      direction="ltr"
      size="240px"
      :with-header="false"
      :close-on-click-modal="true"
    >
      <div class="mobile-sidebar">
        <div class="logo">
          <h2>TM 权限系统</h2>
        </div>
        <side-menu @navigate="sidebarVisible = false" />
      </div>
    </el-drawer>

    <!-- 修改密码对话框 -->
    <el-dialog v-model="changePwdVisible" title="修改密码" width="420px" :close-on-click-modal="false">
      <el-form ref="pwdFormRef" :model="pwdForm" :rules="pwdRules" label-width="80px">
        <el-form-item label="旧密码" prop="oldPassword">
          <el-input v-model="pwdForm.oldPassword" type="password" show-password />
        </el-form-item>
        <el-form-item label="新密码" prop="newPassword">
          <el-input v-model="pwdForm.newPassword" type="password" show-password />
        </el-form-item>
        <el-form-item label="确认密码" prop="confirmPassword">
          <el-input v-model="pwdForm.confirmPassword" type="password" show-password />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="changePwdVisible = false">取消</el-button>
        <el-button type="primary" :loading="pwdLoading" @click="handleChangePwd">确认</el-button>
      </template>
    </el-dialog>
  </el-container>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Menu } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user'
import { authApi } from '../api/auth'
import { enabled } from '../modules/registry'
import SideMenu from './SideMenu.vue'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const sidebarVisible = ref(false)

const activePath = computed(() => route.path)
const currentTitle = computed(() => route.meta?.title || '')

function hasPerm(perm) {
  return userStore.hasPermission(perm)
}
function enabledMod(name) {
  return enabled(name)
}

function handleMenuNav() {
  // 移动端点击菜单项后关闭抽屉
}

function handleLogout() {
  ElMessageBox.confirm('确定要退出登录吗？', '提示', {
    type: 'warning'
  }).then(() => {
    userStore.logout()
  }).catch(() => {})
}

// 修改密码
const changePwdVisible = ref(false)
const pwdLoading = ref(false)
const pwdFormRef = ref(null)
const pwdForm = ref({ oldPassword: '', newPassword: '', confirmPassword: '' })

const validateConfirm = (_rule, value, callback) => {
  if (value !== pwdForm.value.newPassword) {
    callback(new Error('两次输入的新密码不一致'))
  } else {
    callback()
  }
}

const pwdRules = {
  oldPassword: [{ required: true, message: '请输入旧密码', trigger: 'blur' }],
  newPassword: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { min: 6, message: '密码长度不能少于6位', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, message: '请确认新密码', trigger: 'blur' },
    { validator: validateConfirm, trigger: 'blur' }
  ]
}

async function handleChangePwd() {
  const valid = await pwdFormRef.value.validate().catch(() => false)
  if (!valid) return

  pwdLoading.value = true
  try {
    await authApi.changePassword({
      oldPassword: pwdForm.value.oldPassword,
      newPassword: pwdForm.value.newPassword
    })
    ElMessage.success('密码修改成功')
    changePwdVisible.value = false
    pwdForm.value = { oldPassword: '', newPassword: '', confirmPassword: '' }
  } catch {
    // error handled by interceptor
  } finally {
    pwdLoading.value = false
  }
}
</script>

<style scoped>
.layout {
  height: 100vh;
}
.aside {
  background-color: #304156;
  overflow-y: auto;
}
.logo {
  height: 60px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-bottom: 1px solid rgba(255,255,255,0.1);
}
.logo h2 {
  color: #fff;
  font-size: 18px;
  margin: 0;
}

/* ===== 顶栏 ===== */
.header {
  background-color: #fff;
  border-bottom: 1px solid #e6e6e6;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  height: 56px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}
.header-right {
  display: flex;
  align-items: center;
  gap: 12px;
}
.nickname {
  font-weight: 500;
}

/* 移动端汉堡按钮 — 桌面端隐藏 */
.mobile-hamburger {
  display: none !important;
  flex-shrink: 0;
}

/* 移动端侧边栏 */
.mobile-sidebar {
  background: #304156;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.mobile-sidebar .logo {
  flex-shrink: 0;
}
.mobile-sidebar :deep(.el-menu) {
  flex: 1;
  overflow-y: auto;
}

.main {
  background-color: #f0f2f5;
  padding: 20px;
}

/* ==================== 移动端适配 ==================== */
@media (max-width: 768px) {
  /* 隐藏桌面侧边栏 */
  .desktop-aside { display: none !important; }

  /* 显示汉堡按钮 */
  .mobile-hamburger { display: inline-flex !important; }

  .header {
    padding: 0 10px;
    height: 48px;
  }
  .header-right {
    gap: 4px;
  }
  .header-right .nickname { display: none; }
  .header-right .el-tag { display: none; }
  .header-right .el-button--text {
    font-size: 12px;
    padding: 4px 8px;
  }
  .breadcrumb :deep(.el-breadcrumb__item) { font-size: 12px; }

  .main {
    padding: 10px 6px;
  }
}
</style>
