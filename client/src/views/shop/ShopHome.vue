<template>
  <div class="shop-home">
    <!-- 顶栏 -->
    <div class="shop-topbar">
      <h2>🏪 网上商城</h2>
      <div class="shop-topbar-actions">
        <el-badge :value="cartCount" :hidden="cartCount === 0" :max="99">
          <el-button circle @click="$router.push('/shop/cart')">
            <el-icon><ShoppingCart /></el-icon>
          </el-button>
        </el-badge>
        <el-button @click="$router.push('/shop/orders')">我的订单</el-button>
      </div>
    </div>

    <!-- 搜索栏 -->
    <div class="shop-search">
      <el-input
        v-model="keyword"
        placeholder="搜索商品名称、型号..."
        clearable
        @keyup.enter="handleSearch"
        @clear="handleSearch"
      >
        <template #prefix>
          <el-icon><Search /></el-icon>
        </template>
      </el-input>
      <el-button type="primary" @click="handleSearch">搜索</el-button>
    </div>

    <!-- 商品网格 -->
    <div v-loading="loading" class="shop-grid">
      <div v-if="products.length === 0 && !loading" class="empty-hint">
        <el-empty description="暂无商品上架" />
      </div>
      <div
        v-for="p in products"
        :key="p.id"
        class="shop-card"
        @click="$router.push(`/shop/product/${p.id}`)"
      >
        <div class="shop-card-img">
          <img v-if="p.image_url" :src="p.image_url" :alt="p.name" />
          <div v-else class="img-placeholder">📷</div>
        </div>
        <div class="shop-card-body">
          <div class="shop-card-name">{{ p.name }}</div>
          <div class="shop-card-info">
            <span v-if="p.brand_name" class="brand-tag">{{ p.brand_name }}</span>
            <span v-if="p.model">{{ p.model }}</span>
            <span v-if="p.spec"> · {{ p.spec }}</span>
          </div>
          <div class="shop-card-footer">
            <span class="price">¥{{ (p.sale_price || 0).toFixed(2) }}</span>
            <span class="stock" :class="{ 'low-stock': p.stock_qty > 0 && p.stock_qty < 10 }">
              库存 {{ p.stock_qty || 0 }}
              <el-tag v-if="p.stock_qty === 0" size="small" type="danger">缺货</el-tag>
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- 分页 -->
    <div v-if="total > pageSize" class="shop-pagination">
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="prev, pager, next"
        background
        @current-change="fetchProducts"
      />
    </div>
    <!-- 客服悬浮按钮 -->
    <div class="cs-float-btn" @click="$router.push('/shop/cs')">
      <el-icon :size="24"><ChatDotRound /></el-icon>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { Search, ShoppingCart, ChatDotRound } from '@element-plus/icons-vue'
import { shopApi } from '../../api'

const keyword = ref('')
const products = ref([])
const loading = ref(false)
const page = ref(1)
const pageSize = ref(12)
const total = ref(0)
const cartCount = ref(0)

async function fetchProducts() {
  loading.value = true
  try {
    const res = await shopApi.getProducts({ keyword: keyword.value, page: page.value, pageSize: pageSize.value })
    products.value = res.data.list || []
    total.value = res.data.total || 0
  } catch { /* handled */ } finally {
    loading.value = false
  }
}

async function fetchCartCount() {
  try {
    const res = await shopApi.getCartItems()
    cartCount.value = (res.data || []).length
  } catch { cartCount.value = 0 }
}

function handleSearch() {
  page.value = 1
  fetchProducts()
}

onMounted(() => {
  fetchProducts()
  fetchCartCount()
})
</script>

<style scoped>
.shop-home { display: flex; flex-direction: column; gap: 16px; }

.shop-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 16px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.shop-topbar h2 { margin: 0; font-size: 20px; }
.shop-topbar-actions { display: flex; gap: 8px; align-items: center; }

.shop-search {
  display: flex; gap: 10px;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.shop-search .el-input { flex: 1; max-width: 400px; }

.shop-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 16px;
}
.shop-card {
  background: #fff; border-radius: 8px; overflow: hidden;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  cursor: pointer; transition: transform 0.2s, box-shadow 0.2s;
}
.shop-card:hover { transform: translateY(-2px); box-shadow: 0 4px 16px rgba(0,0,0,0.1); }

.shop-card-img {
  width: 100%; height: 180px; background: #f5f7fa;
  display: flex; align-items: center; justify-content: center;
  overflow: hidden;
}
.shop-card-img img { width: 100%; height: 100%; object-fit: cover; }
.img-placeholder { font-size: 48px; color: #c0c4cc; }

.shop-card-body { padding: 12px; display: flex; flex-direction: column; gap: 6px; }
.shop-card-name { font-weight: 600; font-size: 15px; color: #303133; line-height: 1.3;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.shop-card-info { font-size: 12px; color: #909399; display: flex; gap: 4px; flex-wrap: wrap; }
.brand-tag { color: #409eff; font-weight: 500; }
.shop-card-footer { display: flex; justify-content: space-between; align-items: center; margin-top: 4px; }
.price { font-size: 18px; font-weight: 700; color: #e6a23c; }
.stock { font-size: 12px; color: #909399; }
.low-stock { color: #e6a23c; font-weight: 500; }

.empty-hint { grid-column: 1 / -1; padding: 60px 0; }

.shop-pagination { display: flex; justify-content: center; padding: 16px 0; }

@media (max-width: 768px) {
  .shop-grid { grid-template-columns: repeat(2, 1fr); gap: 8px; }
  .shop-card-img { height: 140px; }
  .shop-card-body { padding: 8px; }
  .shop-card-name { font-size: 13px; }
  .price { font-size: 15px; }
  .shop-search { flex-direction: column; padding: 10px 14px; }
  .shop-search .el-input { max-width: 100%; }
}

.cs-float-btn {
  position: fixed; bottom: 80px; right: 24px; z-index: 999;
  width: 52px; height: 52px; border-radius: 50%;
  background: #409eff; color: #fff;
  display: flex; align-items: center; justify-content: center;
  cursor: pointer; box-shadow: 0 4px 16px rgba(64, 158, 255, 0.4);
  transition: transform 0.2s, box-shadow 0.2s;
}
.cs-float-btn:hover { transform: scale(1.1); box-shadow: 0 6px 20px rgba(64, 158, 255, 0.55); }
</style>
