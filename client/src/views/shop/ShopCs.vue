<template>
  <div class="shop-cs">
    <div class="scs-topbar">
      <el-button text @click="$router.push('/shop')">
        <el-icon><ArrowLeft /></el-icon> 返回商城
      </el-button>
      <h2>💬 客服中心</h2>
      <el-button type="primary" @click="showCreate = true">
        <el-icon><Plus /></el-icon> 新建咨询
      </el-button>
    </div>

    <div v-loading="loading" class="scs-list">
      <div v-if="sessions.length === 0 && !loading" class="empty-hint">
        <el-empty description="暂无咨询记录">
          <el-button type="primary" @click="showCreate = true">开始咨询</el-button>
        </el-empty>
      </div>
      <div
        v-for="s in sessions"
        :key="s.id"
        class="scs-card"
        @click="$router.push(`/shop/cs/${s.id}`)"
      >
        <div class="scs-card-left">
          <div class="scs-card-subject">{{ s.subject || '商城咨询' }}</div>
          <div class="scs-card-lastmsg">{{ s.last_message || '暂无消息' }}</div>
          <div class="scs-card-meta">
            <span>{{ s.created_at }}</span>
            <span v-if="s.source === 'order_detail' && s.order_id"> · 订单 #{{ s.order_id }}</span>
          </div>
        </div>
        <div class="scs-card-right">
          <el-tag :type="statusTag(s.status)" size="small">{{ statusLabel(s.status) }}</el-tag>
          <el-badge v-if="s.customer_unread > 0" :value="s.customer_unread" :max="99" />
          <el-icon v-else-if="s.status !== 'closed'" style="color:#909399"><ArrowRight /></el-icon>
        </div>
      </div>
    </div>

    <!-- 新建咨询对话框 -->
    <el-dialog v-model="showCreate" title="新建咨询" width="460px" :close-on-click-modal="false">
      <el-form :model="form" label-width="80px">
        <el-form-item label="咨询主题">
          <el-input v-model="form.subject" placeholder="请简要描述您的问题" maxlength="100" show-word-limit />
        </el-form-item>
        <el-form-item label="来源">
          <el-radio-group v-model="form.source">
            <el-radio value="shop_home">商城首页</el-radio>
            <el-radio value="order_detail">订单咨询</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.source === 'order_detail'" label="关联订单">
          <el-select v-model="form.order_id" placeholder="选择订单（可选）" clearable filterable style="width:100%">
            <el-option
              v-for="o in recentOrders"
              :key="o.id"
              :label="`${o.order_no} (${statusLabel(o.status)})`"
              :value="o.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showCreate = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="handleCreate">发起咨询</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, ArrowRight, Plus } from '@element-plus/icons-vue'
import { shopApi } from '../../api'

const router = useRouter()

const sessions = ref([])
const loading = ref(false)
const showCreate = ref(false)
const creating = ref(false)
const recentOrders = ref([])

const form = reactive({
  subject: '',
  source: 'shop_home',
  order_id: null
})

function statusLabel(status) {
  const map = { waiting: '等待客服', active: '对话中', closed: '已关闭', cancelled: '已取消' }
  return map[status] || status
}
function statusTag(status) {
  const map = { waiting: 'warning', active: 'success', closed: 'info', cancelled: 'danger' }
  return map[status] || 'info'
}

async function fetchSessions() {
  loading.value = true
  try {
    const res = await shopApi.getCsSessions()
    sessions.value = res.data || []
  } catch { /* */ } finally {
    loading.value = false
  }
}

async function fetchRecentOrders() {
  try {
    const res = await shopApi.getOrders({ pageSize: 20 })
    recentOrders.value = res.data.list || []
  } catch { recentOrders.value = [] }
}

async function handleCreate() {
  if (!form.subject.trim()) {
    ElMessage.warning('请输入咨询主题')
    return
  }
  creating.value = true
  try {
    const res = await shopApi.createCsSession({
      subject: form.subject.trim(),
      source: form.source,
      order_id: form.source === 'order_detail' ? form.order_id : undefined
    })
    showCreate.value = false
    form.subject = ''
    form.source = 'shop_home'
    form.order_id = null
    router.push(`/shop/cs/${res.data.id}`)
  } catch (e) {
    if (e.response?.data?.error) {
      ElMessage.warning(e.response.data.error)
    }
  } finally {
    creating.value = false
  }
}

onMounted(() => {
  fetchSessions()
  fetchRecentOrders()
})
</script>

<style scoped>
.shop-cs { display: flex; flex-direction: column; gap: 16px; }
.scs-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.scs-topbar h2 { margin: 0; font-size: 18px; }

.scs-list {
  display: flex; flex-direction: column; gap: 10px;
}
.scs-card {
  display: flex; justify-content: space-between; align-items: center;
  padding: 16px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  cursor: pointer; transition: box-shadow 0.2s;
}
.scs-card:hover { box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
.scs-card-left { flex: 1; min-width: 0; }
.scs-card-subject { font-size: 15px; font-weight: 600; color: #303133; margin-bottom: 4px; }
.scs-card-lastmsg { font-size: 13px; color: #909399; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-bottom: 4px; }
.scs-card-meta { font-size: 12px; color: #c0c4cc; }
.scs-card-right { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; margin-left: 16px; }
.empty-hint { padding: 60px 0; }
</style>
