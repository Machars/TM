<template>
  <div class="po-form-page">
    <!-- 顶栏 -->
    <div class="pof-topbar">
      <div class="pof-back">
        <el-button text @click="$router.push('/admin/purchase/orders')">
          <el-icon><ArrowLeft /></el-icon> 返回采购单列表
        </el-button>
        <h2>{{ pageTitle }}</h2>
      </div>
      <div v-if="!readonly">
        <el-button @click="handleSaveDraft" :loading="saving">保存草稿</el-button>
        <el-button type="success" @click="handlePending" :loading="pendingSaving">提交采购单</el-button>
      </div>
      <div v-else>
        <el-tag v-if="order" :type="statusTagType(order.status)" size="large">
          {{ statusLabel(order.status) }}
        </el-tag>
        <el-button
          v-if="order && order.status !== 'received' && order.status !== 'cancelled'"
          type="success"
          style="margin-left:12px"
          @click="openReceiveDialog"
        >📥 入库</el-button>
      </div>
    </div>

    <!-- 单据头 -->
    <div class="pof-card">
      <h3>采购单信息</h3>
      <el-form :model="header" label-width="90px" :disabled="readonly" class="pof-header-form">
        <el-row :gutter="20">
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="入库仓库" required>
              <el-select v-model="header.warehouse_id" placeholder="选择仓库" filterable style="width:100%" :disabled="!isNew">
                <el-option v-for="w in warehouses" :key="w.id" :label="w.name" :value="w.id">
                  <span>{{ w.name }}</span>
                  <span style="float:right;color:#909399;font-size:12px">{{ w.code }}</span>
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="供应商">
              <el-select v-model="header.supplier_id" placeholder="选择供应商" filterable clearable style="width:100%">
                <el-option v-for="s in suppliers" :key="s.id" :label="s.name" :value="s.id">
                  <span>{{ s.name }}</span>
                  <span v-if="s.contact_person" style="float:right;color:#909399;font-size:12px">{{ s.contact_person }}</span>
                </el-option>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :xs="24" :sm="12" :md="8">
            <el-form-item label="预计到货">
              <el-date-picker v-model="header.expected_date" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width:100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="24">
            <el-form-item label="备注">
              <el-input v-model="header.remark" type="textarea" :rows="2" placeholder="采购备注" maxlength="500" />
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
    <div class="pof-card">
      <div class="pof-items-header">
        <h3>采购明细</h3>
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
        <el-table-column label="采购数量" width="140" align="center">
          <template #default="{ row }">
            <template v-if="!readonly">
              <el-input-number v-model="row.quantity" :min="0.01" :step="1" :precision="2" size="small" controls-position="right" style="width:110px" />
            </template>
            <span v-else>{{ row.quantity }}</span>
            <span style="margin-left:4px;font-size:12px;color:#909399">{{ row.unit }}</span>
          </template>
        </el-table-column>
        <el-table-column label="已收" width="90" align="center" v-if="order && order.status !== 'draft'">
          <template #default="{ row }">
            <span :style="{ color: row.received_quantity >= row.quantity ? '#67c23a' : '#e6a23c', fontWeight:'bold' }">
              {{ row.received_quantity || 0 }}
            </span>
            <span style="margin-left:2px;font-size:12px;color:#909399">{{ row.unit }}</span>
            <el-tag v-if="row.received_quantity >= row.quantity" size="small" type="success" style="margin-left:4px">✓</el-tag>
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

    <!-- 入库记录（仅非草稿状态显示） -->
    <div v-if="order && order.status !== 'draft'" class="pof-card">
      <h3>📥 入库记录</h3>
      <el-table v-if="warehouseReceipts.length > 0" :data="warehouseReceipts" stripe size="small">
        <el-table-column prop="order_no" label="入库单号" width="170" />
        <el-table-column prop="item_name" label="物品" min-width="140" />
        <el-table-column prop="asset_barcode" label="资产条码" width="160" />
        <el-table-column label="数量" width="100" align="center">
          <template #default="{ row }">{{ row.receipt_qty }} {{ row.unit || '' }}</template>
        </el-table-column>
        <el-table-column prop="receipt_time" label="入库时间" width="160" />
      </el-table>
      <div v-else style="text-align:center;color:#909399;padding:20px">
        暂无入库记录
      </div>
    </div>

    <!-- 添加产品弹窗 -->
    <el-dialog v-model="addVisible" title="添加采购产品" width="600px" :close-on-click-modal="false">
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

    <!-- 逐行入库弹窗（调用仓库API） -->
    <el-dialog v-model="receiveVisible" title="📥 采购入库" width="720px" :close-on-click-modal="false" @closed="resetReceive">
      <div v-if="receiveLines.length === 0" style="text-align:center;padding:20px;color:#909399">
        所有明细行已入库完毕 ✅
      </div>
      <div v-for="(rl, idx) in receiveLines" :key="idx" style="margin-bottom:16px;padding:12px;background:#fafafa;border-radius:8px;border:1px solid #ebeef5">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <div>
            <b>{{ rl.product_name }}</b>
            <span style="color:#909399;font-size:12px;margin-left:8px">
              已收 {{ rl.received_quantity }}/{{ rl.quantity }} {{ rl.unit }}
            </span>
            <el-tag v-if="rl.received_quantity >= rl.quantity" size="small" type="success" style="margin-left:6px">已收齐</el-tag>
          </div>
          <el-switch
            v-if="rl.received_quantity < rl.quantity"
            v-model="rl._mode_asset"
            active-text="计件"
            inactive-text="计数"
            :disabled="rl._receiving"
          />
        </div>
        <template v-if="!rl._mode_asset">
          <div style="display:flex;align-items:center;gap:8px">
            <span style="color:#606266;white-space:nowrap">本次入库：</span>
            <el-input-number
              v-model="rl._receive_qty"
              :min="0.01" :step="1" :precision="2"
              :max="rl.quantity - rl.received_quantity"
              :disabled="rl._receiving"
              style="width:150px"
            />
            <span style="color:#909399">{{ rl.unit }}</span>
          </div>
        </template>
        <template v-else>
          <div style="margin-bottom:6px">
            <el-radio-group v-model="rl._barcode_mode" size="small" :disabled="rl._receiving">
              <el-radio value="manual">手动输入</el-radio>
              <el-radio value="auto">自动生成</el-radio>
            </el-radio-group>
            <span v-if="rl._barcode_mode === 'auto'" style="color:#909399;font-size:12px;margin-left:8px">
              条码格式：{{ autoBarcodePreview(rl) }}
            </span>
          </div>
          <template v-if="rl._barcode_mode === 'manual'">
            <div v-for="(bc, bIdx) in rl._barcodes" :key="bIdx" style="display:flex;align-items:center;gap:6px;margin-bottom:4px">
              <el-input v-model="rl._barcodes[bIdx]" placeholder="输入/扫描条码" size="small" style="width:200px" :disabled="rl._receiving" />
              <el-button text type="danger" size="small" @click="rl._barcodes.splice(bIdx,1)" :disabled="rl._receiving">✕</el-button>
            </div>
            <el-button type="primary" link size="small" @click="rl._barcodes.push('')" :disabled="rl._receiving || rl._barcodes.length >= (rl.quantity - rl.received_quantity)">
              + 添加条码 ({{ rl._barcodes.length }}/{{ rl.quantity - rl.received_quantity }})
            </el-button>
          </template>
          <template v-else>
            <div style="display:flex;align-items:center;gap:8px">
              <span style="color:#606266">自动生成数量：</span>
              <el-input-number v-model="rl._auto_count" :min="1" :max="rl.quantity - rl.received_quantity" :step="1" :disabled="rl._receiving" style="width:120px" />
              <span style="color:#909399">台</span>
            </div>
          </template>
        </template>
      </div>
      <template #footer>
        <el-button @click="receiveVisible = false">取消</el-button>
        <el-button type="success" :loading="receiving" @click="doReceiveLine">确认入库</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { purchaseApi, warehouseApi } from '../../api'

const route = useRoute()
const router = useRouter()
const orderId = route.params.orderId
const isNew = !orderId

// =========== 状态枚举 ===========
const statusMap = ref({})

async function fetchStatuses() {
  try {
    const res = await purchaseApi.getOrderStatuses()
    const arr = res.data || []
    for (const item of arr) {
      statusMap.value[item.value] = item.label
    }
  } catch { /* 非关键 */ }
}

function statusLabel(status) {
  return statusMap.value[status] || status
}

function statusTagType(status) {
  const map = { draft: 'info', pending: 'warning', partial_received: '', received: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

// =========== 仓库 / 供应商 ===========
const warehouses = ref([])
const suppliers = ref([])

async function fetchWarehouses() {
  try {
    const res = await warehouseApi.getList({ pageSize: 100 })
    warehouses.value = res.data.list || []
  } catch { /* 非关键 */ }
}

async function fetchSuppliers() {
  try {
    const res = await purchaseApi.getSuppliers({ pageSize: 1000 })
    suppliers.value = res.data.list || []
  } catch { /* 非关键 */ }
}

// =========== 订单数据 ===========
const order = ref(null)
const header = reactive({
  warehouse_id: '',
  supplier_id: null,
  expected_date: '',
  remark: ''
})

const readonly = computed(() => {
  if (isNew) return false
  if (!order.value) return true
  return order.value.status === 'received' || order.value.status === 'cancelled'
})

const pageTitle = computed(() => {
  if (isNew) return '新建采购订单'
  if (order.value) return `采购单 ${order.value.order_no}`
  return '采购单详情'
})

// =========== 明细 ===========
const items = ref([])
const warehouseReceipts = ref([])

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
    const res = await purchaseApi.getOrderDetail(orderId)
    const data = res.data
    order.value = data
    header.warehouse_id = data.warehouse_id
    header.supplier_id = data.supplier_id || null
    header.expected_date = data.expected_date || ''
    header.remark = data.remark || ''
    items.value = (data.items || []).map(it => ({
      ...it,
      product_name: it.product_name || '产品#' + it.product_id,
      unit: it.unit || '件',
      _orig: { ...it }
    }))
    warehouseReceipts.value = data.warehouse_receipts || []
  } catch {
    ElMessage.error('采购单不存在')
    router.push('/admin/purchase/orders')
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
const pendingSaving = ref(false)
const receiving = ref(false)

function buildBody(status) {
  if (!header.warehouse_id) { ElMessage.warning('请选择入库仓库'); return null }
  if (items.value.length === 0) { ElMessage.warning('请至少添加一个产品'); return null }

  return {
    warehouse_id: header.warehouse_id,
    supplier_id: header.supplier_id || null,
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
      const res = await purchaseApi.createOrder(body)
      ElMessage.success('草稿已保存')
      router.replace(`/admin/purchase/orders/${res.data.id}`)
    } else {
      // 更新头信息
      await purchaseApi.updateOrder(orderId, {
        supplier_id: header.supplier_id,
        expected_date: header.expected_date,
        remark: header.remark
      })
      // 同步明细（删旧加新）
      const oldIds = items.value.map(it => it.id).filter(Boolean)
      for (const oiId of oldIds) {
        await purchaseApi.deleteOrderItem(orderId, oiId)
      }
      for (const it of items.value) {
        await purchaseApi.addOrderItem(orderId, {
          product_id: it.product_id,
          item_id: it.item_id || null,
          quantity: it.quantity,
          unit_price: it.unit_price || 0,
          unit: it.unit || '件',
          remark: it.remark || ''
        })
      }
      ElMessage.success('草稿已更新')
      await fetchOrder()
    }
  } catch { /* handled */ } finally { saving.value = false }
}

async function handlePending() {
  const body = buildBody('pending')
  if (!body) return
  pendingSaving.value = true
  try {
    if (isNew) {
      const res = await purchaseApi.createOrder(body)
      ElMessage.success('采购单已创建，待收货')
      router.replace(`/admin/purchase/orders/${res.data.id}`)
    } else {
      // 先更新头+明细
      await purchaseApi.updateOrder(orderId, {
        supplier_id: header.supplier_id,
        expected_date: header.expected_date,
        remark: header.remark
      })
      const oldIds = items.value.map(it => it.id).filter(Boolean)
      for (const oiId of oldIds) {
        await purchaseApi.deleteOrderItem(orderId, oiId)
      }
      for (const it of items.value) {
        await purchaseApi.addOrderItem(orderId, {
          product_id: it.product_id,
          item_id: it.item_id || null,
          quantity: it.quantity,
          unit_price: it.unit_price || 0,
          unit: it.unit || '件',
          remark: it.remark || ''
        })
      }
      ElMessage.success('采购单已更新，待收货')
      await fetchOrder()
    }
  } catch { /* handled */ } finally { pendingSaving.value = false }
}


// =========== 逐行入库弹窗（调用仓库API） ===========
const receiveVisible = ref(false)
const receiveLines = ref([])

function openReceiveDialog() {
  if (!order.value || !items.value.length) return
  receiveLines.value = items.value
    .filter(it => it.id && it.received_quantity < it.quantity)
    .map(it => ({
      oi_id: it.id,
      product_name: it.product_name,
      unit: it.unit || '件',
      quantity: it.quantity,
      received_quantity: it.received_quantity || 0,
      _mode_asset: (it.item_tracking_mode || it.tracking_mode) === 'asset',
      _receive_qty: it.quantity - (it.received_quantity || 0),
      _barcode_mode: 'manual',
      _barcodes: [''],
      _auto_count: it.quantity - (it.received_quantity || 0),
      _receiving: false
    }))
  if (receiveLines.value.length === 0) {
    ElMessage.info('所有明细行已入库完毕')
    return
  }
  receiveVisible.value = true
}

function resetReceive() {
  receiveLines.value = []
}

function autoBarcodePreview(rl) {
  const no = order.value?.order_no || 'PO-UNKNOWN'
  const idx = receiveLines.value.indexOf(rl) + 1
  return `${no}-ITEM-${String(idx).padStart(3,'0')}-A`
}

async function doReceiveLine() {
  const lines = []
  for (const rl of receiveLines.value) {
    if (rl._receiving) continue
    const tracking_mode = rl._mode_asset ? 'asset' : 'quantity'
    if (tracking_mode === 'quantity') {
      const qty = Number(rl._receive_qty)
      if (!qty || qty <= 0) { ElMessage.warning(`「${rl.product_name}」请填写有效入库数量`); return }
      lines.push({ oi_id: rl.oi_id, tracking_mode, receiving_qty: qty, asset_barcodes: [] })
    } else {
      let barcodes = []
      if (rl._barcode_mode === 'manual') {
        barcodes = rl._barcodes.filter(b => b && b.trim())
        if (barcodes.length === 0) { ElMessage.warning(`「${rl.product_name}」请至少输入一个条码`); return }
      } else {
        const cnt = Number(rl._auto_count)
        if (!cnt || cnt <= 0) { ElMessage.warning(`「${rl.product_name}」请填写有效数量`); return }
        const idx = receiveLines.value.indexOf(rl) + 1
        const prefix = autoBarcodePreview(rl)
        for (let i = 1; i <= cnt; i++) {
          barcodes.push(`${prefix}${String(i).padStart(3,'0')}`)
        }
      }
      lines.push({ oi_id: rl.oi_id, tracking_mode, receiving_qty: barcodes.length, asset_barcodes: barcodes })
    }
  }

  if (lines.length === 0) { ElMessage.warning('没有需要入库的行'); return }

  receiving.value = true
  try {
    await warehouseApi.receivePurchaseOrder({ order_id: orderId, lines })
    ElMessage.success('入库成功')
    receiveVisible.value = false
    await fetchOrder()
  } catch { /* handled */ } finally { receiving.value = false }
}

onMounted(async () => {
  await Promise.all([fetchStatuses(), fetchWarehouses(), fetchSuppliers()])
  if (!isNew) await fetchOrder()
})
</script>

<style scoped>
.po-form-page { display: flex; flex-direction: column; gap: 12px; }
.pof-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.pof-back { display: flex; align-items: center; gap: 12px; }
.pof-back h2 { margin: 0; font-size: 18px; }
.pof-card {
  background: #fff; padding: 16px 20px; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.pof-card h3 { margin: 0 0 12px 0; font-size: 15px; color: #303133; }
.pof-header-form { margin-top: 4px; }
.pof-items-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.pof-items-header h3 { margin: 0; }

@media (max-width: 768px) {
  .po-form-page { gap: 8px; }
  .pof-topbar { flex-direction: column; gap: 8px; align-items: flex-start; padding: 10px 14px; }
  .pof-back { flex-wrap: wrap; gap: 4px; }
  .pof-back h2 { font-size: 14px; white-space: nowrap; }
  .pof-card { padding: 10px 12px; }
  .pof-card h3 { font-size: 14px; }
  .pof-items-header { flex-wrap: wrap; gap: 6px; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-table .el-table__header-wrapper) { min-width: 750px; }
  :deep(.el-dialog) { width: 95% !important; max-width: 95vw !important; }
}
</style>
