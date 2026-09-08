<template>
  <el-dialog
    v-model="visible"
    title="添丁 — 新增族人"
    width="600px"
    :close-on-click-modal="false"
    append-to-body
  >
    <!-- 模式切换 -->
    <el-radio-group v-model="mode" class="mb-16">
      <el-radio-button value="create">纯族谱记录（无账号）</el-radio-button>
      <el-radio-button value="link">关联已有账号</el-radio-button>
    </el-radio-group>

    <!-- mode=link：搜索用户 -->
    <template v-if="mode === 'link'">
      <el-form label-width="80px" label-position="top">
        <el-form-item label="搜索用户">
          <el-select
            v-model="selectedUserId"
            filterable
            remote
            reserve-keyword
            placeholder="输入用户名或昵称搜索"
            :remote-method="searchUsers"
            :loading="searching"
            clearable
            style="width: 100%"
          >
            <el-option
              v-for="u in userOptions"
              :key="u.id"
              :label="`${u.nickname || u.username} (@${u.username})`"
              :value="u.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
    </template>

    <!-- 共用族谱信息表单 -->
    <el-form label-width="80px" label-position="top" class="mt-16">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="姓名" required v-if="mode === 'create'">
            <el-input v-model="form.real_name" placeholder="族名（如：李德明）" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="性别" required>
            <el-select v-model="form.gender" style="width: 100%">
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
            <el-select v-model="form.parent_id" filterable clearable placeholder="选择父节点（留空为始祖）" style="width: 100%" @change="onParentChange">
              <el-option
                v-for="m in parentOptions"
                :key="m.id"
                :label="`${m.real_name || m.nickname || m.username || '未名'} (${m.generation_char || ''}${m.generation || '-'})`"
                :value="m.id"
              />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>

      <!-- 字辈推算提示 -->
      <div class="generation-hint" v-if="predictedChar || predictedLabel">
        <el-icon size="16"><InfoFilled /></el-icon>
        <span v-if="predictedChar" class="gen-char-tag">{{ predictedChar }}</span>
        <span v-if="predictedLabel">推算辈分：<b>{{ predictedLabel }}</b></span>
        <span v-if="predictedChar" class="gen-tip">（命名建议用 "<b>{{ predictedChar }}</b>" 字）</span>
        <span v-if="!form.generation && predictedLabel" class="gen-auto">将自动填入"{{ predictedLabel }}"</span>
      </div>

      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="字">
            <el-input v-model="form.style_name" placeholder="字（如：德明）" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="排行">
            <el-input-number v-model="form.sibling_rank" :min="0" style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="6">
          <el-form-item label="世系状态">
            <el-select v-model="form.lineage_status" style="width: 100%">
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
            <el-input v-model="form.birth_date" placeholder="如：庚子年三月" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="忌日">
            <el-input v-model="form.death_date" placeholder="如：甲辰年冬月" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="配偶姓名">
            <el-input v-model="form.spouse_name" placeholder="配偶姓名" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="学历">
            <el-input v-model="form.education" placeholder="学历/功名" />
          </el-form-item>
        </el-col>
      </el-row>

      <el-form-item label="职业">
        <el-input v-model="form.occupation" placeholder="职业" />
      </el-form-item>

      <!-- 联系方式（选填） -->
      <el-divider content-position="left">
        <span style="font-size:12px;color:#909399">📞 联系方式（选填）</span>
      </el-divider>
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
      <el-button @click="visible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">确认添丁</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, computed, inject, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { InfoFilled } from '@element-plus/icons-vue'
import { familyApi, userApi } from '../../api'

const visible = defineModel({ default: false })

const props = defineProps({
  family: { type: Object, default: () => ({}) },
  members: { type: Array, default: () => [] }
})

const emit = defineEmits(['added'])

const familyId = inject('familyId')

const mode = ref('create')
const selectedUserId = ref(null)
const userOptions = ref([])
const searching = ref(false)
const submitting = ref(false)

const form = ref({
  real_name: '',
  gender: '',
  generation: '',
  parent_id: null,
  style_name: '',
  sibling_rank: 0,
  lineage_status: 'main',
  birth_date: '',
  death_date: '',
  spouse_name: '',
  education: '',
  occupation: '',
  phone: '',
  wechat: '',
  qq: '',
  address: ''
})

// 父节点候选（排除外嫁女儿，减少误选）
const parentOptions = computed(() => {
  return props.members.filter(m => m.lineage_status !== 'married_out')
})

// ========== 字辈推算 ==========
function generationOrderToLabel(order) {
  const map = ['', '一世', '二世', '三世', '四世', '五世', '六世', '七世', '八世', '九世', '十世',
    '十一世', '十二世', '十三世', '十四世', '十五世', '十六世', '十七世', '十八世', '十九世', '二十世']
  if (order <= 20) return map[order] || `${order}世`
  return `${order}世`
}

const predictedChar = ref('')
const predictedLabel = ref('')

function onParentChange(pid) {
  predictedChar.value = ''
  predictedLabel.value = ''
  if (pid) {
    const parent = props.members.find(m => m.id === pid)
    if (parent) {
      const order = (parent.generation_order || 0) + 1
      predictedLabel.value = generationOrderToLabel(order)
      const poem = (props.family?.generation_poem || '').replace(/\s+/g, '')
      if (poem && order >= 1 && order <= poem.length) {
        predictedChar.value = poem[order - 1]
      }
    }
  } else {
    // 无父节点 = 始祖
    predictedLabel.value = '始祖'
    const poem = (props.family?.generation_poem || '').replace(/\s+/g, '')
    if (poem && poem.length >= 1) {
      predictedChar.value = poem[0]
    }
  }
}

// placeholder 显示预测的辈分
const generationPlaceholder = computed(() => {
  return predictedLabel.value ? `自动：${predictedLabel.value}` : '如：三世、四世'
})

// 对话框打开时清空
watch(visible, (v) => {
  if (v) {
    predictedChar.value = ''
    predictedLabel.value = ''
  }
})

// 远程搜索用户
let searchTimer = null
let searchSeq = 0
async function searchUsers(query) {
  if (!query || query.length < 1) {
    userOptions.value = []
    return
  }
  clearTimeout(searchTimer)
  const mySeq = ++searchSeq
  searchTimer = setTimeout(async () => {
    searching.value = true
    try {
      const res = await userApi.getList({ keyword: query, page: 1, pageSize: 20 })
      // 丢弃过期响应，避免慢响应覆盖最新关键字的结果
      if (mySeq === searchSeq) {
        userOptions.value = res.data?.list || []
      }
    } catch {
      if (mySeq === searchSeq) userOptions.value = []
    } finally {
      if (mySeq === searchSeq) searching.value = false
    }
  }, 300)
}

async function handleSubmit() {
  if (mode.value === 'link' && !selectedUserId.value) {
    return ElMessage.warning('请选择要关联的用户')
  }
  if (mode.value === 'create' && !form.value.real_name) {
    return ElMessage.warning('请输入姓名')
  }
  if (!form.value.gender) {
    return ElMessage.warning('请选择性别')
  }

  submitting.value = true
  try {
    const payload = {
      mode: mode.value,
      ...(mode.value === 'link' ? { userId: selectedUserId.value } : {}),
      ...form.value
    }
    await familyApi.addMember(familyId.value, payload)
    ElMessage.success('添丁成功')
    visible.value = false
    emit('added')
  } catch {
    // handled by interceptor
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.mb-16 { margin-bottom: 16px; }
.mt-16 { margin-top: 16px; }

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
.gen-tip {
  color: #b8945c;
  font-size: 12px;
}
.gen-auto {
  color: #67c23a;
  font-size: 12px;
  margin-left: 4px;
}
</style>
