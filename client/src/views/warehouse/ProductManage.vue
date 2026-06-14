<template>
  <div class="product-manage">
    <div class="page-header">
      <h2>📋 产品管理</h2>
      <el-button type="primary" @click="openDialog()">+ 新增产品</el-button>
    </div>

    <!-- 搜索栏 -->
    <div class="search-bar">
      <el-input v-model="searchKeyword" placeholder="搜索产品名称/型号/规格" clearable style="width:240px" @clear="fetchProducts" @keyup.enter="fetchProducts" />
      <el-select v-model="filterBrand" placeholder="品牌筛选" clearable style="width:160px" @change="fetchProducts">
        <el-option v-for="b in brands" :key="b.id" :label="b.name" :value="b.id" />
      </el-select>
      <el-button type="primary" @click="fetchProducts">搜索</el-button>
    </div>

    <el-table :data="products" v-loading="loading" stripe>
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="brand_name" label="品牌" width="120" show-overflow-tooltip>
        <template #default="{ row }">
          <el-tag v-if="row.brand_name" size="small" type="primary">{{ row.brand_name }}</el-tag>
          <span v-else style="color:#c0c4cc">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="name" label="产品名称" min-width="140">
        <template #default="{ row }">
          <div style="display:flex;align-items:center;gap:8px">
            <el-avatar v-if="row.image_url" :src="row.image_url" :size="32" shape="square" />
            <span style="font-weight:500">{{ row.name }}</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="model" label="型号" width="130" show-overflow-tooltip>
        <template #default="{ row }">{{ row.model || '-' }}</template>
      </el-table-column>
      <el-table-column prop="spec" label="规格" width="100" show-overflow-tooltip>
        <template #default="{ row }">{{ row.spec || '-' }}</template>
      </el-table-column>
      <el-table-column prop="measure_type" label="计量方式" width="100" align="center">
        <template #default="{ row }">
          <el-tag v-if="row.measure_type === 'count'" size="small" type="info">📦 计数</el-tag>
          <el-tag v-else-if="row.measure_type === 'weight'" size="small" type="warning">⚖️ 称重</el-tag>
          <el-tag v-else-if="row.measure_type === 'length'" size="small" type="success">📏 长度</el-tag>
          <el-tag v-else-if="row.measure_type === 'area'" size="small" type="danger">📐 面积</el-tag>
          <el-tag v-else-if="row.measure_type === 'volume'" size="small">🧊 体积</el-tag>
          <span v-else style="color:#c0c4cc">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="unit" label="单位" width="70" align="center" />
      <el-table-column prop="item_count" label="引用数" width="80" align="center">
        <template #default="{ row }">
          <el-tag :type="row.item_count > 0 ? 'warning' : 'info'" size="small" effect="plain">{{ row.item_count || 0 }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" size="small" @click="openDialog(row)">编辑</el-button>
          <el-popconfirm :title="row.item_count > 0 ? `该产品被 ${row.item_count} 条库存引用，仍要删除？` : '确认删除该产品？'" @confirm="handleDelete(row.id)">
            <template #reference>
              <el-button link type="danger" size="small">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <!-- 分页 -->
    <div class="pagination-wrap" v-if="total > pageSize">
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="total, prev, pager, next"
        @current-change="fetchProducts"
      />
    </div>

    <!-- 产品编辑弹窗 -->
    <el-dialog v-model="visible" :title="editingId ? '编辑产品' : '新增产品'" width="560px" :close-on-click-modal="false" @closed="resetForm">
      <el-form :model="form" label-width="80px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="产品名称" required>
              <el-input v-model="form.name" placeholder="产品型号名称" maxlength="80" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="品牌">
              <el-select v-model="form.brand_id" placeholder="选择品牌" clearable filterable style="width:100%">
                <el-option v-for="b in brands" :key="b.id" :label="b.name" :value="b.id" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="型号">
              <el-input v-model="form.model" placeholder="如：KFR-35GW" maxlength="50" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="规格">
              <el-input v-model="form.spec" placeholder="如：1.5匹" maxlength="100" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="主单位">
              <el-input v-model="form.unit" placeholder="件/个/箱" maxlength="10" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="计量方式">
              <el-select v-model="form.measure_type" style="width:100%">
                <el-option label="📦 计数" value="count" />
                <el-option label="⚖️ 称重 (kg)" value="weight" />
                <el-option label="📏 长度 (m)" value="length" />
                <el-option label="📐 面积 (m²)" value="area" />
                <el-option label="🧊 体积 (m³)" value="volume" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="产品图片">
          <el-input v-model="form.image_url" placeholder="图片URL（选填）" maxlength="500" clearable />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="产品描述（选填）" maxlength="300" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="handleSave">{{ editingId ? '保存' : '创建' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { warehouseApi } from '../../api/warehouse'

const products = ref([])
const brands = ref([])
const loading = ref(false)
const visible = ref(false)
const saving = ref(false)
const editingId = ref(null)
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)
const searchKeyword = ref('')
const filterBrand = ref(null)

const form = reactive({
  name: '',
  brand_id: null,
  model: '',
  spec: '',
  unit: '件',
  measure_type: 'count',
  image_url: '',
  description: ''
})

function resetForm() {
  form.name = ''
  form.brand_id = null
  form.model = ''
  form.spec = ''
  form.unit = '件'
  form.measure_type = 'count'
  form.image_url = ''
  form.description = ''
  editingId.value = null
}

function openDialog(row) {
  resetForm()
  if (row) {
    editingId.value = row.id
    form.name = row.name
    form.brand_id = row.brand_id || null
    form.model = row.model || ''
    form.spec = row.spec || ''
    form.unit = row.unit || '件'
    form.measure_type = row.measure_type || 'count'
    form.image_url = row.image_url || ''
    form.description = row.description || ''
  }
  visible.value = true
}

async function fetchBrands() {
  try {
    const res = await warehouseApi.getBrands({ pageSize: 1000 })
    brands.value = res.data.list || res.data || []
  } catch { /* handled */ }
}

async function fetchProducts() {
  loading.value = true
  try {
    const params = { page: page.value, pageSize: pageSize.value }
    if (searchKeyword.value) params.keyword = searchKeyword.value
    if (filterBrand.value) params.brand_id = filterBrand.value
    const res = await warehouseApi.getProducts(params)
    products.value = res.data.list || []
    total.value = res.data.total || 0
  } catch { /* handled by interceptor */ }
  finally { loading.value = false }
}

async function handleSave() {
  if (!form.name.trim()) {
    ElMessage.warning('请输入产品名称')
    return
  }
  saving.value = true
  try {
    if (editingId.value) {
      await warehouseApi.updateProduct(editingId.value, form)
      ElMessage.success('产品已更新')
    } else {
      await warehouseApi.createProduct(form)
      ElMessage.success('产品已创建')
    }
    visible.value = false
    fetchProducts()
  } catch { /* handled */ }
  finally { saving.value = false }
}

async function handleDelete(id) {
  try {
    await warehouseApi.deleteProduct(id)
    ElMessage.success('产品已删除')
    fetchProducts()
  } catch { /* handled */ }
}

onMounted(() => {
  fetchBrands()
  fetchProducts()
})
</script>

<style scoped>
.product-manage { padding: 0; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.page-header h2 { margin: 0; font-size: 18px; }
.search-bar { display: flex; gap: 12px; align-items: center; margin-bottom: 16px; }
.pagination-wrap { display: flex; justify-content: flex-end; margin-top: 16px; }

@media (max-width: 768px) {
  .product-manage { padding: 0; }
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
  .search-bar .el-select { width: 100% !important; }
  .search-bar .el-button { align-self: flex-start; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-dialog) { width: 95% !important; max-width: 95vw !important; }
  .pagination-wrap { justify-content: center; }
}
</style>
