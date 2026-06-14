<template>
  <div class="app-home">
    <!-- 未登录提示 -->
    <div class="login-prompt" v-if="!userStore.isLoggedIn">
      <div class="prompt-icon">🏰</div>
      <h2>欢迎来到 TM 家族</h2>
      <p>传承家族文化，凝聚血脉亲情</p>
      <el-button type="primary" size="large" @click="router.push('/login')">登录 / 注册</el-button>
    </div>

    <!-- 已登录 -->
    <template v-else>
      <!-- 我的家族卡片 -->
      <div class="my-family-card" v-if="myFamily" @click="enterFamily">
        <div class="card-cover">
          <div class="card-avatar">{{ myFamily.name?.charAt(0) || '家' }}</div>
          <div class="card-badge">{{ positionLabel }}</div>
        </div>
        <div class="card-body">
          <h3>{{ myFamily.name }}</h3>
          <p class="card-code">@{{ myFamily.code }}</p>
          <div class="card-stats">
            <span>👥 {{ myFamily.member_count || 0 }} 族人</span>
            <span>💰 {{ myFamily.balance || 0 }}</span>
          </div>
        </div>
        <el-icon class="card-arrow"><ArrowRight /></el-icon>
      </div>

      <!-- 无家族 -->
      <div class="no-family" v-else>
        <div class="no-family-icon">🏯</div>
        <p>您还没有加入任何家族</p>
        <el-button type="primary" @click="router.push('/families')">探索家族广场</el-button>
        <el-button @click="router.push('/families/create')">创建家族</el-button>
      </div>

      <!-- 快捷功能 -->
      <div class="quick-actions" v-if="myFamily">
        <div class="action-item" @click="enterFamily">
          <div class="action-icon">📊</div>
          <span>家族概览</span>
        </div>
        <div class="action-item" @click="router.push(`/families/${myFamily.family_id}/tree`)">
          <div class="action-icon">🌳</div>
          <span>族谱树</span>
        </div>
        <div class="action-item" @click="router.push(`/families/${myFamily.family_id}/members`)">
          <div class="action-icon">👥</div>
          <span>族人</span>
        </div>
        <div class="action-item" @click="router.push('/app/chat')">
          <div class="action-icon">💬</div>
          <span>家族群聊</span>
        </div>
      </div>

      <!-- 家族广场入口 -->
      <div class="section-entry" @click="router.push('/families')">
        <span>🏰 家族广场</span>
        <el-icon><ArrowRight /></el-icon>
      </div>
    </template>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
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

function enterFamily() {
  if (myFamily.value) {
    router.push(`/families/${myFamily.value.family_id}/overview`)
  }
}

onMounted(async () => {
  if (userStore.isLoggedIn) {
    try {
      const res = await familyApi.myFamily()
      if (res.code === 0 && res.data) {
        myFamily.value = res.data
      }
    } catch { /* ignore */ }
  }
})
</script>

<style scoped>
.app-home {
  padding: 16px;
}

.login-prompt {
  text-align: center;
  padding: 60px 20px;
}
.login-prompt .prompt-icon { font-size: 64px; margin-bottom: 16px; }
.login-prompt h2 { margin: 0 0 8px; font-size: 22px; color: #303133; }
.login-prompt p { color: #909399; margin-bottom: 24px; }

.my-family-card {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 16px;
  padding: 20px;
  display: flex;
  align-items: center;
  gap: 16px;
  color: #fff;
  cursor: pointer;
  margin-bottom: 20px;
  box-shadow: 0 4px 15px rgba(102, 126, 234, 0.35);
}
.card-cover {
  position: relative;
}
.card-avatar {
  width: 56px;
  height: 56px;
  border-radius: 14px;
  background: rgba(255,255,255,0.25);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 24px;
  font-weight: 700;
}
.card-badge {
  position: absolute;
  bottom: -4px;
  left: 50%;
  transform: translateX(-50%);
  background: #ffd159;
  color: #303133;
  font-size: 10px;
  border-radius: 8px;
  padding: 2px 8px;
  white-space: nowrap;
  font-weight: 500;
}
.card-body { flex: 1; }
.card-body h3 { margin: 0; font-size: 20px; }
.card-code { margin: 4px 0; font-size: 13px; opacity: 0.8; }
.card-stats { display: flex; gap: 16px; font-size: 13px; margin-top: 8px; }
.card-arrow { font-size: 20px; opacity: 0.7; }

.no-family {
  text-align: center;
  padding: 50px 20px;
  background: #fff;
  border-radius: 12px;
  margin-bottom: 20px;
}
.no-family-icon { font-size: 48px; margin-bottom: 12px; }
.no-family p { color: #909399; margin-bottom: 16px; }
.no-family .el-button { margin: 0 6px; }

.quick-actions {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
  margin-bottom: 20px;
}
.action-item {
  background: #fff;
  border-radius: 12px;
  padding: 16px 8px;
  text-align: center;
  cursor: pointer;
  transition: transform 0.15s;
}
.action-item:active { transform: scale(0.95); }
.action-icon { font-size: 28px; margin-bottom: 6px; }
.action-item span { font-size: 12px; color: #606266; }

.section-entry {
  background: #fff;
  border-radius: 12px;
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  cursor: pointer;
  font-size: 15px;
  color: #303133;
}
</style>
