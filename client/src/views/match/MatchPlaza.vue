<template>
  <div class="match-page">
    <!-- 顶部横幅 -->
    <div class="match-banner">
      <div>
        <h2>💘 家族相亲广场</h2>
        <p>同根同源 · 附近家族 · 实名族谱成员相亲 —— 同族成员自动屏蔽，避免近亲</p>
      </div>
      <div class="banner-btns">
        <el-button size="large" round plain @click="router.push('/match/events')">🎪 联谊活动</el-button>
        <el-button type="primary" size="large" round @click="router.push('/match/me')">💌 我的缘分</el-button>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="filter-bar">
      <el-radio-group v-model="query.gender" size="small" @change="reload(1)">
        <el-radio-button value="">全部</el-radio-button>
        <el-radio-button value="female">👧 找女生</el-radio-button>
        <el-radio-button value="male">👦 找男生</el-radio-button>
      </el-radio-group>
      <el-input v-model="query.city" placeholder="城市 / 地区关键字" clearable size="small" class="city-input" @change="reload(1)" />
      <span class="age-wrap">
        <el-input-number v-model="query.minAge" :min="18" :max="80" controls-position="right" size="small" placeholder="最小" />
        ~
        <el-input-number v-model="query.maxAge" :min="18" :max="80" controls-position="right" size="small" placeholder="最大" />
        <el-button size="small" @click="applyAge">年龄</el-button>
      </span>
      <el-select v-model="query.sort" size="small" style="width: 110px" @change="reload(1)">
        <el-option label="最新开通" value="new" />
        <el-option label="按年龄" value="age" />
        <el-option label="按地区" value="city" />
      </el-select>
    </div>

    <!-- 无档案提示 -->
    <el-alert v-if="listMeta && !listMeta.has_profile" type="info" :closable="false" class="no-profile-tip">
      <template #title>
        你还未开通相亲档案——族谱成员才能出现在广场上哦。
        <el-button size="small" type="primary" link @click="router.push('/match/me')">去开通我的档案 →</el-button>
      </template>
    </el-alert>

    <!-- 卡片流 -->
    <div v-loading="loading" class="card-section">
      <div v-if="profiles.length > 0" class="match-grid">
        <div v-for="p in profiles" :key="p.profile_id" class="m-card" @click="openDetail(p)">
          <div class="mc-head">
            <el-avatar :size="52" :src="p.avatar" class="mc-avatar">
              {{ (p.name || '?')[0] }}
            </el-avatar>
            <div class="mc-id">
              <div class="mc-name">
                {{ p.name }}
                <span class="gender-icon" :class="p.gender">{{ p.gender === 'female' ? '♀' : '♂' }}</span>
                <el-tag v-if="p.age != null" size="small" type="info">{{ p.age }}岁</el-tag>
                <el-tag v-if="p.photo_count" size="small" type="primary" effect="plain">📷 {{ p.photo_count }}</el-tag>
                <el-tag v-if="p.audio_url || p.video_url" size="small" type="warning" effect="plain">🎬</el-tag>
              </div>
              <div class="mc-meta">{{ p.education || '—' }} · {{ p.occupation || '—' }}</div>
            </div>
            <div class="mc-status" @click.stop>
              <el-tag v-if="p.like === 'matched'" type="success" size="small">互有好感</el-tag>
              <el-tag v-else-if="p.like === 'liked'" type="warning" size="small">已关注</el-tag>
              <el-tag v-else-if="p.like === 'liked_me'" type="primary" effect="plain" size="small">关注了你</el-tag>
            </div>
          </div>

          <div class="mc-family">
            <el-tag v-if="p.family_name" size="small" effect="plain">{{ p.family_name }}</el-tag>
            <el-tag v-if="p.hall_name" size="small" effect="plain" type="warning">{{ p.hall_name }}</el-tag>
            <el-tag v-if="p.is_parent" size="small" type="danger" effect="dark">👨‍👩‍👧 家长严选</el-tag>
            <span v-if="p.family_region" class="mc-region">📍 {{ p.family_region }}</span>
            <span v-if="p.city" class="mc-city">现居 {{ p.city }}</span>
          </div>

          <div class="mc-intro">{{ p.introduce || '这位族人比较低调，还没有写自我介绍～' }}</div>

          <div class="mc-foot">
            <span class="mc-like-hint" v-if="p.target_gender !== 'any'">
              寻找{{ p.target_gender === 'male' ? '男士' : '女士' }}
              <template v-if="p.target_min_age > 0 || p.target_max_age < 100">（{{ p.target_min_age || 18 }}-{{ p.target_max_age >= 100 ? '' : p.target_max_age }}岁）</template>
            </span>
            <el-button
              v-if="p.like === 'matched'"
              size="small" type="success" round :loading="chatting"
              @click.stop="startChatting(p)"
            >💬 去聊天</el-button>
            <el-button
              v-else
              size="small"
              :type="p.like === 'liked' ? 'info' : 'primary'"
              round
              @click.stop="toggleLike(p)"
            >
              {{ p.like === 'liked' ? '取消关注' : p.like === 'liked_me' ? '回赞 💘' : '感兴趣 💘' }}
            </el-button>
          </div>
        </div>
      </div>
      <el-empty v-else-if="!loading" description="这里还没有符合条件的族人，换个条件或稍后再来看看吧" :image-size="120" />
    </div>

    <div class="pagination" v-if="listMeta && listMeta.total > pageSize">
      <el-pagination
        v-model:current-page="page" v-model:page-size="pageSize"
        :total="listMeta.total" layout="prev, pager, next" background
        @change="fetchList"
      />
    </div>

    <!-- 档案详情抽屉 -->
    <el-drawer v-model="drawerVisible" size="420px" :title="detail?.name || '档案详情'">
      <template v-if="detail">
        <div class="dt-head">
          <el-avatar :size="64" :src="detail.avatar">{{ (detail.name || '?')[0] }}</el-avatar>
          <div>
            <h3>
              {{ detail.name }}
              <span class="gender-icon" :class="detail.gender">{{ detail.gender === 'female' ? '♀' : '♂' }}</span>
              <el-tag v-if="detail.age != null" size="small">{{ detail.age }}岁</el-tag>
            </h3>
            <div class="dt-meta">
              {{ detail.family_name }}（{{ detail.hall_name || '—' }} · {{ detail.family_region || '—' }}）
            </div>
            <div class="dt-meta" v-if="detail.is_parent">👨‍👩‍👧 {{ detail.child_relation || '家长' }}代发 · 由家长账号「{{ detail.account_name }}」操作</div>
            <div class="dt-meta">现居 {{ detail.city || '—' }} · 家乡 {{ detail.hometown || '—' }}</div>
          </div>
        </div>

        <!-- 生活照 -->
        <div v-if="detail.photos?.length" class="dt-gallery">
          <el-image
            v-for="(u, i) in detail.photos" :key="u + i" :src="u" fit="cover"
            :preview-src-list="detail.photos" preview-teleported class="dt-photo"
          />
        </div>

        <!-- 语音 / 视频 -->
        <div v-if="detail.audio_url" class="dt-media">
          <div class="dt-label">🎤 语音介绍</div>
          <audio :src="detail.audio_url" controls preload="none" style="width: 100%; height: 36px" />
        </div>
        <div v-if="detail.video_url" class="dt-media">
          <div class="dt-label">🎬 视频展示</div>
          <video :src="detail.video_url" controls preload="metadata" style="width: 100%; max-height: 260px; border-radius: 8px" />
        </div>

        <el-descriptions :column="1" border size="small" class="mt-16">
          <el-descriptions-item label="身高">{{ detail.height_cm ? detail.height_cm + ' cm' : '—' }}</el-descriptions-item>
          <el-descriptions-item label="学历">{{ detail.education || '—' }}</el-descriptions-item>
          <el-descriptions-item label="职业">{{ detail.occupation || '—' }}</el-descriptions-item>
          <el-descriptions-item label="期望">
            <template v-if="detail.target_gender === 'any'">不限</template>
            <template v-else>{{ detail.target_gender === 'male' ? '男士' : '女士' }}</template>
            （{{ detail.target_min_age || 18 }}-{{ detail.target_max_age >= 100 ? '不限' : detail.target_max_age }}岁）
          </el-descriptions-item>
        </el-descriptions>

        <div class="dt-intro">
          <div class="dt-label">自我介绍</div>
          <p class="dt-intro-text">{{ detail.introduce || '暂无自我介绍' }}</p>
        </div>

        <!-- 系统分（客观分） + 同族评价（家人背书） -->
        <div v-if="detail.system_score" class="dt-score">
          <div class="dt-label">
            系统分（客观）{{ detail.system_score.total }}
            <el-tooltip content="基于资料完整度 / 信用（举报扣分）/ 活跃度客观计算，与家人评价分开看" placement="top">
              <span class="q">?</span>
            </el-tooltip>
          </div>
          <div class="score-row"><span>资料完整度</span><el-progress :percentage="detail.system_score.completeness" :stroke-width="8" /></div>
          <div class="score-row"><span>信用</span><el-progress :percentage="detail.system_score.credit" :stroke-width="8" :color="detail.system_score.credit >= 80 ? '#67c23a' : '#e6a23c'" /></div>
          <div class="score-row"><span>活跃度</span><el-progress :percentage="detail.system_score.activity" :stroke-width="8" /></div>
        </div>

        <div class="dt-reviews">
          <div class="dt-label">
            族人怎么说
            <template v-if="detail.reviews?.count">（{{ detail.reviews.count }} 条 · ⭐{{ detail.reviews.avg }}）</template>
          </div>
          <div class="rev-cloud" v-if="detail.reviews?.count">
            <el-tag v-for="(c, tg) in detail.reviews.tag_cloud" :key="tg" size="small" effect="plain">{{ tg }} ×{{ c }}</el-tag>
          </div>
          <template v-if="detail.reviews?.count">
            <div v-for="r in detail.reviews.list" :key="r.id" class="rev-line">
              <span class="rev-who">{{ r.reviewer_name }}</span>
              <span class="rev-stars">⭐{{ r.rating }}</span>
              <span class="rev-tag" v-if="r.endorsed">✓ 族长已核实</span>
              <span class="rev-tag" v-if="r.appealed">已申诉</span>
              <span class="rev-cmt">{{ r.comment }}</span>
            </div>
          </template>
          <div v-else class="no-rev">暂无同族评价 —— 同族家人可在「族内评价」为其背书</div>
        </div>

        <!-- 深度资料 -->
        <div v-if="detail.hobbies || detail.showcase || detail.worldview || detail.partner_reqs" class="dt-deep">
          <div v-if="detail.hobbies" class="deep-row"><span class="d-l">🎯 兴趣爱好</span><span>{{ detail.hobbies }}</span></div>
          <div v-if="detail.showcase" class="deep-row"><span class="d-l">✨ 个人展示</span><span class="pre">{{ detail.showcase }}</span></div>
          <div v-if="detail.worldview" class="deep-row"><span class="d-l">🧭 我的三观</span><span class="pre">{{ detail.worldview }}</span></div>
          <div v-if="detail.partner_reqs" class="deep-row"><span class="d-l">💞 对TA的要求</span><span class="pre">{{ detail.partner_reqs }}</span></div>
        </div>

        <el-alert
          v-if="detail.is_parent"
          type="danger" :closable="false"
          :title="`👨‍👩‍👧 此档案由${detail.child_relation || '家长'}代发（已获本人同意），互动对象为家长`"
        />
        <el-alert
          v-if="detail.is_same_family"
          type="warning" :closable="false"
          title="你们同属一个家族，为避近亲不会开放互相关注"
        />
        <el-alert
          v-else-if="detail.like === 'matched'"
          type="success" :closable="false"
          title="你们互有好感！去「我的缘分」查看匹配"
        />

        <div class="dt-actions" v-if="!detail.is_same_family">
          <el-button
            v-if="detail.like !== 'liked' && detail.like !== 'matched'"
            type="primary" round @click="toggleLike(detail)"
          >{{ detail.like === 'liked_me' ? '回赞 💘' : '感兴趣 💘' }}</el-button>
          <el-button
            v-else-if="detail.like === 'matched'"
            type="success" round :loading="chatting"
            @click="startChatting(detail)"
          >💬 去聊天</el-button>
          <el-button v-else type="info" plain round @click="toggleLike(detail)">取消关注</el-button>

          <el-dropdown style="margin-left: 8px">
            <el-button round plain size="default">⋯ 更多</el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-if="detail.like === 'matched'" @click="handleUnlikeMatched">💔 解除匹配（取消关注）</el-dropdown-item>
                <el-dropdown-item divided @click="handleBlock">🚫 拉黑</el-dropdown-item>
                <el-dropdown-item @click="reportVisible = true">⚠️ 举报</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </template>
    </el-drawer>

    <!-- 举报对话框 -->
    <el-dialog v-model="reportVisible" title="举报该档案" width="420px">
      <el-form label-width="80px">
        <el-form-item label="原因">
          <el-select v-model="reportForm.reason" placeholder="请选择" style="width: 100%">
            <el-option label="虚假资料" value="虚假资料" />
            <el-option label="骚扰行为" value="骚扰行为" />
            <el-option label="疑似诈骗" value="疑似诈骗" />
            <el-option label="其他" value="其他" />
          </el-select>
        </el-form-item>
        <el-form-item label="补充说明">
          <el-input v-model="reportForm.detail" type="textarea" :rows="3" placeholder="尽量说明情况，便于我们核实" maxlength="300" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="reportVisible = false">取消</el-button>
        <el-button type="danger" :loading="reporting" @click="submitReport">提交举报</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { matchApi } from '../../api'

const router = useRouter()
const loading = ref(false)
const profiles = ref([])
const listMeta = ref(null)
const page = ref(1)
const pageSize = ref(20)

const query = reactive({ gender: '', city: '', minAge: null, maxAge: null, sort: 'new' })

async function fetchList() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value, sort: query.sort }
    if (query.gender) params.gender = query.gender
    if (query.city) params.city = query.city
    if (query.minAge != null) params.minAge = query.minAge
    if (query.maxAge != null) params.maxAge = query.maxAge
    const res = await matchApi.list(params)
    profiles.value = res.data.list || []
    listMeta.value = res.data
  } catch { /* handled */ }
  finally { loading.value = false }
}
function reload(p = page.value) {
  page.value = p
  fetchList()
}
function applyAge() {
  page.value = 1
  fetchList()
}

// 详情抽屉
const drawerVisible = ref(false)
const detail = ref(null)

async function openDetail(p) {
  try {
    const res = await matchApi.detail(p.profile_id)
    detail.value = res.data
    drawerVisible.value = true
  } catch { /* handled */ }
}

// 互赞后开启相亲私聊并跳转聊天室
const chatting = ref(false)
async function startChatting(p) {
  chatting.value = true
  try {
    const res = await matchApi.startChat(p.profile_id)
    drawerVisible.value = false
    router.push(`/app/chat/${res.data.id}`)
  } catch { /* handled */ }
  finally { chatting.value = false }
}

async function toggleLike(p) {
  const id = p.profile_id
  try {
    if (p.like === 'liked' || p.like === 'matched') {
      await matchApi.unlike(id)
      ElMessage.success('已取消关注')
    } else {
      const res = await matchApi.like(id)
      if (res.data?.matched) ElMessage.success('你们互有好感，匹配成功！去「我的缘分」看看吧')
      else ElMessage.success('已表达感兴趣')
    }
    if (detail.value?.profile_id === id) openDetail(id)
    fetchList()
  } catch { /* handled */ }
}

// 拉黑 / 举报
const reportVisible = ref(false)
const reporting = ref(false)
const reportForm = reactive({ reason: '', detail: '' })

async function handleUnlikeMatched() {
  try {
    await ElMessageBox.confirm('解除匹配后将不再出现在彼此的匹配列表，确定吗？', '解除匹配', { type: 'warning', confirmButtonText: '解除' })
  } catch { return }
  await toggleLike(detail.value)
}

async function handleBlock() {
  try {
    await ElMessageBox.confirm('拉黑后对方将不再出现在你的广场中，且会清除你们之间的互赞。确定拉黑吗？', '拉黑用户', {
      type: 'warning', confirmButtonText: '确认拉黑'
    })
  } catch { return }
  try {
    await matchApi.block(detail.value.profile_id)
    ElMessage.success('已拉黑')
    drawerVisible.value = false
    fetchList()
  } catch { /* handled */ }
}

async function submitReport() {
  if (!reportForm.reason) { ElMessage.warning('请选择举报原因'); return }
  reporting.value = true
  try {
    await matchApi.report(detail.value.profile_id, { ...reportForm })
    ElMessage.success('举报已提交')
    reportVisible.value = false
    reportForm.reason = ''
    reportForm.detail = ''
  } catch { /* handled */ }
  finally { reporting.value = false }
}

onMounted(fetchList)
</script>

<style scoped>
.match-page { display: flex; flex-direction: column; gap: 16px; }
.match-banner {
  display: flex; align-items: center; justify-content: space-between;
  gap: 12px; padding: 18px 22px; border-radius: 14px; color: #fff;
  background: linear-gradient(120deg, #e9546b, #f2798a 55%, #f5a1a3);
}
.match-banner h2 { margin: 0 0 6px; font-size: 22px; }
.match-banner p { margin: 0; font-size: 13px; opacity: .92; }

.filter-bar { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; background: #fff; padding: 12px 16px; border-radius: 10px; }
.city-input { width: 170px; }
.age-wrap { display: flex; align-items: center; gap: 4px; }
.no-profile-tip { margin-bottom: 4px; }

.card-section { min-height: 200px; }
.match-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
.m-card {
  background: #fff; border-radius: 14px; padding: 16px; cursor: pointer;
  border: 1px solid #f0e0e0; transition: all .22s; display: flex; flex-direction: column; gap: 10px;
}
.m-card:hover { box-shadow: 0 8px 24px rgba(233, 84, 107, .14); transform: translateY(-2px); border-color: #f0b9c1; }
.mc-head { display: flex; gap: 10px; align-items: flex-start; }
.mc-avatar { flex-shrink: 0; }
.mc-id { flex: 1; min-width: 0; }
.mc-name { display: flex; align-items: center; gap: 6px; font-size: 17px; font-weight: 600; }
.gender-icon.female { color: #e9546b; }
.gender-icon.male { color: #409eff; }
.mc-meta { color: #909399; font-size: 12px; margin-top: 2px; }
.mc-status { flex-shrink: 0; }
.mc-family { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.mc-region, .mc-city { color: #909399; font-size: 12px; }
.mc-intro {
  color: #606266; font-size: 13px; line-height: 1.6;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  background: #fdf6f6; border-radius: 8px; padding: 8px 10px;
}
.mc-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.mc-like-hint { color: #b08488; font-size: 12px; }

.pagination { display: flex; justify-content: center; padding-top: 6px; }
.mt-16 { margin-top: 16px; }

.dt-head { display: flex; gap: 14px; align-items: center; }
.dt-head h3 { margin: 0 0 4px; display: flex; align-items: center; gap: 6px; }
.dt-meta { color: #909399; font-size: 12px; margin-top: 2px; }
.dt-intro { margin-top: 16px; }
.dt-label { font-weight: 600; margin-bottom: 6px; }
.dt-intro-text { color: #606266; line-height: 1.8; background: #fafafa; border-radius: 8px; padding: 10px 12px; white-space: pre-wrap; }
.dt-actions { margin-top: 18px; }
.q { display: inline-block; width: 14px; height: 14px; border-radius: 50%; background: #c0c4cc; color: #fff; text-align: center; line-height: 14px; font-size: 11px; cursor: help; margin-left: 4px; }
.score-row { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #909399; margin-top: 6px; }
.score-row span { width: 68px; flex-shrink: 0; }
.score-row .el-progress { flex: 1; }
.dt-score, .dt-reviews { margin-top: 16px; }
.rev-cloud { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
.rev-line { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; background: #fafafa; border-radius: 8px; padding: 6px 8px; margin-bottom: 6px; font-size: 13px; }
.rev-who { font-weight: 600; }
.rev-stars { color: #f90; font-size: 12px; }
.rev-tag { font-size: 11px; color: #67c23a; background: #f0f9eb; padding: 1px 6px; border-radius: 8px; }
.rev-cmt { color: #606266; }
.no-rev { color: #c0c4cc; font-size: 13px; background: #fafafa; border-radius: 8px; padding: 10px 12px; }
.dt-gallery { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.dt-photo { width: 96px; height: 96px; border-radius: 8px; }
.dt-media { margin-top: 12px; }
.dt-deep { margin-top: 14px; background: #fdf6f6; border: 1px solid #f3e2e2; border-radius: 10px; padding: 10px 12px; }
.deep-row { display: flex; gap: 10px; padding: 4px 0; font-size: 13px; line-height: 1.7; }
.d-l { flex-shrink: 0; font-weight: 600; color: #a04a4a; min-width: 84px; }
.deep-row .pre { white-space: pre-wrap; color: #606266; }
</style>
