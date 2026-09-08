<template>
  <div class="match-reviews">
    <div class="rv-head">
      <div>
        <h2>👨‍👩‍👧 族内评价 · 家人背书</h2>
        <p class="sub">只有<b>同族族人</b>可以评价本族相亲档案（知根知底、防止陌生人刷评）；族长/长老可"核实背书"提升可信度；被评价人可申诉</p>
      </div>
      <div class="head-links">
        <el-button link @click="router.push('/match/plaza')">← 广场</el-button>
        <el-button link type="primary" @click="router.push('/match/me')">我的缘分</el-button>
      </div>
    </div>

    <el-alert type="info" :closable="false" class="tip">
      <template #title>
        评语立场提示：同族评价是"人情背书"，系统分则基于资料完整度/信用/活跃度客观计算——两者分开看，互不覆盖。
      </template>
    </el-alert>

    <div class="rv-body">
      <!-- 左：本族开通相亲档案的族人 -->
      <div class="rv-main">
        <el-empty v-if="!loading && list.length === 0" description="本族还没有族人开通相亲档案；档案开通后即可互相评价背书" :image-size="110" />
        <div v-else-if="list.length > 0" class="target-list">
          <div v-for="t in list" :key="t.profile_id" class="t-card">
            <div class="t-main">
              <el-avatar :size="52" :src="t.avatar">{{ (t.name || '?')[0] }}</el-avatar>
              <div class="t-info">
                <div class="t-name">
                  {{ t.name }}
                  <el-tag v-if="t.age != null" size="small" type="info">{{ t.age }}岁</el-tag>
                  <el-tag v-if="t.review_endorsed > 0" size="small" type="success">家人已核实 {{ t.review_endorsed }}</el-tag>
                </div>
                <div class="t-sub">{{ t.education || '—' }} · {{ t.occupation || '—' }} · {{ t.city || '—' }}</div>
                <div class="t-stat" v-if="t.review_count > 0">
                  ⭐ {{ t.review_avg }} 分 · {{ t.review_count }} 条同族评价
                  <el-tag v-if="t.review_endorsed > 0" size="small" type="success" effect="plain">✓ 已核实</el-tag>
                </div>
                <div v-else class="t-stat muted">还没有同族评价</div>
              </div>
              <div class="t-acts">
                <el-button size="small" type="primary" round @click="openEdit(t)">{{ myReviewOf(t) ? '修改我的评价' : '✍️ 写评价' }}</el-button>
                <el-button size="small" text type="info" @click="toggleExpand(t)">{{ expanded[t.profile_id] ? '收起评价 ▲' : '查看评价 ▼' }}</el-button>
              </div>
            </div>

            <!-- 展开：该族人的全部评价 + 核实操作 -->
            <div v-if="expanded[t.profile_id]" class="t-detail">
              <div v-loading="loadingReviews === t.profile_id">
                <el-empty v-if="!reviewsMap[t.profile_id]?.list?.length" description="还没有同族评价" :image-size="60" />
                <div v-for="r in reviewsMap[t.profile_id]?.list || []" :key="r.id" class="rev-row" :class="{ endorsed: r.endorsed }">
                  <div class="rev-top">
                    <span class="rev-name">{{ r.reviewer_name }}</span>
                    <el-tag v-if="r.reviewer_position === 'owner'" size="small" type="danger">族长</el-tag>
                    <el-tag v-else-if="r.reviewer_position === 'elder'" size="small" type="warning">长老</el-tag>
                    <el-tag v-if="r.endorsed" size="small" type="success">✓ 族长/长老已核实</el-tag>
                    <el-tag v-if="r.appealed" size="small" type="danger" effect="plain">被评价人已申诉</el-tag>
                    <span class="rev-stars">⭐ {{ r.rating }}</span>
                  </div>
                  <div class="rev-tags" v-if="r.tags.length"><el-tag v-for="tg in r.tags" :key="tg" size="small" effect="plain">{{ tg }}</el-tag></div>
                  <div class="rev-comment">{{ r.comment || '（无评语）' }}</div>
                  <div class="rev-acts">
                    <el-button
                      v-if="isManager && !r.endorsed && r.reviewer_name !== myNickname"
                      size="small" text type="success" @click="endorse(r, t)"
                    >👍 核实背书</el-button>
                    <el-button
                      v-if="r.reviewer_name === myNickname || isManager"
                      size="small" text type="danger" @click="removeReview(r, t)"
                    >删除</el-button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        <div v-else v-loading="loading" style="min-height: 120px"></div>
      </div>

      <!-- 右：红娘榜 -->
      <div class="rv-side">
        <el-card shadow="never">
          <template #header>🏆 热心红娘榜（家人核实最多的介绍人）</template>
          <el-empty v-if="redbrides.length === 0" description="暂无，等第一位被核实的介绍人出现吧" :image-size="70" />
          <div v-for="(r, idx) in redbrides" :key="r.user_id" class="rb-row">
            <span class="rb-rank" :class="{ top: idx < 3 }">{{ idx + 1 }}</span>
            <el-avatar :size="30" :src="r.avatar">{{ (r.nickname || '?')[0] }}</el-avatar>
            <div class="rb-info">
              <div class="rb-name">{{ r.nickname }}<el-tag v-if="r.family_name" size="small" effect="plain">{{ r.family_name }}</el-tag></div>
              <div class="rb-sub">核实 {{ r.endorsed_count }} 条 · 评 {{ r.review_count }} 条</div>
            </div>
          </div>
        </el-card>
      </div>
    </div>

    <!-- 写/改评价对话框 -->
    <el-dialog v-model="editVisible" :title="editing?.my_review_id ? '修改我的评价' : '写评价'" width="520px" :close-on-click-modal="false">
      <div class="edit-target">评价对象：<b>{{ editing?.name }}</b>（本族相亲档案）</div>
      <el-form label-width="80px" class="mt-16">
        <el-form-item label="品行评分">
          <el-rate v-model="form.rating" :max="5" show-score text-color="#ff9900" />
        </el-form-item>
        <el-form-item label="家风标签">
          <div class="tag-picker">
            <el-check-tag
              v-for="tg in tagsWhitelist" :key="tg" :checked="form.tags.includes(tg)"
              @change="toggleTag(tg)"
            >{{ tg }}</el-check-tag>
          </div>
          <div class="hint">最多选 3 个</div>
        </el-form-item>
        <el-form-item label="评语">
          <el-input v-model="form.comment" type="textarea" :rows="3" maxlength="300" show-word-limit placeholder="写几句公道话，作为家人为其人品背书…" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitEdit">提交评价</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { matchApi } from '../../api'
import { useUserStore } from '../../stores/user'

const router = useRouter()
const userStore = useUserStore()
const myNickname = computed(() => userStore.nickname)

const loading = ref(false)
const list = ref([])
const isManager = ref(false)
const tagsWhitelist = ref([])
const redbrides = ref([])

const expanded = ref({})
const reviewsMap = ref({})
const loadingReviews = ref(null)

async function fetchTargets() {
  loading.value = true
  try {
    const res = await matchApi.familyReviews()
    list.value = res.data.list || []
    isManager.value = res.data.is_manager || false
    tagsWhitelist.value = res.data.tags || []
  } catch { /* handled */ }
  finally { loading.value = false }
}
async function fetchRedbrides() {
  try {
    const res = await matchApi.redbrides()
    redbrides.value = res.data || []
  } catch { /* handled */ }
}

async function toggleExpand(t) {
  const pid = t.profile_id
  expanded.value[pid] = !expanded.value[pid]
  if (expanded.value[pid] && !reviewsMap.value[pid]) {
    loadingReviews.value = pid
    try {
      const res = await matchApi.getReviews(pid)
      reviewsMap.value[pid] = res.data
    } catch { /* handled */ }
    finally { loadingReviews.value = null }
  }
}
function myReviewOf(t) {
  const r = reviewsMap.value[t.profile_id]
  if (r && r.my_review) return r.my_review
  return null
}

// 编辑对话框
const editVisible = ref(false)
const submitting = ref(false)
const editing = ref(null)
const form = reactive({ rating: 5, tags: [], comment: '' })

function openEdit(t) {
  editing.value = t
  form.rating = 5
  form.tags = []
  form.comment = ''
  const mine = myReviewOf(t)
  if (mine) {
    form.rating = mine.rating
    form.tags = [...(mine.tags || [])]
    form.comment = mine.comment || ''
  }
  editVisible.value = true
}
function toggleTag(tg) {
  const i = form.tags.indexOf(tg)
  if (i >= 0) form.tags.splice(i, 1)
  else if (form.tags.length < 3) form.tags.push(tg)
}
async function submitEdit() {
  if (!form.tags.length && !form.comment.trim()) {
    ElMessage.warning('请至少选择标签或写一句评语')
    return
  }
  submitting.value = true
  try {
    await matchApi.addReview(editing.value.profile_id, { rating: form.rating, tags: form.tags, comment: form.comment })
    ElMessage.success('评价已提交，谢谢家人背书')
    editVisible.value = false
    // 刷新该目标评价
    const pid = editing.value.profile_id
    const res = await matchApi.getReviews(pid)
    reviewsMap.value[pid] = res.data
    await fetchTargets()
  } catch { /* handled */ }
  finally { submitting.value = false }
}

async function endorse(r, t) {
  try {
    await matchApi.endorseReview(r.id)
    ElMessage.success('已核实背书')
    const res = await matchApi.getReviews(t.profile_id)
    reviewsMap.value[t.profile_id] = res.data
    await fetchTargets()
  } catch { /* handled */ }
}
async function removeReview(r, t) {
  try {
    await matchApi.deleteReview(r.id)
    ElMessage.success('评价已删除')
    const res = await matchApi.getReviews(t.profile_id)
    reviewsMap.value[t.profile_id] = res.data
    await fetchTargets()
  } catch { /* handled */ }
}

onMounted(() => {
  fetchTargets()
  fetchRedbrides()
})
</script>

<style scoped>
.match-reviews { display: flex; flex-direction: column; gap: 14px; }
.rv-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.rv-head h2 { margin: 0 0 4px; }
.sub { color: #606266; font-size: 13px; margin: 0; line-height: 1.6; }
.head-links { flex-shrink: 0; }
.tip { margin-bottom: 2px; }

.rv-body { display: flex; gap: 16px; align-items: flex-start; }
.rv-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 12px; }
.rv-side { width: 280px; flex-shrink: 0; }

.t-card { background: #fff; border-radius: 12px; border: 1px solid #f0e4e6; padding: 14px; }
.t-main { display: flex; gap: 12px; align-items: center; }
.t-info { flex: 1; min-width: 0; }
.t-name { font-weight: 600; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.t-sub, .t-stat { color: #909399; font-size: 12px; margin-top: 3px; }
.t-stat.muted { color: #c0c4cc; }
.t-acts { display: flex; flex-direction: column; gap: 4px; align-items: flex-end; }

.t-detail { margin-top: 10px; padding-top: 10px; border-top: 1px dashed #ebeef5; }
.rev-row { background: #fafafa; border-radius: 8px; padding: 8px 10px; margin-bottom: 8px; }
.rev-row.endorsed { background: #f6ffed; }
.rev-top { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.rev-name { font-weight: 600; }
.rev-stars { color: #f90; margin-left: auto; font-size: 12px; }
.rev-tags { margin-top: 4px; display: flex; gap: 4px; flex-wrap: wrap; }
.rev-comment { color: #606266; font-size: 13px; margin-top: 4px; line-height: 1.6; }
.rev-acts { margin-top: 6px; }

.rb-row { display: flex; align-items: center; gap: 8px; padding: 6px 0; }
.rb-rank { width: 20px; height: 20px; border-radius: 50%; background: #f0f0f0; color: #909399; text-align: center; font-size: 12px; line-height: 20px; flex-shrink: 0; }
.rb-rank.top { background: #ffe9b3; color: #ad6800; font-weight: 700; }
.rb-info { flex: 1; min-width: 0; }
.rb-name { font-size: 13px; font-weight: 600; display: flex; gap: 4px; align-items: center; }
.rb-sub { color: #909399; font-size: 11px; }

.edit-target { margin-bottom: 8px; }
.mt-16 { margin-top: 16px; }
.tag-picker { display: flex; flex-wrap: wrap; gap: 6px; }
.hint { color: #c0c4cc; font-size: 12px; margin-top: 4px; }
@media (max-width: 860px) {
  .rv-body { flex-direction: column; }
  .rv-side { width: 100%; }
}
</style>
