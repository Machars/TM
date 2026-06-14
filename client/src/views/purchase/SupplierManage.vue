<template>
  <div class="supplier-manage">
    <div class="page-header">
      <h2>🏭 供应商管理</h2>
      <el-button type="primary" @click="openDialog()">+ 新增供应商</el-button>
    </div>

    <!-- 搜索栏 -->
    <div class="filter-bar">
      <el-input v-model="keyword" placeholder="搜索名称/联系人/电话" clearable @clear="doSearch" @keyup.enter="doSearch" style="width:260px" />
      <el-button type="primary" @click="doSearch">查询</el-button>
    </div>

    <el-table :data="list" v-loading="loading" stripe>
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="name" label="供应商名称" min-width="180">
        <template #default="{ row }">
          <span style="font-weight:500;font-size:15px;cursor:pointer;color:#409EFF" @click="goDetail(row)">{{ row.name }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="contact_person" label="联系人" width="100" show-overflow-tooltip />
      <el-table-column prop="phone" label="电话" width="130" show-overflow-tooltip>
        <template #default="{ row }">{{ row.phone || '-' }}</template>
      </el-table-column>
      <el-table-column prop="email" label="邮箱" width="160" show-overflow-tooltip>
        <template #default="{ row }">{{ row.email || '-' }}</template>
      </el-table-column>
      <el-table-column prop="address" label="地址" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.address || '-' }}</template>
      </el-table-column>
      <el-table-column prop="order_count" label="采购次数" width="90" align="center">
        <template #default="{ row }">
          <el-tag v-if="row.order_count > 0" size="small" type="success">{{ row.order_count }}</el-tag>
          <span v-else style="color:#c0c4cc">0</span>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="创建时间" width="150" />
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" size="small" @click="openDialog(row)">编辑</el-button>
          <el-popconfirm title="删除供应商将解除订单关联，确认删除？" @confirm="handleDelete(row.id)">
            <template #reference>
              <el-button link type="danger" size="small">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <!-- 分页 -->
    <div class="pagination" v-if="total > pageSize">
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="total, prev, pager, next"
        @current-change="fetchSuppliers"
      />
    </div>

    <!-- 新增/编辑弹窗 -->
    <el-dialog v-model="visible" :title="editingId ? '编辑供应商' : '新增供应商'" width="520px" :close-on-click-modal="false" @closed="resetForm">
      <el-form :model="form" label-width="80px">
        <el-form-item label="供应商名称" required>
          <el-input v-model="form.name" placeholder="如：格力电器有限公司" maxlength="80" />
        </el-form-item>
        <el-form-item label="联系人">
          <el-input v-model="form.contact_person" placeholder="联系人姓名" maxlength="30" />
        </el-form-item>
        <el-form-item label="电话">
          <el-input v-model="form.phone" placeholder="联系电话" maxlength="20" />
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="form.email" placeholder="电子邮箱" maxlength="100" />
        </el-form-item>
        <el-form-item label="地址">
          <el-input v-model="form.address" type="textarea" :rows="2" placeholder="供应商地址" maxlength="200" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="备注信息（选填）" maxlength="300" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">{{ editingId ? '保存' : '创建' }}</el-button>
      </template>
    </el-dialog>

    <!-- 供应商详情弹窗 -->
    <el-dialog v-model="detailVisible" title="供应商详情" width="600px" :close-on-click-modal="false">
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="名称">{{ detail.name }}</el-descriptions-item>
          <el-descriptions-item label="联系人">{{ detail.contact_person || '-' }}</el-descriptions-item>
          <el-descriptions-item label="电话">{{ detail.phone || '-' }}</el-descriptions-item>
          <el-descriptions-item label="邮箱">{{ detail.email || '-' }}</el-descriptions-item>
          <el-descriptions-item label="地址" :span="2">{{ detail.address || '-' }}</el-descriptions-item>
          <el-descriptions-item label="备注" :span="2">{{ detail.remark || '-' }}</el-descriptions-item>
        </el-descriptions>
        <h4 style="margin:16px 0 8px">最近采购订单</h4>
        <el-table :data="detail.recent_orders || []" size="small" stripe>
          <el-table-column prop="order_no" label="单号" width="180" />
          <el-table-column label="状态" width="100" align="center">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="expected_date" label="预计到货" width="110" />
          <el-table-column label="金额" width="90" align="right">
            <template #default="{ row }">¥{{ row.total_amount || 0 }}</template>
          </el-table-column>
          <el-table-column prop="created_at" label="创建时间" width="150" />
        </el-table>
        <div v-if="!detail.recent_orders || detail.recent_orders.length === 0" style="text-align:center;padding:20px;color:#909399">
          暂无采购记录
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { purchaseApi } from '../../api/purchase'

const list = ref([])
const total = ref(0)
const page = ref(1)
const pageSize = ref(20)
const loading = ref(false)
const keyword = ref('')

// =========== 单据状态映射 ===========
const statusMap = ref({})
const statusLabelMap = ref({})

async function fetchStatuses() {
  try {
    const res = await purchaseApi.getOrderStatuses()
    const arr = res.data || []
    for (const item of arr) {
      statusMap.value[item.value] = item.label
    }
    statusLabelMap.value = { draft: '草稿', pending: '待收货', partial_received: '部分收货', received: '已收货', cancelled: '已取消' }
  } catch { /* 非关键 */ }
}

function statusLabel(status) {
  return statusLabelMap.value[status] || statusMap.value[status] || status
}

function statusTagType(status) {
  const map = { draft: 'info', pending: 'warning', partial_received: '', received: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

// =========== 列表 ===========
function doSearch() { page.value = 1; fetchSuppliers() }

async function fetchSuppliers() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (keyword.value) params.keyword = keyword.value
    const res = await purchaseApi.getSuppliers(params)
    list.value = res.data.list || []
    total.value = res.data.total || 0
  } catch { /* handled */ } finally { loading.value = false }
}

// =========== 表单 ===========
const visible = ref(false)
const saving = ref(false)
const editingId = ref(null)
const form = reactive({ name: '', contact_person: '', phone: '', email: '', address: '', remark: '' })

function resetForm() {
  Object.assign(form, { name: '', contact_person: '', phone: '', email: '', address: '', remark: '' })
  editingId.value = null
}

function openDialog(row) {
  resetForm()
  if (row) {
    editingId.value = row.id
    form.name = row.name
    form.contact_person = row.contact_person || ''
    form.phone = row.phone || ''
    form.email = row.email || ''
    form.address = row.address || ''
    form.remark = row.remark || ''
  }
  visible.value = true
}

async function handleSave() {
  if (!form.name.trim()) { ElMessage.warning('请输入供应商名称'); return }
  saving.value = true
  try {
    if (editingId.value) {
      await purchaseApi.updateSupplier(editingId.value, form)
      ElMessage.success('供应商已更新')
    } else {
      await purchaseApi.createSupplier(form)
      ElMessage.success('供应商已创建')
    }
    visible.value = false
    fetchSuppliers()
  } catch { /* handled */ } finally { saving.value = false }
}

async function handleDelete(id) {
  try {
    await purchaseApi.deleteSupplier(id)
    ElMessage.success('供应商已删除')
    fetchSuppliers()
  } catch { /* handled */ }
}

// =========== 详情 ===========
const detailVisible = ref(false)
const detail = ref(null)

async function goDetail(row) {
  try {
    const res = await purchaseApi.getSupplierDetail(row.id)
    detail.value = res.data
    detailVisible.value = true
  } catch { /* handled */ }
}

onMounted(async () => {
  await fetchStatuses()
  fetchSuppliers()
})
</script>

<style scoped>
.supplier-manage { padding: 0; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.page-header h2 { margin: 0; font-size: 18px; }
.filter-bar { display: flex; gap: 10px; margin-bottom: 16px; align-items: center; }
.pagination { display: flex; justify-content: flex-end; margin-top: 16px; }

@media (max-width: 768px) {
  .supplier-manage { padding: 0; }
  .page-header { flex-direction: column; gap: 8px; align-items: flex-start; }
  .page-header h2 { font-size: 16px; }
  .filter-bar { flex-wrap: wrap; }
  .filter-bar .el-input { width: 100% !important; flex: 1; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-dialog) { width: 95% !important; max-width: 95vw !important; }
}
</style>
