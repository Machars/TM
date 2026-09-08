<template>
  <div class="ann-page">
    <div class="toolbar mb-16">
      <span class="text-secondary">共 {{ total }} 条公告</span>
      <el-button v-if="canManage" type="primary" @click="openAddDialog">📢 发布公告</el-button>
    </div>

    <div v-loading="loading">
      <div v-for="ann in list" :key="ann.id" class="ann-card">
        <div class="ann-header">
          <div class="ann-title-row">
            <el-tag v-if="ann.is_pinned" type="danger" size="small">置顶</el-tag>
            <h4 class="ann-title">{{ ann.title }}</h4>
          </div>
          <div class="ann-meta">
            <span>{{ ann.publisher_nickname || '系统' }}</span>
            <span>{{ ann.created_at }}</span>
          </div>
        </div>
        <div class="ann-body" v-html="safeHtml(ann.content)"></div>
        <div class="ann-footer" v-if="canEditAnn(ann)">
          <el-button text type="primary" size="small" @click="openEditDialog(ann)">编辑</el-button>
          <el-button text type="danger" size="small" @click="handleDelete(ann.id)">删除</el-button>
        </div>
      </div>
      <el-empty v-if="list.length === 0" description="暂无公告" :image-size="80" />
    </div>

    <div class="mt-16 flex-end" v-if="total > pageSize">
      <el-pagination
        v-model:current-page="page" v-model:page-size="pageSize"
        :total="total" layout="prev, pager, next" background small
        @change="fetchList"
      />
    </div>

    <!-- 发布/编辑对话框 -->
    <el-dialog v-model="visible" :title="editing ? '编辑公告' : '发布公告'" width="550px" :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="80px">
        <el-form-item label="标题" prop="title">
          <el-input v-model="form.title" placeholder="公告标题" maxlength="100" />
        </el-form-item>
        <el-form-item label="内容" prop="content">
          <RichTextEditor v-model="form.content" placeholder="公告内容…（支持加粗/标题/列表/链接）" />
        </el-form-item>
        <el-form-item label="置顶">
          <el-switch v-model="form.is_pinned" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="submitForm">{{ editing ? '保存' : '发布' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, inject, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { familyApi } from '../../api'
import { useUserStore } from '../../stores/user'
import { safeHtml } from '../../utils/sanitizeHtml'
import RichTextEditor from '../../components/family/RichTextEditor.vue'

const props = defineProps({
  family: Object,
  myMember: Object,
  refreshFamily: Function,
  refreshMyMember: Function
})

const userStore = useUserStore()
const familyId = inject('familyId')

const list = ref([])
const loading = ref(false)
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)

const canManage = computed(() => {
  if (!props.myMember) return false
  // 与后端一致：发布公告仅族长/长老（管理员在后端放行，但通常不在家族成员名单中）
  return ['owner', 'elder'].includes(props.myMember.position)
})

// 行级可编辑：发布者本人 / 族长 / 管理员（与后端 updateAnnouncement/deleteAnnouncement 口径一致）
function canEditAnn(ann) {
  if (userStore.roleCode === 'admin') return true
  if (!props.myMember) return false
  if (props.myMember.position === 'owner') return true
  return Number(ann.publisher_id) === Number(props.myMember.user_id)
}

async function fetchList() {
  loading.value = true
  try {
    const res = await familyApi.getAnnouncements(familyId.value, { page: page.value, pageSize: pageSize.value })
    list.value = res.data.list || []
    total.value = res.data.total || 0
  } catch { /* ignore */ }
  finally { loading.value = false }
}

const visible = ref(false)
const editing = ref(false)
const editingId = ref(null)
const submitting = ref(false)
const formRef = ref(null)
const form = reactive({ title: '', content: '', is_pinned: false })
const rules = {
  title: [{ required: true, message: '请输入标题', trigger: 'blur' }],
  content: [{
    validator: (rule, value, cb) => {
      const text = String(value || '').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
      if (!text) cb(new Error('请输入内容'))
      else cb()
    },
    trigger: 'blur'
  }]
}

function openAddDialog() {
  editing.value = false
  editingId.value = null
  form.title = ''
  form.content = ''
  form.is_pinned = false
  visible.value = true
}

function openEditDialog(row) {
  editing.value = true
  editingId.value = row.id
  form.title = row.title
  form.content = row.content
  form.is_pinned = !!row.is_pinned
  visible.value = true
}

async function submitForm() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  submitting.value = true
  try {
    if (editing.value) {
      await familyApi.updateAnnouncement(familyId.value, editingId.value, { ...form })
      ElMessage.success('公告已更新')
    } else {
      await familyApi.createAnnouncement(familyId.value, { ...form })
      ElMessage.success('公告已发布')
    }
    visible.value = false
    fetchList()
  } catch { /* handled */ }
  finally { submitting.value = false }
}

async function handleDelete(id) {
  try {
    await ElMessageBox.confirm('确定删除该公告吗？', '提示', { type: 'warning' })
    await familyApi.deleteAnnouncement(familyId.value, id)
    ElMessage.success('公告已删除')
    fetchList()
  } catch { /* cancelled */ }
}

onMounted(() => { fetchList() })
</script>

<style scoped>
.ann-page { width: 100%; }
.mb-16 { margin-bottom: 16px; }
.mt-16 { margin-top: 16px; }
.flex-end { display: flex; justify-content: flex-end; }
.text-secondary { color: #909399; }
.toolbar { display: flex; justify-content: space-between; align-items: center; }

.ann-card {
  padding: 16px 20px; margin-bottom: 12px;
  background: #fff; border-radius: 8px;
  border: 1px solid #ebeef5; transition: box-shadow 0.2s;
}
.ann-card:hover { box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
.ann-header { margin-bottom: 10px; }
.ann-title-row { display: flex; align-items: center; gap: 8px; }
.ann-title { margin: 0; font-size: 16px; }
.ann-meta { display: flex; gap: 16px; color: #c0c4cc; font-size: 12px; margin-top: 6px; }
.ann-body { color: #606266; line-height: 1.8; white-space: pre-wrap; }
.ann-footer { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; padding-top: 10px; border-top: 1px solid #ebeef5; }
</style>