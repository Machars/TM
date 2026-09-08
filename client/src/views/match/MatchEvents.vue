<template>
  <div class="match-events">
    <div class="ev-head">
      <div>
        <h2>🎪 跨族联谊活动</h2>
        <p class="sub">各家族发起的青年茶话会 / 祠堂开放日 / 相亲专场——跨族报名，线下相聚</p>
      </div>
      <div class="head-btns">
        <el-button type="primary" round @click="openCreate" v-if="isFamilyMember">🎉 发起活动</el-button>
        <el-button @click="router.push('/match/me')">我的缘分</el-button>
      </div>
    </div>

    <el-alert v-if="!isFamilyMember" type="info" :closable="false" title="加入家族成为族谱成员后即可发起联谊活动（报名不限）" />

    <div class="filter" v-if="list.length > 0">
      <el-radio-group v-model="showPast" size="small">
        <el-radio-button :value="false">近期活动</el-radio-button>
        <el-radio-button :value="true">全部（含过往）</el-radio-button>
      </el-radio-group>
    </div>

    <div v-loading="loading" class="ev-list">
      <el-empty v-if="!loading && visibleList.length === 0" description="暂无进行中的活动——成为发起人吧" :image-size="110" />
      <div v-for="e in visibleList" :key="e.id" class="ev-card">
        <div class="ev-left">
          <div class="ev-title">{{ e.title }}</div>
          <div class="ev-meta">
            <span>📅 {{ fmtTime(e.starts_at) }}</span>
            <span>📍 {{ e.city || '—' }}{{ e.address ? ' · ' + e.address : '' }}</span>
          </div>
          <div class="ev-meta">
            <el-tag size="small" effect="plain">{{ e.creator_family_name || '平台' }}</el-tag>
            <span>发起人 {{ e.creator_nickname }}</span>
          </div>
          <p class="ev-desc" v-if="e.description">{{ e.description }}</p>
        </div>
        <div class="ev-right">
          <div class="ev-count" :class="{ full: e.signed >= e.capacity }">
            {{ e.signed }} / {{ e.capacity }}
          </div>
          <div class="ev-cap">已报名</div>
          <el-button
            v-if="!e.mine && !isPast(e)"
            size="small" type="primary" round :disabled="e.signed >= e.capacity"
            @click="signup(e)"
          >报名</el-button>
          <el-button v-else-if="e.mine && !isPast(e)" size="small" type="info" plain round @click="cancel(e)">取消报名</el-button>
          <el-button v-if="canManage(e)" size="small" text type="danger" @click="remove(e)">删除</el-button>
        </div>
      </div>
    </div>

    <!-- 发起活动对话框 -->
    <el-dialog v-model="createVisible" title="发起联谊活动" width="520px" :close-on-click-modal="false">
      <el-form label-width="90px">
        <el-form-item label="活动名称" required>
          <el-input v-model="form.title" maxlength="60" placeholder="如：粤东青年茶话会（相亲专场）" />
        </el-form-item>
        <el-form-item label="举办城市" required>
          <el-input v-model="form.city" maxlength="30" placeholder="如：深圳" />
        </el-form-item>
        <el-form-item label="详细地点">
          <el-input v-model="form.address" maxlength="120" placeholder="如：陇西堂活动室（可稍后群里告知）" />
        </el-form-item>
        <el-form-item label="开始时间" required>
          <el-date-picker v-model="form.starts_at" type="datetime" value-format="YYYY-MM-DDTHH:mm:ss" placeholder="选择时间" style="width:100%" />
        </el-form-item>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="时长(分)">
              <el-input-number v-model="form.duration_min" :min="30" :max="600" :step="30" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="名额上限">
              <el-input-number v-model="form.capacity" :min="2" :max="500" style="width:100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="活动介绍">
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="800" show-word-limit placeholder="活动流程 / 面向人群 / 报名注意…" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">发布活动</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { matchApi, familyApi } from '../../api'
import { useUserStore } from '../../stores/user'

const router = useRouter()
const userStore = useUserStore()
const loading = ref(false)
const list = ref([])
const showPast = ref(false)
const myFamilyId = ref(null)
const isFamilyMember = computed(() => !!myFamilyId.value)

const visibleList = computed(() => (showPast.value ? list.value : list.value.filter(e => !isPast(e) && e.status === 'open')))

function fmtTime(s) {
  if (!s) return '—'
  return String(s).replace('T', ' ').slice(0, 16)
}
function isPast(e) {
  return !!e.starts_at && new Date(String(e.starts_at).replace(' ', 'T')) < new Date(Date.now() - 3600e3)
}
function canManage(e) {
  if (userStore.roleCode === 'admin') return true
  if (e.mine_created) return true
  return userStore.user?.id === e.creator_id
}

async function fetchMyFamily() {
  try {
    const res = await familyApi.myFamily()
    if (res.data) myFamilyId.value = res.data.family_id
  } catch { myFamilyId.value = null }
}
async function fetchList() {
  loading.value = true
  try {
    const res = await matchApi.events({ all: showPast.value ? 1 : 0 })
    list.value = (res.data.list || []).map(e => ({ ...e, mine_created: Number(e.creator_id) === Number(userStore.user?.id) }))
  } catch { /* handled */ }
  finally { loading.value = false }
}

async function signup(e) {
  try {
    await matchApi.signupEvent(e.id)
    ElMessage.success('报名成功，期待现场见！')
    fetchList()
  } catch { /* handled */ }
}
async function cancel(e) {
  try {
    await matchApi.cancelSignup(e.id)
    ElMessage.success('已取消报名')
    fetchList()
  } catch { /* handled */ }
}
async function remove(e) {
  try {
    await ElMessageBox.confirm(`确定删除活动「${e.title}」吗？`, '删除活动', { type: 'warning' })
    await matchApi.deleteEvent(e.id)
    ElMessage.success('活动已删除')
    fetchList()
  } catch { /* cancelled or failed */ }
}

const createVisible = ref(false)
const creating = ref(false)
const form = reactive({ title: '', city: '', address: '', starts_at: '', duration_min: 120, capacity: 40, description: '' })
function openCreate() {
  form.title = ''
  form.city = ''
  form.address = ''
  form.starts_at = ''
  form.duration_min = 120
  form.capacity = 40
  form.description = ''
  createVisible.value = true
}
async function submitCreate() {
  if (!form.title.trim() || !form.city.trim() || !form.starts_at) {
    ElMessage.warning('请填写活动名称、城市与开始时间')
    return
  }
  creating.value = true
  try {
    await matchApi.createEvent({ ...form })
    ElMessage.success('活动已发布')
    createVisible.value = false
    fetchList()
  } catch { /* handled */ }
  finally { creating.value = false }
}

onMounted(() => {
  fetchMyFamily()
  fetchList()
})
</script>

<style scoped>
.match-events { display: flex; flex-direction: column; gap: 14px; }
.ev-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.ev-head h2 { margin: 0 0 4px; }
.sub { color: #606266; font-size: 13px; margin: 0; }
.head-btns { display: flex; gap: 8px; flex-shrink: 0; }

.filter { display: flex; justify-content: flex-end; }
.ev-list { display: flex; flex-direction: column; gap: 12px; }
.ev-card {
  display: flex; justify-content: space-between; gap: 16px;
  background: #fff; border: 1px solid #f0e4e6; border-radius: 12px; padding: 14px 16px;
}
.ev-left { flex: 1; min-width: 0; }
.ev-title { font-size: 16px; font-weight: 600; }
.ev-meta { color: #909399; font-size: 12px; display: flex; gap: 14px; flex-wrap: wrap; margin-top: 6px; align-items: center; }
.ev-desc { color: #606266; font-size: 13px; line-height: 1.6; margin: 8px 0 0; }
.ev-right { display: flex; flex-direction: column; align-items: center; gap: 4px; flex-shrink: 0; width: 100px; }
.ev-count { font-size: 18px; font-weight: 700; }
.ev-count.full { color: #f56c6c; }
.ev-cap { color: #c0c4cc; font-size: 11px; }
</style>
