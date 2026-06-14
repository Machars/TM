<template>
  <div class="app-profile">
    <!-- 未登录 -->
    <div class="login-prompt" v-if="!userStore.isLoggedIn">
      <div class="prompt-icon">👤</div>
      <p>登录后查看个人信息</p>
      <el-button type="primary" @click="router.push('/login')">登录 / 注册</el-button>
    </div>

    <template v-else>
      <!-- 用户信息卡片 -->
      <div class="profile-card">
        <div class="avatar">{{ userStore.nickname?.charAt(0) || 'U' }}</div>
        <div class="profile-info">
          <h3>{{ userStore.nickname || userStore.username }}</h3>
          <p class="username">@{{ userStore.username }}</p>
          <el-tag size="small" type="warning" v-if="userStore.roleCode">{{ userStore.user?.role_name }}</el-tag>
        </div>
      </div>

      <!-- 我的家族 -->
      <div class="section" v-if="myFamily">
        <div class="section-title">🏰 我的家族</div>
        <div class="family-row" @click="router.push(`/families/${myFamily.family_id}/overview`)">
          <span>{{ myFamily.name }}</span>
          <div>
            <el-tag size="small">{{ positionLabel }}</el-tag>
            <el-icon><ArrowRight /></el-icon>
          </div>
        </div>
      </div>

      <!-- 功能菜单 -->
      <div class="section">
        <div class="section-title">⚙️ 功能</div>
        <div class="menu-item" @click="router.push('/profile')">
          <span>编辑个人资料</span>
          <el-icon><ArrowRight /></el-icon>
        </div>
        <div class="menu-item" v-if="myFamily" @click="router.push(`/families/${myFamily.family_id}/my-profile`)">
          <span>我的家族档案</span>
          <el-icon><ArrowRight /></el-icon>
        </div>
        <div class="menu-item" v-if="myFamily" @click="router.push(`/families/${myFamily.family_id}/settings`)">
          <span>家族设置</span>
          <el-icon><ArrowRight /></el-icon>
        </div>
        <div class="menu-item" @click="router.push('/families')">
          <span>🏰 家族广场</span>
          <el-icon><ArrowRight /></el-icon>
        </div>
        <div class="menu-item" v-if="hasAdminPerms" @click="router.push('/admin')">
          <span>⚙️ 后台管理</span>
          <el-icon><ArrowRight /></el-icon>
        </div>
      </div>

      <!-- 退出登录 -->
      <div class="logout-section">
        <el-button type="danger" @click="handleLogout" style="width:100%">退出登录</el-button>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { ArrowRight } from '@element-plus/icons-vue'
import { useUserStore } from '../../stores/user'
import { familyApi } from '../../api'

const router = useRouter()
const userStore = useUserStore()

const myFamily = ref(null)

const positionLabel = computed(() => {
  if (!myFamily.value) return ''
  const map = { owner: '族长', elder: '长老', member: '成员' }
  return map[myFamily.value.position] || '成员'
})

const hasAdminPerms = computed(() => {
  return userStore.hasPermission('user:read') ||
    userStore.hasPermission('role:read') ||
    userStore.hasPermission('permission:read') ||
    userStore.hasPermission('warehouse:read')
})

function handleLogout() {
  ElMessageBox.confirm('确定要退出登录吗？', '提示', { type: 'warning' })
    .then(() => { userStore.logout() })
    .catch(() => {})
}

onMounted(async () => {
  if (userStore.isLoggedIn) {
    try {
      const res = await familyApi.myFamily()
      if (res.code === 0 && res.data) {
        myFamily.value = res.data
      }
    } catch {}
  }
})
</script>

<style scoped>
.app-profile {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.login-prompt {
  text-align: center;
  padding: 80px 20px;
}
.login-prompt .prompt-icon { font-size: 64px; margin-bottom: 16px; }
.login-prompt p { color: #909399; margin-bottom: 16px; }

.profile-card {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 16px;
  padding: 24px;
  display: flex;
  align-items: center;
  gap: 16px;
  color: #fff;
  box-shadow: 0 4px 15px rgba(102, 126, 234, 0.35);
}
.avatar {
  width: 60px;
  height: 60px;
  border-radius: 50%;
  background: rgba(255,255,255,0.25);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  font-weight: 700;
  flex-shrink: 0;
}
.profile-info h3 { margin: 0; font-size: 20px; }
.profile-info .username { margin: 4px 0; font-size: 13px; opacity: 0.8; }

.section {
  background: #fff;
  border-radius: 12px;
  padding: 16px;
}
.section-title {
  font-size: 15px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 12px;
}

.family-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 0;
  font-size: 14px;
  cursor: pointer;
}
.family-row > div { display: flex; align-items: center; gap: 6px; }

.menu-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 14px 0;
  border-bottom: 1px solid #f5f5f5;
  cursor: pointer;
  font-size: 14px;
  color: #303133;
}
.menu-item:last-child { border-bottom: none; }

.logout-section { padding: 8px 0; }
</style>
