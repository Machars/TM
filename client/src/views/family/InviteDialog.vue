<template>
  <el-dialog
    v-model="visible"
    title="🔗 邀请成员"
    width="560px"
    :close-on-click-modal="false"
    append-to-body
  >
    <el-scrollbar max-height="60vh">
      <!-- 生成前：可选设置 -->
      <template v-if="!inviteCode">
        <el-form label-width="100px">
          <el-form-item label="最大使用次数">
            <el-input-number v-model="maxUses" :min="0" :max="999" style="width: 100%" />
            <div class="form-hint">0 表示不限次数</div>
          </el-form-item>
          <el-form-item label="有效期(天)">
            <el-input-number v-model="expiresInDays" :min="0" :max="365" style="width: 100%" />
            <div class="form-hint">0 表示永不过期</div>
          </el-form-item>
        </el-form>
      </template>

      <!-- 已生成邀请码时显示 -->
      <div v-else class="invite-result">
        <div class="result-title">邀请链接已生成</div>
        <div class="invite-link-box">
          <code class="invite-link">{{ inviteUrl }}</code>
          <el-button type="primary" size="small" @click="copyLink(inviteUrl)" class="ml-8">
            📋 {{ copied === inviteUrl ? '已复制' : '复制链接' }}
          </el-button>
        </div>
        <div class="invite-hint mt-16">
          <p>将此链接发送给目标用户，对方登录后打开链接即可加入家族。</p>
          <p v-if="inviteMeta.max_uses > 0" class="text-secondary">最大使用次数：{{ inviteMeta.max_uses }}</p>
          <p v-if="inviteMeta.expires_at" class="text-secondary">有效期至：{{ formatTime(inviteMeta.expires_at) }}</p>
        </div>
        <div class="gen-another mt-16">
          <el-button text type="primary" @click="resetForm">🔁 再生成一个邀请链接</el-button>
        </div>
      </div>

      <!-- 历史邀请列表 -->
      <div class="invite-list" v-if="invites.length > 0">
        <div class="list-title">📋 已生成的邀请</div>
        <div v-for="inv in invites" :key="inv.id" class="invite-row">
          <div class="row-main">
            <code class="row-code">{{ inv.code }}</code>
            <el-tag :type="statusType(inv.status)" size="small">
              {{ statusLabel(inv.status) }}
            </el-tag>
          </div>
          <div class="row-meta">
            <span v-if="inv.max_uses > 0">剩余次数 {{ inv.remaining }} / {{ inv.max_uses }}</span>
            <span v-else>不限次数</span>
            <span v-if="inv.expires_at"> · {{ formatTime(inv.expires_at) }}</span>
            <span v-if="inv.creator_nickname"> · 由 {{ inv.creator_nickname }} 创建</span>
          </div>
          <div class="row-actions">
            <el-button size="small" text type="primary" @click="copyLink(inv.url)">📋 复制</el-button>
            <el-button
              size="small" text type="danger"
              :disabled="inv.status !== 'active'"
              @click="handleRevoke(inv)"
            >🗑 撤销</el-button>
          </div>
        </div>
      </div>
      <el-empty v-else-if="!inviteCode" description="暂无邀请记录" :image-size="70" />
    </el-scrollbar>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button v-if="!inviteCode" type="primary" :loading="generating" @click="handleGenerate">
        生成邀请链接
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, computed, watch, inject } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { familyApi } from '../../api'

const visible = defineModel({ default: false })

const familyId = inject('familyId')

const maxUses = ref(10)
const expiresInDays = ref(7)
const generating = ref(false)
const inviteCode = ref('')
const inviteMeta = ref({})
const copied = ref('')
const invites = ref([])
const revoking = ref(false)

const inviteUrl = computed(() => {
  if (!inviteCode.value) return ''
  return `${window.location.origin}/invite/${inviteCode.value}`
})

const statusMap = {
  active: { label: '有效', type: 'success' },
  used: { label: '已用尽', type: 'info' },
  expired: { label: '已过期', type: 'danger' }
}
function statusType(s) { return (statusMap[s] || statusMap.used).type }
function statusLabel(s) { return (statusMap[s] || statusMap.used).label }

function formatTime(t) {
  if (!t) return ''
  const d = new Date(t)
  if (Number.isNaN(d.getTime())) return String(t)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

async function loadInvites() {
  if (!familyId.value) return
  try {
    const res = await familyApi.getInvites(familyId.value)
    invites.value = res.data || []
  } catch { /* interceptor 提示 */ }
}

async function handleGenerate() {
  generating.value = true
  try {
    const res = await familyApi.createInvite(familyId.value, {
      maxUses: maxUses.value || 0,
      expiresInDays: expiresInDays.value || 0
    })
    inviteCode.value = res.data?.code || ''
    inviteMeta.value = res.data || {}
    ElMessage.success('邀请链接已生成')
    loadInvites()
  } catch {
    // handled by interceptor
  } finally {
    generating.value = false
  }
}

async function handleRevoke(inv) {
  try {
    await ElMessageBox.confirm(
      `撤销后「${inv.code}」将立即失效，确定撤销该邀请吗？`,
      '撤销邀请', { type: 'warning', confirmButtonText: '确认撤销' }
    )
  } catch { return }
  revoking.value = true
  try {
    await familyApi.revokeInvite(familyId.value, inv.id)
    ElMessage.success('邀请已撤销')
    // 若撤销的是当前展示的邀请，回到生成表单
    if (inviteCode.value === inv.code) resetForm()
    loadInvites()
  } catch { /* interceptor 提示 */ }
  finally { revoking.value = false }
}

function resetForm() {
  inviteCode.value = ''
  inviteMeta.value = {}
  copied.value = ''
}

async function copyLink(url) {
  const text = url || inviteUrl.value
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
  copied.value = text
  ElMessage.success('链接已复制')
  setTimeout(() => { if (copied.value === text) copied.value = '' }, 2000)
}

// 打开对话框时加载邀请列表
watch(visible, (v) => { if (v) loadInvites() })
</script>

<style scoped>
.invite-result { text-align: center; }
.result-title { font-size: 18px; font-weight: 600; margin-bottom: 16px; color: #67c23a; }
.invite-link-box {
  display: flex; align-items: center; justify-content: center;
  background: #f5f7fa; padding: 12px; border-radius: 8px;
}
.invite-link { font-size: 14px; word-break: break-all; flex: 1; }
.invite-hint { color: #909399; font-size: 13px; line-height: 1.8; }
.text-secondary { color: #909399; font-size: 12px; }
.form-hint { color: #909399; font-size: 12px; margin-top: 4px; }

.gen-another { border-top: 1px dashed #ebeef5; padding-top: 10px; }

.invite-list { margin-top: 18px; text-align: left; }
.list-title { font-weight: 600; margin-bottom: 8px; font-size: 14px; }
.invite-row {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  border: 1px solid #ebeef5; border-radius: 8px; padding: 8px 12px; margin-bottom: 8px;
  background: #fff;
}
.row-main { display: flex; align-items: center; gap: 8px; min-width: 0; }
.row-code { font-size: 13px; font-weight: 600; letter-spacing: 1px; }
.row-meta { color: #909399; font-size: 12px; flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row-actions { display: flex; flex-shrink: 0; }

.mt-16 { margin-top: 16px; }
.ml-8 { margin-left: 8px; }
</style>
