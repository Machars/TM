<template>
  <div class="cs-chat-page">
    <!-- 顶栏 -->
    <div class="cs-chat-topbar">
      <el-button text @click="$router.push('/shop/cs')">
        <el-icon><ArrowLeft /></el-icon> 返回
      </el-button>
      <div class="cs-chat-info">
        <span class="cs-chat-subject">{{ session?.subject || '客服对话' }}</span>
        <el-tag v-if="session" :type="statusTag(session.status)" size="small">{{ statusLabel(session.status) }}</el-tag>
      </div>
      <el-button
        v-if="session && session.status === 'active'"
        type="danger"
        size="small"
        plain
        :loading="closing"
        @click="handleClose"
      >
        结束对话
      </el-button>
    </div>

    <!-- 消息列表 -->
    <div class="cs-chat-msgs" ref="msgContainer">
      <div v-if="loading" class="cs-loading" v-loading="true" />
      <div v-else-if="messages.length === 0" class="cs-empty">
        <el-empty description="暂无消息" :image-size="80" />
      </div>
      <template v-else>
        <div
          v-for="msg in messages"
          :key="msg.id"
          class="cs-msg-row"
          :class="{ 'cs-msg-self': msg.sender_role === 'customer', 'cs-msg-system': msg.msg_type === 'system' }"
        >
          <div v-if="msg.msg_type === 'system'" class="cs-msg-system-text">{{ msg.content }}</div>
          <div v-else class="cs-msg-bubble">
            <div class="cs-msg-content">{{ msg.content }}</div>
            <div class="cs-msg-time">{{ msg.created_at }}</div>
          </div>
        </div>
      </template>
      <div ref="msgBottom" />
    </div>

    <!-- 输入区（仅活跃会话可发消息） -->
    <div v-if="session && session.status === 'active'" class="cs-chat-input">
      <el-input
        v-model="inputText"
        placeholder="输入消息..."
        maxlength="500"
        show-word-limit
        @keyup.enter="handleSend"
      >
        <template #append>
          <el-button type="primary" :loading="sending" :disabled="!inputText.trim()" @click="handleSend">
            发送
          </el-button>
        </template>
      </el-input>
    </div>
    <div v-else-if="session" class="cs-chat-closed-hint">
      {{ session.status === 'closed' ? '此对话已结束' : session.status === 'cancelled' ? '此对话已取消' : '等待客服接入中...' }}
    </div>
  </div>
</template>

<script setup>
import { ref, nextTick, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { shopApi } from '../../api'
import { useChatSocket } from '../../composables/useChatSocket'

const route = useRoute()
const router = useRouter()
const sessionId = Number(route.params.sessionId)

const session = ref(null)
const messages = ref([])
const loading = ref(true)
const sending = ref(false)
const closing = ref(false)
const inputText = ref('')
const msgContainer = ref(null)
const msgBottom = ref(null)

const { connectionStatus, on, send, connect } = useChatSocket()

function statusLabel(status) {
  const map = { waiting: '等待客服', active: '对话中', closed: '已关闭', cancelled: '已取消' }
  return map[status] || status
}
function statusTag(status) {
  const map = { waiting: 'warning', active: 'success', closed: 'info', cancelled: 'danger' }
  return map[status] || 'info'
}

function scrollToBottom() {
  nextTick(() => {
    msgBottom.value?.scrollIntoView({ behavior: 'smooth' })
  })
}

async function fetchSession() {
  loading.value = true
  try {
    const res = await shopApi.getCsSessionDetail(sessionId)
    session.value = res.data.session
    messages.value = res.data.messages || []
    scrollToBottom()
  } catch {
    ElMessage.error('会话不存在')
    router.push('/shop/cs')
  } finally {
    loading.value = false
  }
}

async function handleSend() {
  const text = inputText.value.trim()
  if (!text) return
  sending.value = true
  try {
    await shopApi.sendCsMessage(sessionId, { content: text })
    inputText.value = ''
  } catch (e) {
    if (e.response?.data?.error) {
      ElMessage.warning(e.response.data.error)
    }
  } finally {
    sending.value = false
  }
}

async function handleClose() {
  try {
    await ElMessageBox.confirm('确定结束此对话？', '提示', { type: 'warning' })
  } catch { return }
  closing.value = true
  try {
    await shopApi.closeCsSession(sessionId)
    ElMessage.success('对话已结束')
    await fetchSession()
  } catch { /* */ } finally {
    closing.value = false
  }
}

// WebSocket 事件监听
let unsubNewMsg = null
let unsubAccepted = null

onMounted(() => {
  if (connectionStatus.value === 'disconnected') {
    connect()
  }
  fetchSession()

  // 监听新消息
  unsubNewMsg = on('new_cs_message', (data) => {
    if (data.sessionId === sessionId) {
      messages.value.push(data.message)
      // 标记已读
      send({ type: 'cs_mark_read', sessionId })
      scrollToBottom()
    }
  })

  // 监听会话被客服接受
  unsubAccepted = on('cs_session_accepted', (data) => {
    if (data.sessionId === sessionId) {
      ElMessage.success('客服已接入')
      fetchSession()
    }
  })
})

onBeforeUnmount(() => {
  if (unsubNewMsg) unsubNewMsg()
  if (unsubAccepted) unsubAccepted()
})
</script>

<style scoped>
.cs-chat-page { display: flex; flex-direction: column; height: calc(100vh - 80px); }
.cs-chat-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 10px 16px; background: #fff; border-radius: 8px 8px 0 0;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06); flex-shrink: 0;
}
.cs-chat-info { display: flex; align-items: center; gap: 8px; }
.cs-chat-subject { font-size: 16px; font-weight: 600; }

.cs-chat-msgs {
  flex: 1; overflow-y: auto; padding: 12px 16px;
  background: #f5f7fa; display: flex; flex-direction: column; gap: 8px;
}
.cs-loading { flex: 1; display: flex; align-items: center; justify-content: center; }
.cs-empty { flex: 1; display: flex; align-items: center; justify-content: center; }

.cs-msg-row { display: flex; }
.cs-msg-row.cs-msg-self { justify-content: flex-end; }
.cs-msg-row.cs-msg-system { justify-content: center; }

.cs-msg-system-text {
  font-size: 12px; color: #909399; background: #e9eaec;
  padding: 4px 12px; border-radius: 10px;
}
.cs-msg-bubble {
  max-width: 72%; padding: 10px 14px; border-radius: 12px;
  background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,0.08);
}
.cs-msg-self .cs-msg-bubble {
  background: #409eff; color: #fff;
}
.cs-msg-content { font-size: 14px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; }
.cs-msg-time { font-size: 11px; color: #909399; margin-top: 4px; text-align: right; }
.cs-msg-self .cs-msg-time { color: rgba(255,255,255,0.7); }

.cs-chat-input {
  padding: 10px 16px; background: #fff;
  border-radius: 0 0 8px 8px; box-shadow: 0 -1px 4px rgba(0,0,0,0.06);
  flex-shrink: 0;
}
.cs-chat-closed-hint {
  padding: 16px; text-align: center; color: #909399; font-size: 14px;
  background: #fff; border-radius: 0 0 8px 8px; flex-shrink: 0;
}
</style>
