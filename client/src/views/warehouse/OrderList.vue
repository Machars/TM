<template>
  <div class="order-list-page">
    <!-- 顶栏 -->
    <div class="ol-topbar">
      <div class="ol-info">
        <el-button text @click="$router.push(`/admin/warehouse/${warehouseId}`)">
          <el-icon><ArrowLeft /></el-icon> 返回仓库
        </el-button>
        <h2 v-if="warehouse">{{ warehouse.name }} — 出入库单据</h2>
      </div>
      <div>
        <el-button type="primary" @click="$router.push(`/admin/warehouse/${warehouseId}/orders/new`)">
          + 新建单据
        </el-button>
      </div>
    </div>

    <!-- 筛选栏 -->
    <div class="ol-filter">
      <el-select v-model="filters.type" placeholder="单据类型" clearable style="width:120px" @change="doSearch">
        <el-option label="入库单" value="in" />
        <el-option label="出库单" value="out" />
      </el-select>
      <el-select v-model="filters.status" placeholder="状态" clearable style="width:130px" @change="doSearch">
        <el-option label="草稿" value="draft" />
        <el-option label="已确认" value="confirmed" />
        <el-option label="已作废" value="cancelled" />
      </el-select>
    </div>

    <!-- 单据表格 -->
    <el-table :data="list" v-loading="loading" stripe style="width:100%">
      <el-table-column label="单据号" width="200">
        <template #default="{ row }">
          <el-link type="primary" @click="goDetail(row)">{{ row.order_no }}</el-link>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="80" align="center">
        <template #default="{ row }">
          <el-tag :type="row.type === 'in' ? 'success' : 'warning'" size="small">
            {{ row.type === 'in' ? '入库' : '出库' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="source_type" label="来源/去向" width="110" show-overflow-tooltip>
        <template #default="{ row }">
          {{ sourceLabel(row.source_type) }}
        </template>
      </el-table-column>
      <el-table-column prop="target_person" label="经手人" width="100" show-overflow-tooltip />
      <el-table-column prop="item_count" label="明细行数" width="90" align="center" />
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="operator_nickname" label="操作人" width="100" show-overflow-tooltip />
      <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip />
      <el-table-column prop="created_at" label="创建时间" width="170" />
      <el-table-column label="操作" width="220" fixed="right">
        <template #default="{ row }">
          <el-button text type="primary" size="small" @click="goDetail(row)">详情</el-button>
          <el-button
            v-if="row.status === 'draft'"
            text type="success" size="small"
            :loading="confirmingId === row.id"
            @click="handleConfirm(row)"
          >确认</el-button>
          <el-button
            v-if="row.status === 'draft'"
            text type="warning" size="small"
            :loading="cancellingId === row.id"
            @click="handleCancel(row)"
          >作废</el-button>
          <el-popconfirm
            v-if="row.status !== 'confirmed'"
            title="确定删除该单据？"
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
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { warehouseApi } from '../../api'

const route = useRoute()
const router = useRouter()
const warehouseId = route.params.id

// =========== 仓库信息 ===========
const warehouse = ref(null)

async function fetchWarehouse() {
  try {
    const res = await warehouseApi.getDetail(warehouseId)
    warehouse.value = res.data
  } catch { router.push('/admin/warehouse/list') }
}

// =========== 来源/去向标签 ===========
const sourceTypesMap = ref({})

async function fetchSourceTypes() {
  try {
    const res = await warehouseApi.getSourceTypes()
    const data = res.data || { in: [], out: [] }
    for (const opt of [...data.in, ...data.out]) {
      sourceTypesMap.value[opt.value] = opt.label
    }
  } catch { /* 非关键 */ }
}

function sourceLabel(type) {
  return sourceTypesMap.value[type] || type || '-'
}

// =========== 单据列表 ===========
const list = ref([])
const total = ref(0)
const loading = ref(false)
const filters = reactive({ type: '', status: '' })
const pagination = reactive({ page: 1, pageSize: 20 })
const confirmingId = ref(null)
const cancellingId = ref(null)

async function fetchOrders() {
  loading.value = true
  try {
    const params = { page: pagination.page, pageSize: pagination.pageSize }
    if (filters.type) params.type = filters.type
    if (filters.status) params.status = filters.status
    const res = await warehouseApi.getOrders(warehouseId, params)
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
  router.push(`/admin/warehouse/${warehouseId}/orders/${row.id}`)
}

async function handleConfirm(row) {
  confirmingId.value = row.id
  try {
    await warehouseApi.confirmOrder(warehouseId, row.id)
    ElMessage.success('单据已确认')
    fetchOrders()
    fetchWarehouse()
  } catch { /* handled */ } finally { confirmingId.value = null }
}

async function handleCancel(row) {
  cancellingId.value = row.id
  try {
    await warehouseApi.cancelOrder(warehouseId, row.id)
    ElMessage.success('单据已作废')
    fetchOrders()
  } catch { /* handled */ } finally { cancellingId.value = null }
}

async function handleDelete(row) {
  try {
    await warehouseApi.deleteOrder(warehouseId, row.id)
    ElMessage.success('单据已删除')
    fetchOrders()
  } catch { /* handled */ }
}

// =========== 状态标签 ===========
function statusTagType(status) {
  const map = { draft: 'info', confirmed: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

function statusLabel(status) {
  const map = { draft: '草稿', confirmed: '已确认', cancelled: '已作废' }
  return map[status] || status
}

onMounted(async () => {
  await fetchWarehouse()
  await fetchSourceTypes()
  await fetchOrders()
})
</script>

<style scoped>
.order-list-page { display: flex; flex-direction: column; gap: 12px; }
.ol-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.ol-info { display: flex; align-items: center; gap: 12px; }
.ol-info h2 { margin: 0; font-size: 18px; }
.ol-filter { display: flex; gap: 10px; background: #fff; padding: 12px 20px; border-radius: 8px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.pagination { display: flex; justify-content: flex-end; margin-top: 8px; }

@media (max-width: 768px) {
  .order-list-page { gap: 8px; }
  .ol-topbar {
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
    padding: 10px 14px;
  }
  .ol-info h2 { font-size: 15px; }
  .ol-filter {
    flex-wrap: wrap;
    padding: 10px 12px;
    gap: 6px;
  }
  .ol-filter .el-select { width: 100% !important; }
  .ol-filter .el-button { flex-shrink: 0; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-table .el-table__header-wrapper) { min-width: 800px; }
  .pagination { justify-content: center; }
}
</style>
