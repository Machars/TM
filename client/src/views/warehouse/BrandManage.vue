<template>
  <div class="brand-manage">
    <div class="page-header">
      <h2>🏷️ 品牌管理</h2>
      <el-button type="primary" @click="openDialog()">+ 新增品牌</el-button>
    </div>

    <el-table :data="brands" v-loading="loading" stripe>
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="name" label="品牌名称" min-width="150">
        <template #default="{ row }">
          <span style="font-weight:500;font-size:15px">{{ row.name }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="description" label="描述" min-width="180" show-overflow-tooltip>
        <template #default="{ row }">{{ row.description || '-' }}</template>
      </el-table-column>
      <el-table-column prop="logo_url" label="Logo" width="100" align="center">
        <template #default="{ row }">
          <el-avatar v-if="row.logo_url" :src="row.logo_url" :size="36" shape="square" />
          <span v-else style="color:#c0c4cc">—</span>
        </template>
      </el-table-column>
      <el-table-column prop="created_at" label="创建时间" width="150" />
      <el-table-column label="操作" width="150" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" size="small" @click="openDialog(row)">编辑</el-button>
          <el-popconfirm title="删除品牌将影响关联产品，确认删除？" @confirm="handleDelete(row.id)">
            <template #reference>
              <el-button link type="danger" size="small">删除</el-button>
            </template>
          </el-popconfirm>
        </template>
      </el-table-column>
    </el-table>

    <!-- 品牌编辑弹窗 -->
    <el-dialog v-model="visible" :title="editingId ? '编辑品牌' : '新增品牌'" width="460px" :close-on-click-modal="false" @closed="resetForm">
      <el-form :model="form" label-width="80px">
        <el-form-item label="品牌名称" required>
          <el-input v-model="form.name" placeholder="如：格力" maxlength="50" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="品牌简介（选填）" maxlength="200" />
        </el-form-item>
        <el-form-item label="Logo URL">
          <el-input v-model="form.logo_url" placeholder="图片地址（选填）" maxlength="500" />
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

const brands = ref([])
const loading = ref(false)
const visible = ref(false)
const saving = ref(false)
const editingId = ref(null)

const form = reactive({
  name: '',
  description: '',
  logo_url: ''
})

function resetForm() {
  form.name = ''
  form.description = ''
  form.logo_url = ''
  editingId.value = null
}

function openDialog(row) {
  resetForm()
  if (row) {
    editingId.value = row.id
    form.name = row.name
    form.description = row.description || ''
    form.logo_url = row.logo_url || ''
  }
  visible.value = true
}

async function fetchBrands() {
  loading.value = true
  try {
    const res = await warehouseApi.getBrands({ pageSize: 1000 })
    brands.value = res.data.list || res.data || []
  } catch (e) { /* handled by interceptor */ }
  finally { loading.value = false }
}

async function handleSave() {
  if (!form.name.trim()) {
    ElMessage.warning('请输入品牌名称')
    return
  }
  saving.value = true
  try {
    if (editingId.value) {
      await warehouseApi.updateBrand(editingId.value, form)
      ElMessage.success('品牌已更新')
    } else {
      await warehouseApi.createBrand(form)
      ElMessage.success('品牌已创建')
    }
    visible.value = false
    fetchBrands()
  } catch (e) { /* handled */ }
  finally { saving.value = false }
}

async function handleDelete(id) {
  try {
    await warehouseApi.deleteBrand(id)
    ElMessage.success('品牌已删除')
    fetchBrands()
  } catch (e) { /* handled */ }
}

onMounted(fetchBrands)
</script>

<style scoped>
.brand-manage { padding: 0; }
.page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px; }
.page-header h2 { margin: 0; font-size: 18px; }

@media (max-width: 768px) {
  .brand-manage { padding: 0; }
  .page-header {
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
  }
  .page-header h2 { font-size: 16px; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-dialog) { width: 95% !important; max-width: 95vw !important; }
}
</style>
