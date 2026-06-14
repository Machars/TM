<template>
  <el-dialog
    v-model="visible"
    title="🔗 邀请成员"
    width="480px"
    :close-on-click-modal="false"
    append-to-body
  >
    <!-- 已生成邀请码时显示 -->
    <div v-if="inviteCode" class="invite-result">
      <div class="result-title">邀请链接已生成</div>
      <div class="invite-link-box">
        <code class="invite-link">{{ inviteUrl }}</code>
        <el-button type="primary" size="small" @click="copyLink" class="ml-8">
          📋 {{ copied ? '已复制' : '复制链接' }}
        </el-button>
      </div>
      <div class="invite-hint mt-16">
        <p>将此链接发送给目标用户，对方登录后打开链接即可加入家族。</p>
        <p v-if="inviteMeta.max_uses > 0" class="text-secondary">最大使用次数：{{ inviteMeta.max_uses }}</p>
        <p v-if="inviteMeta.expires_at" class="text-secondary">有效期至：{{ inviteMeta.expires_at }}</p>
      </div>
    </div>

    <!-- 生成前：可选设置 -->
    <template v-else>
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

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button v-if="!inviteCode" type="primary" :loading="generating" @click="handleGenerate">
        生成邀请链接
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, computed, inject } from 'vue'
import { ElMessage } from 'element-plus'
import { familyApi } from '../../api'

const visible = defineModel({ default: false })

const familyId = inject('familyId')

const maxUses = ref(10)
const expiresInDays = ref(7)
const generating = ref(false)
const inviteCode = ref('')
const inviteMeta = ref({})
const copied = ref(false)

const inviteUrl = computed(() => {
  if (!inviteCode.value) return ''
  return `${window.location.origin}/invite/${inviteCode.value}`
})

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
  } catch {
    // handled by interceptor
  } finally {
    generating.value = false
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(inviteUrl.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch {
    // fallback for older browsers
    const ta = document.createElement('textarea')
    ta.value = inviteUrl.value
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  }
}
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
.mt-16 { margin-top: 16px; }
.ml-8 { margin-left: 8px; }
</style>
