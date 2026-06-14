<template>
  <div class="app-layout">
    <!-- 顶部标题栏 -->
    <header class="app-header">
      <div class="header-title">{{ currentTitle }}</div>
      <div class="header-actions">
        <span class="unread-badge" v-if="unreadCount > 0" @click="router.push('/app/chat')">{{ unreadCount }}</span>
        <el-icon :size="20" @click="router.push('/app/chat')"><ChatDotRound /></el-icon>
      </div>
    </header>

    <!-- 主内容区 -->
    <main class="app-main">
      <router-view />
    </main>

    <!-- 底部导航栏 -->
    <nav class="app-tabbar">
      <div class="tab-item" :class="{ active: route.path === '/app/home' }" @click="router.push('/app/home')">
        <el-icon :size="22"><HomeFilled /></el-icon>
        <span>家族</span>
      </div>
      <div class="tab-item" :class="{ active: route.path.startsWith('/app/chat') }" @click="router.push('/app/chat')">
        <el-icon :size="22"><ChatDotRound /></el-icon>
        <span>消息</span>
        <span class="tab-badge" v-if="unreadCount > 0">{{ unreadCount > 99 ? '99+' : unreadCount }}</span>
      </div>
      <div class="tab-item" :class="{ active: route.path === '/app/my' }" @click="router.push('/app/my')">
        <el-icon :size="22"><UserFilled /></el-icon>
        <span>我的</span>
      </div>
    </nav>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { HomeFilled, ChatDotRound, UserFilled } from '@element-plus/icons-vue'
import { chatApi } from '../api'
import { useUserStore } from '../stores/user'
import { useChatSocket } from '../composables/useChatSocket'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const unreadCount = ref(0)
let pollTimer = null

// 🔌 WebSocket 实时未读数更新
const { on: onWs } = useChatSocket()
let unsubUnread = null

const currentTitle = computed(() => {
  const map = {
    '/app/home': '🏰 我的家族',
    '/app/chat': '💬 消息',
    '/app/my': '👤 个人中心'
  }
  return map[route.path] || route.meta?.title || 'TM 家族'
})

async function fetchUnread() {
  if (!userStore.isLoggedIn) return
  try {
    const res = await chatApi.getUnreadCount()
    unreadCount.value = res.data.total || 0
  } catch { /* ignore */ }
}

onMounted(() => {
  fetchUnread()

  // 🔌 监听服务端推送的未读数变化
  unsubUnread = onWs('unread_update', () => {
    fetchUnread()
  })

  // 轮询作为兜底
  pollTimer = setInterval(fetchUnread, 15000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
  if (unsubUnread) { unsubUnread(); unsubUnread = null }
})
</script>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f5f6fa;
}

.app-header {
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  color: #fff;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  position: sticky;
  top: 0;
  z-index: 100;
}
.header-title {
  font-size: 18px;
  font-weight: 600;
}
.header-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}
.unread-badge {
  background: #f56c6c;
  color: #fff;
  font-size: 11px;
  border-radius: 10px;
  padding: 2px 6px;
  min-width: 18px;
  text-align: center;
}

.app-main {
  flex: 1;
  overflow-y: auto;
  -webkit-overflow-scrolling: touch;
}

.app-tabbar {
  display: flex;
  background: #fff;
  border-top: 1px solid #e8e8e8;
  padding: 8px 0;
  padding-bottom: max(8px, env(safe-area-inset-bottom));
}
.tab-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  color: #909399;
  font-size: 11px;
  cursor: pointer;
  position: relative;
  transition: color 0.2s;
}
.tab-item.active {
  color: #667eea;
}
.tab-badge {
  position: absolute;
  top: 0;
  right: 50%;
  transform: translateX(140%);
  background: #f56c6c;
  color: #fff;
  font-size: 10px;
  border-radius: 10px;
  padding: 1px 5px;
  min-width: 16px;
  text-align: center;
}
</style>
