<template>
  <div class="shop-admin">
    <div class="sa-topbar">
      <h2>🏪 商城管理 - 商品上架</h2>
      <el-button @click="$router.push('/admin/warehouse/products')">产品管理</el-button>
    </div>

    <!-- 搜索 -->
    <div class="sa-search">
      <el-input
        v-model="keyword"
        placeholder="搜索产品名称/型号"
        clearable
        @keyup.enter="handleSearch"
        @clear="handleSearch"
        style="max-width: 320px"
      />
      <el-button @click="handleSearch">搜索</el-button>
    </div>

    <!-- 表格 -->
    <div class="sa-table-wrap">
      <el-table v-loading="loading" :data="products" stripe>
        <el-table-column label="上架" width="80" align="center">
          <template #default="{ row }">
            <el-switch
              :model-value="row.on_shelf === 1"
              @change="(val) => handleToggleShelf(row, val)"
            />
          </template>
        </el-table-column>
        <el-table-column label="产品信息" min-width="200">
          <template #default="{ row }">
            <div style="display:flex;align-items:center;gap:8px">
              <img v-if="row.image_url" :src="row.image_url" style="width:48px;height:48px;object-fit:cover;border-radius:4px" />
              <div>
                <div style="font-weight:500">{{ row.name }}</div>
                <div style="font-size:11px;color:#909399">
                  <span v-if="row.brand_name">{{ row.brand_name }} · </span>
                  {{ row.model || '-' }} · {{ row.spec || '-' }}
                </div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="分类" width="100">
          <template #default="{ row }">{{ row.category_name || '-' }}</template>
        </el-table-column>
        <el-table-column label="库存" width="80" align="center">
          <template #default="{ row }">
            <span :style="{ color: row.stock_qty === 0 ? '#f56c6c' : '' }">{{ row.stock_qty || 0 }}</span>
          </template>
        </el-table-column>
        <el-table-column label="售价 ¥" width="140" align="right">
          <template #default="{ row }">
            <el-input-number
              :model-value="row.sale_price || 0"
              :min="0"
              :precision="2"
              size="small"
              controls-position="right"
              style="width:110px"
              @change="(val) => handleUpdate(row, 'sale_price', val)"
            />
          </template>
        </el-table-column>
        <el-table-column label="排序" width="90" align="center">
          <template #default="{ row }">
            <el-input-number
              :model-value="row.shop_sort_order || 0"
              :min="0"
              :step="10"
              size="small"
              controls-position="right"
              style="width:80px"
              @change="(val) => handleUpdate(row, 'shop_sort_order', val)"
            />
          </template>
        </el-table-column>
        <el-table-column label="商城描述" min-width="160" show-overflow-tooltip>
          <template #default="{ row }">
            <el-popover placement="left" :width="300" trigger="click">
              <template #reference>
                <el-button size="small" text>{{ row.shop_description ? '查看/编辑' : '设置描述' }}</el-button>
              </template>
              <el-input
                :model-value="row.shop_description || ''"
                type="textarea"
                :rows="4"
                placeholder="商城展示描述"
                maxlength="500"
                show-word-limit
                @change="(val) => handleUpdate(row, 'shop_description', val)"
              />
            </el-popover>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <!-- 分页 -->
    <div v-if="total > pageSize" class="sa-pagination">
      <el-pagination
        v-model:current-page="page"
        :page-size="pageSize"
        :total="total"
        layout="prev, pager, next"
        background
        @current-change="fetchProducts"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { shopApi } from '../../api'

const products = ref([])
const loading = ref(false)
const keyword = ref('')
const page = ref(1)
const pageSize = ref(20)
const total = ref(0)

async function fetchProducts() {
  loading.value = true
  try {
    const res = await shopApi.adminGetProducts({ keyword: keyword.value, page: page.value, pageSize: pageSize.value })
    products.value = res.data.list || []
    total.value = res.data.total || 0
  } catch { /* */ } finally {
    loading.value = false
  }
}

function handleSearch() {
  page.value = 1
  fetchProducts()
}

async function handleToggleShelf(row, val) {
  try {
    await shopApi.adminUpdateProduct(row.id, { on_shelf: val ? 1 : 0 })
    row.on_shelf = val ? 1 : 0
    ElMessage.success(val ? '已上架' : '已下架')
  } catch { /* */ }
}

async function handleUpdate(row, field, val) {
  try {
    const body = {}
    body[field] = val !== undefined && val !== '' ? val : null
    await shopApi.adminUpdateProduct(row.id, body)
    row[field] = val
    ElMessage.success('已保存')
  } catch { /* */ }
}

onMounted(fetchProducts)
</script>

<style scoped>
.shop-admin { display: flex; flex-direction: column; gap: 12px; }
.sa-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sa-topbar h2 { margin: 0; font-size: 18px; }
.sa-search {
  display: flex; gap: 8px;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sa-table-wrap {
  background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06); overflow-x: auto;
}
.sa-pagination { display: flex; justify-content: center; padding: 12px 0; }

@media (max-width: 768px) {
  .sa-search { flex-direction: column; }
  .sa-search .el-input { max-width: 100% !important; }
}
</style>
