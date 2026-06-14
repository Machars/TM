<template>
  <div class="pay-page" v-loading="loading">
    <div class="pay-topbar">
      <el-button text @click="$router.push('/shop/orders')">
        <el-icon><ArrowLeft /></el-icon> 返回订单列表
      </el-button>
      <h2>💳 确认支付</h2>
      <div></div>
    </div>

    <div v-if="order" class="pay-body">
      <!-- 订单摘要 -->
      <div class="pay-section">
        <h3>订单信息</h3>
        <div class="pay-summary">
          <div class="pay-summary-row">
            <span class="pay-label">订单号</span>
            <span class="pay-value">{{ order.order_no }}</span>
          </div>
          <div class="pay-summary-row">
            <span class="pay-label">商品数量</span>
            <span class="pay-value">{{ items.length }} 种</span>
          </div>
          <div class="pay-summary-row pay-summary-total">
            <span class="pay-label">应付金额</span>
            <span class="pay-amount">¥{{ (order.total_amount || 0).toFixed(2) }}</span>
          </div>
        </div>
      </div>

      <!-- 支付方式选择 -->
      <div class="pay-section">
        <h3>选择支付方式</h3>
        <el-radio-group v-model="selectedMethod" class="pay-methods">
          <el-radio
            v-for="m in paymentMethods"
            :key="m.value"
            :value="m.value"
            class="pay-method-card"
            :class="{ 'is-selected': selectedMethod === m.value }"
          >
            <div class="pm-icon">{{ m.icon }}</div>
            <div class="pm-info">
              <div class="pm-name">{{ m.label }}</div>
              <div class="pm-desc">{{ m.desc }}</div>
            </div>
          </el-radio>
        </el-radio-group>
      </div>

      <!-- 操作按钮 -->
      <div class="pay-actions">
        <el-button
          size="large"
          @click="handleCancel"
          :disabled="submitting"
        >
          取消订单
        </el-button>
        <el-button
          type="success"
          size="large"
          :loading="submitting"
          @click="handlePay"
        >
          💰 确认支付 ¥{{ (order.total_amount || 0).toFixed(2) }}
        </el-button>
      </div>
    </div>

    <div v-else-if="!loading" class="pay-empty">
      <el-empty description="订单不存在" />
      <el-button type="primary" @click="$router.push('/shop/orders')">返回订单列表</el-button>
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
const submitting = ref(false)
const selectedMethod = ref('wechat')

const paymentMethods = [
  { value: 'wechat', label: '微信支付', icon: '💚', desc: '模拟微信支付' },
  { value: 'alipay', label: '支付宝', icon: '💙', desc: '模拟支付宝支付' },
  { value: 'bank_transfer', label: '银行卡转账', icon: '🏦', desc: '模拟银行卡转账' },
  { value: 'cash', label: '现金', icon: '💵', desc: '线下现金支付' },
  { value: 'family_balance', label: '家族余额', icon: '🏰', desc: '使用家族基金余额支付' }
]

async function fetchOrder() {
  loading.value = true
  try {
    const res = await shopApi.getOrderDetail(orderId)
    const data = res.data
    // 已支付的订单直接跳转详情
    if (data.payment_status !== 'unpaid' || data.status !== 'pending') {
      ElMessage.warning('该订单已支付或状态异常，即将跳转')
      router.replace(`/shop/orders/${orderId}`)
      return
    }
    order.value = data
    items.value = data.items || []
  } catch {
    ElMessage.error('订单不存在')
    router.push('/shop/orders')
  } finally {
    loading.value = false
  }
}

async function handlePay() {
  submitting.value = true
  try {
    const res = await shopApi.payOrder(orderId, { method: selectedMethod.value })
    ElMessage.success(res.message || '支付成功！')
    router.replace(`/shop/orders/${orderId}`)
  } catch {
    // error handled by interceptor
  } finally {
    submitting.value = false
  }
}

async function handleCancel() {
  try {
    await ElMessageBox.confirm('确定取消此订单？', '提示', { type: 'warning' })
    await shopApi.cancelOrder(orderId)
    ElMessage.success('订单已取消')
    router.push('/shop/orders')
  } catch { /* cancelled */ }
}

onMounted(fetchOrder)
</script>

<style scoped>
.pay-page { display: flex; flex-direction: column; gap: 12px; }
.pay-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.pay-topbar h2 { margin: 0; font-size: 18px; }
.pay-body { display: flex; flex-direction: column; gap: 12px; }
.pay-section {
  padding: 16px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.pay-section h3 { margin: 0 0 12px 0; font-size: 15px; }

.pay-summary { display: flex; flex-direction: column; gap: 8px; }
.pay-summary-row { display: flex; justify-content: space-between; align-items: center; }
.pay-label { font-size: 14px; color: #606266; }
.pay-value { font-size: 14px; color: #303133; font-weight: 500; }
.pay-summary-total { padding-top: 10px; border-top: 1px dashed #e4e7ed; margin-top: 4px; }
.pay-amount { font-size: 22px; font-weight: 700; color: #e6a23c; }

.pay-methods { display: flex; flex-direction: column; gap: 10px; width: 100%; }
.pay-method-card {
  display: flex !important; align-items: center; gap: 12px;
  padding: 14px 16px; border: 2px solid #ebeef5; border-radius: 10px;
  margin-right: 0 !important; width: 100%; height: auto !important;
  transition: border-color 0.2s, background 0.2s; cursor: pointer;
}
.pay-method-card.is-selected {
  border-color: #67c23a; background: #f0f9eb;
}
.pm-icon { font-size: 28px; flex-shrink: 0; }
.pm-info { display: flex; flex-direction: column; gap: 2px; }
.pm-name { font-size: 15px; font-weight: 600; color: #303133; }
.pm-desc { font-size: 12px; color: #909399; }

.pay-actions {
  display: flex; justify-content: flex-end; gap: 12px;
  padding: 16px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.pay-empty { display: flex; flex-direction: column; align-items: center; gap: 16px; padding: 60px 0; }

@media (max-width: 768px) {
  .pay-topbar { flex-direction: column; align-items: flex-start; gap: 8px; padding: 10px 14px; }
  .pay-topbar h2 { font-size: 16px; }
  .pay-section { padding: 12px 14px; }
  .pay-method-card { padding: 12px 14px; }
  .pay-actions { flex-direction: column-reverse; gap: 8px; }
  .pay-actions .el-button { width: 100%; }
}
</style>
