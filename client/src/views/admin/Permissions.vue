<template>
  <div class="page">
    <el-card class="toolbar-card">
      <el-row justify="space-between" align="middle">
        <span>共 {{ list.length }} 个权限</span>
        <el-button v-if="hasPerm('permission:write')" type="primary" @click="openDialog()">新增权限</el-button>
      </el-row>
    </el-card>

    <el-card class="table-card">
      <el-table :data="list" v-loading="loading" stripe border row-key="id">
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="code" label="权限标识" width="180" />
        <el-table-column prop="name" label="权限名称" width="140" />
        <el-table-column prop="group_name" label="分组" width="120">
          <template #default="{ row }">
            <el-tag size="small">{{ row.group_name || '未分组' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="description" label="描述" min-width="200" />
        <el-table-column prop="created_at" label="创建时间" width="170" />
        <el-table-column v-if="hasPerm('permission:write')" label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="openDialog(row)">编辑</el-button>
            <el-popconfirm title="确定要删除该权限吗？" @confirm="handleDelete(row.id)">
              <template #reference>
                <el-button link type="danger" size="small">删除</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 对话框 -->
    <el-dialog
      v-model="dialogVisible"
      :title="isEdit ? '编辑权限' : '新增权限'"
      width="480px"
      :close-on-click-modal="false"
      @closed="resetForm"
    >
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="权限标识" prop="code">
          <el-input v-model="form.code" :disabled="isEdit" placeholder="如：user:read" />
        </el-form-item>
        <el-form-item label="权限名称" prop="name">
          <el-input v-model="form.name" placeholder="如：查看用户" />
        </el-form-item>
        <el-form-item label="所属分组" prop="group_name">
          <el-input v-model="form.group_name" placeholder="如：用户管理" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" placeholder="权限描述" />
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
import { permissionApi } from '../../api'
import { useUserStore } from '../../stores/user'

const userStore = useUserStore()
function hasPerm(p) { return userStore.hasPermission(p) }

const list = ref([])
const loading = ref(false)

async function fetchData() {
  loading.value = true
  try {
    const res = await permissionApi.getList()
    list.value = res.data.list
  } finally {
    loading.value = false
  }
}

// ============ 表单 ============
const dialogVisible = ref(false)
const isEdit = ref(false)
const formRef = ref(null)
const submitLoading = ref(false)
const form = reactive({ id: null, code: '', name: '', group_name: '', description: '' })

const rules = {
  code: [{ required: true, message: '请输入权限标识', trigger: 'blur' }],
  name: [{ required: true, message: '请输入权限名称', trigger: 'blur' }],
  group_name: [{ required: true, message: '请输入所属分组', trigger: 'blur' }]
}

function openDialog(row) {
  isEdit.value = !!row
  if (row) {
    Object.assign(form, {
      id: row.id,
      code: row.code,
      name: row.name,
      group_name: row.group_name || '',
      description: row.description || ''
    })
  }
  dialogVisible.value = true
}

function resetForm() {
  Object.assign(form, { id: null, code: '', name: '', group_name: '', description: '' })
  formRef.value?.resetFields()
}

async function handleSubmit() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  submitLoading.value = true
  try {
    const data = { code: form.code, name: form.name, group_name: form.group_name, description: form.description }
    if (isEdit.value) {
      await permissionApi.update(form.id, data)
      ElMessage.success('更新成功')
    } else {
      await permissionApi.create(data)
      ElMessage.success('创建成功')
    }
    dialogVisible.value = false
    fetchData()
  } finally {
    submitLoading.value = false
  }
}

async function handleDelete(id) {
  await permissionApi.remove(id)
  ElMessage.success('删除成功')
  fetchData()
}

onMounted(fetchData)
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
