<template>
  <div class="warehouse-list-page">
    <div class="page-header">
      <h2>📦 仓储管理</h2>
      <el-button type="primary" @click="openForm()">+ 新建仓库</el-button>
    </div>

    <div class="search-bar">
      <el-input v-model="keyword" placeholder="搜索仓库名称/编号/地址" clearable @keyup.enter="search" @clear="search" style="width:300px" />
      <el-button type="primary" @click="search">查询</el-button>
    </div>

    <el-table :data="list" v-loading="loading" stripe>
      <el-table-column prop="id" label="ID" width="50" />
      <el-table-column prop="name" label="仓库名称" min-width="140" />
      <el-table-column prop="code" label="编号" width="100" />
      <el-table-column prop="location" label="地址" min-width="160" show-overflow-tooltip />
      <el-table-column prop="owner_nickname" label="创建者" width="90" />
      <el-table-column label="物品数" width="80" align="center">
        <template #default="{ row }">
          {{ row.item_count || 0 }}
        </template>
      </el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template #default="{ row }">
          <el-tag v-if="row.low_stock_count > 0" type="danger" size="small">
            ⚠️ {{ row.low_stock_count }} 低库存
          </el-tag>
          <el-tag v-else type="success" size="small">正常</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="创建时间" width="160" />
      <el-table-column label="操作" width="160" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" size="small" @click="router.push(`/admin/warehouse/${row.id}`)">管理</el-button>
          <el-button link size="small" @click="openForm(row)">编辑</el-button>
          <el-popconfirm title="确定要删除该仓库吗？所有数据将无法恢复！" @confirm="handleDelete(row.id)">
            <template #reference>
              <el-button link type="danger" size="small">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      class="pagination"
      v-model:current-page="page"
      v-model:page-size="pageSize"
      :page-sizes="[10, 20, 50]"
      :total="total"
      layout="total, sizes, prev, pager, next"
      @size-change="fetchList"
      @current-change="fetchList"
      background
    />

    <!-- 仓库表单弹窗 -->
    <WarehouseForm v-if="formVisible" v-model="formVisible" :editing="editingWarehouse" @saved="onSaved" />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { warehouseApi } from '../../api'
import WarehouseForm from './WarehouseForm.vue'

const router = useRouter()

const list = ref([])
const total = ref(0)
const loading = ref(false)
const page = ref(1)
const pageSize = ref(10)
const keyword = ref('')

async function fetchList() {
  loading.value = true
  try {
    const res = await warehouseApi.getList({ page: page.value, pageSize: pageSize.value, keyword: keyword.value })
    list.value = res.data.list
    total.value = res.data.total
  } catch { /* handled */ }
  finally { loading.value = false }
}

function search() {
  page.value = 1
  fetchList()
}

// =========== 仓库表单 ===========
const formVisible = ref(false)
const editingWarehouse = ref(null)

function openForm(warehouse) {
  editingWarehouse.value = warehouse || null
  formVisible.value = true
}

function onSaved() {
  formVisible.value = false
  editingWarehouse.value = null
  fetchList()
}

async function handleDelete(id) {
  try {
    await warehouseApi.remove(id)
    ElMessage.success('仓库已删除')
    fetchList()
  } catch { /* handled */ }
}

onMounted(() => {
  fetchList()
})
</script>

<style scoped>
.warehouse-list-page { padding: 0; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.page-header h2 { margin: 0; font-size: 20px; }
.search-bar { display: flex; gap: 10px; margin-bottom: 16px; }
.pagination { margin-top: 16px; display: flex; justify-content: flex-end; }

@media (max-width: 768px) {
  .warehouse-list-page { padding: 0; }
  .page-header {
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
  }
  .page-header h2 { font-size: 16px; }
  .search-bar {
    flex-direction: column;
    gap: 8px;
  }
  .search-bar .el-input { width: 100% !important; }
  .search-bar .el-button { width: 100%; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  .pagination { justify-content: center; }
}
</style>
