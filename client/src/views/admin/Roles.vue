<template>
  <div class="page">
    <el-card class="toolbar-card">
      <el-row justify="space-between" align="middle">
        <span>共 {{ list.length }} 个角色</span>
        <el-button v-if="hasPerm('role:write')" type="primary" @click="openDialog()">新增角色</el-button>
      </el-row>
    </el-card>

    <el-card class="table-card">
      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="code" label="角色标识" width="140" />
        <el-table-column prop="name" label="角色名称" width="140" />
        <el-table-column prop="description" label="描述" min-width="180" />
        <el-table-column prop="status" label="状态" width="80">
          <template #default="{ row }">
            <el-tag :type="row.status === 1 ? 'success' : 'danger'" size="small">
              {{ row.status === 1 ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="拥有权限" min-width="240">
          <template #default="{ row }">
            <el-tag v-for="p in row.permissions" :key="p.id" size="small" style="margin:2px">
              {{ p.name }}
            </el-tag>
            <span v-if="row.permissions?.length === 0" style="color:#909399">暂无权限</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="创建时间" width="170" />
        <el-table-column v-if="hasPerm('role:write')" label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDialog(row)">编辑</el-button>
            <el-popconfirm title="确定要删除该角色吗？" @confirm="handleDelete(row.id)">
              <template #reference>
                <el-button link type="danger" size="small" :disabled="row.code === 'admin'">删除</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 对话框 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑角色' : '新增角色'"
      width="520px"
      :close-on-click-modal="false"
      @closed="resetForm"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="角色标识" prop="code">
          <el-input v-model="form.code" :disabled="isEdit" placeholder="如：editor" />
        </el-form-item>
        <el-form-item label="角色名称" prop="name">
          <el-input v-model="form.name" placeholder="如：编辑员" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="角色描述" />
        </el-form-item>
        <el-form-item v-if="isEdit" label="状态">
          <el-switch v-model="form.status" :active-value="1" :inactive-value="0" active-text="启用" inactive-text="禁用" />
        </el-form-item>
        <el-form-item label="分配权限">
          <el-checkbox-group v-model="form.permission_ids">
            <template v-for="(perms, group) in permissionsGrouped" :key="group">
              <div style="margin-bottom:8px;font-weight:500;color:#606266">{{ group }}</div>
              <el-checkbox v-for="p in perms" :key="p.id" :value="p.id" style="margin-right:16px">
                {{ p.name }}
              </el-checkbox>
              <el-divider style="margin:8px 0" />
            </template>
          </el-checkbox-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialogVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitLoading" @click="handleSubmit">确定</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { roleApi, permissionApi } from '../../api'
import { useUserStore } from '../../stores/user'

const userStore = useUserStore()
function hasPerm(p) { return userStore.hasPermission(p) }

const list = ref([])
const loading = ref(false)
const permissionsGrouped = ref({})

async function fetchData() {
  loading.value = true
  try {
    const res = await roleApi.getList()
    list.value = res.data
  } finally {
    loading.value = false
  }
}

async function fetchPermissions() {
  try {
    const res = await permissionApi.getList()
    permissionsGrouped.value = res.data.grouped
  } catch {}
}

// ============ 表单 ============
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref(null)
const submitLoading = ref(false)
const form = reactive({
  id: null,
  code: '',
  name: '',
  description: '',
  status: 1,
  permission_ids: []
})

const rules = {
  code: [{ required: true, message: '请输入角色标识', trigger: 'blur' }],
  name: [{ required: true, message: '请输入角色名称', trigger: 'blur' }]
}

function openDialog(row) {
  isEdit.value = !!row
  if (row) {
    Object.assign(form, {
      id: row.id,
      code: row.code,
      name: row.name,
      description: row.description || '',
      status: row.status,
      permission_ids: (row.permissions || []).map(p => p.id)
    })
  }
  dialogVisible.value = true
}

function resetForm() {
  Object.assign(form, { id: null, code: '', name: '', description: '', status: 1, permission_ids: [] })
  formRef.value?.resetFields()
}

async function handleSubmit() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  submitLoading.value = true
  try {
    const data = {
      code: form.code,
      name: form.name,
      description: form.description,
      status: form.status,
      permission_ids: form.permission_ids
    }
    if (isEdit.value) {
      await roleApi.update(form.id, data)
      ElMessage.success('更新成功')
    } else {
      await roleApi.create(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } finally {
    submitLoading.value = false
  }
}

async function handleDelete(id) {
  await roleApi.remove(id)
  ElMessage.success('删除成功')
  fetchData()
}

onMounted(() => {
  fetchData()
  fetchPermissions()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.toolbar-card :deep(.el-card__body) {
  padding: 12px 20px;
}
</style>
