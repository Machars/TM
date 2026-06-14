<template>
  <div class="public-layout">
    <!-- 顶部导航栏 -->
    <header class="public-header">
      <div class="header-inner">
        <div class="header-left" @click="router.push('/families')">
          <span class="logo-icon">🏰</span>
          <span class="logo-text">TM 家族</span>
        </div>

        <!-- 桌面端水平导航 -->
        <nav class="header-nav desktop-nav">
          <router-link to="/families" class="nav-link" :class="{ active: isFamilies }">家族广场</router-link>
          <router-link
            v-for="item in navItems"
            :key="item.path"
            v-show="userStore.isLoggedIn"
            :to="item.to"
            class="nav-link"
            :class="{ active: route.path.startsWith(item.path) }"
          >{{ item.icon }} {{ item.label }}</router-link>
        </nav>

        <!-- 桌面端右侧操作 -->
        <div class="header-right desktop-nav">
          <template v-if="userStore.isLoggedIn">
            <el-button size="small" type="primary" plain @click="router.push('/app')">📱 APP</el-button>
            <span class="user-name" @click="router.push('/profile')">{{ userStore.nickname }}</span>
            <el-button v-if="hasAdminPerms" size="small" @click="router.push('/admin')">⚙️ 后台管理</el-button>
            <el-button size="small" text @click="handleLogout">退出</el-button>
          </template>
          <template v-else>
            <el-button size="small" @click="router.push('/login')">登录</el-button>
            <el-button size="small" type="primary" @click="router.push('/login?mode=register')">注册</el-button>
          </template>
        </div>

        <!-- 移动端汉堡按钮 -->
        <el-button class="mobile-menu-btn" :icon="Menu" circle @click="drawerVisible = true" />
      </div>
    </header>

    <!-- 移动端侧滑抽屉 -->
    <el-drawer
      v-model="drawerVisible"
      direction="rtl"
      size="260px"
      :with-header="false"
      :close-on-click-modal="true"
    >
      <div class="mobile-drawer">
        <!-- 用户信息 -->
        <div class="drawer-user" v-if="userStore.isLoggedIn" @click="drawerVisible = false; router.push('/profile')">
          <el-avatar :size="40">{{ (userStore.nickname || 'U')[0] }}</el-avatar>
          <div class="drawer-user-info">
            <div class="drawer-nickname">{{ userStore.nickname }}</div>
            <div class="drawer-role">{{ userStore.user?.role_name || '用户' }}</div>
          </div>
        </div>
        <div class="drawer-user" v-else @click="drawerVisible = false; router.push('/login')">
          <el-avatar :size="40" :icon="User" />
          <div class="drawer-user-info">
            <div class="drawer-nickname">未登录</div>
            <div class="drawer-role">点击登录</div>
          </div>
        </div>

        <el-divider style="margin:8px 0" />

        <!-- 导航菜单 -->
        <div class="drawer-menu">
          <div
            class="drawer-item"
            :class="{ active: isFamilies }"
            @click="drawerVisible = false; router.push('/families')"
          >🏰 家族广场</div>
          <template v-if="userStore.isLoggedIn">
            <div
              v-for="item in navItems"
              :key="item.path"
              class="drawer-item"
              :class="{ active: route.path.startsWith(item.path) }"
              @click="drawerVisible = false; router.push(item.to)"
            >{{ item.icon }} {{ item.label }}</div>
          </template>
        </div>

        <el-divider style="margin:8px 0" />

        <!-- 操作区 -->
        <div class="drawer-actions">
          <template v-if="userStore.isLoggedIn">
            <el-button block @click="drawerVisible = false; router.push('/app')">📱 进入 APP</el-button>
            <el-button v-if="hasAdminPerms" block @click="drawerVisible = false; router.push('/admin')">⚙️ 后台管理</el-button>
            <el-button block type="danger" plain @click="handleMobileLogout">退出登录</el-button>
          </template>
          <template v-else>
            <el-button block type="primary" @click="drawerVisible = false; router.push('/login')">🔑 登录</el-button>
            <el-button block @click="drawerVisible = false; router.push('/login?mode=register')">📝 注册</el-button>
          </template>
        </div>
      </div>
    </el-drawer>

    <!-- 主内容区 -->
    <main class="public-main">
      <router-view />
    </main>

    <!-- 页脚 -->
    <footer class="public-footer">
      <span>TM 家族管理系统 · 传承家族文化</span>
    </footer>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { User, Menu } from '@element-plus/icons-vue'
import { useUserStore } from '../stores/user'
import { navItems } from '../modules/registry'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const drawerVisible = ref(false)

const isFamilies = computed(() => route.path.startsWith('/families'))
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

function handleMobileLogout() {
  drawerVisible.value = false
  handleLogout()
}
</script>

<style scoped>
.public-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #f5f6fa;
}

.public-header {
  background: #fff;
  border-bottom: 1px solid #e8e8e8;
  position: sticky;
  top: 0;
  z-index: 100;
}
.header-inner {
  max-width: 1200px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 24px;
  height: 56px;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 18px;
  font-weight: 700;
  color: #303133;
  cursor: pointer;
  user-select: none;
  flex-shrink: 0;
}
.logo-icon { font-size: 24px; }

.header-nav {
  display: flex;
  gap: 4px;
}
.nav-link {
  text-decoration: none;
  color: #606266;
  padding: 8px 16px;
  border-radius: 6px;
  font-size: 14px;
  transition: all 0.2s;
  white-space: nowrap;
}
.nav-link:hover { background: #f0f2f5; color: #667eea; }
.nav-link.active { color: #667eea; background: #f0f3ff; font-weight: 500; }

.header-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.user-name { font-weight: 500; font-size: 14px; color: #303133; cursor: pointer; }

/* 移动端汉堡按钮 — 桌面端隐藏 */
.mobile-menu-btn {
  display: none !important;
  flex-shrink: 0;
}

/* ========== 移动端侧滑抽屉 ========== */
.mobile-drawer {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 8px 0;
}
.drawer-user {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
  cursor: pointer;
  border-radius: 8px;
  margin: 0 8px;
  transition: background 0.2s;
}
.drawer-user:hover { background: #f5f7fa; }
.drawer-user-info { flex: 1; min-width: 0; }
.drawer-nickname { font-weight: 600; font-size: 15px; color: #303133; }
.drawer-role { font-size: 12px; color: #909399; margin-top: 2px; }

.drawer-menu { padding: 0 8px; }
.drawer-item {
  padding: 12px 16px;
  font-size: 15px;
  color: #303133;
  cursor: pointer;
  border-radius: 8px;
  transition: all 0.15s;
}
.drawer-item:hover { background: #f5f7fa; }
.drawer-item.active { color: #667eea; background: #f0f3ff; font-weight: 500; }

.drawer-actions {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0 16px;
  justify-content: flex-end;
}

.public-main {
  flex: 1;
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  padding: 20px 24px;
}

.public-footer {
  text-align: center;
  padding: 16px;
  color: #c0c4cc;
  font-size: 12px;
  border-top: 1px solid #ebeef5;
}

/* ==================== 移动端适配 ==================== */
@media (max-width: 768px) {
  .header-inner {
    padding: 0 12px;
    height: 48px;
  }
  .header-left {
    font-size: 16px;
  }
  .logo-icon { font-size: 22px; }
  .logo-text { display: none; }

  /* 隐藏桌面端导航和操作 */
  .desktop-nav { display: none !important; }

  /* 显示汉堡按钮 */
  .mobile-menu-btn { display: inline-flex !important; }

  .public-main {
    padding: 12px 8px;
  }
  .public-footer {
    padding: 12px 8px;
    font-size: 11px;
  }
}
</style>
