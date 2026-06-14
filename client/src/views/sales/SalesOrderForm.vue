<template>
  <div class="so-form-page">
    <!-- 顶栏 -->
    <div class="sof-topbar">
      <div class="sof-back">
        <el-button text @click="$router.push('/admin/sales/orders')">
          <el-icon><ArrowLeft /></el-icon> 返回销售单列表
        </el-button>
        <h2>{{ pageTitle }}</h2>
      </div>
      <div v-if="!readonly">
        <el-button @click="handleSaveDraft" :loading="saving">保存草稿</el-button>
        <el-button type="primary" @click="handleConfirm" :loading="confirming">确认销售单</el-button>
      </div>
      <div v-else>
        <el-tag v-if="order" :type="statusTagType(order.status)" size="large">
          {{ statusLabel(order.status) }}
        </el-tag>
      </div>
    </div>

    <!-- 单据头 -->
    <div class="sof-card">
      <h3>销售单信息</h3>
      <el-form :model="header" label-width="90px" :disabled="readonly" class="sof-header-form">
        <el-row :gutter="20">
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="出库仓库" required>
              <el-select v-model="header.warehouse_id" placeholder="选择仓库" filterable style="width:100%" :disabled="!isNew">
                <el-option v-for="w in warehouses" :key="w.id" :label="w.name" :value="w.id">
                  <span>{{ w.name }}</span>
                  <span style="float:right;color:#909399;font-size:12px">{{ w.code }}</span>
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="客户名称">
              <el-input v-model="header.customer_name" placeholder="客户名称" maxlength="50" />
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="预计交货">
              <el-date-picker v-model="header.expected_date" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width:100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="header.remark" type="textarea" :rows="2" placeholder="销售备注" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row v-if="order && order.order_no">
          <el-col :span="24">
            <el-form-item label="单号">
              <el-tag>{{ order.order_no }}</el-tag>
              <span style="margin-left:10px;color:#909399;font-size:13px">
                创建时间：{{ order.created_at }} | 创建人：{{ order.operator_nickname }}
              </span>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </div>

    <!-- 明细行 -->
    <div class="sof-card">
      <div class="sof-items-header">
        <h3>销售明细</h3>
        <div>
          <span v-if="!readonly" style="margin-right:12px;color:#909399;font-size:13px">
            已选 {{ items.length }} 项 | 合计：<b style="color:#e6a23c">¥{{ totalAmount.toFixed(2) }}</b>
          </span>
          <el-button v-if="!readonly" type="primary" size="small" @click="openAddItem">+ 添加产品</el-button>
        </div>
      </div>
      <el-table :data="items" stripe style="width:100%">
        <el-table-column label="#" width="50" align="center">
          <template #default="{ $index }">{{ $index + 1 }}</template>
        </el-table-column>
        <el-table-column label="产品信息" min-width="200">
          <template #default="{ row }">
            <div>
              <span style="font-weight:500">{{ row.product_name }}</span>
              <div style="color:#909399;font-size:11px;line-height:1.3">
                <span v-if="row.brand_name">{{ row.brand_name }} · </span>
                <span v-if="row.model">{{ row.model }} · </span>
                <span v-if="row.spec">{{ row.spec }}</span>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="销售数量" width="140" align="center">
          <template #default="{ row }">
            <template v-if="!readonly">
              <el-input-number v-model="row.quantity" :min="0.01" :step="1" :precision="2" size="small" controls-position="right" style="width:110px" />
            </template>
            <span v-else>{{ row.quantity }}</span>
            <span style="margin-left:4px;font-size:12px;color:#909399">{{ row.unit }}</span>
          </template>
        </el-table-column>
        <el-table-column label="已出库" width="90" align="center" v-if="order && order.status !== 'draft'">
          <template #default="{ row }">
            <span :style="{ color: row.shipped_quantity >= row.quantity ? '#67c23a' : '#e6a23c', fontWeight:'bold' }">
              {{ row.shipped_quantity || 0 }}
            </span>
            <span style="margin-left:2px;font-size:12px;color:#909399">{{ row.unit }}</span>
            <el-tag v-if="row.shipped_quantity >= row.quantity" size="small" type="success" style="margin-left:4px">✓</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="单价" width="130" align="right">
          <template #default="{ row }">
            <template v-if="!readonly">
              <el-input-number v-model="row.unit_price" :min="0" :precision="2" size="small" controls-position="right" style="width:110px" />
            </template>
            <span v-else-if="row.unit_price">¥{{ row.unit_price }}</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="小计" width="120" align="right">
          <template #default="{ row }">
            <span v-if="row.quantity && row.unit_price" style="font-weight:500">¥{{ (row.quantity * row.unit_price).toFixed(2) }}</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="备注" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            <el-input v-if="!readonly" v-model="row.remark" size="small" placeholder="明细备注" maxlength="200" />
            <span v-else>{{ row.remark || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column v-if="!readonly" label="操作" width="70" align="center" fixed="right">
          <template #default="{ $index }">
            <el-button text type="danger" size="small" @click="removeItem($index)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div v-if="items.length === 0" style="text-align:center;padding:40px;color:#909399">
        暂无明细行，请点击「添加产品」
      </div>
    </div>

    <!-- 添加产品弹窗 -->
    <el-dialog v-model="addVisible" title="添加销售产品" width="600px" :close-on-click-modal="false">
      <el-form :model="addForm" label-width="80px">
        <el-form-item label="选择产品" required>
          <el-select
            v-model="addForm.product_id"
            placeholder="搜索产品名称/型号"
            filterable
            remote
            :remote-method="searchProducts"
            :loading="productSearching"
            style="width:100%"
            @change="onProductSelected"
          >
            <el-option
              v-for="p in searchProductOptions"
              :key="p.id"
              :label="`${p.name}${p.model ? ' · ' + p.model : ''}${p.spec ? ' · ' + p.spec : ''}`"
              :value="p.id"
            >
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span>{{ p.name }}
                  <span v-if="p.brand_name" style="color:#909399;font-size:12px;margin-left:4px">{{ p.brand_name }}</span>
                </span>
                <span style="color:#909399;font-size:12px">{{ p.model || '' }} {{ p.spec || '' }}</span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item v-if="selectedProduct" label=" ">
          <div style="padding:6px 12px;background:#f5f7fa;border-radius:6px;font-size:12px;color:#606266;line-height:1.8">
            <span>品牌：<b>{{ selectedProduct.brand_name || '未设置' }}</b></span>
            <el-divider direction="vertical" />
            <span>型号：<b>{{ selectedProduct.model || '-' }}</b></span>
            <el-divider direction="vertical" />
            <span>规格：<b>{{ selectedProduct.spec || '-' }}</b></span>
            <el-divider direction="vertical" />
            <span>单位：<b>{{ selectedProduct.unit || '件' }}</b></span>
          </div>
        </el-form-item>
        <el-form-item label="数量" required>
          <el-input-number v-model="addForm.quantity" :min="0.01" :step="1" :precision="2" style="width:200px" />
          <span style="margin-left:6px;color:#909399">{{ selectedProduct?.unit || '件' }}</span>
        </el-form-item>
        <el-form-item label="单价">
          <el-input-number v-model="addForm.unit_price" :min="0" :precision="2" style="width:200px" />
          <span style="margin-left:4px;font-size:12px;color:#909399">元</span>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="addForm.remark" placeholder="明细备注" maxlength="200" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="addVisible = false">取消</el-button>
        <el-button type="primary" @click="doAddItem">添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { salesApi, warehouseApi } from '../../api'

const route = useRoute()
const router = useRouter()
const orderId = route.params.orderId
const isNew = !orderId

// =========== 状态标签 ===========
function statusLabel(status) {
  const map = { draft: '草稿', confirmed: '已确认', shipped: '已出库', cancelled: '已取消' }
  return map[status] || status
}

function statusTagType(status) {
  const map = { draft: 'info', confirmed: 'warning', shipped: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

// =========== 仓库 ===========
const warehouses = ref([])

async function fetchWarehouses() {
  try {
    const res = await warehouseApi.getList({ pageSize: 100 })
    warehouses.value = res.data.list || []
  } catch { /* 非关键 */ }
}

// =========== 订单数据 ===========
const order = ref(null)
const header = reactive({
  warehouse_id: '',
  customer_name: '',
  expected_date: '',
  remark: ''
})

const readonly = computed(() => {
  if (isNew) return false
  if (!order.value) return true
  return order.value.status !== 'draft'
})

const pageTitle = computed(() => {
  if (isNew) return '新建销售订单'
  if (order.value) return `销售单 ${order.value.order_no}`
  return '销售单详情'
})

// =========== 明细 ===========
const items = ref([])

const totalAmount = computed(() => {
  let sum = 0
  for (const it of items.value) {
    sum += (it.quantity || 0) * (it.unit_price || 0)
  }
  return sum
})

// =========== 加载已有订单 ===========
async function fetchOrder() {
  if (isNew) return
  try {
    const res = await salesApi.getOrderDetail(orderId)
    const data = res.data
    order.value = data
    header.warehouse_id = data.warehouse_id
    header.customer_name = data.customer_name || ''
    header.expected_date = data.expected_date || ''
    header.remark = data.remark || ''
    items.value = (data.items || []).map(it => ({
      ...it,
      product_name: it.product_name || '产品#' + it.product_id,
      unit: it.unit || '件',
      _orig: { ...it }
    }))
  } catch {
    ElMessage.error('销售单不存在')
    router.push('/admin/sales/orders')
  }
}

// =========== 产品搜索 ===========
const addVisible = ref(false)
const productSearching = ref(false)
const searchProductOptions = ref([])
const selectedProduct = ref(null)
const addForm = reactive({ product_id: null, quantity: 1, unit_price: 0, remark: '' })

function openAddItem() {
  addForm.product_id = null
  addForm.quantity = 1
  addForm.unit_price = 0
  addForm.remark = ''
  selectedProduct.value = null
  searchProductOptions.value = []
  addVisible.value = true
}

async function searchProducts(query) {
  if (!query || query.length < 1) { searchProductOptions.value = []; return }
  productSearching.value = true
  try {
    const res = await warehouseApi.getProducts({ keyword: query, pageSize: 20 })
    searchProductOptions.value = res.data.list || []
  } catch { /* handled */ } finally { productSearching.value = false }
}

function onProductSelected(val) {
  const found = searchProductOptions.value.find(p => p.id === val)
  selectedProduct.value = found || null
  if (found) {
    addForm.quantity = 1
    addForm.unit_price = 0
    addForm.remark = ''
  }
}

function doAddItem() {
  if (!addForm.product_id) { ElMessage.warning('请选择产品'); return }
  if (!selectedProduct.value) { ElMessage.warning('产品信息加载异常，请重新选择'); return }

  const s = selectedProduct.value

  // 检查重复
  const dup = items.value.find(it => it.product_id === addForm.product_id)
  if (dup) { ElMessage.warning('该产品已在明细中，请编辑已有行'); return }

  items.value.push({
    product_id: s.id,
    product_name: s.name,
    brand_name: s.brand_name || '',
    model: s.model || '',
    spec: s.spec || '',
    unit: s.unit || '件',
    quantity: addForm.quantity || 1,
    unit_price: addForm.unit_price || 0,
    remark: addForm.remark || '',
    item_id: null,
    _isNew: true
  })

  addVisible.value = false
  ElMessage.success('已添加明细行')
}

function removeItem(index) {
  items.value.splice(index, 1)
}

// =========== 保存 ===========
const saving = ref(false)
const confirming = ref(false)

function buildBody(status) {
  if (!header.warehouse_id) { ElMessage.warning('请选择出库仓库'); return null }
  if (items.value.length === 0) { ElMessage.warning('请至少添加一个产品'); return null }

  return {
    warehouse_id: header.warehouse_id,
    customer_name: header.customer_name,
    expected_date: header.expected_date,
    remark: header.remark,
    status,
    items: items.value.map(it => ({
      product_id: it.product_id,
      item_id: it.item_id || null,
      quantity: it.quantity,
      unit_price: it.unit_price || 0,
      unit: it.unit || '件',
      remark: it.remark || ''
    }))
  }
}

async function handleSaveDraft() {
  const body = buildBody('draft')
  if (!body) return
  saving.value = true
  try {
    if (isNew) {
      const res = await salesApi.createOrder(body)
      ElMessage.success('草稿已保存')
      router.replace(`/admin/sales/orders/${res.data.id}`)
    } else {
      await salesApi.updateOrder(orderId, {
        customer_name: header.customer_name,
        expected_date: header.expected_date,
        remark: header.remark,
        items: body.items
      })
      ElMessage.success('草稿已更新')
      await fetchOrder()
    }
  } catch { /* handled */ } finally { saving.value = false }
}

async function handleConfirm() {
  const body = buildBody('confirmed')
  if (!body) return
  confirming.value = true
  try {
    if (isNew) {
      const res = await salesApi.createOrder(body)
      ElMessage.success('销售单已确认')
      router.replace(`/admin/sales/orders/${res.data.id}`)
    } else {
      await salesApi.updateOrder(orderId, {
        customer_name: header.customer_name,
        expected_date: header.expected_date,
        remark: header.remark,
        items: body.items
      })
      ElMessage.success('销售单已确认')
      await fetchOrder()
    }
  } catch { /* handled */ } finally { confirming.value = false }
}

onMounted(async () => {
  await fetchWarehouses()
  if (!isNew) await fetchOrder()
})
</script>

<style scoped>
.so-form-page { display: flex; flex-direction: column; gap: 12px; }
.sof-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sof-back { display: flex; align-items: center; gap: 12px; }
.sof-back h2 { margin: 0; font-size: 18px; }
.sof-card {
  background: #fff; padding: 16px 20px; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.sof-card h3 { margin: 0 0 12px 0; font-size: 15px; color: #303133; }
.sof-header-form { margin-top: 4px; }
.sof-items-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.sof-items-header h3 { margin: 0; }

@media (max-width: 768px) {
  .so-form-page { gap: 8px; }
  .sof-topbar { flex-direction: column; gap: 8px; align-items: flex-start; padding: 10px 14px; }
  .sof-back { flex-wrap: wrap; gap: 4px; }
  .sof-back h2 { font-size: 14px; white-space: nowrap; }
  .sof-card { padding: 10px 12px; }
  .sof-card h3 { font-size: 14px; }
  .sof-items-header { flex-wrap: wrap; gap: 6px; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-table .el-table__header-wrapper) { min-width: 750px; }
  :deep(.el-dialog) { width: 95% !important; max-width: 95vw !important; }
}
</style>
