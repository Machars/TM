<template>
  <div class="chat-room">
    <!-- 顶部导航 -->
    <div class="room-header" v-if="conversation">
      <el-icon class="back-btn" :size="20" @click="goBack"><ArrowLeft /></el-icon>
      <div class="header-info">
        <span class="room-name">{{ displayName }}</span>
        <span class="room-sub" v-if="conversation.type === 'group'">群聊</span>
      </div>
      <el-icon :size="20" @click="router.push(`/app/chat/${convId}/settings`)" v-if="conversation.type === 'group'"><Setting /></el-icon>
    </div>

    <!-- 消息列表 -->
    <div class="room-messages" ref="msgContainer" @scroll="onScroll">
      <div class="load-more" v-if="hasMore" @click="loadMoreMessages">
        <el-button size="small" :loading="loadingMore">加载更早消息</el-button>
      </div>

      <!-- 新消息提示 -->
      <div class="new-msg-tip" v-if="newMsgCount > 0 && !nearBottom" @click="scrollToBottomSmooth">
        {{ newMsgCount }} 条新消息 ↓
      </div>

      <div
        class="msg-item"
        :class="{ self: msg.sender_id === userStore.user?.id, system: msg.msg_type === 'system' }"
        v-for="msg in messages"
        :key="msg.id"
      >
        <!-- 系统消息 -->
        <div v-if="msg.msg_type === 'system'" class="system-msg">
          <span>{{ msg.content }}</span>
        </div>

        <!-- 普通消息 -->
        <template v-else>
          <div class="msg-avatar" v-if="msg.sender_id !== userStore.user?.id">
            {{ msg.sender_nickname?.charAt(0) || '族' }}
          </div>
          <div class="msg-bubble-wrapper">
            <div class="msg-sender-name" v-if="conversation.type === 'group' && msg.sender_id !== userStore.user?.id">
              {{ msg.sender_nickname || msg.sender_username }}
            </div>
            <!-- 回复引用 -->
            <div class="msg-reply" v-if="msg.reply_content" @click="scrollToMsg(msg.reply_to)">
              <span class="reply-sender">{{ msg.reply_sender }}:</span>
              <span class="reply-text">{{ msg.reply_content }}</span>
            </div>
            <div class="msg-bubble" :class="{ self: msg.sender_id === userStore.user?.id }">
              {{ msg.content }}
            </div>
            <div class="msg-time">{{ formatMsgTime(msg.created_at) }}</div>
          </div>
          <div class="msg-avatar self-avatar" v-if="msg.sender_id === userStore.user?.id">
            {{ userStore.nickname?.charAt(0) || '我' }}
          </div>
        </template>
      </div>

      <div class="msg-empty" v-if="messages.length === 0 && !loading">
        <span>暂无消息，发送第一条吧</span>
      </div>
    </div>

    <!-- 输入区 -->
    <div class="room-input" v-if="userStore.isLoggedIn && conversation">
      <div class="reply-bar" v-if="replyTarget">
        <span>回复: {{ replyTarget.sender_nickname }}</span>
        <el-icon @click="replyTarget = null"><Close /></el-icon>
      </div>
      <div class="input-row">
        <el-input
          v-model="inputText"
          placeholder="输入消息..."
          maxlength="1000"
          show-word-limit
          :autosize="{ minRows: 1, maxRows: 4 }"
          type="textarea"
          @keydown.enter.exact="handleSend"
        />
        <el-button type="primary" :icon="Promotion" circle size="small" @click="handleSend" :disabled="!inputText.trim()" />
      </div>
    </div>

    <div class="room-input guest" v-else-if="!userStore.isLoggedIn">
      <el-button type="primary" size="small" @click="router.push('/login')" style="width:100%">登录后参与聊天</el-button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowLeft, Setting, Promotion, Close } from '@element-plus/icons-vue'
import { useUserStore } from '../../stores/user'
import { chatApi } from '../../api'
import { useChatSocket } from '../../composables/useChatSocket'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const convId = computed(() => route.params.convId)
const conversation = ref(null)
const messages = ref([])
const loading = ref(true)
const loadingMore = ref(false)
const inputText = ref('')
const replyTarget = ref(null)
const msgContainer = ref(null)
const hasMore = ref(false)
const newMsgCount = ref(0)
const nearBottom = ref(true)
let currentPage = 1
let pollTimer = null
let lastMsgId = 0

// 🔌 WebSocket 实时消息
const { subscribe, unsubscribe, on: onWs } = useChatSocket()
let unsubNewMsg = null
let unsubUnread = null

const displayName = computed(() => {
  if (!conversation.value) return ''
  if (conversation.value.type === 'private') {
    return conversation.value.display_name || conversation.value.name
  }
  return conversation.value.name
})

function goBack() {
  // 返回前触发一次未读数刷新（AppLayout 轮询会抓到）
  router.back()
}

async function fetchConversation() {
  try {
    const res = await chatApi.getConversation(convId.value)
    conversation.value = res.data
  } catch { router.back() }
}

async function fetchMessages(page = 1) {
  try {
    const res = await chatApi.getMessages(convId.value, { page, pageSize: 30 })
    if (page === 1) {
      messages.value = res.data.list
      hasMore.value = res.data.list.length >= 30
    } else {
      messages.value = [...res.data.list, ...messages.value]
      hasMore.value = res.data.list.length >= 30
    }
    if (messages.value.length > 0) {
      lastMsgId = messages.value[messages.value.length - 1].id
    }
    currentPage = page

    if (page === 1) {
      await nextTick()
      scrollToBottom()
    }
  } catch { /* ignore */ }
  finally { loading.value = false }
}

async function loadMoreMessages() {
  if (loadingMore.value) return
  loadingMore.value = true
  const oldHeight = msgContainer.value?.scrollHeight || 0
  await fetchMessages(currentPage + 1)
  await nextTick()
  if (msgContainer.value) {
    msgContainer.value.scrollTop = msgContainer.value.scrollHeight - oldHeight
  }
  loadingMore.value = false
}

function scrollToBottom() {
  if (msgContainer.value) {
    msgContainer.value.scrollTop = msgContainer.value.scrollHeight
  }
  newMsgCount.value = 0
}

function scrollToBottomSmooth() {
  if (msgContainer.value) {
    msgContainer.value.scrollTo({ top: msgContainer.value.scrollHeight, behavior: 'smooth' })
  }
  newMsgCount.value = 0
}

function scrollToMsg(msgId) {
  // Simplified: scroll to target message
  const el = document.querySelector(`[data-msg-id="${msgId}"]`)
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function onScroll() {
  if (!msgContainer.value) return
  const el = msgContainer.value
  const wasNearBottom = nearBottom.value
  // 判断是否在底部（±80px 容差）
  nearBottom.value = (el.scrollHeight - el.scrollTop - el.clientHeight) < 80
  if (nearBottom.value) {
    newMsgCount.value = 0
    // 从非底部滚到底部时，标记已读
    if (!wasNearBottom) {
      markRead()
    }
  }
}

async function handleSend() {
  const text = inputText.value.trim()
  if (!text) return

  const tempReply = replyTarget.value
  inputText.value = ''
  replyTarget.value = null

  try {
    const data = {
      content: text,
      msg_type: 'text',
      reply_to: tempReply ? tempReply.id : null
    }
    const res = await chatApi.sendMessage(convId.value, data)
    messages.value.push(res.data)
    lastMsgId = res.data.id
    // 发送消息后立即标记已读（自己发的消息不需要未读）
    markRead()
    await nextTick()
    scrollToBottom()
  } catch { inputText.value = text }
}

// 增量拉取新消息（利用 after 参数一次性获取所有新消息）
async function pollMessages() {
  if (!convId.value || !userStore.isLoggedIn) return
  try {
    const res = await chatApi.getMessages(convId.value, { after: lastMsgId, pageSize: 50 })
    const newMsgs = res.data.list || []
    if (newMsgs.length > 0) {
      // 过滤掉自己刚发的（避免重复）
      const filtered = newMsgs.filter(m => {
        // 如果已经在 messages 里则不重复添加
        return !messages.value.some(existing => existing.id === m.id)
      })
      if (filtered.length > 0) {
        messages.value.push(...filtered)
        lastMsgId = filtered[filtered.length - 1].id

        if (nearBottom.value) {
          await nextTick()
          scrollToBottom()
          markRead()
        } else {
          newMsgCount.value += filtered.filter(m => m.sender_id !== userStore.user?.id).length
        }
      }
    }
  } catch { /* ignore */ }
}

function formatMsgTime(dt) {
  if (!dt) return ''
  const d = new Date(dt)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

// 标记已读
async function markRead() {
  try {
    await chatApi.markRead(convId.value)
  } catch { /* ignore */ }
}

onMounted(async () => {
  await fetchConversation()
  await fetchMessages()
  await markRead()

  // 🔌 订阅当前会话的 WebSocket 实时消息
  if (convId.value) {
    subscribe(convId.value)

    // 监听新消息：实时推送到消息列表
    unsubNewMsg = onWs('new_message', (data) => {
      if (!data.message) return
      // 过滤重复（自己刚发的消息已通过 HTTP 响应添加到列表）
      const exists = messages.value.some(m => m.id === data.message.id)
      if (exists) return

      messages.value.push(data.message)
      lastMsgId = data.message.id

      // 在底部则自动滚到底，并立即标记已读
      if (nearBottom.value) {
        nextTick(() => scrollToBottom())
        markRead()
      } else {
        // 不是自己发的才计入新消息提示
        if (data.message.sender_id !== userStore.user?.id) {
          newMsgCount.value++
        }
      }
    })

    // 监听未读数更新（其他设备已读时触发）
    unsubUnread = onWs('unread_update', () => {
      // 当前正在看这个会话，直接标记已读同步状态
      markRead()
    })
  }

  // 🔌 WebSocket 为主，轮询为兜底（降低频率）
  pollTimer = setInterval(pollMessages, 5000)
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)

  // 🔌 取消 WebSocket 订阅
  if (unsubNewMsg) { unsubNewMsg(); unsubNewMsg = null }
  if (unsubUnread) { unsubUnread(); unsubUnread = null }
  if (convId.value) {
    unsubscribe(convId.value)
  }

  // 离开聊天室时标记已读
  markRead()
})
</script>

<style scoped>
.chat-room {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #f5f6fa;
}

.room-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  background: #fff;
  border-bottom: 1px solid #ebeef5;
  position: sticky;
  top: 0;
  z-index: 10;
}
.back-btn { cursor: pointer; flex-shrink: 0; }
.header-info { flex: 1; min-width: 0; }
.room-name { font-size: 16px; font-weight: 600; color: #303133; }
.room-sub { font-size: 11px; color: #909399; margin-left: 6px; }

.room-messages {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px;
  -webkit-overflow-scrolling: touch;
}

.load-more { text-align: center; padding: 8px 0; }

.new-msg-tip {
  text-align: center;
  padding: 8px 0;
  color: #667eea;
  font-size: 13px;
  cursor: pointer;
  font-weight: 500;
}

.msg-item {
  display: flex;
  gap: 8px;
  margin-bottom: 16px;
  align-items: flex-start;
}
.msg-item.self { flex-direction: row-reverse; }
.msg-item.system { justify-content: center; }

.system-msg {
  text-align: center;
  background: #e6e8eb;
  color: #909399;
  font-size: 12px;
  padding: 4px 14px;
  border-radius: 20px;
}

.msg-avatar {
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: linear-gradient(135deg, #667eea, #764ba2);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  font-weight: 600;
  flex-shrink: 0;
}
.msg-avatar.self-avatar {
  background: linear-gradient(135deg, #67c23a, #529b2e);
}

.msg-bubble-wrapper { max-width: 65%; }
.msg-sender-name { font-size: 11px; color: #909399; margin-bottom: 2px; padding-left: 4px; }

.msg-reply {
  background: #f0f2f5;
  padding: 4px 10px;
  border-radius: 6px;
  margin-bottom: 4px;
  font-size: 12px;
  cursor: pointer;
  border-left: 3px solid #667eea;
}
.reply-sender { color: #667eea; font-weight: 500; }
.reply-text { color: #909399; }
.msg-bubble {
  background: #fff;
  padding: 10px 14px;
  border-radius: 14px;
  font-size: 15px;
  color: #303133;
  line-height: 1.5;
  word-break: break-word;
  box-shadow: 0 1px 3px rgba(0,0,0,0.04);
}
.msg-bubble.self {
  background: #667eea;
  color: #fff;
}
.msg-time { font-size: 10px; color: #c0c4cc; margin-top: 4px; }
.msg-item.self .msg-time { text-align: right; }

.msg-empty { text-align: center; padding: 60px 0; color: #c0c4cc; font-size: 13px; }

.room-input {
  background: #fff;
  border-top: 1px solid #ebeef5;
  padding: 8px 12px;
  padding-bottom: max(8px, env(safe-area-inset-bottom));
}
.room-input.guest { padding: 12px; }
.reply-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
  color: #667eea;
  background: #f0f3ff;
  padding: 4px 10px;
  border-radius: 6px;
  margin-bottom: 6px;
}
.input-row {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}
.input-row .el-textarea { flex: 1; }
</style>
