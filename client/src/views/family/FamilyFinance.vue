<template>
  <div class="finance-page">
    <div class="toolbar mb-16">
      <div class="finance-summary">
        <el-statistic title="家族余额" :value="family?.balance || 0" suffix="金币" />
        <div class="summary-detail">
          <span class="income">+ {{ incomeTotal }} 收入</span>
          <span class="expense">- {{ expenseTotal }} 支出</span>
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
    </el-table>

    <div class="mt-16 flex-end">
      <el-pagination
        v-model:current-page="page" v-model:page-size="pageSize"
        :total="total" layout="prev, pager, next" background small
        @change="fetchFinance"
      />
    </div>

    <!-- 添加财务记录对话框 -->
    <el-dialog v-model="visible" title="记录收支" width="450px" :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="类型" prop="type">
          <el-radio-group v-model="form.type">
            <el-radio value="income">💰 收入</el-radio>
            <el-radio value="expense">💸 支出</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="金额" prop="amount">
          <el-input-number v-model="form.amount" :min="0" :precision="0" style="width: 100%" />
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
        <el-button type="primary" :loading="submitting" @click="submitFinance">确认</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, inject, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { familyApi } from '../../api'

const props = defineProps({
  family: Object,
  myMember: Object,
  refreshFamily: Function,
  refreshMyMember: Function
})

const familyId = inject('familyId')
const hasPerm = inject('hasPerm')

const financeList = ref([])
const loading = ref(false)
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)

const canManageFinance = computed(() => {
  if (!props.myMember) return false
  return ['owner', 'elder'].includes(props.myMember.position) || hasPerm('family:finance:write')
})

const incomeTotal = computed(() => {
  return financeList.value.filter(f => f.type === 'income').reduce((s, f) => s + f.amount, 0)
})
const expenseTotal = computed(() => {
  return financeList.value.filter(f => f.type === 'expense').reduce((s, f) => s + f.amount, 0)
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
const form = reactive({ type: 'income', amount: 0, category: '', description: '' })
const rules = {
  type: [{ required: true, message: '请选择类型', trigger: 'change' }],
  amount: [{ required: true, message: '请输入金额', trigger: 'blur' }]
}

function openAddDialog() {
  form.type = 'income'
  form.amount = 0
  form.category = ''
  form.description = ''
  visible.value = true
}

async function submitFinance() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    await familyApi.addFinance(familyId.value, { ...form })
    ElMessage.success('记录成功')
    visible.value = false
    fetchFinance()
    props.refreshFamily()
  } catch { /* handled */ }
  finally { submitting.value = false }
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