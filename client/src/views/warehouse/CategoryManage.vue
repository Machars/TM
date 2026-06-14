<template>
  <div class="category-manage">
    <div class="cm-topbar">
      <h2>📂 分类管理</h2>
      <div class="cm-topbar-right">
        <span class="cm-label">选择仓库：</span>
        <el-select v-model="selectedWarehouseId" placeholder="请选择仓库" @change="onWarehouseChange" style="width:240px">
          <el-option v-for="w in warehouses" :key="w.id" :label="w.name" :value="w.id" />
        </el-select>
      </div>
    </div>

    <div v-if="!selectedWarehouseId" class="cm-empty">
      <el-empty description="请先选择一个仓库" />
    </div>

    <template v-else>
      <div class="cm-toolbar">
        <el-button type="primary" @click="openDialog()">+ 新增分类</el-button>
      </div>

      <el-table :data="categories" stripe v-loading="loading">
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="name" label="分类名称" min-width="150" />
        <el-table-column prop="description" label="描述" min-width="200" show-overflow-tooltip />
        <el-table-column prop="sort_order" label="排序" width="80" align="center" />
        <el-table-column prop="item_count" label="产品数" width="80" align="center">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ row.item_count || 0 }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="160" />
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDialog(row)">编辑</el-button>
            <el-popconfirm title="确定要删除该分类吗？" @confirm="handleDelete(row.id)">
              <template #reference>
                <el-button link type="danger" size="small">删除</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </template>

    <!-- 分类表单弹窗 -->
    <el-dialog v-model="dialogVisible" :title="editing ? '编辑分类' : '新增分类'" width="460px" :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="分类名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入分类名称" maxlength="20" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" placeholder="分类描述（选填）" maxlength="200" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sort_order" :min="0" :step="1" style="width:160px" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSave">{{ editing ? '保存' : '创建' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { warehouseApi } from '../../api'

// =========== 仓库列表 ===========
const warehouses = ref([])

async function fetchWarehouses() {
  try {
    const res = await warehouseApi.getList({ pageSize: 1000 })
    warehouses.value = res.data.list || []
  } catch { /* handled */ }
}

// =========== 分类 ===========
const selectedWarehouseId = ref('')
const categories = ref([])
const loading = ref(false)

async function fetchCategories() {
  if (!selectedWarehouseId.value) { categories.value = []; return }
  loading.value = true
  try {
    const res = await warehouseApi.getCategories(selectedWarehouseId.value)
    categories.value = res.data || []
  } catch { /* handled */ } finally { loading.value = false }
}

function onWarehouseChange() {
  fetchCategories()
}

// =========== 表单 ===========
const dialogVisible = ref(false)
const submitting = ref(false)
const editing = ref(null)
const formRef = ref(null)
const form = reactive({ name: '', description: '', sort_order: 0 })
const rules = { name: [{ required: true, message: '请输入分类名称', trigger: 'blur' }] }

function openDialog(cat) {
  if (cat) {
    editing.value = cat
    form.name = cat.name
    form.description = cat.description || ''
    form.sort_order = cat.sort_order || 0
  } else {
    editing.value = null
    form.name = ''
    form.description = ''
    form.sort_order = 0
  }
  dialogVisible.value = true
}

async function handleSave() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    if (editing.value) {
      await warehouseApi.updateCategory(selectedWarehouseId.value, editing.value.id, { ...form })
      ElMessage.success('分类已更新')
    } else {
      await warehouseApi.createCategory(selectedWarehouseId.value, { ...form })
      ElMessage.success('分类已创建')
    }
    dialogVisible.value = false
    fetchCategories()
  } catch { /* handled */ } finally { submitting.value = false }
}

async function handleDelete(catId) {
  try {
    await warehouseApi.deleteCategory(selectedWarehouseId.value, catId)
    ElMessage.success('分类已删除')
    fetchCategories()
  } catch { /* handled */ }
}

onMounted(() => {
  fetchWarehouses()
})
</script>

<style scoped>
.category-manage {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.cm-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 20px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.cm-topbar h2 { margin: 0; font-size: 18px; }
.cm-topbar-right { display: flex; align-items: center; gap: 8px; }
.cm-label { color: #606266; font-size: 14px; }
.cm-empty { background: #fff; border-radius: 8px; padding: 40px; }
.cm-toolbar { margin-bottom: 12px; }

@media (max-width: 768px) {
  .category-manage { gap: 10px; }
  .cm-topbar {
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
    padding: 10px 14px;
  }
  .cm-topbar h2 { font-size: 16px; }
  .cm-topbar-right { flex-wrap: wrap; }
  .cm-label { font-size: 13px; }
  .cm-toolbar {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-dialog) { width: 95% !important; max-width: 95vw !important; }
  .cm-empty { padding: 24px; }
}
</style>
