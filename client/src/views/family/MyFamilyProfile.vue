<template>
  <div class="my-profile-page" v-loading="loading">
    <!-- 未加入家族 -->
    <el-empty v-if="!myMember && !loading" description="您尚未加入本家族" :image-size="80" />

    <!-- 我的档案 -->
    <template v-else-if="member">
      <el-card shadow="never" class="info-card">
        <template #header>
          <div class="card-header">
            <span>📋 我的族谱档案</span>
            <el-button type="primary" size="small" @click="openEditDialog">
              <el-icon style="margin-right:4px"><Edit /></el-icon>编辑档案
            </el-button>
          </div>
        </template>

        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="姓名">{{ member.real_name || '未设置' }}</el-descriptions-item>
          <el-descriptions-item label="性别">
            <el-tag :type="member.gender === 'male' ? 'primary' : member.gender === 'female' ? 'danger' : 'info'" size="small">
              {{ member.gender === 'male' ? '男' : member.gender === 'female' ? '女' : '未设置' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="辈分/世代">{{ member.generation || '未设置' }}</el-descriptions-item>
          <el-descriptions-item label="字辈字">{{ member.generation_char || '-' }}</el-descriptions-item>
          <el-descriptions-item label="字">{{ member.style_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="号">{{ member.alias || '-' }}</el-descriptions-item>
          <el-descriptions-item label="排行">{{ member.sibling_rank > 0 ? '第' + toChineseRank(member.sibling_rank) : '-' }}</el-descriptions-item>
          <el-descriptions-item label="世系状态">
            <el-tag :type="lineageStatusType(member.lineage_status)" size="small">{{ lineageStatusLabel(member.lineage_status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="生辰">{{ member.birth_date || '-' }}</el-descriptions-item>
          <el-descriptions-item label="忌日">{{ member.death_date || '-' }}</el-descriptions-item>
          <el-descriptions-item label="学历">{{ member.education || '-' }}</el-descriptions-item>
          <el-descriptions-item label="职业">{{ member.occupation || '-' }}</el-descriptions-item>
          <el-descriptions-item label="配偶姓名">{{ member.spouse_name || '-' }}</el-descriptions-item>
          <el-descriptions-item label="电话">{{ member.phone || '-' }}</el-descriptions-item>
          <el-descriptions-item label="微信">{{ member.wechat || '-' }}</el-descriptions-item>
          <el-descriptions-item label="QQ">{{ member.qq || '-' }}</el-descriptions-item>
          <el-descriptions-item label="住址" :span="2">{{ member.address || '-' }}</el-descriptions-item>
        </el-descriptions>
      </el-card>

      <!-- 编辑对话框 -->
      <el-dialog v-model="editVisible" title="编辑我的族谱档案" width="560px" :close-on-click-modal="false" append-to-body>
        <el-form ref="formRef" :model="form" label-width="80px" label-position="top">
          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="姓名">
                <el-input v-model="form.real_name" placeholder="族名（如：李德明）" maxlength="20" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="性别" required>
                <el-select v-model="form.gender" style="width:100%">
                  <el-option label="男" value="male" />
                  <el-option label="女" value="female" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="辈分/世代">
                <el-input v-model="form.generation" :placeholder="generationPlaceholder" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="父节点">
                <el-select v-model="form.parent_id" filterable clearable placeholder="选择父节点（留空为始祖）" style="width:100%" @change="onParentChange">
                  <el-option
                    v-for="m in parentOptions"
                    :key="m.id"
                    :label="`${m.real_name || m.nickname || '未名'} (${m.generation || '-'})`"
                    :value="m.id"
                  />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>

          <!-- 字辈推算提示 -->
          <div class="generation-hint" v-if="predictedLabel">
            <el-icon size="16"><InfoFilled /></el-icon>
            <span>推算辈分：<b>{{ predictedLabel }}</b></span>
            <span v-if="predictedChar" class="gen-char-tag">{{ predictedChar }}</span>
            <span v-if="!form.generation" class="gen-auto">将自动填入"{{ predictedLabel }}"</span>
          </div>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="字">
                <el-input v-model="form.style_name" placeholder="字（如：德明）" maxlength="20" />
              </el-form-item>
            </el-col>
            <el-col :span="6">
              <el-form-item label="排行">
                <el-input-number v-model="form.sibling_rank" :min="0" style="width:100%" />
              </el-form-item>
            </el-col>
            <el-col :span="6">
              <el-form-item label="世系状态">
                <el-select v-model="form.lineage_status" style="width:100%">
                  <el-option label="正系" value="main" />
                  <el-option label="外嫁" value="married_out" />
                  <el-option label="招赘" value="uxorilocal" />
                  <el-option label="过继" value="adopted" />
                </el-select>
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="生辰">
                <el-input v-model="form.birth_date" placeholder="如：庚子年三月" maxlength="30" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="忌日">
                <el-input v-model="form.death_date" placeholder="如：甲辰年冬月" maxlength="30" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="配偶姓名">
                <el-input v-model="form.spouse_name" placeholder="配偶姓名" maxlength="20" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="学历">
                <el-input v-model="form.education" placeholder="学历/功名" maxlength="30" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-form-item label="职业">
            <el-input v-model="form.occupation" placeholder="职业" maxlength="30" />
          </el-form-item>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="电话">
                <el-input v-model="form.phone" placeholder="电话号码" maxlength="20" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="微信">
                <el-input v-model="form.wechat" placeholder="微信号" maxlength="30" />
              </el-form-item>
            </el-col>
          </el-row>

          <el-row :gutter="16">
            <el-col :span="12">
              <el-form-item label="QQ">
                <el-input v-model="form.qq" placeholder="QQ号" maxlength="20" />
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="住址">
                <el-input v-model="form.address" placeholder="现住地址" maxlength="100" />
              </el-form-item>
            </el-col>
          </el-row>
        </el-form>

        <template #footer>
          <el-button @click="editVisible = false">取消</el-button>
          <el-button type="primary" :loading="saving" @click="handleSave">保存</el-button>
        </template>
      </el-dialog>
    </template>
  </div>
</template>

<script setup>
import { ref, reactive, computed, inject, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Edit, InfoFilled } from '@element-plus/icons-vue'
import { familyApi } from '../../api'

const familyId = inject('familyId', null)
const family = inject('family', null)

const props = defineProps({
  myMember: { type: Object, default: null },
  refreshFamily: { type: Function, default: () => {} }
})

const loading = ref(false)
const member = ref(null)

// 世系状态标签/类型
function lineageStatusLabel(status) {
  const map = { main: '本支', married_out: '外嫁', uxorilocal: '招赘', adopted: '过继' }
  return map[status] || status
}
function lineageStatusType(status) {
  const map = { main: 'success', married_out: 'danger', uxorilocal: 'warning', adopted: 'info' }
  return map[status] || 'info'
}
function toChineseRank(n) {
  const map = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
  if (n <= 10) return map[n]
  return String(n)
}

// 编辑表单
const editVisible = ref(false)
const saving = ref(false)
const formRef = ref(null)
const form = reactive({
  real_name: '', gender: '', generation: '',
  parent_id: null,
  style_name: '', sibling_rank: 0, lineage_status: 'main',
  birth_date: '', death_date: '',
  education: '', occupation: '',
  spouse_name: '',
  phone: '', wechat: '', qq: '', address: ''
})

const parentOptions = ref([])
const predictedChar = ref('')
const predictedLabel = ref('')

const generationPlaceholder = computed(() => {
  return predictedLabel.value ? `自动：${predictedLabel.value}` : '如：三世、四世'
})

function generationOrderToLabel(order) {
  const map = ['', '一世', '二世', '三世', '四世', '五世', '六世', '七世', '八世', '九世', '十世',
    '十一世', '十二世', '十三世', '十四世', '十五世', '十六世', '十七世', '十八世', '十九世', '二十世']
  if (order <= 20) return map[order] || `${order}世`
  return `${order}世`
}

function onParentChange(pid) {
  predictedChar.value = ''
  predictedLabel.value = ''
  if (pid) {
    const parent = parentOptions.value.find(m => m.id === pid)
    if (parent) {
      const order = (parent.generation_order || 0) + 1
      predictedLabel.value = generationOrderToLabel(order)
      const poem = (family?.value?.generation_poem || '').replace(/\s+/g, '')
      if (poem && order >= 1 && order <= poem.length) {
        predictedChar.value = poem[order - 1]
      }
    }
  } else {
    predictedLabel.value = '始祖'
    const poem = (family?.value?.generation_poem || '').replace(/\s+/g, '')
    if (poem && poem.length >= 1) {
      predictedChar.value = poem[0]
    }
  }
}

async function fetchMember() {
  if (!props.myMember || !familyId.value) return
  loading.value = true
  try {
    const res = await familyApi.getMembers(familyId.value)
    const members = res.data || []
    member.value = members.find(m => m.id === props.myMember.id) || props.myMember
    // 父节点候选（排除自己 + 排除外嫁）
    parentOptions.value = members.filter(m =>
      m.id !== member.value?.id && m.lineage_status !== 'married_out'
    )
  } catch {
    member.value = props.myMember
  } finally {
    loading.value = false
  }
}

function openEditDialog() {
  const m = member.value
  if (!m) return
  form.real_name = m.real_name || ''
  form.gender = m.gender || ''
  form.generation = m.generation || ''
  form.parent_id = m.parent_id || null
  form.style_name = m.style_name || ''
  form.sibling_rank = m.sibling_rank || 0
  form.lineage_status = m.lineage_status || 'main'
  form.birth_date = m.birth_date || ''
  form.death_date = m.death_date || ''
  form.education = m.education || ''
  form.occupation = m.occupation || ''
  form.spouse_name = m.spouse_name || ''
  form.phone = m.phone || ''
  form.wechat = m.wechat || ''
  form.qq = m.qq || ''
  form.address = m.address || ''
  // 预推算
  onParentChange(m.parent_id)
  editVisible.value = true
}

async function handleSave() {
  if (!form.gender) {
    ElMessage.warning('请选择性别')
    return
  }
  saving.value = true
  try {
    const data = {
      ...form,
      generation: form.generation || predictedLabel.value || '',
      generation_char: predictedChar.value || member.value?.generation_char || ''
    }
    await familyApi.updateMemberProfile(familyId.value, props.myMember.user_id, data)
    ElMessage.success('档案更新成功')
    editVisible.value = false
    await fetchMember()
    props.refreshFamily()
  } catch { /* handled */ }
  finally { saving.value = false }
}

// myMember 是 FamilyHome 异步拉到后作为 props 传入的：
// 就绪且属于当前家族时才拉取档案，避免页面挂载时 myMember 尚为 null 导致永久空白
watch(
  () => props.myMember,
  (m) => {
    if (m && familyId && Number(m.family_id) === Number(familyId.value)) {
      fetchMember()
    } else {
      // 未加入 / 身份属于其他家族时，清空档案并展示既有空态
      member.value = null
      loading.value = false
    }
  },
  { immediate: true }
)
</script>

<style scoped>
.my-profile-page {
  min-height: 200px;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.info-card {
  margin-bottom: 0;
}
.generation-hint {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  background: linear-gradient(135deg, #fef9f0, #fdf3e0);
  border: 1px solid #e8d5b0;
  border-radius: 8px;
  font-size: 13px;
  color: #8b7355;
  margin-bottom: 12px;
}
.gen-char-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 6px;
  background: #8b5e3c;
  color: #fff;
  font-family: 'STKaiti','KaiTi','楷体',serif;
  font-size: 18px;
  font-weight: 600;
}
.gen-auto {
  color: #67c23a;
  font-size: 12px;
  margin-left: 4px;
}
</style>
