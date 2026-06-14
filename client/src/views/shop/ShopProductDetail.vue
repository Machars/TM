<template>
  <div class="shop-detail" v-loading="loading">
    <div class="sd-topbar">
      <el-button text @click="$router.back()">
        <el-icon><ArrowLeft /></el-icon> 返回
      </el-button>
      <h2>{{ product?.name || '商品详情' }}</h2>
    </div>

    <div v-if="product" class="sd-body">
      <!-- 图片 + 基本信息 -->
      <div class="sd-hero">
        <div class="sd-image">
          <img v-if="product.image_url" :src="product.image_url" :alt="product.name" />
          <div v-else class="img-placeholder">📷</div>
        </div>
        <div class="sd-info">
          <h1 class="sd-name">{{ product.name }}</h1>
          <div class="sd-meta">
            <el-tag v-if="product.brand_name" size="small">{{ product.brand_name }}</el-tag>
            <span v-if="product.model">型号：{{ product.model }}</span>
            <span v-if="product.spec">规格：{{ product.spec }}</span>
            <span>单位：{{ product.unit || '件' }}</span>
          </div>

          <div class="sd-price-block">
            <span class="sd-price">¥{{ (product.sale_price || 0).toFixed(2) }}</span>
            <span class="sd-stock" :class="{ 'low': product.stock_qty > 0 && product.stock_qty < 10 }">
              库存 {{ product.stock_qty || 0 }}
              <el-tag v-if="product.stock_qty === 0" size="small" type="danger">暂时缺货</el-tag>
            </span>
          </div>

          <div v-if="product.shop_description" class="sd-desc">
            {{ product.shop_description }}
          </div>

          <!-- 购买 -->
          <div class="sd-actions">
            <el-input-number
              v-model="buyQty"
              :min="1"
              :max="Math.max(1, product.stock_qty)"
              :step="1"
              size="large"
            />
            <el-button
              type="primary"
              size="large"
              :disabled="product.stock_qty === 0"
              :loading="adding"
              @click="handleAddToCart"
            >
              🛒 加入购物车
            </el-button>
            <el-button
              type="success"
              size="large"
              :disabled="product.stock_qty === 0"
              :loading="buying"
              @click="handleBuyNow"
            >
              💳 立即购买
            </el-button>
          </div>
        </div>
      </div>

      <!-- 产品参数 -->
      <div v-if="params.length > 0" class="sd-section">
        <h3>产品参数</h3>
        <el-descriptions :column="2" border>
          <el-descriptions-item v-for="p in params" :key="p.id" :label="p.param_key">
            {{ p.param_value }}
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 库存分布 -->
      <div v-if="stocks.length > 0" class="sd-section">
        <h3>库存分布</h3>
        <el-table :data="stocks" size="small" style="max-width: 500px">
          <el-table-column prop="warehouse_name" label="仓库" />
          <el-table-column prop="quantity" label="库存" width="80" />
          <el-table-column prop="unit" label="单位" width="60" />
        </el-table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { shopApi } from '../../api'

const route = useRoute()
const router = useRouter()
const productId = route.params.productId

const product = ref(null)
const params = ref([])
const stocks = ref([])
const loading = ref(false)
const buyQty = ref(1)
const adding = ref(false)
const buying = ref(false)

async function fetchDetail() {
  loading.value = true
  try {
    const res = await shopApi.getProductDetail(productId)
    product.value = res.data
    params.value = res.data.params || []
    stocks.value = res.data.stocks || []
    buyQty.value = 1
  } catch {
    ElMessage.error('商品不存在或已下架')
    router.push('/shop')
  } finally {
    loading.value = false
  }
}

async function handleAddToCart() {
  adding.value = true
  try {
    await shopApi.addToCart({ product_id: product.value.id, quantity: buyQty.value })
    ElMessage.success('已加入购物车')
  } catch { /* handled */ } finally { adding.value = false }
}

async function handleBuyNow() {
  buying.value = true
  try {
    await shopApi.addToCart({ product_id: product.value.id, quantity: buyQty.value })
    router.push('/shop/cart')
  } catch { /* handled */ } finally { buying.value = false }
}

onMounted(fetchDetail)
</script>

<style scoped>
.shop-detail { display: flex; flex-direction: column; gap: 12px; }
.sd-topbar {
  display: flex; align-items: center; gap: 12px;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sd-topbar h2 { margin: 0; font-size: 18px; }
.sd-body {
  display: flex; flex-direction: column; gap: 16px;
}
.sd-hero {
  display: flex; gap: 24px;
  padding: 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sd-image {
  flex-shrink: 0; width: 360px; height: 360px;
  background: #f5f7fa; border-radius: 8px; overflow: hidden;
  display: flex; align-items: center; justify-content: center;
}
.sd-image img { width: 100%; height: 100%; object-fit: cover; }
.img-placeholder { font-size: 72px; color: #c0c4cc; }

.sd-info { flex: 1; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.sd-name { margin: 0; font-size: 22px; color: #303133; }
.sd-meta { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; font-size: 13px; color: #909399; }
.sd-price-block { display: flex; align-items: baseline; gap: 12px; }
.sd-price { font-size: 28px; font-weight: 700; color: #e6a23c; }
.sd-stock { font-size: 13px; color: #909399; }
.sd-stock.low { color: #e6a23c; }
.sd-desc { color: #606266; line-height: 1.6; background: #f5f7fa; padding: 12px; border-radius: 6px; }
.sd-actions { display: flex; gap: 12px; align-items: center; margin-top: 8px; }
.sd-section {
  padding: 16px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sd-section h3 { margin: 0 0 12px 0; font-size: 15px; }

@media (max-width: 768px) {
  .sd-hero { flex-direction: column; padding: 12px; }
  .sd-image { width: 100%; height: 280px; }
  .sd-actions { flex-wrap: wrap; }
  .sd-price { font-size: 22px; }
}
</style>
