<template>
  <div class="family-home">
    <!-- 顶部家族信息栏 -->
    <div class="family-topbar" v-if="family">
      <div class="family-info">
        <h2>🏰 {{ family.name }}</h2>
        <span class="family-code">@{{ family.code }}</span>
        <el-tag size="small" type="success" v-if="myMember">{{ positionLabel }}</el-tag>
        <el-button v-if="!myMember && !userStore.isLoggedIn" type="primary" size="small" @click="router.push('/login')">登录加入</el-button>
        <el-button v-if="!myMember && userStore.isLoggedIn" type="primary" size="small" @click="handleApplyJoin">{{ isFreeJoin ? '立即加入' : '申请加入' }}</el-button>
        <el-button v-if="myMember && myMember.position !== 'owner'" type="danger" size="small" plain @click="handleLeave">退出家族</el-button>
      </div>
      <div class="family-stats">
        <span>👥 {{ family.member_count || 0 }}人</span>
        <span>💰 {{ family.balance || 0 }}金币</span>
      </div>
    </div>

    <!-- 子导航 -->
    <el-menu :default-active="currentRoute" mode="horizontal" router class="family-nav">
      <el-menu-item :index="`/families/${familyId}/overview`">📊 家族概览</el-menu-item>
      <el-menu-item :index="`/families/${familyId}/culture`">📜 家族文化</el-menu-item>
      <el-menu-item :index="`/families/${familyId}/tree`">🌳 族谱树</el-menu-item>
      <el-menu-item :index="`/families/${familyId}/members`" v-if="isMember">👥 族人管理</el-menu-item>
      <el-menu-item :index="`/families/${familyId}/finance`" v-if="isMember">💰 财务管理</el-menu-item>
      <el-menu-item :index="`/families/${familyId}/announcements`" v-if="isMember">📢 公告管理</el-menu-item>
      <el-menu-item :index="`/families/${familyId}/my-profile`" v-if="myMember">👤 我的档案</el-menu-item>
      <el-menu-item :index="`/families/${familyId}/settings`" v-if="canEdit">⚙️ 家族设置</el-menu-item>
    </el-menu>

    <!-- 子路由区域 -->
    <div class="family-content" v-loading="loading">
      <router-view v-if="family" :family="family" :my-member="myMember" :refresh-family="fetchFamily" :refresh-my-member="fetchMyMember" @apply-join="handleApplyJoin" @view-profile="handleViewProfile" />
    </div>

    <!-- 成员档案弹窗 -->
    <MemberProfile v-model="profileVisible" :member="profileMember" :family="family" :my-member="myMember" :refresh-members="refreshMembers" />

    <!-- 申请加入对话框 -->
    <el-dialog v-model="joinVisible" title="申请加入家族" width="560px" :close-on-click-modal="false">
      <el-form :model="joinForm" label-width="80px">
        <el-form-item label="本人姓名" required>
          <el-input v-model="joinForm.name" placeholder="请输入您的真实姓名" maxlength="20" />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="祖父姓名">
              <el-input v-model="joinForm.grandfather" placeholder="祖父姓名" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="父亲姓名">
              <el-input v-model="joinForm.father" placeholder="父亲姓名" maxlength="20" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="字辈">
          <el-input v-model="joinForm.generationName" placeholder="如：德、永、昌...（家族辈分字号）" maxlength="10" />
        </el-form-item>
        <el-divider content-position="left">
          <span style="font-size:12px;color:#909399">📋 个人档案（选填，便于族长审核）</span>
        </el-divider>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="出生年份">
              <el-date-picker v-model="joinForm.birthDate" type="year" value-format="YYYY" placeholder="选择年份" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="学历">
              <el-input v-model="joinForm.education" placeholder="如：本科" maxlength="20" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="职业">
              <el-input v-model="joinForm.occupation" placeholder="如：工程师" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="配偶姓名">
              <el-input v-model="joinForm.spouseName" placeholder="配偶姓名" maxlength="20" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="申请说明">
          <el-input v-model="joinForm.message" type="textarea" :rows="2" placeholder="补充说明，如与家族的渊源..." maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="joinVisible = false">取消</el-button>
        <el-button type="primary" :loading="joinLoading" @click="submitJoin">提交申请</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, provide, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { familyApi } from '../../api'
import { useUserStore } from '../../stores/user'
import MemberProfile from './MemberProfile.vue'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const family = ref(null)
const loading = ref(true)
const myMember = ref(null)

const familyId = computed(() => route.params.id)
const currentRoute = computed(() => route.path)

function hasPerm(perm) { return userStore.hasPermission(perm) }

// 是否为家族成员（含管理员穿透）
const isMember = computed(() => {
  return !!myMember.value || userStore.roleCode === 'admin'
})

const positionLabelMap = { owner: '族长', elder: '长老', member: '成员' }
const positionLabel = computed(() => {
  if (!myMember.value) return ''
  return positionLabelMap[myMember.value.position] || '成员'
})

const canEdit = computed(() => {
  if (!family.value || !myMember.value) return false
  return myMember.value.position === 'owner' || userStore.roleCode === 'admin'
})

// join_mode='free' 的家族可免审批直接加入，按钮/提示文案随之变化
const isFreeJoin = computed(() => family.value?.join_mode === 'free')

// Provide to children
provide('familyId', familyId)
provide('family', family)
provide('myMember', myMember)
provide('hasPerm', hasPerm)
provide('canEdit', canEdit)

// 请求序号：快速切换家族时丢弃过期响应，防止旧家族数据覆盖新数据
let loadSeq = 0

async function fetchFamily(seq) {
  loading.value = true
  try {
    // 仅本家族成员或管理员可读完整详情；
    // 游客 / 登录但非本家族成员一律走公开详情（公开内容仍可浏览）
    const isMemberHere = myMember.value && Number(myMember.value.family_id) === Number(familyId.value)
    const canViewDetail = isMemberHere || userStore.roleCode === 'admin'
    const res = canViewDetail
      ? await familyApi.getDetail(familyId.value)
      : await familyApi.getPublicDetail(familyId.value)
    if (seq && seq !== loadSeq) return // 过期响应丢弃
    family.value = res.data
  } catch (e) {
    if (seq && seq !== loadSeq) return
    // 家族不存在（404）时回到家族广场兜底
    if (e?.response?.status === 404) {
      router.push('/families')
      return
    }
    family.value = null
    ElMessage.error('家族信息加载失败，请稍后重试')
  } finally {
    if (!seq || seq === loadSeq) loading.value = false
  }
}

async function fetchMyMember(seq) {
  if (!userStore.isLoggedIn) { myMember.value = null; return }
  try {
    const res = await familyApi.myFamily()
    if (seq && seq !== loadSeq) return // 过期响应丢弃
    if (res.code === 0 && res.data && Number(res.data.family_id) === Number(familyId.value)) {
      myMember.value = res.data
    } else {
      myMember.value = null
    }
  } catch {
    if (seq && seq !== loadSeq) return
    myMember.value = null
  }
}

// 家族路由 id 变化（含首次进入）时的统一加载入口：
// 先清空旧数据防止残留，再按「先身份、后家族」顺序拉取
async function loadFamilyContext() {
  const seq = ++loadSeq
  family.value = null
  myMember.value = null
  loading.value = true
  await fetchMyMember(seq)
  await fetchFamily(seq)
}

// 加入申请
const joinVisible = ref(false)
const joinLoading = ref(false)
const joinForm = reactive({
  name: '', grandfather: '', father: '', generationName: '',
  birthDate: '', education: '', occupation: '', spouseName: '', spouseInfo: '',
  message: ''
})

function handleApplyJoin() {
  joinForm.name = ''
  joinForm.grandfather = ''
  joinForm.father = ''
  joinForm.generationName = ''
  joinForm.birthDate = ''
  joinForm.education = ''
  joinForm.occupation = ''
  joinForm.spouseName = ''
  joinForm.spouseInfo = ''
  joinForm.message = ''
  joinVisible.value = true
}

async function submitJoin() {
  if (!joinForm.name.trim()) {
    ElMessage.warning('请填写您的姓名')
    return
  }
  joinLoading.value = true
  try {
    await familyApi.applyJoin(familyId.value, {
      name: joinForm.name,
      grandfather: joinForm.grandfather,
      father: joinForm.father,
      generation_name: joinForm.generationName,
      birth_date: joinForm.birthDate,
      education: joinForm.education,
      occupation: joinForm.occupation,
      spouse_name: joinForm.spouseName,
      spouse_info: joinForm.spouseInfo,
      message: joinForm.message
    })
    // free 模式后端会直接加入，成功后刷新身份与家族数据，让顶栏身份立刻更新
    if (isFreeJoin.value) {
      ElMessage.success('已加入家族')
      joinVisible.value = false
      await fetchMyMember()
      await fetchFamily()
    } else {
      ElMessage.success('申请已提交，请等待族长审核')
      joinVisible.value = false
    }
  } catch { /* handled */ }
  finally { joinLoading.value = false }
}

// 退出家族
async function handleLeave() {
  try {
    await ElMessageBox.confirm('确定要退出该家族吗？', '提示', { type: 'warning' })
    await familyApi.leave(familyId.value)
    ElMessage.success('已退出家族')
    myMember.value = null
    fetchFamily()
  } catch { /* cancelled */ }
}

// 成员档案弹窗
const profileVisible = ref(false)
const profileMember = ref(null)

function handleViewProfile(member) {
  profileMember.value = member
  profileVisible.value = true
}

function refreshMembers() {
  // 触发子组件刷新（通过 key 或直接调用）
  // FamilyMembers 会在自己的 onMounted 中 fetchMembers
  // 这里无需额外操作，因为 MemberProfile 编辑保存后子组件会重新加载
}

// 监听家族 id：首次进入与切换到不同家族时统一重新加载（同一家族内切子路由不重复拉取）
watch(familyId, () => {
  loadFamilyContext()
}, { immediate: true })
</script>

<style scoped>
.family-home { display: flex; flex-direction: column; gap: 0; }
.family-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 16px 20px; background: #fff; border-radius: 8px; margin-bottom: 12px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.family-info { display: flex; align-items: center; gap: 12px; }
.family-info h2 { margin: 0; font-size: 20px; }
.family-code { color: #909399; font-size: 13px; background: #f5f7fa; padding: 2px 8px; border-radius: 4px; }
.family-stats { display: flex; gap: 20px; color: #606266; font-size: 14px; }
.family-nav { border-radius: 8px 8px 0 0; margin-bottom: 0; }
.family-content { background: #fff; border-radius: 0 0 8px 8px; padding: 20px; min-height: 400px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }

@media (max-width: 768px) {
  .family-topbar {
    flex-direction: column;
    gap: 10px;
    align-items: flex-start;
    padding: 10px 12px;
  }
  .family-info { flex-wrap: wrap; }
  .family-info h2 { font-size: 16px; }
  .family-stats { font-size: 12px; gap: 10px; flex-wrap: wrap; }
  .family-nav {
    display: flex;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
    scrollbar-width: none;
    white-space: nowrap;
  }
  .family-nav::-webkit-scrollbar { display: none; }
  .family-nav :deep(.el-menu-item) {
    padding: 0 12px;
    font-size: 13px;
  }
  .family-content { padding: 10px 8px; border-radius: 0 0 4px 4px; }
}
</style>