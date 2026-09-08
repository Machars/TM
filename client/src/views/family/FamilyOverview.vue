<template>
  <div class="overview-page">
    <el-row :gutter="20">
      <!-- 左侧：家族信息 -->
      <el-col :span="16">
        <el-card shadow="never" class="info-card">
          <template #header>
            <div class="card-header"><span>📋 家族简介</span></div>
          </template>
          <p class="description">{{ family.description || '暂无简介' }}</p>

          <el-descriptions :column="2" border size="small" class="mt-16">
            <el-descriptions-item label="家族名称">{{ family.name }}</el-descriptions-item>
            <el-descriptions-item label="唯一标识">@{{ family.code }}</el-descriptions-item>
            <el-descriptions-item label="家族姓氏" v-if="family.surname">{{ family.surname }}氏</el-descriptions-item>
            <el-descriptions-item label="所在地区" v-if="family.region">📍 {{ family.region }}</el-descriptions-item>
            <el-descriptions-item label="堂号" v-if="family.hall_name">🏛️ {{ family.hall_name }}</el-descriptions-item>
            <el-descriptions-item label="郡望" v-if="family.ancestral_home">📖 {{ family.ancestral_home }}</el-descriptions-item>
            <el-descriptions-item label="房系分支" v-if="family.branch_name">🏠 {{ family.branch_name }}</el-descriptions-item>
            <el-descriptions-item label="始迁祖" v-if="family.founding_ancestor">🧭 {{ family.founding_ancestor }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">{{ family.created_at }}</el-descriptions-item>
            <el-descriptions-item label="成员人数">{{ family.member_count || 0 }}人</el-descriptions-item>
            <el-descriptions-item label="加入方式">{{ family.join_mode === 'free' ? '自由加入' : '审批加入' }}</el-descriptions-item>
            <el-descriptions-item label="族长">{{ family.owner_nickname || '-' }}</el-descriptions-item>
          </el-descriptions>
        </el-card>

        <!-- 字辈谱卡片 -->
        <el-card shadow="never" class="mt-16 generation-card" v-if="family.generation_poem">
          <template #header>
            <div class="card-header"><span>📜 字辈谱</span><el-tag size="small" type="warning" class="ml-8">辈分排行诗</el-tag></div>
          </template>
          <div class="generation-poem">{{ family.generation_poem }}</div>
          <div class="generation-tip">家族辈分排行诗，每代族人取一字为名，以明长幼尊卑</div>
        </el-card>

        <!-- 最新公告 -->
        <el-card shadow="never" class="mt-16" v-if="announcements.length > 0">
          <template #header>
            <div class="card-header"><span>📢 最新公告</span></div>
          </template>
          <div v-for="ann in announcements.slice(0, 3)" :key="ann.id" class="ann-item">
            <div class="ann-title">
              <el-tag v-if="ann.is_pinned" size="small" type="danger">置顶</el-tag>
              <span>{{ ann.title }}</span>
              <span class="ann-time">{{ ann.created_at }}</span>
            </div>
            <p class="ann-content" v-html="safeHtml(ann.content)"></p>
          </div>
        </el-card>

      </el-col>

      <!-- 右侧：族内身份 + 快捷操作 -->
      <el-col :span="8">
        <el-card shadow="never" v-if="myMember">
          <template #header>
            <div class="card-header"><span>👤 我的身份</span></div>
          </template>
          <div class="my-role">
            <el-tag :type="myMember.position === 'owner' ? 'danger' : myMember.position === 'elder' ? 'warning' : 'info'" size="large">
              {{ myMember.position === 'owner' ? '👑 族长' : myMember.position === 'elder' ? '🌟 长老' : '👤 成员' }}
            </el-tag>
            <p class="text-secondary mt-8">加入时间：{{ myMember.joined_at }}</p>
          </div>
        </el-card>

        <el-card shadow="never" class="mt-16">
          <template #header>
            <div class="card-header"><span>⚡ 快捷操作</span></div>
          </template>
          <div class="quick-actions">
            <el-button v-if="!myMember && !isLoggedIn" type="primary" @click="router.push('/login')">📝 登录加入</el-button>
            <el-button v-if="!myMember && isLoggedIn" type="primary" @click="$emit('apply-join')">
              📝 {{ family.join_mode === 'free' ? '立即加入' : '申请加入' }}
            </el-button>
            <el-button v-if="myMember && myMember.position !== 'owner'" type="danger" plain @click="handleLeave">🚪 退出家族</el-button>
            <el-button v-if="canEdit" type="success" @click="router.push(`/families/${familyId}/settings`)">⚙️ 家族设置</el-button>
            <el-button v-if="isAnnounceManager" @click="router.push(`/families/${familyId}/announcements`)">📢 发布公告</el-button>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, inject, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { familyApi } from '../../api'
import { useUserStore } from '../../stores/user'
import { safeHtml } from '../../utils/sanitizeHtml'

defineEmits(['apply-join'])

const props = defineProps({
  family: Object,
  myMember: Object,
  refreshFamily: Function,
  refreshMyMember: Function
})

const router = useRouter()
const userStore = useUserStore()
const familyId = inject('familyId')
const canEdit = inject('canEdit')

// 公告发布入口：与后端一致，仅族长/长老可见
const isAnnounceManager = computed(() =>
  !!props.myMember && ['owner', 'elder'].includes(props.myMember.position)
)

const family = props.family
const myMember = props.myMember
const isLoggedIn = computed(() => userStore.isLoggedIn)
const announcements = ref(props.family?.announcements || [])

async function handleLeave() {
  try {
    await ElMessageBox.confirm('确定要退出该家族吗？', '提示', { type: 'warning' })
    await familyApi.leave(familyId.value)
    ElMessage.success('已退出家族')
    props.refreshFamily?.()
    props.refreshMyMember?.()
  } catch { /* 用户取消或后端拒绝（如名下有子女），错误已由拦截器提示 */ }
}

onMounted(async () => {
  // 如果 family 已有 announcements（来自 publicDetail），直接使用；否则登录后获取
  if (announcements.value.length > 0) return
  if (!isLoggedIn.value) return
  try {
    const res = await familyApi.getAnnouncements(familyId.value, { page: 1, pageSize: 5 })
    announcements.value = res.data.list || []
  } catch { /* ignore */ }
})
</script>

<style scoped>
.overview-page { width: 100%; }
.info-card .description { color: #606266; line-height: 1.8; white-space: pre-wrap; }
.mt-16 { margin-top: 16px; }
.text-secondary { color: #909399; }
.mt-8 { margin-top: 8px; }
.ml-8 { margin-left: 8px; }
.card-header { font-weight: 600; display: flex; align-items: center; }
.ann-item { padding: 10px 0; border-bottom: 1px solid #ebeef5; }
.ann-item:last-child { border-bottom: none; }
.ann-title { display: flex; align-items: center; gap: 8px; }
.ann-title span { font-weight: 500; }
.ann-time { color: #c0c4cc; font-size: 12px; margin-left: auto; }
.ann-content { color: #909399; font-size: 13px; margin: 6px 0 0 0; white-space: pre-wrap; }
.my-role { text-align: center; padding: 10px 0; }
.quick-actions { display: flex; flex-direction: column; gap: 10px; }
.quick-actions .el-button { width: 100%; }

/* 字辈谱卡片 */
.generation-card {
  border: 1px solid #e8d5b0;
  background: linear-gradient(135deg, #fef9f0 0%, #fdf3e0 100%);
}
.generation-poem {
  font-family: 'STKaiti', 'KaiTi', '楷体', serif;
  font-size: 20px;
  line-height: 2.2;
  color: #5c4033;
  text-align: center;
  letter-spacing: 8px;
  padding: 16px 24px;
  background: rgba(255,255,255,0.5);
  border-radius: 8px;
  border: 1px dashed #d4c5a9;
}
.generation-tip {
  text-align: center;
  color: #b8945c;
  font-size: 12px;
  margin-top: 12px;
}
</style>