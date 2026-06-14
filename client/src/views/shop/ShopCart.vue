<template>
  <div class="shop-cart" v-loading="loading">
    <div class="sc-topbar">
      <el-button text @click="$router.push('/shop')">
        <el-icon><ArrowLeft /></el-icon> 继续购物
      </el-button>
      <h2>🛒 购物车</h2>
      <el-button v-if="cartItems.length > 0" text type="danger" @click="handleClear">
        清空购物车
      </el-button>
    </div>

    <div v-if="cartItems.length === 0 && !loading" class="empty-cart">
      <el-empty description="购物车是空的，去逛逛吧">
        <el-button type="primary" @click="$router.push('/shop')">去商城</el-button>
      </el-empty>
    </div>

    <div v-else class="sc-body">
      <!-- 商品列表 -->
      <div class="sc-items">
        <div v-for="(item, idx) in cartItems" :key="item.id" class="sc-item">
          <div class="sci-check">
            <el-checkbox v-model="checked[idx]" size="large" />
          </div>
          <div class="sci-img" @click="$router.push(`/shop/product/${item.product_id}`)">
            <img v-if="item.image_url" :src="item.image_url" :alt="item.product_name" />
            <div v-else class="img-placeholder">📷</div>
          </div>
          <div class="sci-info">
            <div class="sci-name" @click="$router.push(`/shop/product/${item.product_id}`)">
              {{ item.product_name }}
            </div>
            <div class="sci-meta">
              <el-tag v-if="item.brand_name" size="small">{{ item.brand_name }}</el-tag>
              <span v-if="item.model">{{ item.model }}</span>
              <span v-if="item.spec">· {{ item.spec }}</span>
            </div>
            <div class="sci-price">¥{{ (item.sale_price || 0).toFixed(2) }}</div>
          </div>
          <div class="sci-qty">
            <el-input-number
              v-model="item.quantity"
              :min="1"
              :max="Math.max(1, item.stock_qty)"
              :step="1"
              size="small"
              @change="handleQtyChange(item)"
            />
          </div>
          <div class="sci-subtotal">
            ¥{{ ((item.sale_price || 0) * item.quantity).toFixed(2) }}
          </div>
          <div class="sci-del">
            <el-button text type="danger" @click="handleRemove(item.id, idx)">删除</el-button>
          </div>
        </div>
      </div>

      <!-- 底部结算 -->
      <div v-if="cartItems.length > 0" class="sc-footer">
        <div class="scf-left">
          <el-checkbox v-model="allChecked" :indeterminate="isIndeterminate" @change="toggleAll" size="large">
            全选
          </el-checkbox>
          <span class="scf-summary">
            已选 <b>{{ checkedCount }}</b> 种商品，合计
          </span>
        </div>
        <div class="scf-right">
          <span class="scf-total">¥{{ totalAmount.toFixed(2) }}</span>
          <el-button
            type="primary"
            size="large"
            :disabled="checkedCount === 0"
            :loading="submitting"
            @click="showOrderDialog"
          >
            去结算
          </el-button>
        </div>
      </div>
    </div>

    <!-- 下单弹窗 -->
    <el-dialog v-model="orderVisible" title="确认订单信息" width="520px" :close-on-click-modal="false">
      <el-form :model="orderForm" label-width="80px">
        <el-form-item label="收货人" required>
          <el-input v-model="orderForm.receiver_name" placeholder="请输入收货人姓名" maxlength="20" />
        </el-form-item>
        <el-form-item label="联系电话" required>
          <el-input v-model="orderForm.receiver_phone" placeholder="请输入联系电话" maxlength="20" />
        </el-form-item>
        <el-form-item label="收货地址" required>
          <el-input v-model="orderForm.receiver_address" type="textarea" :rows="2" placeholder="请输入收货地址" maxlength="200" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="orderForm.remark" type="textarea" :rows="2" placeholder="订单备注（选填）" maxlength="200" />
        </el-form-item>
      </el-form>
      <div class="order-summary">
        <span>共 {{ checkedCount }} 种商品，合计：</span>
        <span class="order-total">¥{{ totalAmount.toFixed(2) }}</span>
      </div>
      <template #footer>
        <el-button @click="orderVisible = false">取消</el-button>
        <el-button type="primary" :loading="submitting" @click="handleSubmitOrder">提交订单</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { shopApi } from '../../api'

const router = useRouter()
const cartItems = ref([])
const checked = ref([])
const loading = ref(false)
const submitting = ref(false)
const orderVisible = ref(false)

const orderForm = ref({
  receiver_name: '',
  receiver_phone: '',
  receiver_address: '',
  remark: ''
})

// ---- computed ----
const checkedCount = computed(() => checked.value.filter(Boolean).length)
const isIndeterminate = computed(() => {
  const cnt = checkedCount.value
  return cnt > 0 && cnt < cartItems.value.length
})
const allChecked = computed({
  get: () => cartItems.value.length > 0 && checkedCount.value === cartItems.value.length,
  set: (val) => { for (let i = 0; i < checked.value.length; i++) checked.value[i] = val }
})

function toggleAll(ev) {
  for (let i = 0; i < checked.value.length; i++) checked.value[i] = ev
}

const totalAmount = computed(() => {
  let sum = 0
  for (let i = 0; i < cartItems.value.length; i++) {
    if (checked.value[i]) {
      const it = cartItems.value[i]
      sum += (it.sale_price || 0) * it.quantity
    }
  }
  return sum
})

// ---- data ----
async function fetchCart() {
  loading.value = true
  try {
    const res = await shopApi.getCartItems()
    cartItems.value = res.data || []
    checked.value = (cartItems.value).map(() => true)
  } catch {
    cartItems.value = []
  } finally {
    loading.value = false
  }
}

async function handleQtyChange(item) {
  try {
    await shopApi.updateCartItem(item.id, { quantity: item.quantity })
  } catch { /* */ }
}

async function handleRemove(ciId, idx) {
  try {
    await shopApi.removeCartItem(ciId)
    cartItems.value.splice(idx, 1)
    checked.value.splice(idx, 1)
    ElMessage.success('已移除')
  } catch { /* */ }
}

async function handleClear() {
  try {
    await ElMessageBox.confirm('确定清空购物车？', '提示', { type: 'warning' })
    await shopApi.clearCart()
    cartItems.value = []
    checked.value = []
    ElMessage.success('购物车已清空')
  } catch { /* cancelled */ }
}

function showOrderDialog() {
  if (checkedCount.value === 0) { ElMessage.warning('请先选择商品'); return }
  orderForm.value = { receiver_name: '', receiver_phone: '', receiver_address: '', remark: '' }
  orderVisible.value = true
}

async function handleSubmitOrder() {
  const f = orderForm.value
  if (!f.receiver_name) { ElMessage.warning('请填写收货人'); return }
  if (!f.receiver_phone) { ElMessage.warning('请填写联系电话'); return }
  if (!f.receiver_address) { ElMessage.warning('请填写收货地址'); return }

  // 收集选中的商品
  const selectedItems = []
  for (let i = 0; i < cartItems.value.length; i++) {
    if (checked.value[i]) {
      const it = cartItems.value[i]
      selectedItems.push({
        product_id: it.product_id,
        quantity: it.quantity,
        remark: ''
      })
    }
  }

  if (selectedItems.length === 0) { ElMessage.warning('请选择商品'); return }

  submitting.value = true
  try {
    const res = await shopApi.createOrder({
      receiver_name: f.receiver_name,
      receiver_phone: f.receiver_phone,
      receiver_address: f.receiver_address,
      remark: f.remark,
      items: selectedItems
    })
    ElMessage.success(`下单成功！订单号：${res.data.order_no}`)
    orderVisible.value = false
    router.push(`/shop/payment/${res.data.id}`)
  } catch { /* */ } finally {
    submitting.value = false
  }
}

onMounted(fetchCart)
</script>

<style scoped>
.shop-cart { display: flex; flex-direction: column; gap: 12px; }
.sc-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sc-topbar h2 { margin: 0; font-size: 18px; }
.empty-cart { padding: 60px 0; text-align: center; }
.sc-body { display: flex; flex-direction: column; gap: 12px; }
.sc-items {
  background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06); overflow: hidden;
}

/* ---- cart item ---- */
.sc-item {
  display: flex; align-items: center; gap: 12px;
  padding: 14px 16px; border-bottom: 1px solid #f0f0f0;
}
.sc-item:last-child { border-bottom: none; }
.sci-check { flex-shrink: 0; }
.sci-img {
  width: 80px; height: 80px; flex-shrink: 0;
  background: #f5f7fa; border-radius: 6px; overflow: hidden;
  cursor: pointer; display: flex; align-items: center; justify-content: center;
}
.sci-img img { width: 100%; height: 100%; object-fit: cover; }
.img-placeholder { font-size: 32px; color: #c0c4cc; }
.sci-info { flex: 1; min-width: 0; }
.sci-name { font-weight: 600; font-size: 14px; cursor: pointer; color: #303133;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sci-name:hover { color: #409eff; }
.sci-meta { font-size: 12px; color: #909399; margin-top: 4px; display: flex; gap: 4px; align-items: center; }
.sci-price { font-size: 16px; font-weight: 700; color: #e6a23c; margin-top: 4px; }
.sci-qty { flex-shrink: 0; }
.sci-subtotal { flex-shrink: 0; width: 90px; text-align: right; font-weight: 700; color: #e6a23c; font-size: 15px; }
.sci-del { flex-shrink: 0; }

/* ---- footer ---- */
.sc-footer {
  display: flex; justify-content: space-between; align-items: center;
  padding: 14px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  position: sticky; bottom: 0;
}
.scf-left { display: flex; align-items: center; gap: 12px; }
.scf-summary { font-size: 14px; color: #606266; }
.scf-right { display: flex; align-items: center; gap: 16px; }
.scf-total { font-size: 24px; font-weight: 700; color: #e6a23c; }

.order-summary { padding: 12px; background: #f5f7fa; border-radius: 6px; margin-top: 8px; display: flex; justify-content: space-between; }
.order-total { font-size: 20px; font-weight: 700; color: #e6a23c; }

@media (max-width: 768px) {
  .sc-item { flex-wrap: wrap; gap: 8px; padding: 10px; }
  .sci-img { width: 64px; height: 64px; }
  .sci-info { flex: 1 1 60%; }
  .sci-qty, .sci-subtotal { order: 1; }
  .sci-del { margin-left: auto; }
  .sc-footer { flex-direction: column; gap: 8px; padding: 10px 12px; }
  .scf-right { width: 100%; justify-content: space-between; }
  .scf-total { font-size: 20px; }
}
</style>
