<template>
  <div class="shop-orders">
    <div class="so-topbar">
      <el-button text @click="$router.push('/shop')">
        <el-icon><ArrowLeft /></el-icon> 返回商城
      </el-button>
      <h2>📋 我的订单</h2>
      <el-radio-group v-model="filterStatus" size="small" @change="fetchOrders">
        <el-radio-button value="">全部</el-radio-button>
        <el-radio-button value="pending">待确认</el-radio-button>
        <el-radio-button value="confirmed">已确认</el-radio-button>
        <el-radio-button value="shipped">已发货</el-radio-button>
        <el-radio-button value="completed">已完成</el-radio-button>
        <el-radio-button value="cancelled">已取消</el-radio-button>
      </el-radio-group>
    </div>

    <div v-loading="loading" class="so-list">
      <el-empty v-if="orders.length === 0 && !loading" description="暂无订单" />

      <div v-for="o in orders" :key="o.id" class="so-card" @click="$router.push(`/shop/orders/${o.id}`)">
        <div class="soc-header">
          <span class="soc-order-no">{{ o.order_no }}</span>
          <div class="soc-tags">
            <el-tag v-if="o.payment_status === 'unpaid' && o.status === 'pending'" type="warning" size="small">待支付</el-tag>
            <el-tag v-else-if="o.payment_status === 'paid'" type="success" size="small">已支付</el-tag>
            <el-tag :type="statusType(o.status)" size="small">{{ statusLabel(o.status) }}</el-tag>
          </div>
        </div>
        <div class="soc-body">
          <span>共 {{ o.item_count }} 种商品</span>
          <span class="soc-amount">¥{{ (o.total_amount || 0).toFixed(2) }}</span>
        </div>
        <div class="soc-footer">
          <span class="soc-time">{{ o.created_at }}</span>
          <div class="soc-footer-right">
            <el-tag v-if="o.sales_order_no" size="small" type="info">关联销售单: {{ o.sales_order_no }}</el-tag>
            <el-button
              v-if="o.payment_status === 'unpaid' && o.status === 'pending'"
              type="warning"
              size="small"
              @click.stop="$router.push(`/shop/payment/${o.id}`)"
            >
              去支付
            </el-button>
          </div>
        </div>
      </div>
    </div>

    <!-- 分页 -->
    <div v-if="total > pageSize" class="so-pagination">
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="prev, pager, next"
        background
        @current-change="fetchOrders"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ArrowLeft } from '@element-plus/icons-vue'
import { shopApi } from '../../api'

const orders = ref([])
const loading = ref(false)
const page = ref(1)
const pageSize = ref(10)
const total = ref(0)
const filterStatus = ref('')

function statusLabel(status) {
  const map = { pending: '待确认', confirmed: '已确认', shipped: '已发货', completed: '已完成', cancelled: '已取消' }
  return map[status] || status
}
function statusType(status) {
  const map = { pending: 'info', confirmed: 'warning', shipped: '', completed: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

async function fetchOrders() {
  loading.value = true
  try {
    const res = await shopApi.getOrders({ page: page.value, pageSize: pageSize.value, status: filterStatus.value })
    orders.value = res.data.list || []
    total.value = res.data.total || 0
  } catch { /* */ } finally {
    loading.value = false
  }
}

onMounted(fetchOrders)
</script>

<style scoped>
.shop-orders { display: flex; flex-direction: column; gap: 12px; }
.so-topbar {
  display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.so-topbar h2 { margin: 0; font-size: 18px; }
.so-list { display: flex; flex-direction: column; gap: 12px; }
.so-card {
  background: #fff; border-radius: 8px; padding: 14px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  cursor: pointer; transition: box-shadow 0.2s;
}
.so-card:hover { box-shadow: 0 4px 16px rgba(0,0,0,0.1); }
.soc-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; }
.soc-order-no { font-weight: 600; font-size: 15px; color: #303133; }
.soc-tags { display: flex; align-items: center; gap: 6px; }
.soc-body { display: flex; justify-content: space-between; align-items: center; font-size: 14px; color: #606266; }
.soc-amount { font-size: 18px; font-weight: 700; color: #e6a23c; }
.soc-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
.soc-time { font-size: 12px; color: #909399; }
.soc-footer-right { display: flex; align-items: center; gap: 8px; }
.so-pagination { display: flex; justify-content: center; padding: 12px 0; }

@media (max-width: 768px) {
  .so-topbar { flex-direction: column; align-items: flex-start; }
  .so-topbar :deep(.el-radio-group) { display: flex; flex-wrap: wrap; }
}
</style>
