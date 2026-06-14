<template>
  <div class="chat-settings">
    <div class="section" v-if="isOwner">
      <div class="section-title">群信息</div>
      <div class="form-item">
        <label>群名称</label>
        <el-input v-model="editName" placeholder="输入群名称" maxlength="20" />
      </div>
      <div class="form-item">
        <label>群简介</label>
        <el-input v-model="editDesc" type="textarea" :rows="2" placeholder="输入群简介" maxlength="100" />
      </div>
      <el-button type="primary" size="small" :loading="saving" @click="handleSave">保存</el-button>
    </div>

    <div class="section" v-else>
      <div class="section-title">群信息</div>
      <div class="info-row">
        <span class="label">群名称</span>
        <span>{{ conversation?.name }}</span>
      </div>
      <div class="info-row">
        <span class="label">群简介</span>
        <span>{{ conversation?.description || '暂无简介' }}</span>
      </div>
    </div>

    <div class="section">
      <div class="section-title">
        <span>群成员 ({{ participants.length }})</span>
        <el-button v-if="isOwner" size="small" text type="primary" @click="showAddMembers = true">+ 添加</el-button>
      </div>
      <div class="member-list">
        <div class="member-item" v-for="p in participants" :key="p.id">
          <div class="member-avatar">{{ (p.nickname || p.username || '?').charAt(0) }}</div>
          <div class="member-info">
            <span class="member-name">{{ p.nickname || p.username }}</span>
            <span class="member-role" v-if="p.role === 'owner'">群主</span>
            <span class="member-role admin" v-else-if="p.role === 'admin'">管理员</span>
          </div>
          <el-button
            v-if="isOwner && p.user_id !== userStore.user?.id && p.role !== 'owner'"
            size="small" type="danger" text
            @click="handleRemoveMember(p)"
          >移除</el-button>
        </div>
      </div>
    </div>

    <!-- 退出/删除群聊 -->
    <div class="section danger-section">
      <el-button type="danger" size="small" @click="handleLeave">
        {{ isOwner ? '解散群聊' : '退出群聊' }}
      </el-button>
    </div>

    <!-- 添加成员弹窗 -->
    <el-dialog v-model="showAddMembers" title="添加成员" width="85%">
      <el-select v-model="selectedMembers" multiple placeholder="选择要添加的成员" style="width:100%" filterable>
        <el-option
          v-for="m in familyMembers"
          :key="m.id"
          :label="m.nickname || m.username"
          :value="m.id"
          :disabled="participantIds.includes(m.id)"
        />
      </el-select>
      <template #footer>
        <el-button @click="showAddMembers = false">取消</el-button>
        <el-button type="primary" :loading="addingMembers" @click="handleAddMembers">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useUserStore } from '../../stores/user'
import { chatApi, familyApi } from '../../api'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const convId = computed(() => route.params.convId)
const conversation = ref(null)
const participants = ref([])
const saving = ref(false)
const editName = ref('')
const editDesc = ref('')
const showAddMembers = ref(false)
const selectedMembers = ref([])
const familyMembers = ref([])
const addingMembers = ref(false)

const isOwner = computed(() => {
  const me = participants.value.find(p => p.user_id === userStore.user?.id)
  return me?.role === 'owner'
})

const participantIds = computed(() => participants.value.map(p => p.user_id))

onMounted(async () => {
  try {
    const res = await chatApi.getConversation(convId.value)
    conversation.value = res.data
    participants.value = res.data.participants || []
    editName.value = res.data.name || ''
    editDesc.value = res.data.description || ''
  } catch { router.back() }

  // 加载家族成员列表用于添加
  if (conversation.value) {
    try {
      const res = await chatApi.getFamilyMembers(conversation.value.family_id)
      familyMembers.value = res.data || []
    } catch {}
  }
})

async function handleSave() {
  saving.value = true
  try {
    await chatApi.updateConversation(convId.value, {
      name: editName.value,
      description: editDesc.value
    })
    ElMessage.success('保存成功')
    conversation.value.name = editName.value
    conversation.value.description = editDesc.value
  } catch { /* handled */ }
  finally { saving.value = false }
}

async function handleAddMembers() {
  if (!selectedMembers.value.length) {
    ElMessage.warning('请选择要添加的成员')
    return
  }
  addingMembers.value = true
  try {
    const res = await chatApi.addParticipants(convId.value, {
      user_ids: selectedMembers.value
    })
    ElMessage.success(res.message || '添加成功')
    showAddMembers.value = false
    selectedMembers.value = []
    // Refresh
    const detail = await chatApi.getConversation(convId.value)
    conversation.value = detail.data
    participants.value = detail.data.participants || []
  } catch { /* handled */ }
  finally { addingMembers.value = false }
}

async function handleRemoveMember(member) {
  try {
    await ElMessageBox.confirm(`确定将 ${member.nickname || member.username} 移出群聊？`, '提示', { type: 'warning' })
    await chatApi.removeParticipant(convId.value, member.user_id)
    ElMessage.success('已移除')
    participants.value = participants.value.filter(p => p.user_id !== member.user_id)
  } catch { /* cancelled */ }
}

async function handleLeave() {
  const tip = isOwner.value ? '确定解散该群聊？所有消息将被删除。' : '确定退出该群聊？'
  try {
    await ElMessageBox.confirm(tip, '提示', { type: 'warning' })
    await chatApi.removeParticipant(convId.value, userStore.user.id)
    ElMessage.success(isOwner.value ? '群聊已解散' : '已退出群聊')
    router.replace('/app/chat')
  } catch { /* cancelled */ }
}
</script>

<style scoped>
.chat-settings {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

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
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.form-item { margin-bottom: 12px; }
.form-item label { display: block; font-size: 13px; color: #909399; margin-bottom: 4px; }

.info-row {
  display: flex;
  justify-content: space-between;
  padding: 10px 0;
  border-bottom: 1px solid #f5f5f5;
  font-size: 14px;
}
.info-row .label { color: #909399; }

.member-list { max-height: 360px; overflow-y: auto; }
.member-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 0;
  border-bottom: 1px solid #f5f5f5;
}
.member-avatar {
  width: 36px; height: 36px;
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
.member-info { flex: 1; }
.member-name { font-size: 14px; color: #303133; }
.member-role {
  font-size: 10px;
  background: #ffd159;
  color: #303133;
  padding: 1px 6px;
  border-radius: 6px;
  margin-left: 6px;
}
.member-role.admin { background: #b3e19d; }

.danger-section { text-align: center; }
</style>
