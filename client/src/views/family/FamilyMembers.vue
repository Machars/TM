<template>
  <div class="members-page">
    <!-- 操作栏 -->
    <div class="toolbar mb-16" v-if="canManage">
      <span class="text-secondary">当前 {{ members.length }} 位族人</span>
      <div class="toolbar-actions">
        <el-button type="primary" size="small" @click="showAddMember = true">➕ 添丁</el-button>
        <el-button type="success" size="small" @click="showInvite = true">🔗 邀请成员</el-button>
      </div>
    </div>

    <!-- 添丁弹窗 -->
    <AddMemberDialog
      v-if="showAddMember"
      v-model="showAddMember"
      :family="props.family"
      :members="members"
      @added="onMemberAdded"
    />

    <!-- 邀请弹窗 -->
    <InviteDialog
      v-if="showInvite"
      v-model="showInvite"
    />

    <!-- 成员卡片墙 -->
    <div class="member-cards" v-if="members.length > 0">
      <div v-for="m in members" :key="m.user_id" class="member-card">
        <div class="member-avatar">
          <el-avatar :size="56" :style="{ backgroundColor: avatarColor(m.user_id) }">
            {{ (m.real_name || m.nickname || m.username || '?')[0] }}
          </el-avatar>
          <span class="gender-dot" :class="m.gender">{{ m.gender === 'male' ? '♂' : m.gender === 'female' ? '♀' : '' }}</span>
        </div>
        <div class="member-info">
          <div class="member-name">
            <span class="real-name" v-if="m.real_name">{{ m.real_name }}</span>
            <span class="nickname" :class="{ 'has-realname': m.real_name }">{{ m.nickname || m.username }}</span>
            <el-tag :type="positionType(m.position)" size="small" class="ml-8">
              {{ positionLabel(m.position) }}
            </el-tag>
          </div>
          <div class="member-meta">
            <span v-if="m.generation" class="meta-tag">📜 {{ m.generation }}</span>
            <span v-if="m.education" class="meta-tag">🎓 {{ m.education }}</span>
            <span v-if="m.occupation" class="meta-tag">💼 {{ m.occupation }}</span>
          </div>
          <div class="member-joined">加入于 {{ m.joined_at }}</div>
        </div>
        <div class="member-actions-right">
          <el-button size="small" text type="success" @click="handlePrivateChat(m)" v-if="m.user_id && myMember && m.user_id !== userStore.user?.id">💬 私聊</el-button>
          <el-button size="small" text type="primary" @click="$emit('view-profile', m)">📋 档案</el-button>
        </div>
        <div class="member-actions" v-if="canManage && myMember">
          <template v-if="myMember.position === 'owner' && m.position !== 'owner'">
            <el-dropdown trigger="click">
              <el-button size="small">管理</el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item v-if="m.position !== 'elder'" @click="handleSetPosition(m, 'elder')">
                    🌟 任命为长老
                  </el-dropdown-item>
                  <el-dropdown-item v-else @click="handleSetPosition(m, 'member')">
                    👤 取消长老
                  </el-dropdown-item>
                  <el-dropdown-item @click="handleTransferOwner(m)" divided>
                    👑 转让族长
                  </el-dropdown-item>
                  <el-dropdown-item @click="handleKick(m)" divided style="color: #f56c6c;">
                    🚫 踢出家族
                  </el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
          </template>
        </div>
      </div>
    </div>
    <el-empty v-else description="暂无族人" :image-size="80" />

    <!-- 加入申请列表（族长/长老可见） -->
    <el-card shadow="never" class="mt-24" v-if="canManage && applications.length > 0">
      <template #header>
        <div class="card-header">📝 加入申请 ({{ applications.length }})</div>
      </template>
      <div v-for="app in applications" :key="app.id" class="app-item">
        <div class="app-info">
          <span class="app-user">{{ app.nickname || app.username }}</span>
          <!-- 佐证信息 -->
          <div class="app-evidence" v-if="parseAppDetail(app.detail)">
            <span v-if="parseAppDetail(app.detail).name" class="evidence-tag">👤 {{ parseAppDetail(app.detail).name }}</span>
            <span v-if="parseAppDetail(app.detail).grandfather" class="evidence-tag">👴 {{ parseAppDetail(app.detail).grandfather }}</span>
            <span v-if="parseAppDetail(app.detail).father" class="evidence-tag">👨 {{ parseAppDetail(app.detail).father }}</span>
            <span v-if="parseAppDetail(app.detail).generation_name" class="evidence-tag">📜 字辈：{{ parseAppDetail(app.detail).generation_name }}</span>
          </div>
          <span class="app-msg" v-if="app.message">💬 {{ app.message }}</span>
          <span class="app-time">{{ app.created_at }}</span>
        </div>
        <div class="app-actions">
          <el-button type="success" size="small" @click="handleApprove(app, 'approved')">通过</el-button>
          <el-button type="danger" size="small" @click="handleApprove(app, 'rejected')">拒绝</el-button>
        </div>
      </div>
    </el-card>

    <!-- 操作日志 -->
    <el-card shadow="never" class="mt-24" v-if="logs.length > 0">
      <template #header>
        <div class="card-header">📋 最近动态</div>
      </template>
      <el-timeline>
        <el-timeline-item
          v-for="log in logs.slice(0, 20)"
          :key="log.id"
          :timestamp="log.created_at"
          :color="log.action === 'create' ? '#e6a23c' : '#409eff'"
        >
          {{ log.detail || actionLabel(log.action) }}
        </el-timeline-item>
      </el-timeline>
    </el-card>
  </div>
</template>

<script setup>
import { ref, computed, inject, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { familyApi, chatApi } from '../../api'
import { useUserStore } from '../../stores/user'
import AddMemberDialog from './AddMemberDialog.vue'
import InviteDialog from './InviteDialog.vue'

defineEmits(['view-profile'])

const router = useRouter()
const userStore = useUserStore()

const props = defineProps({
  family: Object,
  myMember: Object,
  refreshFamily: Function,
  refreshMyMember: Function
})

const familyId = inject('familyId')
const hasPerm = inject('hasPerm')

const members = ref([])
const applications = ref([])
const logs = ref([])
const showAddMember = ref(false)
const showInvite = ref(false)

const positionLabelMap = { owner: '族长', elder: '长老', member: '成员' }
function positionLabel(pos) { return positionLabelMap[pos] || '成员' }
function positionType(pos) { return pos === 'owner' ? 'danger' : pos === 'elder' ? 'warning' : 'info' }

// 私聊
async function handlePrivateChat(member) {
  try {
    const res = await chatApi.getOrCreatePrivateChat({
      family_id: familyId.value,
      target_user_id: member.user_id
    })
    router.push(`/app/chat/${res.data.id}`)
  } catch { /* handled */ }
}

// 解析申请佐证信息 JSON
function parseAppDetail(detail) {
  if (!detail) return null
  try { return JSON.parse(detail) } catch { return null }
}

function actionLabel(action) {
  const map = {
    create: '创建家族', update: '编辑信息', disband: '解散', join: '加入',
    leave: '退出', kick: '踢出', promote: '任命长老', demote: '取消长老',
    transfer_owner: '转让族长', finance_income: '收入', finance_expense: '支出'
  }
  return map[action] || action
}

const avatarColors = ['#409eff', '#67c23a', '#e6a23c', '#f56c6c', '#909399', '#8e71c7']
function avatarColor(userId) {
  return avatarColors[(userId || 0) % avatarColors.length]
}

const canManage = computed(() => {
  if (!props.myMember) return false
  return ['owner', 'elder'].includes(props.myMember.position) || hasPerm('family:member:write')
})

async function fetchMembers() {
  try {
    const res = await familyApi.getMembers(familyId.value)
    members.value = res.data || []
  } catch { /* ignore */ }
}

async function fetchApplications() {
  if (!canManage.value) return
  try {
    const res = await familyApi.getJoinApplications(familyId.value, { page: 1, pageSize: 50 })
    applications.value = (res.data?.list || []).filter(a => a.status === 'pending')
  } catch { /* ignore */ }
}

async function fetchLogs() {
  try {
    const res = await familyApi.getLogs(familyId.value, { page: 1, pageSize: 20 })
    logs.value = res.data?.list || []
  } catch { /* ignore */ }
}

// 审批加入申请
async function handleApprove(app, action) {
  try {
    await familyApi.approveJoin(familyId.value, app.id, { action })
    ElMessage.success(action === 'approved' ? '已通过' : '已拒绝')
    fetchApplications()
    fetchMembers()
    props.refreshFamily()
  } catch { /* handled */ }
}

// 踢出成员
async function handleKick(member) {
  try {
    await familyApi.kickMember(familyId.value, member.user_id)
    ElMessage.success('已踢出成员')
    fetchMembers()
    props.refreshFamily()
  } catch { /* handled */ }
}

// 任命
async function handleSetPosition(member, position) {
  try {
    await familyApi.setPosition(familyId.value, member.user_id, { position })
    ElMessage.success('身份调整成功')
    fetchMembers()
  } catch { /* handled */ }
}

// 转让族长
async function handleTransferOwner(member) {
  try {
    const { ElMessageBox } = await import('element-plus')
    await ElMessageBox.confirm(`确定将族长转让给「${member.nickname || member.username}」吗？转让后您的身份将变为普通成员。`, '转让族长', {
      type: 'warning', confirmButtonText: '确认转让'
    })
    await familyApi.transferOwner(familyId.value, member.user_id)
    ElMessage.success('族长转让成功')
    fetchMembers()
    props.refreshFamily()
    props.refreshMyMember()
  } catch { /* cancelled */ }
}

function onMemberAdded() {
  showAddMember.value = false
  fetchMembers()
  fetchLogs()
  props.refreshFamily?.()
}

// Expose for template
defineExpose({ handleKick, handleSetPosition, handleTransferOwner, fetchMembers })

onMounted(() => {
  fetchMembers()
  fetchApplications()
  fetchLogs()
})
</script>

<style scoped>
.members-page { width: 100%; }
.mb-16 { margin-bottom: 16px; }
.mt-24 { margin-top: 24px; }
.text-secondary { color: #909399; }
.ml-8 { margin-left: 8px; }
.card-header { font-weight: 600; }
.toolbar { display: flex; justify-content: space-between; align-items: center; }

.member-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 16px;
}
.member-card {
  display: flex; align-items: center; gap: 12px;
  padding: 16px; background: #fafafa; border-radius: 8px;
  border: 1px solid #ebeef5; transition: box-shadow 0.2s;
}
.member-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
.member-avatar { position: relative; flex-shrink: 0; }
.gender-dot {
  position: absolute;
  bottom: -2px; right: -2px;
  width: 18px; height: 18px;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 700;
  background: #fff;
}
.gender-dot.male { color: #409eff; }
.gender-dot.female { color: #f56c6c; }
.member-info { flex: 1; min-width: 0; }
.member-name { font-weight: 500; display: flex; align-items: center; flex-wrap: wrap; gap: 4px; }
.real-name { color: #8b5e3c; font-family: 'STKaiti','KaiTi','楷体',serif; font-size: 15px; }
.nickname.has-realname { color: #909399; font-size: 12px; }
.member-meta { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.meta-tag {
  font-size: 11px; color: #909399;
  background: #f5f7fa; padding: 1px 6px; border-radius: 4px;
}
.member-joined { color: #c0c4cc; font-size: 12px; margin-top: 2px; }
.member-actions-right { flex-shrink: 0; }
.member-actions { flex-shrink: 0; }

.app-item { display: flex; justify-content: space-between; align-items: center; padding: 10px 0; border-bottom: 1px solid #ebeef5; }
.app-item:last-child { border-bottom: none; }
.app-info { display: flex; flex-direction: column; gap: 4px; }
.app-user { font-weight: 500; }
.app-msg { color: #909399; font-size: 13px; }
.app-time { color: #c0c4cc; font-size: 12px; }
.app-evidence { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0; }
.evidence-tag {
  display: inline-block; background: #ecf5ff; color: #409eff;
  padding: 1px 8px; border-radius: 4px; font-size: 12px;
}
</style>