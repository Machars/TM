<template>
  <el-dialog
    :model-value="modelValue"
    :title="editing ? '编辑仓库' : '新建仓库'"
    width="520px"
    :close-on-click-modal="false"
    @update:model-value="$emit('update:modelValue', $event)"
    @closed="resetForm"
  >
    <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
      <el-form-item label="仓库名称" prop="name">
        <el-input v-model="form.name" placeholder="请输入仓库名称" maxlength="50" />
      </el-form-item>
      <el-form-item label="仓库编号" prop="code">
        <el-input v-model="form.code" placeholder="请输入唯一编号" maxlength="30" />
      </el-form-item>
      <el-form-item label="地址">
        <el-input v-model="form.location" placeholder="仓库位置（选填）" maxlength="100" />
      </el-form-item>
      <el-form-item label="描述">
        <el-input v-model="form.description" type="textarea" :rows="2" placeholder="仓库描述（选填）" maxlength="500" />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="$emit('update:modelValue', false)">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="handleSubmit">
        {{ editing ? '保存' : '创建' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { warehouseApi } from '../../api'

const props = defineProps({
  modelValue: { type: Boolean, default: false },
  editing: { type: Object, default: null }
})
const emit = defineEmits(['update:modelValue', 'saved'])

const formRef = ref(null)
const submitting = ref(false)
const form = reactive({ name: '', code: '', location: '', description: '' })

const rules = {
  name: [{ required: true, message: '请输入仓库名称', trigger: 'blur' }],
  code: [{ required: true, message: '请输入仓库编号', trigger: 'blur' }]
}

watch(() => props.modelValue, (val) => {
  if (val && props.editing) {
    form.name = props.editing.name
    form.code = props.editing.code
    form.location = props.editing.location || ''
    form.description = props.editing.description || ''
  }
})

function resetForm() {
  form.name = ''
  form.code = ''
  form.location = ''
  form.description = ''
  formRef.value?.resetFields()
}

async function handleSubmit() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    if (props.editing) {
      await warehouseApi.update(props.editing.id, { ...form })
      ElMessage.success('仓库已更新')
    } else {
      await warehouseApi.create({ ...form })
      ElMessage.success('仓库创建成功')
    }
    emit('saved')
    emit('update:modelValue', false)
  } catch { /* handled */ }
  finally { submitting.value = false }
}
</script>
