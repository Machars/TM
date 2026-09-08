<template>
  <div class="settings-page" v-loading="!accessReady">
    <template v-if="accessReady">
    <el-card shadow="never" class="mb-16">
      <template #header>
        <div class="card-header">⚙️ 基本信息</div>
      </template>
      <el-form ref="basicFormRef" :model="basicForm" :rules="basicRules" label-width="100px" style="max-width: 700px">
        <el-form-item label="家族名称" prop="name">
          <el-input v-model="basicForm.name" maxlength="30" show-word-limit />
        </el-form-item>
        <el-form-item label="唯一标识">
          <el-input :value="family?.code" disabled>
            <template #prepend>@</template>
          </el-input>
          <div class="form-tip">标识创建后不可修改</div>
        </el-form-item>

        <!-- 宗族文化字段 -->
        <el-divider content-position="left">
          <span style="font-size:13px;color:#909399">🏛️ 宗族渊源</span>
        </el-divider>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="姓氏">
              <el-input v-model="basicForm.surname" placeholder="如：李" maxlength="10" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="所在地区">
              <el-input v-model="basicForm.region" placeholder="如：广东梅州" maxlength="30" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="堂号">
              <el-input v-model="basicForm.hall_name" placeholder="如：陇西堂" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="郡望">
              <el-input v-model="basicForm.ancestral_home" placeholder="如：陇西郡" maxlength="20" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="房系分支">
              <el-input v-model="basicForm.branch_name" placeholder="如：长房" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="始迁祖">
              <el-input v-model="basicForm.founding_ancestor" placeholder="始迁祖姓名" maxlength="30" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="迁出地">
              <el-input v-model="basicForm.migrated_from" placeholder="如：福建莆田" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="迁入时间">
              <el-input v-model="basicForm.migration_time" placeholder="如：南宋绍兴年间" maxlength="30" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="字辈谱">
          <el-input v-model="basicForm.generation_poem" type="textarea" :rows="3" maxlength="500" show-word-limit />
          <div class="form-tip">家族辈分排行诗，每代取一字为名</div>
          <div class="poem-preview" v-if="poemChars.length > 0">
            <div class="poem-label">字辈预览：</div>
            <div class="poem-char-list">
              <span class="poem-char-item" v-for="(ch, idx) in poemChars" :key="idx">
                <span class="poem-char">{{ ch }}</span>
                <span class="poem-order">{{ generationOrderToLabel(idx + 1) }}</span>
              </span>
            </div>
          </div>
        </el-form-item>

        <el-divider />
        <el-form-item label="简介">
          <el-input v-model="basicForm.description" type="textarea" :rows="3" maxlength="200" show-word-limit />
        </el-form-item>
        <el-form-item label="加入方式">
          <el-radio-group v-model="basicForm.join_mode">
            <el-radio value="approval">审批加入（推荐）</el-radio>
            <el-radio value="free">自由加入</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-divider content-position="left">
          <span style="font-size:13px;color:#909399">🌳 族谱树设置</span>
        </el-divider>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="女儿支系">
              <el-switch
                v-model="basicForm.include_daughters"
                :active-value="1"
                :inactive-value="0"
                active-text="展开"
                inactive-text="传统"
              />
              <div class="form-tip">开启后外嫁女儿的子嗣也会在族谱树中展开</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="配偶节点">
              <el-switch
                v-model="basicForm.include_spouses"
                :active-value="1"
                :inactive-value="0"
                active-text="显示"
                inactive-text="隐藏"
              />
              <div class="form-tip">开启后在成员节点旁显示配偶信息</div>
            </el-form-item>
          </el-col>
        </el-row>

        <el-divider />
        <el-form-item label="人数上限">
          <el-input-number v-model="basicForm.max_members" :min="1" :max="9999" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="basicLoading" @click="saveBasic">保存</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 家族文化 -->
    <el-card shadow="never" class="mb-16">
      <template #header>
        <div class="card-header">📜 家族文化</div>
      </template>
      <el-form label-width="100px" style="max-width: 800px">
        <el-form-item label="家族介绍">
          <el-input v-model="cultureForm.introduction" type="textarea" :rows="5" maxlength="2000" show-word-limit />
        </el-form-item>
        <el-form-item label="历史渊源">
          <el-input v-model="cultureForm.history" type="textarea" :rows="5" maxlength="2000" show-word-limit />
        </el-form-item>
        <el-form-item label="发展过程">
          <el-input v-model="cultureForm.development" type="textarea" :rows="5" maxlength="2000" show-word-limit />
        </el-form-item>
        <el-form-item label="族规族训">
          <el-input v-model="cultureForm.family_rules" type="textarea" :rows="6" maxlength="2000" show-word-limit />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="cultureLoading" @click="saveCulture">保存文化信息</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 危险操作（仅族长/管理员可见） -->
    <el-card v-if="canManage" shadow="never">
      <template #header>
        <div class="card-header" style="color: #f56c6c;">⚠️ 危险操作</div>
      </template>
      <p class="text-secondary mb-16">解散家族将删除所有成员关系和相关数据，此操作<span style="color: #f56c6c;">不可恢复</span>。</p>
      <el-button type="danger" :loading="disbandLoading" @click="handleDisband">💥 解散家族</el-button>
    </el-card>
    </template>
  </div>
</template>

<script setup>
import { ref, reactive, inject, watch, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { familyApi } from '../../api'
import { useUserStore } from '../../stores/user'

const props = defineProps({
  family: Object,
  myMember: Object,
  refreshFamily: Function,
  refreshMyMember: Function
})

const router = useRouter()
const userStore = useUserStore()
const familyId = inject('familyId')

const basicFormRef = ref(null)
const basicLoading = ref(false)
const basicForm = reactive({
  name: '',
  surname: '',
  region: '',
  hall_name: '',
  ancestral_home: '',
  generation_poem: '',
  founding_ancestor: '',
  migrated_from: '',
  migration_time: '',
  branch_name: '',
  include_daughters: 0,
  include_spouses: 0,
  description: '',
  join_mode: 'approval',
  max_members: 100
})
const basicRules = {
  name: [
    { required: true, message: '请输入家族名称', trigger: 'blur' },
    { min: 2, max: 30, message: '2-30个字符', trigger: 'blur' }
  ]
}

const cultureForm = reactive({
  introduction: '',
  history: '',
  development: '',
  family_rules: ''
})
const cultureLoading = ref(false)

const disbandLoading = ref(false)

// 页面级权限：仅族长（owner）或管理员可进入设置页并进行管理/解散操作
const canManage = computed(() => {
  return (props.myMember && props.myMember.position === 'owner') || userStore.roleCode === 'admin'
})

// 权限自检通过前不渲染页面内容，防止普通成员直达 URL 看到编辑表单
const accessReady = ref(false)

// 页面级权限自检：非族长/管理员则提示并跳回概览页
let accessChecked = false // 仅允许判定一次，避免竞态下重复弹窗/跳转
async function checkAccess() {
  // 管理员直接放行
  if (userStore.roleCode === 'admin') { accessReady.value = true; accessChecked = true; return }
  // 未登录用户不可能具备族长身份，直接拦截
  if (!userStore.isLoggedIn) {
    if (!accessChecked) {
      accessChecked = true
      ElMessage.warning('请先登录')
      router.replace(`/families/${familyId.value}/overview`)
    }
    return
  }
  // 父组件已注入成员信息：直接按 position 判断
  if (props.myMember) {
    if (props.myMember.position === 'owner') {
      if (!accessChecked) { accessChecked = true; accessReady.value = true }
    } else {
      if (!accessChecked) {
        accessChecked = true
        ElMessage.error('您没有权限访问家族设置')
        router.replace(`/families/${familyId.value}/overview`)
      }
    }
    return
  }
  // myMember 可能晚于本页挂载才由父组件注入（异步竞态），主动查询一次兜底
  try {
    const res = await familyApi.myFamily()
    const isMemberHere = res.code === 0 && res.data && res.data.family_id === Number(familyId.value)
    if (isMemberHere && res.data.position === 'owner') {
      if (!accessChecked) { accessChecked = true; accessReady.value = true }
    } else if (!accessChecked) {
      // 查询已返回：非本家族成员或非族长，均无权限（查询失败除外，交由 watch 兜底）
      accessChecked = true
      ElMessage.error('您没有权限访问家族设置')
      router.replace(`/families/${familyId.value}/overview`)
    }
    return
  } catch { /* 查询失败：交由下方 watch 等待注入结果后最终判定 */ }
  // 尚未能确认权限：等待父组件注入 myMember 后再判定，避免误伤加载中的族长
}

// myMember 注入完成时（或变化时）再校验一次
watch(() => props.myMember, checkAccess)
onMounted(checkAccess)

// 字辈谱逐字解析
const poemChars = computed(() => {
  const raw = basicForm.generation_poem || ''
  return raw.replace(/\s+/g, '').split('')
})

function generationOrderToLabel(order) {
  const map = ['', '一世', '二世', '三世', '四世', '五世', '六世', '七世', '八世', '九世', '十世',
    '十一世', '十二世', '十三世', '十四世', '十五世', '十六世', '十七世', '十八世', '十九世', '二十世']
  if (order <= 20) return map[order] || `${order}世`
  return `${order}世`
}

// 从 family prop 初始化表单
function initForms() {
  const f = props.family
  if (!f) return
  basicForm.name = f.name
  basicForm.surname = f.surname || ''
  basicForm.region = f.region || ''
  basicForm.hall_name = f.hall_name || ''
  basicForm.ancestral_home = f.ancestral_home || ''
  basicForm.generation_poem = f.generation_poem || ''
  basicForm.founding_ancestor = f.founding_ancestor || ''
  basicForm.migrated_from = f.migrated_from || ''
  basicForm.migration_time = f.migration_time || ''
  basicForm.branch_name = f.branch_name || ''
  basicForm.include_daughters = f.include_daughters || 0
  basicForm.include_spouses = f.include_spouses || 0
  basicForm.description = f.description || ''
  basicForm.join_mode = f.join_mode || 'approval'
  basicForm.max_members = f.max_members || 100
  cultureForm.introduction = f.introduction || ''
  cultureForm.history = f.history || ''
  cultureForm.development = f.development || ''
  cultureForm.family_rules = f.family_rules || ''
}

watch(() => props.family, initForms, { immediate: true })

async function saveBasic() {
  const valid = await basicFormRef.value.validate().catch(() => false)
  if (!valid) return
  basicLoading.value = true
  try {
    await familyApi.update(familyId.value, { ...basicForm })
    ElMessage.success('基本信息已更新')
    props.refreshFamily()
  } catch { /* handled */ }
  finally { basicLoading.value = false }
}

async function saveCulture() {
  cultureLoading.value = true
  try {
    await familyApi.update(familyId.value, { ...cultureForm })
    ElMessage.success('文化信息已更新')
    props.refreshFamily()
  } catch { /* handled */ }
  finally { cultureLoading.value = false }
}

async function handleDisband() {
  // 二次确认：必须输入与家族名称完全一致的文本才允许解散
  const familyName = props.family?.name || basicForm.name
  let confirmed = false
  try {
    const { value } = await ElMessageBox.prompt(
      `此操作不可恢复！请输入家族名称「${familyName}」以确认解散`,
      '解散家族',
      {
        confirmButtonText: '确认解散',
        cancelButtonText: '取消',
        inputPlaceholder: `请输入家族名称：${familyName}`,
        inputValidator: (val) => (val && val.trim() === familyName) || '输入内容与家族名称不一致',
        type: 'warning'
      }
    )
    if (value && value.trim() === familyName) confirmed = true
  } catch { /* 用户取消 */ }

  if (!confirmed) {
    ElMessage.info('已取消解散')
    return
  }
  disbandLoading.value = true
  try {
    await familyApi.disband(familyId.value)
    ElMessage.success('家族已解散')
    router.push('/families')
  } catch { /* handled */ }
  finally { disbandLoading.value = false }
}
</script>

<style scoped>
.settings-page { width: 100%; }
.mb-16 { margin-bottom: 16px; }
.card-header { font-weight: 600; }
.form-tip { color: #909399; font-size: 12px; margin-top: 4px; }
.text-secondary { color: #909399; }

/* 字辈预览 */
.poem-preview {
  margin-top: 10px;
  background: #fdfcf8;
  border: 1px solid #e8d5b0;
  border-radius: 8px;
  padding: 12px;
}
.poem-label {
  font-size: 12px;
  color: #909399;
  margin-bottom: 8px;
}
.poem-char-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.poem-char-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  background: #fff;
  border: 1px solid #d4c5a9;
  border-radius: 6px;
  padding: 4px 8px;
  min-width: 36px;
  transition: all 0.2s;
}
.poem-char-item:hover {
  border-color: #b8945c;
  box-shadow: 0 2px 8px rgba(139,94,60,0.15);
}
.poem-char {
  font-size: 18px;
  font-weight: 700;
  color: #5c4033;
  font-family: 'STKaiti','KaiTi','楷体',serif;
  line-height: 1.4;
}
.poem-order {
  font-size: 10px;
  color: #b8945c;
  margin-top: 1px;
}
</style>