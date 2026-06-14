<template>
  <div class="page">
    <el-card class="header-card">
      <div class="header-bar">
        <h3>📋 家族创建申请审批</h3>
        <el-button @click="router.push('/families')">返回家族列表</el-button>
      </div>
    </el-card>

    <el-card class="table-card">
      <el-form :inline="true" :model="query" size="default">
        <el-form-item label="状态">
          <el-select v-model="query.status" placeholder="全部" clearable @change="fetchData" style="width: 120px">
            <el-option label="待审批" value="pending" />
            <el-option label="已通过" value="approved" />
            <el-option label="已拒绝" value="rejected" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="fetchData">查询</el-button>
        </el-form-item>
      </el-form>

      <el-table :data="list" v-loading="loading" stripe border>
        <el-table-column prop="id" label="ID" width="60" />
        <el-table-column prop="nickname" label="申请人" width="120" />
        <el-table-column prop="username" label="用户名" width="120" />
        <el-table-column prop="message" label="申请说明" min-width="180" />
        <el-table-column prop="status" label="状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === 'pending' ? 'warning' : row.status === 'approved' ? 'success' : 'danger'" size="small">
              {{ row.status === 'pending' ? '待审批' : row.status === 'approved' ? '已通过' : '已拒绝' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="created_at" label="申请时间" width="170" />
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" size="small" @click="viewDetail(row)">查看详情</el-button>
            <template v-if="row.status === 'pending'">
              <el-button link type="success" size="small" @click="handleApprove(row, 'approved')">通过</el-button>
              <el-button link type="danger" size="small" @click="handleApprove(row, 'rejected')">拒绝</el-button>
            </template>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        class="pagination"
        v-model:current-page="query.page"
        v-model:page-size="query.pageSize"
        :total="total"
        layout="total, sizes, prev, pager, next"
        :page-sizes="[10, 20, 50]"
        @change="fetchData"
      />
    </el-card>

    <!-- 申请详情对话框 -->
    <el-dialog v-model="detailVisible" title="申请详情" width="650px">
      <template v-if="detailApp">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="申请人">{{ detailApp.nickname }} ({{ detailApp.username }})</el-descriptions-item>
          <el-descriptions-item label="申请时间">{{ detailApp.created_at }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="detailApp.status === 'pending' ? 'warning' : detailApp.status === 'approved' ? 'success' : 'danger'" size="small">
              {{ detailApp.status === 'pending' ? '待审批' : detailApp.status === 'approved' ? '已通过' : '已拒绝' }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="申请说明" :span="2">{{ detailApp.message }}</el-descriptions-item>
        </el-descriptions>

        <el-divider />

        <template v-if="detailParsed">
          <h4>家族基本信息</h4>
          <el-descriptions :column="1" border style="margin-bottom:16px">
            <el-descriptions-item label="家族名称">{{ detailParsed.name || '未填写' }}</el-descriptions-item>
            <el-descriptions-item label="简介">{{ detailParsed.description || '未填写' }}</el-descriptions-item>
          </el-descriptions>

          <h4>家族介绍</h4>
          <div class="detail-text">{{ detailParsed.introduction || '未填写' }}</div>

          <h4>历史渊源</h4>
          <div class="detail-text">{{ detailParsed.history || '未填写' }}</div>

          <h4>发展过程</h4>
          <div class="detail-text">{{ detailParsed.development || '未填写' }}</div>

          <h4>族规族训</h4>
          <div class="detail-text">{{ detailParsed.family_rules || '未填写' }}</div>
        </template>
        <el-empty v-else description="无法解析申请详情" :image-size="60" />
      </template>
      <template #footer>
        <el-button @click="detailVisible = false">关闭</el-button>
        <template v-if="detailApp?.status === 'pending'">
          <el-button type="success" @click="handleApprove(detailApp, 'approved')">通过</el-button>
          <el-button type="danger" @click="handleApprove(detailApp, 'rejected')">拒绝</el-button>
        </template>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { familyApi } from '../../api'

const router = useRouter()

const list = ref([])
const total = ref(0)
const loading = ref(false)

const query = reactive({
  page: 1,
  pageSize: 10,
  status: 'pending'
})

async function fetchData() {
  loading.value = true
  try {
    const res = await familyApi.getCreateApplications({
      page: query.page,
      pageSize: query.pageSize,
      status: query.status || undefined
    })
    list.value = res.data.list
    total.value = res.data.total
  } catch { /* handled */ }
  finally { loading.value = false }
}

// 查看详情
const detailVisible = ref(false)
const detailApp = ref(null)

const detailParsed = computed(() => {
  if (!detailApp.value?.detail) return null
  try {
    return JSON.parse(detailApp.value.detail)
  } catch { return null }
})

function viewDetail(row) {
  detailApp.value = row
  detailVisible.value = true
}

// 审批
async function handleApprove(row, action) {
  const actionLabel = action === 'approved' ? '通过' : '拒绝'
  try {
    await ElMessageBox.confirm(`确定${actionLabel}该创建申请吗？`, '审批确认', {
      type: action === 'approved' ? 'success' : 'warning',
      confirmButtonText: `确认${actionLabel}`
    })
    await familyApi.approveCreate(row.id, { action })
    ElMessage.success(action === 'approved' ? '已批准创建' : '已拒绝申请')
    detailVisible.value = false
    fetchData()
  } catch { /* cancelled */ }
}

onMounted(() => { fetchData() })
</script>

<style scoped>
.page { display: flex; flex-direction: column; gap: 16px; }
.header-card :deep(.el-card__body) { padding: 16px 20px; }
.header-bar { display: flex; justify-content: space-between; align-items: center; }
.header-bar h3 { margin: 0; }
.table-card :deep(.el-card__body) { padding: 20px; }
.pagination { margin-top: 16px; justify-content: flex-end; }
.detail-text { white-space: pre-wrap; background: #f5f7fa; padding: 12px 16px; border-radius: 4px; line-height: 1.6; margin-bottom: 16px; color: #333; }
h4 { margin: 16px 0 8px; }
</style>
