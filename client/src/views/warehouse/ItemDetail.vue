<template>
  <div class="item-detail-page">
    <!-- 顶栏 -->
    <div class="detail-topbar">
      <div class="topbar-left">
        <el-button link @click="$router.back()">← 返回仓库</el-button>
        <el-divider direction="vertical" />
        <h2 class="item-title" v-if="item">{{ item.name }}</h2>
      </div>
      <div class="topbar-right">
        <el-tag :type="item?.tracking_mode === 'asset' ? '' : 'info'" size="small">
          {{ item?.tracking_mode === 'asset' ? '📱 逐件管理' : '📦 数量管理' }}
        </el-tag>
        <el-tag :type="statusTagType(item?.status)" size="small" style="margin-left:8px">
          {{ statusLabel(item?.status) }}
        </el-tag>
      </div>
    </div>

    <!-- 物品基本信息 -->
    <el-card shadow="never" class="info-card">
      <template #header><span>物品信息</span></template>
      <el-descriptions :column="3" border size="small">
        <el-descriptions-item label="仓库">{{ warehouse?.name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="编号">{{ item?.code || '-' }}</el-descriptions-item>
        <el-descriptions-item label="分类">{{ item?.category_name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="品牌">{{ item?.brand || '-' }}</el-descriptions-item>
        <el-descriptions-item label="型号">{{ item?.model || '-' }}</el-descriptions-item>
        <el-descriptions-item label="规格">{{ item?.spec || '-' }}</el-descriptions-item>
        <el-descriptions-item label="计量方式">
          <template v-if="item?.measure_type === 'weight'">⚖️ 称重 (kg)</template>
          <template v-else-if="item?.measure_type === 'length'">📏 长度 (m)</template>
          <template v-else-if="item?.measure_type === 'area'">📐 面积 (m²)</template>
          <template v-else-if="item?.measure_type === 'volume'">🧊 体积 (m³)</template>
          <template v-else>📦 计数</template>
        </el-descriptions-item>
        <el-descriptions-item label="库存">
          <span :style="{ color: item?.is_low_stock ? '#f56c6c' : '', fontWeight: item?.is_low_stock ? 'bold' : '' }">
            {{ item?.quantity }} {{ item?.unit || '件' }}
          </span>
        </el-descriptions-item>
        <el-descriptions-item label="最低库存" v-if="item?.min_stock > 0">
          {{ item.min_stock }} {{ item.unit || '件' }}
        </el-descriptions-item>
        <el-descriptions-item label="库位">{{ item?.shelf_no || item?.location || '-' }}</el-descriptions-item>
        <el-descriptions-item label="保管人">{{ item?.keeper_name || '-' }}</el-descriptions-item>
        <el-descriptions-item label="获取日期">{{ item?.acquired_date || '-' }}</el-descriptions-item>
        <el-descriptions-item v-if="item?.sub_unit" label="子单位">
          {{ item.sub_unit }} (1{{ item.unit }}={{ item.sub_unit_ratio }}{{ item.sub_unit }})
        </el-descriptions-item>
        <el-descriptions-item label="描述" :span="3">{{ item?.description || '-' }}</el-descriptions-item>
        <el-descriptions-item label="备注" :span="3">{{ item?.remarks || '-' }}</el-descriptions-item>
        <el-descriptions-item v-if="item?.barcode" label="条码" :span="3">
          <div style="display:flex;align-items:center;gap:8px">
            <el-tag type="success">{{ item.barcode }}</el-tag>
            <el-button link type="primary" size="small" @click="barcodePreviewVisible = true">预览/打印</el-button>
          </div>
        </el-descriptions-item>
      </el-descriptions>
    </el-card>

    <!-- 条码预览弹窗 -->
    <el-dialog v-model="barcodePreviewVisible" title="🔖 物品条码" width="380px" :close-on-click-modal="false">
      <BarcodeDisplay v-if="item?.barcode" :code="item.barcode" />
      <div v-else style="text-align:center;padding:20px;color:#909399">暂无条码</div>
    </el-dialog>

    <!-- 逐件资产清单（仅逐件管理模式） -->
    <el-card v-if="item?.tracking_mode === 'asset'" shadow="never" class="section-card">
      <template #header>
        <div class="card-header">
          <span>📱 资产清单（每件一个条码）</span>
          <span class="card-stats">
            在库 {{ assetStats.in }} / 已出库 {{ assetStats.out }} / 共 {{ assetStats.total }} 件
          </span>
        </div>
      </template>
      <div class="asset-filter">
        <el-radio-group v-model="assetFilter" size="small" @change="fetchAssetItems">
          <el-radio-button value="">全部</el-radio-button>
          <el-radio-button value="in">📥 在库</el-radio-button>
          <el-radio-button value="out">📤 已出库</el-radio-button>
          <el-radio-button value="damaged">🔧 损坏</el-radio-button>
          <el-radio-button value="lost">❌ 遗失</el-radio-button>
        </el-radio-group>
      </div>
      <el-table :data="assetItems" size="small" max-height="420" stripe>
        <el-table-column prop="asset_barcode" label="资产条码" width="150" show-overflow-tooltip />
        <el-table-column label="状态" width="80" align="center">
          <template #default="{ row: aRow }">
            <el-tag :type="assetStatusType(aRow.status)" size="small">{{ assetStatusLabel(aRow.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="shelf_no" label="库位" width="90" show-overflow-tooltip />
        <el-table-column prop="install_location" label="安装位置" width="120" show-overflow-tooltip>
          <template #default="{ row: aRow }">{{ aRow.install_location || '-' }}</template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="100" show-overflow-tooltip />
        <el-table-column prop="created_at" label="入库时间" width="150" />
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row: aRow }">
            <el-button link type="primary" size="small" @click="openAssetEdit(aRow)">编辑</el-button>
            <el-popconfirm v-if="aRow.status === 'in'" title="确认出库此资产？" @confirm="quickAssetOut(aRow)">
              <template #reference>
                <el-button link type="warning" size="small">出库</el-button>
              </template>
            </el-popconfirm>
            <el-popconfirm v-if="aRow.status === 'out'" title="确认重新入库？" @confirm="quickAssetIn(aRow)">
              <template #reference>
                <el-button link type="success" size="small">入库</el-button>
              </template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <el-pagination
        v-if="assetTotal > assetPageSize"
        class="pagination"
        v-model:current-page="assetPage"
        :page-size="assetPageSize"
        :total="assetTotal"
        layout="total, prev, pager, next"
        @current-change="fetchAssetItems"
        background small
      />
    </el-card>

    <!-- 批次管理 -->
    <el-card shadow="never" class="section-card">
      <template #header>
        <div class="card-header">
          <span>📋 批次管理</span>
          <el-button type="primary" size="small" @click="openBatchDialog()">+ 新增批次</el-button>
        </div>
      </template>
      <el-table v-if="batches.length > 0" :data="batches" size="small" max-height="260" stripe>
        <el-table-column prop="batch_no" label="批次号" width="110" />
        <el-table-column prop="quantity" label="数量" width="75" align="right" />
        <el-table-column prop="unit" label="单位" width="55" />
        <el-table-column prop="unit_price" label="单价" width="80" align="right">
          <template #default="{ row: bRow }">{{ bRow.unit_price ? '¥' + bRow.unit_price : '-' }}</template>
        </el-table-column>
        <el-table-column prop="production_date" label="生产日期" width="110" />
        <el-table-column prop="expiry_date" label="保质期至" width="110" />
        <el-table-column prop="remark" label="备注" min-width="100" show-overflow-tooltip />
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row: bRow }">
            <el-button link type="primary" size="small" @click="openBatchDialog(bRow)">编辑</el-button>
            <el-popconfirm title="删除批次？" @confirm="handleDeleteBatch(bRow.id)">
              <template #reference><el-button link type="danger" size="small">删除</el-button></template>
            </el-popconfirm>
          </template>
        </el-table-column>
      </el-table>
      <div v-else class="empty-hint">暂无批次信息</div>
    </el-card>

    <!-- 出入库记录 -->
    <el-card shadow="never" class="section-card">
      <template #header><span>📊 出入库记录</span></template>
      <el-table :data="records" v-loading="recordsLoading" stripe size="small" max-height="350">
        <el-table-column prop="type" label="类型" width="55" align="center">
          <template #default="{ row: rRow }">
            <el-tag :type="rRow.type === 'in' ? 'success' : 'warning'" size="small">
              {{ rRow.type === 'in' ? '入' : '出' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="quantity" label="数量" width="60" align="right" />
        <el-table-column label="库存变化" width="110" align="center">
          <template #default="{ row: rRow }">{{ rRow.before_quantity }} → {{ rRow.after_quantity }}</template>
        </el-table-column>
        <el-table-column prop="operator_nickname" label="操作人" width="75" />
        <el-table-column prop="target_person" label="相关人员" width="75" />
        <el-table-column prop="barcode" label="条码" width="110" show-overflow-tooltip />
        <el-table-column prop="remark" label="备注" min-width="90" show-overflow-tooltip />
        <el-table-column prop="created_at" label="时间" width="140" />
      </el-table>
    </el-card>

    <!-- 资产编辑弹窗 -->
    <el-dialog v-model="assetEditVisible" title="编辑资产条目" width="520px" :close-on-click-modal="false">
      <el-form :model="assetEditForm" label-width="90px">
        <el-form-item label="资产条码">
          <el-tag>{{ assetEditForm.asset_barcode }}</el-tag>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="assetEditForm.status" style="width:100%">
            <el-option label="在库" value="in" />
            <el-option label="已出库" value="out" />
            <el-option label="损坏" value="damaged" />
            <el-option label="遗失" value="lost" />
          </el-select>
        </el-form-item>
        <el-form-item label="库位">
          <el-input v-model="assetEditForm.shelf_no" placeholder="货架号" maxlength="50" />
        </el-form-item>
        <el-form-item label="安装位置">
          <el-input v-model="assetEditForm.install_location" placeholder="客户地址/安装位置" maxlength="200">
            <template #prepend>📍</template>
          </el-input>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="assetEditForm.remark" type="textarea" :rows="2" maxlength="200" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="assetEditVisible = false">取消</el-button>
        <el-button type="primary" :loading="assetEditingSaving" @click="handleSaveAssetEdit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 批次编辑弹窗 -->
    <el-dialog v-model="batchVisible" :title="editingBatch ? '编辑批次' : '新增批次'" width="480px" :close-on-click-modal="false">
      <el-form :model="batchForm" label-width="90px">
        <el-form-item label="批次号" required>
          <el-input v-model="batchForm.batch_no" placeholder="如 LOT20250101" maxlength="50" />
        </el-form-item>
        <el-form-item label="数量"><el-input-number v-model="batchForm.quantity" :min="0" :step="1" :precision="2" style="width:200px" /></el-form-item>
        <el-form-item label="单位"><el-input v-model="batchForm.unit" placeholder="件" maxlength="10" style="width:200px" /></el-form-item>
        <el-form-item label="单价(元)"><el-input-number v-model="batchForm.unit_price" :min="0" :step="0.01" :precision="2" style="width:200px" /></el-form-item>
        <el-form-item label="生产日期"><el-date-picker v-model="batchForm.production_date" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width:200px" /></el-form-item>
        <el-form-item label="保质期至"><el-date-picker v-model="batchForm.expiry_date" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width:200px" /></el-form-item>
        <el-form-item label="备注"><el-input v-model="batchForm.remark" type="textarea" :rows="2" placeholder="批次备注" maxlength="200" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="batchVisible = false">取消</el-button>
        <el-button type="primary" :loading="batchSubmitting" @click="handleSaveBatch">{{ editingBatch ? '保存' : '创建' }}</el-button>
      </template>
    </el-dialog>

    <!-- 出库位置确认弹窗 -->
    <el-dialog v-model="outInstallVisible" title="📤 出库 - 位置确认" width="480px" :close-on-click-modal="false">
      <el-form :model="outInstallForm" label-width="90px">
        <el-form-item label="资产条码">
          <el-tag>{{ outInstallForm.asset_barcode }}</el-tag>
        </el-form-item>
        <el-form-item label="去向">
          <el-select v-model="outInstallForm.source_type" placeholder="选择去向类型" clearable style="width:100%">
            <el-option v-for="opt in outDestOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="安装位置" required>
          <el-input v-model="outInstallForm.install_location" placeholder="客户地址/安装位置" maxlength="200">
            <template #prepend>📍</template>
          </el-input>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="outInstallForm.remark" type="textarea" :rows="2" placeholder="备注（选填）" maxlength="200" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="outInstallVisible = false">取消</el-button>
        <el-button type="primary" :loading="outInstalling" @click="handleConfirmOutInstall">确认出库</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { warehouseApi } from '../../api'
import BarcodeDisplay from '../../components/BarcodeDisplay.vue'

// =========== 条码预览 ===========
const barcodePreviewVisible = ref(false)

const route = useRoute()
const router = useRouter()
const warehouseId = route.params.id
const itemId = route.params.itemId

// =========== 物品信息 ===========
const item = ref(null)
const warehouse = ref(null)

// =========== 资产清单 ===========
const assetItems = ref([])
const assetFilter = ref('')
const assetPage = ref(1)
const assetPageSize = ref(20)
const assetTotal = ref(0)

const assetStats = computed(() => {
  const arr = assetItems.value
  return {
    total: assetTotal.value,
    in: arr.filter(a => a.status === 'in').length,
    out: arr.filter(a => a.status === 'out').length
  }
})

// =========== 出入库记录 ===========
const records = ref([])
const recordsLoading = ref(false)

// =========== 批次 ===========
const batches = ref([])
const batchVisible = ref(false)
const batchSubmitting = ref(false)
const editingBatch = ref(null)
const batchForm = reactive({ batch_no: '', quantity: 0, unit: '件', unit_price: 0, production_date: '', expiry_date: '', remark: '' })

// =========== 资产编辑弹窗 ===========
const assetEditVisible = ref(false)
const assetEditForm = reactive({ id: null, asset_barcode: '', status: 'in', shelf_no: '', install_location: '', remark: '' })
const assetEditingSaving = ref(false)

// =========== 出库安装弹窗 ===========
const outInstallVisible = ref(false)
const outInstallForm = reactive({ asset_barcode: '', source_type: '', install_location: '', remark: '' })
const outInstalling = ref(false)
const pendingOutAsset = ref(null)

const outDestOptions = ref([])
async function fetchSourceTypes() {
  try {
    const res = await warehouseApi.getSourceTypes()
    outDestOptions.value = res.data?.out || []
  } catch { /* 非关键功能 */ }
}

// =========== 加载数据 ===========
async function fetchItemDetail() {
  try {
    const [detailRes, recRes, batchRes] = await Promise.all([
      warehouseApi.getItemDetail(warehouseId, itemId),
      warehouseApi.getRecords(warehouseId, itemId, { pageSize: 100 }),
      warehouseApi.getBatches(warehouseId, itemId)
    ])
    item.value = detailRes.data
    // 仓库信息：优先用物品返回中的名称，否则从仓库API获取
    try {
      const whRes = await warehouseApi.getDetail(warehouseId)
      warehouse.value = whRes.data
    } catch { warehouse.value = { name: '仓库 #' + warehouseId } }
    records.value = recRes.data.list
    batches.value = batchRes.data || []

    if (item.value.tracking_mode === 'asset') {
      fetchAssetItems()
    }
  } catch {
    ElMessage.error('获取物品信息失败')
    router.push(`/admin/warehouse/${warehouseId}`)
  }
}

async function fetchAssetItems() {
  try {
    const res = await warehouseApi.getAssetItems(warehouseId, itemId, {
      status: assetFilter.value || '',
      page: assetPage.value,
      pageSize: assetPageSize.value
    })
    assetItems.value = res.data.list
    assetTotal.value = res.data.total
  } catch { /* handled */ }
}

// =========== 资产出入库 ===========
function quickAssetOut(aRow) {
  pendingOutAsset.value = aRow
  outInstallForm.asset_barcode = aRow.asset_barcode
  outInstallForm.source_type = ''
  outInstallForm.install_location = aRow.install_location || ''
  outInstallForm.remark = ''
  if (outDestOptions.value.length === 0) fetchSourceTypes()
  outInstallVisible.value = true
}

async function handleConfirmOutInstall() {
  if (!outInstallForm.install_location.trim()) {
    ElMessage.warning('请填写安装位置')
    return
  }
  outInstalling.value = true
  try {
    const res = await warehouseApi.scanOut(warehouseId, itemId, {
      asset_barcode: outInstallForm.asset_barcode,
      source_type: outInstallForm.source_type,
      install_location: outInstallForm.install_location,
      remark: outInstallForm.remark
    })
    ElMessage.success(res.message || '出库成功')
    outInstallVisible.value = false
    fetchAssetItems()
  } catch { /* handled */ } finally { outInstalling.value = false }
}

async function quickAssetIn(aRow) {
  try {
    const res = await warehouseApi.scanIn(warehouseId, itemId, { asset_barcode: aRow.asset_barcode })
    ElMessage.success(res.message || '入库成功')
    fetchAssetItems()
  } catch { /* handled */ }
}

// =========== 资产编辑 ===========
function openAssetEdit(aRow) {
  assetEditForm.id = aRow.id
  assetEditForm.asset_barcode = aRow.asset_barcode
  assetEditForm.status = aRow.status
  assetEditForm.shelf_no = aRow.shelf_no || ''
  assetEditForm.install_location = aRow.install_location || ''
  assetEditForm.remark = aRow.remark || ''
  assetEditVisible.value = true
}

async function handleSaveAssetEdit() {
  assetEditingSaving.value = true
  try {
    await warehouseApi.updateAssetItem(warehouseId, itemId, assetEditForm.id, {
      status: assetEditForm.status,
      shelf_no: assetEditForm.shelf_no,
      install_location: assetEditForm.install_location,
      remark: assetEditForm.remark
    })
    ElMessage.success('资产条目已更新')
    assetEditVisible.value = false
    fetchAssetItems()
  } catch { /* handled */ } finally { assetEditingSaving.value = false }
}

// =========== 批次管理 ===========
function openBatchDialog(batch) {
  if (batch) {
    editingBatch.value = batch
    batchForm.batch_no = batch.batch_no; batchForm.quantity = batch.quantity; batchForm.unit = batch.unit || '件'
    batchForm.unit_price = batch.unit_price || 0
    batchForm.production_date = batch.production_date || ''; batchForm.expiry_date = batch.expiry_date || ''; batchForm.remark = batch.remark || ''
  } else {
    editingBatch.value = null; batchForm.batch_no = ''; batchForm.quantity = 0; batchForm.unit = '件'
    batchForm.unit_price = 0; batchForm.production_date = ''; batchForm.expiry_date = ''; batchForm.remark = ''
  }
  batchVisible.value = true
}

async function handleSaveBatch() {
  if (!batchForm.batch_no.trim()) { ElMessage.warning('请输入批次号'); return }
  batchSubmitting.value = true
  try {
    if (editingBatch.value) {
      await warehouseApi.updateBatch(warehouseId, itemId, editingBatch.value.id, { ...batchForm }); ElMessage.success('批次已更新')
    } else {
      await warehouseApi.createBatch(warehouseId, itemId, { ...batchForm }); ElMessage.success('批次已创建')
    }
    batchVisible.value = false
    const res = await warehouseApi.getBatches(warehouseId, itemId); batches.value = res.data || []
  } catch { /* handled */ } finally { batchSubmitting.value = false }
}

async function handleDeleteBatch(batchId) {
  try {
    await warehouseApi.deleteBatch(warehouseId, itemId, batchId)
    ElMessage.success('批次已删除')
    const res = await warehouseApi.getBatches(warehouseId, itemId); batches.value = res.data || []
  } catch { /* handled */ }
}

// =========== 工具函数 ===========
function statusTagType(status) {
  const map = { normal: 'success', damaged: 'warning', lent: 'info', lost: 'danger' }
  return map[status] || 'info'
}
function statusLabel(status) {
  const map = { normal: '正常', damaged: '损坏', lent: '借出', lost: '遗失' }
  return map[status] || status
}
function assetStatusType(status) {
  const map = { in: 'success', out: 'warning', damaged: 'danger', lost: 'info', reserved: 'info' }
  return map[status] || 'info'
}
function assetStatusLabel(status) {
  const map = { in: '在库', out: '已出库', damaged: '损坏', lost: '遗失', reserved: '预留' }
  return map[status] || status
}

onMounted(() => {
  fetchItemDetail()
})
</script>

<style scoped>
.item-detail-page {
  display: flex; flex-direction: column; gap: 12px;
}
.detail-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.topbar-left { display: flex; align-items: center; gap: 8px; }
.item-title { margin: 0; font-size: 18px; }
.info-card, .section-card { border-radius: 8px; }
.card-header {
  display: flex; justify-content: space-between; align-items: center;
}
.card-stats { color: #909399; font-size: 13px; }
.asset-filter { margin-bottom: 10px; }
.empty-hint { color: #909399; font-size: 13px; padding: 16px 0; text-align: center; }
.pagination { margin-top: 12px; display: flex; justify-content: flex-end; }

@media (max-width: 768px) {
  .item-detail-page { gap: 8px; }
  .detail-topbar {
    flex-direction: column;
    gap: 6px;
    align-items: flex-start;
    padding: 10px 14px;
  }
  .item-title { font-size: 15px; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-dialog) { width: 95% !important; max-width: 95vw !important; }
  .pagination { justify-content: center; }
}
</style>
