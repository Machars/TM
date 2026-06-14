<template>
  <div class="po-list-page">
    <!-- 顶栏 -->
    <div class="pol-topbar">
      <h2>📋 采购订单</h2>
      <div>
        <router-link to="/admin/purchase/orders/new">
          <el-button type="primary">+ 新建采购单</el-button>
        </router-link>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="pol-filter">
      <el-select v-model="filters.status" placeholder="状态" clearable style="width:130px" @change="doSearch">
        <el-option v-for="s in statusOptions" :key="s.value" :label="s.label" :value="s.value" />
      </el-select>
      <el-select v-model="filters.warehouse_id" placeholder="仓库" clearable style="width:160px" @change="doSearch">
        <el-option v-for="w in warehouses" :key="w.id" :label="w.name" :value="w.id" />
      </el-select>
      <el-select v-model="filters.supplier_id" placeholder="供应商" clearable filterable style="width:180px" @change="doSearch">
        <el-option v-for="s in suppliers" :key="s.id" :label="s.name" :value="s.id" />
      </el-select>
    </div>

    <!-- 表格 -->
    <el-table :data="list" v-loading="loading" stripe style="width:100%">
      <el-table-column label="单号" width="190">
        <template #default="{ row }">
          <el-link type="primary" @click="goDetail(row)">{{ row.order_no }}</el-link>
        </template>
      </el-table-column>
      <el-table-column label="状态" width="110" align="center">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="supplier_name" label="供应商" width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.supplier_name || '-' }}</template>
      </el-table-column>
      <el-table-column prop="warehouse_name" label="入库仓库" width="120" show-overflow-tooltip />
      <el-table-column prop="item_count" label="明细" width="70" align="center" />
      <el-table-column label="金额" width="110" align="right">
        <template #default="{ row }">¥{{ (row.total_amount || 0).toFixed(2) }}</template>
      </el-table-column>
      <el-table-column prop="expected_date" label="预计到货" width="120" align="center">
        <template #default="{ row }">{{ row.expected_date || '-' }}</template>
      </el-table-column>
      <el-table-column prop="operator_nickname" label="创建人" width="90" show-overflow-tooltip />
      <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip />
      <el-table-column prop="created_at" label="创建时间" width="160" />
      <el-table-column label="操作" width="180" fixed="right">
        <template #default="{ row }">
          <el-button text type="primary" size="small" @click="goDetail(row)">详情</el-button>
          <el-button
            v-if="row.status !== 'received' && row.status !== 'cancelled'"
            text type="warning" size="small"
            :loading="cancellingId === row.id"
            @click="handleCancel(row)"
          >取消</el-button>
          <el-popconfirm
            v-if="row.status === 'draft' || row.status === 'cancelled'"
            title="确定删除？"
            @confirm="handleDelete(row)"
          >
            <template #reference>
              <el-button text type="danger" size="small">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <!-- 分页 -->
    <div class="pagination" v-if="total > pagination.pageSize">
      <el-pagination
        v-model:current-page="pagination.page"
        :page-size="pagination.pageSize"
        :total="total"
        layout="total, prev, pager, next"
        @current-change="fetchOrders"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { purchaseApi, warehouseApi } from '../../api'

const router = useRouter()

// =========== 状态枚举 ===========
const statusOptions = ref([])
const statusMap = ref({})

async function fetchStatuses() {
  try {
    const res = await purchaseApi.getOrderStatuses()
    statusOptions.value = res.data || []
    for (const item of statusOptions.value) {
      statusMap.value[item.value] = item.label
    }
  } catch { /* 非关键 */ }
}

function statusLabel(status) {
  return statusMap.value[status] || status
}

function statusTagType(status) {
  const map = { draft: 'info', pending: 'warning', partial_received: '', received: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

// =========== 仓库 / 供应商列表（筛选用） ===========
const warehouses = ref([])
const suppliers = ref([])

async function fetchWarehouses() {
  try {
    const res = await warehouseApi.getList({ pageSize: 100 })
    warehouses.value = res.data.list || []
  } catch { /* 非关键 */ }
}

async function fetchSuppliers() {
  try {
    const res = await purchaseApi.getSuppliers({ pageSize: 1000 })
    suppliers.value = res.data.list || []
  } catch { /* 非关键 */ }
}

// =========== 订单列表 ===========
const list = ref([])
const total = ref(0)
const loading = ref(false)
const filters = reactive({ status: '', warehouse_id: '', supplier_id: '' })
const pagination = reactive({ page: 1, pageSize: 20 })
const cancellingId = ref(null)

async function fetchOrders() {
  loading.value = true
  try {
    const params = { page: pagination.page, pageSize: pagination.pageSize }
    if (filters.status) params.status = filters.status
    if (filters.warehouse_id) params.warehouse_id = filters.warehouse_id
    if (filters.supplier_id) params.supplier_id = filters.supplier_id
    const res = await purchaseApi.getOrders(params)
    list.value = res.data.list || []
    total.value = res.data.total || 0
  } catch { /* handled */ } finally { loading.value = false }
}

function doSearch() {
  pagination.page = 1
  fetchOrders()
}

// =========== 操作 ===========
function goDetail(row) {
  router.push(`/admin/purchase/orders/${row.id}`)
}

async function handleCancel(row) {
  cancellingId.value = row.id
  try {
    await purchaseApi.cancelOrder(row.id)
    ElMessage.success('采购单已取消')
    fetchOrders()
  } catch { /* handled */ } finally { cancellingId.value = null }
}

async function handleDelete(row) {
  try {
    await purchaseApi.deleteOrder(row.id)
    ElMessage.success('采购单已删除')
    fetchOrders()
  } catch { /* handled */ }
}

onMounted(async () => {
  await Promise.all([fetchStatuses(), fetchWarehouses(), fetchSuppliers()])
  fetchOrders()
})
</script>

<style scoped>
.po-list-page { display: flex; flex-direction: column; gap: 12px; }
.pol-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.pol-topbar h2 { margin: 0; font-size: 18px; }
.pol-filter { display: flex; gap: 10px; background: #fff; padding: 12px 20px; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.pagination { display: flex; justify-content: flex-end; margin-top: 8px; }

@media (max-width: 768px) {
  .po-list-page { gap: 8px; }
  .pol-topbar { flex-direction: column; gap: 8px; align-items: flex-start; padding: 10px 14px; }
  .pol-topbar h2 { font-size: 15px; }
  .pol-filter { flex-wrap: wrap; padding: 10px 12px; gap: 6px; }
  .pol-filter .el-select { width: 100% !important; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-table .el-table__header-wrapper) { min-width: 900px; }
  .pagination { justify-content: center; }
}
</style>
