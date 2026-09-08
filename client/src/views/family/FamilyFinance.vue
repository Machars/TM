<template>
  <div class="finance-page">
    <div class="toolbar mb-16">
      <div class="finance-summary">
        <el-statistic title="家族余额" :value="family?.balance || 0" suffix="金币" />
        <div class="summary-detail">
          <span class="income">+ {{ incomeTotal }} 本页收入合计</span>
          <span class="expense">- {{ expenseTotal }} 本页支出合计</span>
        </div>
      </div>
      <el-button v-if="canManageFinance" type="primary" @click="openAddDialog">💸 记录收支</el-button>
    </div>

    <el-table :data="financeList" v-loading="loading" stripe>
      <el-table-column prop="type" label="类型" width="90" align="center">
        <template #default="{ row }">
          <el-tag :type="row.type === 'income' ? 'success' : 'danger'" size="small">
            {{ row.type === 'income' ? '💰 收入' : '💸 支出' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="amount" label="金额" width="100" align="right">
        <template #default="{ row }">
          <span :style="{ color: row.type === 'income' ? '#67c23a' : '#f56c6c' }">
            {{ row.type === 'income' ? '+' : '-' }}{{ row.amount }}
          </span>
        </template>
      </el-table-column>
      <el-table-column prop="category" label="类别" width="120" />
      <el-table-column prop="description" label="说明" min-width="200" />
      <el-table-column prop="created_at" label="时间" width="170" />
      <el-table-column v-if="canManageFinance" label="操作" width="130" align="center">
        <template #default="{ row }">
          <el-button text type="primary" size="small" @click="openEditDialog(row)">编辑</el-button>
          <el-button text type="danger" size="small" @click="handleDelete(row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="mt-16 flex-end">
      <el-pagination
        v-model:current-page="page" v-model:page-size="pageSize"
        :total="total" layout="prev, pager, next" background small
        @change="fetchFinance"
      />
    </div>

    <!-- 记录/编辑财务记录对话框 -->
    <el-dialog v-model="visible" :title="editingId ? '编辑收支记录' : '记录收支'" width="450px" :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="类型" prop="type">
          <el-radio-group v-model="form.type">
            <el-radio value="income">💰 收入</el-radio>
            <el-radio value="expense">💸 支出</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="金额" prop="amount">
          <el-input-number v-model="form.amount" :min="0.01" :precision="2" style="width: 100%" />
        </el-form-item>
        <el-form-item label="类别" prop="category">
          <el-input v-model="form.category" placeholder="如：会费、活动、捐赠" maxlength="30" />
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="备注说明..." maxlength="200" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitFinance">{{ editingId ? '保存修改' : '确认' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, inject, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { familyApi } from '../../api'

const props = defineProps({
  family: Object,
  myMember: Object,
  refreshFamily: Function,
  refreshMyMember: Function
})

const familyId = inject('familyId')

const financeList = ref([])
const loading = ref(false)
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)

const canManageFinance = computed(() => {
  if (!props.myMember) return false
  // 与后端一致：财务记录增/改/删仅族长、长老可用
  return ['owner', 'elder'].includes(props.myMember.position)
})

// 注意：以下合计基于当前页数据（financeList），翻页后仅反映本页
// 金额转 Number 累加并保留两位小数，避免字符串拼接或浮点误差
const incomeTotal = computed(() => {
  return Math.round(financeList.value
    .filter(f => f.type === 'income')
    .reduce((s, f) => s + (Number(f.amount) || 0), 0) * 100) / 100
})
const expenseTotal = computed(() => {
  return Math.round(financeList.value
    .filter(f => f.type === 'expense')
    .reduce((s, f) => s + (Number(f.amount) || 0), 0) * 100) / 100
})

async function fetchFinance() {
  loading.value = true
  try {
    const res = await familyApi.getFinance(familyId.value, { page: page.value, pageSize: pageSize.value })
    financeList.value = res.data.list || []
    total.value = res.data.total || 0
  } catch { /* ignore */ }
  finally { loading.value = false }
}

const visible = ref(false)
const submitting = ref(false)
const formRef = ref(null)
const editingId = ref(null)
const form = reactive({ type: 'income', amount: null, category: '', description: '' })
const rules = {
  type: [{ required: true, message: '请选择类型', trigger: 'change' }],
  amount: [
    { required: true, message: '请输入金额', trigger: 'blur' },
    { validator: (rule, value, cb) => {
      // 空值交由 required 规则提示，这里只校验非法数值
      if (value === null || value === undefined || value === '') return cb()
      const num = Number(value)
      if (!Number.isFinite(num) || num <= 0) return cb(new Error('金额必须大于0'))
      // 最多两位小数（用容差规避浮点误差，如 0.29*100）
      if (Math.abs(num - Math.round(num * 100) / 100) > 1e-6) return cb(new Error('金额最多保留两位小数'))
      cb()
    }, trigger: ['blur', 'change'] }
  ]
}

function openAddDialog() {
  editingId.value = null
  form.type = 'income'
  form.amount = null
  form.category = ''
  form.description = ''
  visible.value = true
}

function openEditDialog(row) {
  editingId.value = row.id
  form.type = row.type
  form.amount = Number(row.amount)
  form.category = row.category || ''
  form.description = row.description || ''
  visible.value = true
}

async function submitFinance() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    const payload = { type: form.type, amount: form.amount, category: form.category, description: form.description }
    if (editingId.value) {
      await familyApi.updateFinance(familyId.value, editingId.value, payload)
      ElMessage.success('记录已更新')
    } else {
      await familyApi.addFinance(familyId.value, payload)
      ElMessage.success('记录成功')
      // 新增记录后回到第一页刷新，确保能看到刚添加的记录
      page.value = 1
    }
    editingId.value = null
    visible.value = false
    fetchFinance()
    props.refreshFamily()
  } catch { /* handled */ }
  finally { submitting.value = false }
}

async function handleDelete(row) {
  try {
    await ElMessageBox.confirm(
      `确定删除该${row.type === 'income' ? '收入' : '支出'}记录（${row.amount} 金币）吗？删除后家族余额将自动重算。`,
      '删除财务记录', { type: 'warning', confirmButtonText: '确认删除' }
    )
  } catch { return }
  try {
    await familyApi.deleteFinance(familyId.value, row.id)
    ElMessage.success('记录已删除')
    // 当前页删空且非第一页时回退一页
    if (financeList.value.length === 1 && page.value > 1) page.value -= 1
    fetchFinance()
    props.refreshFamily()
  } catch { /* handled */ }
}

onMounted(() => { fetchFinance() })
</script>

<style scoped>
.finance-page { width: 100%; }
.mb-16 { margin-bottom: 16px; }
.mt-16 { margin-top: 16px; }
.flex-end { display: flex; justify-content: flex-end; }
.toolbar { display: flex; justify-content: space-between; align-items: center; }
.finance-summary { display: flex; align-items: center; gap: 24px; }
.summary-detail { display: flex; gap: 16px; font-size: 14px; }
.income { color: #67c23a; }
.expense { color: #f56c6c; }
</style>