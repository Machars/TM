<template>
  <div class="chat-list">
    <!-- 搜索/操作栏 -->
    <div class="chat-list-toolbar" v-if="userStore.isLoggedIn && myFamily">
      <el-button size="small" type="primary" plain @click="showCreateGroup = true">+ 新建群聊</el-button>
    </div>

    <!-- 未登录提示 -->
    <div class="empty-state" v-if="!userStore.isLoggedIn">
      <div class="empty-icon">💬</div>
      <p>登录后使用聊天功能</p>
      <el-button type="primary" size="small" @click="router.push('/login')">去登录</el-button>
    </div>

    <!-- 无家族提示 -->
    <div class="empty-state" v-else-if="!myFamily">
      <div class="empty-icon">🏯</div>
      <p>加入家族后开始聊天</p>
      <el-button type="primary" size="small" @click="router.push('/families')">探索家族</el-button>
    </div>

    <!-- 会话列表 -->
    <template v-else>
      <div class="conv-list" v-if="conversations.length > 0">
        <div
          class="conv-item"
          v-for="conv in conversations"
          :key="conv.id"
          @click="enterChat(conv)"
        >
          <div class="conv-avatar" :class="{ private: conv.type === 'private' }">
            {{ conv.type === 'group' ? '群' : '私' }}
          </div>
          <div class="conv-body">
            <div class="conv-top">
              <span class="conv-name">{{ conv.type === 'private' ? (conv.display_name || conv.name) : conv.name }}</span>
              <span class="conv-time">{{ formatTime(conv.last_msg_time || conv.last_message_at) }}</span>
            </div>
            <div class="conv-bottom">
              <span class="conv-preview">{{ conv.last_message_text || conv.last_message || '暂无消息' }}</span>
              <span class="conv-badge" v-if="conv.unread_count > 0">{{ conv.unread_count > 99 ? '99+' : conv.unread_count }}</span>
            </div>
          </div>
        </div>
      </div>
      <div class="empty-state" v-else>
        <div class="empty-icon">📭</div>
        <p>暂无聊天会话</p>
        <span style="font-size:12px;color:#c0c4cc">创建群聊或与族人私聊吧</span>
      </div>
    </template>

    <!-- 新建群聊对话框 -->
    <el-dialog v-model="showCreateGroup" title="创建家族群聊" width="90%" :close-on-click-modal="false">
      <el-form :model="groupForm" label-width="80px">
        <el-form-item label="群名称" required>
          <el-input v-model="groupForm.name" placeholder="输入群名称" maxlength="20" />
        </el-form-item>
        <el-form-item label="群简介">
          <el-input v-model="groupForm.description" type="textarea" :rows="2" placeholder="可选，描述群的用途" maxlength="100" />
        </el-form-item>
        <el-form-item label="邀请成员">
          <el-select v-model="groupForm.memberIds" multiple placeholder="选择族人（可选）" style="width:100%" filterable>
            <el-option
              v-for="m in familyMembers"
              :key="m.id"
              :label="m.nickname || m.username"
              :value="m.id"
            >
              <span>{{ m.nickname || m.username }}</span>
              <el-tag size="small" type="warning" v-if="m.position === 'owner'" style="margin-left:6px">族长</el-tag>
            </el-option>
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreateGroup = false">取消</el-button>
        <el-button type="primary" :loading="creatingGroup" @click="handleCreateGroup">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useUserStore } from '../../stores/user'
import { familyApi, chatApi } from '../../api'
import { useChatSocket } from '../../composables/useChatSocket'

const router = useRouter()
const userStore = useUserStore()

const myFamily = ref(null)
const conversations = ref([])
const familyMembers = ref([])

// 🔌 WebSocket 实时未读数更新
const { on: onWs } = useChatSocket()
let unsubUnread = null

// 定时刷新会话列表（兜底，WebSocket 为主）
let convPollTimer = null

function startConvPolling() {
  stopConvPolling()
  convPollTimer = setInterval(fetchConversations, 5000)
}
function stopConvPolling() {
  if (convPollTimer) { clearInterval(convPollTimer); convPollTimer = null }
}

onMounted(async () => {
  if (!userStore.isLoggedIn) return
  try {
    const res = await familyApi.myFamily()
    if (res.code === 0 && res.data) {
      myFamily.value = res.data
      await fetchConversations()
      await fetchFamilyMembers()

      // 🔌 监听 WebSocket 未读数变化，实时刷新会话列表
      unsubUnread = onWs('unread_update', () => {
        fetchConversations()
      })

      startConvPolling()
    }
  } catch { /* ignore */ }
})

onBeforeUnmount(() => {
  stopConvPolling()
  if (unsubUnread) { unsubUnread(); unsubUnread = null }
})

async function fetchConversations() {
  try {
    const res = await chatApi.getConversations()
    conversations.value = res.data || []
  } catch { /* ignore */ }
}

async function fetchFamilyMembers() {
  if (!myFamily.value) return
  try {
    const res = await chatApi.getFamilyMembers(myFamily.value.family_id)
    familyMembers.value = res.data || []
  } catch { /* ignore */ }
}

function enterChat(conv) {
  router.push(`/app/chat/${conv.id}`)
}

function formatTime(dt) {
  if (!dt) return ''
  const d = new Date(dt)
  const now = new Date()
  const diff = now - d
  if (diff < 60000) return '刚刚'
  if (diff < 3600000) return `${Math.floor(diff / 60000)}分钟前`
  if (diff < 86400000) return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (d >= yesterday) return '昨天'
  return `${d.getMonth() + 1}/${d.getDate()}`
}

// 创建群聊
const showCreateGroup = ref(false)
const creatingGroup = ref(false)
const groupForm = reactive({ name: '', description: '', memberIds: [] })

async function handleCreateGroup() {
  if (!groupForm.name.trim()) {
    ElMessage.warning('请输入群名称')
    return
  }
  creatingGroup.value = true
  try {
    await chatApi.createGroup({
      family_id: myFamily.value.family_id,
      name: groupForm.name.trim(),
      description: groupForm.description,
      memberIds: groupForm.memberIds
    })
    ElMessage.success('群聊创建成功')
    showCreateGroup.value = false
    groupForm.name = ''
    groupForm.description = ''
    groupForm.memberIds = []
    await fetchConversations()
  } catch { /* handled */ }
  finally { creatingGroup.value = false }
}
</script>

<style scoped>
.chat-list { padding: 0; }

.chat-list-toolbar {
  padding: 12px 16px;
  background: #fff;
  border-bottom: 1px solid #f0f0f0;
}

.empty-state {
  text-align: center;
  padding: 80px 20px;
  color: #909399;
}
.empty-icon { font-size: 48px; margin-bottom: 12px; }

.conv-list { background: #fff; }
.conv-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid #f5f5f5;
  cursor: pointer;
  transition: background 0.15s;
}
.conv-item:active { background: #f5f6fa; }

.conv-avatar {
  width: 46px;
  height: 46px;
  border-radius: 12px;
  background: #667eea;
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 700;
  flex-shrink: 0;
}
.conv-avatar.private { background: #67c23a; }

.conv-body { flex: 1; min-width: 0; }
.conv-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
.conv-name { font-size: 15px; font-weight: 500; color: #303133; }
.conv-time { font-size: 11px; color: #c0c4cc; }
.conv-bottom { display: flex; justify-content: space-between; align-items: center; }
.conv-preview { font-size: 13px; color: #909399; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 220px; }
.conv-badge {
  background: #f56c6c;
  color: #fff;
  font-size: 11px;
  border-radius: 10px;
  padding: 1px 6px;
  min-width: 18px;
  text-align: center;
}
</style>
