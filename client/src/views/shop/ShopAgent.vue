<template>
  <div class="shop-agent">
    <div class="sag-topbar">
      <h2>🎧 商城客服工作台</h2>
      <el-button @click="fetchData" :loading="loading">
        <el-icon><Refresh /></el-icon> 刷新
      </el-button>
    </div>

    <!-- 排队列表 -->
    <div class="sag-section">
      <h3>
        <el-badge :value="queue.length" :hidden="queue.length === 0" type="warning">
          排队中
        </el-badge>
      </h3>
      <el-table v-if="queue.length > 0" :data="queue" stripe size="small" style="width:100%">
        <el-table-column label="用户" width="120">
          <template #default="{ row }">{{ row.customer_name || `用户#${row.customer_id}` }}</template>
        </el-table-column>
        <el-table-column label="主题" min-width="200">
          <template #default="{ row }">
            <span>{{ row.subject || '商城咨询' }}</span>
            <el-tag v-if="row.source === 'order_detail'" size="small" type="info" style="margin-left:6px">订单#{{ row.order_id }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="等待时间" width="140">
          <template #default="{ row }">{{ row.created_at }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" align="center">
          <template #default="{ row }">
            <el-button type="primary" size="small" :loading="acceptingId === row.id" @click="handleAccept(row)">
              接入
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-else class="sag-empty">暂无排队咨询</div>
    </div>

    <!-- 活跃列表 -->
    <div class="sag-section">
      <h3>进行中（{{ activeSessions.length }}）</h3>
      <el-table v-if="activeSessions.length > 0" :data="activeSessions" stripe size="small" style="width:100%">
        <el-table-column label="用户" width="120">
          <template #default="{ row }">{{ row.customer_name || `用户#${row.customer_id}` }}</template>
        </el-table-column>
        <el-table-column label="主题" min-width="200">
          <template #default="{ row }">
            <span>{{ row.subject || '商城咨询' }}</span>
            <el-tag v-if="row.source === 'order_detail'" size="small" type="info" style="margin-left:6px">订单#{{ row.order_id }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="最后消息" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.last_message || '-' }}</template>
        </el-table-column>
        <el-table-column label="更新时间" width="140">
          <template #default="{ row }">{{ row.last_message_at || row.updated_at }}</template>
        </el-table-column>
        <el-table-column label="未读" width="70" align="center">
          <template #default="{ row }">
            <el-badge v-if="row.agent_unread > 0" :value="row.agent_unread" :max="99" type="danger" />
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" align="center">
          <template #default="{ row }">
            <el-button type="primary" size="small" link @click="$router.push(`/admin/shop/cs/chat/${row.id}`)">
              进入对话
            </el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-else class="sag-empty">暂无进行中的对话</div>
    </div>

    <!-- 已关闭列表 -->
    <div class="sag-section" v-if="closedSessions.length > 0">
      <h3>近期关闭（{{ closedSessions.length }}）</h3>
      <el-table :data="closedSessions" stripe size="small" style="width:100%">
        <el-table-column label="用户" width="120">
          <template #default="{ row }">{{ row.customer_name || `用户#${row.customer_id}` }}</template>
        </el-table-column>
        <el-table-column label="主题" min-width="200" show-overflow-tooltip>
          <template #default="{ row }">{{ row.subject || '商城咨询' }}</template>
        </el-table-column>
        <el-table-column label="关闭时间" width="140">
          <template #default="{ row }">{{ row.closed_at }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" align="center">
          <template #default="{ row }">
            <el-button size="small" link @click="$router.push(`/admin/shop/cs/chat/${row.id}`)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { shopApi } from '../../api'
import { useChatSocket } from '../../composables/useChatSocket'

const router = useRouter()
const queue = ref([])
const activeSessions = ref([])
const closedSessions = ref([])
const loading = ref(false)
const acceptingId = ref(null)

const { connectionStatus, on, connect } = useChatSocket()

async function fetchData() {
  loading.value = true
  try {
    const res = await shopApi.agentGetCsQueue()
    queue.value = res.data.queue || []
    activeSessions.value = res.data.active || []
    closedSessions.value = res.data.closed || []
  } catch { /* */ } finally {
    loading.value = false
  }
}

async function handleAccept(row) {
  acceptingId.value = row.id
  try {
    const res = await shopApi.agentAcceptCsSession(row.id)
    ElMessage.success('已接入')
    router.push(`/admin/shop/cs/chat/${row.id}`)
  } catch (e) {
    if (e.response?.data?.error) {
      ElMessage.warning(e.response.data.error)
    }
  } finally {
    acceptingId.value = null
  }
}

// WebSocket 监听新会话
let unsubNewSession = null

onMounted(() => {
  if (connectionStatus.value === 'disconnected') {
    connect()
  }
  fetchData()

  unsubNewSession = on('new_cs_session', (data) => {
    if (data.session) {
      // 自动追加到排队列表
      const exists = queue.value.find(s => s.id === data.session.id)
      if (!exists) {
        queue.value.unshift(data.session)
      }
    }
  })
})

onBeforeUnmount(() => {
  if (unsubNewSession) unsubNewSession()
})
</script>

<style scoped>
.shop-agent { display: flex; flex-direction: column; gap: 20px; }
.sag-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sag-topbar h2 { margin: 0; font-size: 18px; }
.sag-section {
  padding: 16px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sag-section h3 { margin: 0 0 12px 0; font-size: 15px; display: flex; align-items: center; gap: 8px; }
.sag-empty { padding: 24px 0; text-align: center; color: #909399; font-size: 14px; }
</style>
