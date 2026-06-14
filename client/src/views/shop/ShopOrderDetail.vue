<template>
  <div class="shop-od" v-loading="loading">
    <div class="sod-topbar">
      <el-button text @click="$router.push('/shop/orders')">
        <el-icon><ArrowLeft /></el-icon> 返回订单列表
      </el-button>
      <h2>{{ order?.order_no || '订单详情' }}</h2>
      <div style="display:flex;align-items:center;gap:12px">
        <el-tag v-if="order" :type="statusType(order.status)" size="large">{{ statusLabel(order.status) }}</el-tag>
        <el-button
          v-if="order"
          type="primary"
          size="small"
          @click="handleContactCs"
        >
          联系客服
        </el-button>
        <el-button
          v-if="order && order.status === 'pending'"
          type="danger"
          size="small"
          :loading="cancelling"
          @click="handleCancel"
        >
          取消订单
        </el-button>
      </div>
    </div>

    <div v-if="order" class="sod-body">
    <!-- 订单信息 -->
    <div class="sod-section">
      <h3>订单信息</h3>
      <el-descriptions :column="2" border>
        <el-descriptions-item label="订单号">{{ order.order_no }}</el-descriptions-item>
        <el-descriptions-item label="状态">{{ statusLabel(order.status) }}</el-descriptions-item>
        <el-descriptions-item label="支付状态">
          <el-tag v-if="order.payment_status === 'paid'" type="success">{{ paymentMethodLabel(order.payment_method) }}</el-tag>
          <el-tag v-else-if="order.payment_status === 'unpaid'" type="warning">待支付</el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
        <el-descriptions-item label="支付时间">{{ order.payment_time || '-' }}</el-descriptions-item>
        <el-descriptions-item label="收货人">{{ order.receiver_name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="联系电话">{{ order.receiver_phone || '-' }}</el-descriptions-item>
        <el-descriptions-item label="收货地址" :span="2">{{ order.receiver_address || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="2">{{ order.remark || '-' }}</el-descriptions-item>
        <el-descriptions-item label="创建时间">{{ order.created_at }}</el-descriptions-item>
        <el-descriptions-item label="关联销售单">
          <el-tag v-if="order.sales_order_no" type="info">{{ order.sales_order_no }}</el-tag>
          <span v-else>-</span>
        </el-descriptions-item>
      </el-descriptions>
    </div>

      <!-- 商品明细 -->
      <div class="sod-section">
        <h3>商品明细</h3>
        <el-table :data="items" stripe size="small">
          <el-table-column label="#" type="index" width="50" />
          <el-table-column label="商品" min-width="180">
            <template #default="{ row }">
              <div style="display:flex;align-items:center;gap:8px">
                <img v-if="row.image_url" :src="row.image_url" style="width:48px;height:48px;object-fit:cover;border-radius:4px" />
                <div>
                  <div style="font-weight:500">{{ row.product_name }}</div>
                  <div style="font-size:11px;color:#909399">{{ row.brand_name || '' }} {{ row.model || '' }} {{ row.spec || '' }}</div>
                </div>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="单价" width="100" align="right">
            <template #default="{ row }">¥{{ (row.unit_price || 0).toFixed(2) }}</template>
          </el-table-column>
          <el-table-column label="数量" width="80" align="center">
            <template #default="{ row }">{{ row.quantity }} {{ row.unit }}</template>
          </el-table-column>
          <el-table-column label="小计" width="110" align="right">
            <template #default="{ row }">
              <span style="color:#e6a23c;font-weight:700">¥{{ ((row.unit_price || 0) * row.quantity).toFixed(2) }}</span>
            </template>
          </el-table-column>
        </el-table>
        <div class="sod-total">
          订单总额：<span>¥{{ (order.total_amount || 0).toFixed(2) }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { shopApi } from '../../api'

const route = useRoute()
const router = useRouter()
const orderId = route.params.orderId

const order = ref(null)
const items = ref([])
const loading = ref(false)
const cancelling = ref(false)

function statusLabel(status) {
  const map = { pending: '待确认', confirmed: '已确认', shipped: '已发货', completed: '已完成', cancelled: '已取消' }
  return map[status] || status
}
function paymentMethodLabel(method) {
  const map = { wechat: '微信支付', alipay: '支付宝', bank_transfer: '银行卡转账', cash: '现金', family_balance: '家族余额' }
  return map[method] || method || '-'
}
function statusType(status) {
  const map = { pending: 'info', confirmed: 'warning', shipped: '', completed: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

async function fetchOrder() {
  loading.value = true
  try {
    const res = await shopApi.getOrderDetail(orderId)
    order.value = res.data
    items.value = res.data.items || []
  } catch {
    ElMessage.error('订单不存在')
    router.push('/shop/orders')
  } finally {
    loading.value = false
  }
}

async function handleCancel() {
  try {
    await ElMessageBox.confirm('确定取消此订单？', '提示', { type: 'warning' })
    await shopApi.cancelOrder(orderId)
    ElMessage.success('订单已取消')
    await fetchOrder()
  } catch { /* */ }
}

async function handleContactCs() {
  try {
    const res = await shopApi.createCsSession({
      source: 'order_detail',
      order_id: Number(orderId),
      subject: `订单咨询 — ${order.value?.order_no || ''}`
    })
    router.push(`/shop/cs/${res.data.id}`)
  } catch (e) {
    if (e.response?.data?.error) {
      ElMessage.warning(e.response.data.error)
    } else {
      ElMessage.error('发起客服失败')
    }
  }
}

onMounted(fetchOrder)
</script>

<style scoped>
.shop-od { display: flex; flex-direction: column; gap: 12px; }
.sod-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sod-topbar h2 { margin: 0; font-size: 18px; }
.sod-body { display: flex; flex-direction: column; gap: 12px; }
.sod-section {
  padding: 16px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sod-section h3 { margin: 0 0 12px 0; font-size: 15px; }
.sod-total { text-align: right; padding-top: 12px; font-size: 16px; color: #303133; }
.sod-total span { font-size: 22px; font-weight: 700; color: #e6a23c; }
</style>
