<template>
  <div class="order-form-page">
    <!-- 顶栏 -->
    <div class="of-topbar">
      <div class="of-back">
        <el-button text @click="$router.push(`/admin/warehouse/${warehouseId}/orders`)">
          <el-icon><ArrowLeft /></el-icon> 返回单据列表
        </el-button>
        <h2>{{ pageTitle }}</h2>
      </div>
      <div v-if="!readonly">
        <el-button @click="handleSaveDraft" :loading="saving">保存草稿</el-button>
        <el-button type="primary" @click="handleConfirmAndGo" :loading="confirming">
          {{ isNew ? '创建并确认' : '确认出入库' }}
        </el-button>
      </div>
      <div v-else>
        <el-tag v-if="order" :type="statusTagType(order.status)" size="large">
          {{ statusLabel(order.status) }}
        </el-tag>
      </div>
    </div>

    <!-- 单据头 -->
    <div class="of-card">
      <h3>单据信息</h3>
      <el-form :model="header" label-width="90px" :disabled="readonly" class="of-header-form">
        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="单据类型" required>
              <el-radio-group v-model="header.type" :disabled="!isNew">
                <el-radio value="in">📥 入库单</el-radio>
                <el-radio value="out">📤 出库单</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item :label="header.type === 'in' ? '来源' : '去向'">
              <el-select v-model="header.source_type" :placeholder="'选择' + (header.type === 'in' ? '来源' : '去向') + '类型'" clearable style="width:100%">
                <el-option v-for="opt in currentSourceOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="经手人">
              <el-select v-model="header.target_person" :placeholder="'选择' + (header.type === 'in' ? '入库' : '出库') + '经手人'" clearable filterable allow-create style="width:100%">
                <el-option v-for="u in keeperUsers" :key="u.id" :label="u.nickname" :value="u.nickname" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="20">
          <el-col :span="8">
            <el-form-item label="关联单号">
              <el-input v-model="header.source_ref" placeholder="采购单号/出库单号等" maxlength="50" :disabled="!!header.source_ref">
                <template v-if="!header.source_ref" #append>
                  <el-button v-if="header.source_type === 'purchase'" @click="openPODialog">选择采购</el-button>
                  <el-button v-else-if="header.type === 'in' && (header.source_type === 'borrow_in' || header.source_type === 'transfer')" @click="openOutOrderDialog">选择出库</el-button>
                  <el-button v-else-if="header.type === 'out' && header.source_type === 'sale'" @click="openSODialog">选择销售</el-button>
                </template>
              </el-input>
              <el-button v-if="header.source_ref" text type="danger" size="small" @click="clearSourceLink" style="margin-top:4px">清除关联</el-button>
            </el-form-item>
          </el-col>
          <el-col :span="16">
            <el-form-item label="备注">
              <el-input v-model="header.remark" placeholder="备注信息" maxlength="500" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row v-if="order && order.order_no">
          <el-col :span="24">
            <el-form-item label="单据号">
              <el-tag>{{ order.order_no }}</el-tag>
              <span style="margin-left:10px;color:#909399;font-size:13px">
                创建时间：{{ order.created_at }} | 操作人：{{ order.operator_nickname }}
              </span>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </div>

    <!-- 明细行 -->
    <div class="of-card">
      <div class="of-items-header">
        <h3>明细行</h3>
        <el-button v-if="!readonly" type="primary" size="small" @click="openAddItemDialog">
          + 添加物品
        </el-button>
      </div>
      <el-table :data="items" stripe style="width:100%">
        <el-table-column label="#" width="50" align="center">
          <template #default="{ $index }">{{ $index + 1 }}</template>
        </el-table-column>
        <el-table-column label="物品" min-width="150">
          <template #default="{ row }">
            <span>{{ row.item_name }}</span>
            <span style="color:#909399;margin-left:4px;font-size:12px">{{ row.unit }}</span>
            <el-tag v-if="row.tracking_mode === 'asset'" size="small" type="info" style="margin-left:6px">逐件</el-tag>
            <div v-if="row.tracking_mode === 'quantity' && row.stock_qty !== undefined" style="color:#909399;font-size:11px">
              库存：{{ row.stock_qty }} {{ row.unit }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="资产条码" width="160">
          <template #default="{ row }">
            <template v-if="row.tracking_mode === 'asset'">
              <el-input
                v-if="!readonly && header.type === 'out'"
                v-model="row.asset_barcode"
                placeholder="扫码或输入条码"
                size="small"
                clearable
                :disabled="readonly"
              />
              <span v-else>{{ row.asset_barcode || '-' }}</span>
            </template>
            <span v-else style="color:#c0c4cc">-</span>
          </template>
        </el-table-column>
        <el-table-column label="数量" width="140" align="center">
          <template #default="{ row }">
            <template v-if="row.tracking_mode !== 'asset'">
              <el-input-number
                v-if="!readonly"
                v-model="row.quantity"
                :min="0.01"
                :step="1"
                :precision="2"
                size="small"
                controls-position="right"
                style="width:110px"
                :disabled="readonly"
              />
              <span v-else>{{ row.quantity }}</span>
              <span style="margin-left:4px;font-size:12px;color:#909399">{{ row.unit }}</span>
            </template>
            <template v-else>
              <el-tag size="small" type="info">×1</el-tag>
              <span v-if="readonly" style="margin-left:4px;font-size:12px;color:#909399">{{ row.unit }}</span>
            </template>
          </template>
        </el-table-column>
        <el-table-column label="单价" width="110" align="right">
          <template #default="{ row }">
            <el-input-number
              v-if="!readonly"
              v-model="row.unit_price"
              :min="0"
              :precision="2"
              size="small"
              controls-position="right"
              style="width:100px"
              :disabled="readonly"
            />
            <span v-else-if="row.unit_price">¥{{ row.unit_price }}</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column label="小计" width="110" align="right">
          <template #default="{ row }">
            <span v-if="row.quantity && row.unit_price">¥{{ (row.quantity * row.unit_price).toFixed(2) }}</span>
            <span v-else>-</span>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="100" show-overflow-tooltip>
          <template #default="{ row }">
            <el-input v-if="!readonly" v-model="row.remark" size="small" placeholder="备注" maxlength="200" :disabled="readonly" />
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
        暂无明细行，请点击「添加物品」
      </div>
    </div>

    <!-- 添加物品弹窗 -->
    <el-dialog v-model="addItemVisible" :title="addItemDialogTitle" width="600px" :close-on-click-modal="false">
      <el-form :model="addItemForm" label-width="80px">
        <!-- 采购单模式 -->
        <template v-if="addItemMode === 'po'">
          <el-form-item label="采购单品" required>
            <el-select v-model="addItemForm.po_item_id" placeholder="选择采购单产品" style="width:100%" @change="onPOItemSelected">
              <el-option
                v-for="pi in poItems"
                :key="pi.id"
                :label="`${pi.product_name} (${pi.unit}) 待收:${pi.quantity - pi.received_quantity}/${pi.quantity}`"
                :value="pi.id"
              />
            </el-select>
          </el-form-item>
          <template v-if="addItemForm.po_item_id">
            <el-form-item label="管理方式">
              <el-switch v-model="addItemForm.is_asset" active-text="计件" inactive-text="计数" />
            </el-form-item>
            <template v-if="addItemForm.is_asset">
              <div v-for="(bc, idx) in scannedBarcodes" :key="idx"
                style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                <el-tag type="success">{{ bc }}</el-tag>
                <el-button text type="danger" size="small" @click="scannedBarcodes.splice(idx,1)">删除</el-button>
              </div>
              <el-form-item label="扫码">
                <el-input ref="barcodeInput" v-model="currentBarcode" placeholder="扫描或输入条码，回车保存" @keyup.enter="addBarcode">
                  <template #append><el-button @click="addBarcode">保存</el-button></template>
                </el-input>
              </el-form-item>
              <div style="color:#909399;font-size:12px">已扫描 {{ scannedBarcodes.length }} / 待收 {{ addItemForm.max_qty }}</div>
            </template>
            <template v-else>
              <el-form-item label="数量" required>
                <el-input-number v-model="addItemForm.quantity" :min="0.01" :step="1" :precision="2" :max="addItemForm.max_qty" style="width:200px" />
                <span style="margin-left:6px;color:#909399">{{ selectedPOItem?.unit || '件' }}</span>
              </el-form-item>
              <el-form-item label="单价">
                <el-input-number v-model="addItemForm.unit_price" :min="0" :precision="2" style="width:200px" />
                <span style="margin-left:4px;font-size:12px;color:#909399">元</span>
              </el-form-item>
              <el-form-item label="备注">
                <el-input v-model="addItemForm.remark" placeholder="明细备注" maxlength="200" />
              </el-form-item>
            </template>
          </template>
        </template>

        <!-- 出库单关联模式（入库借调入/迁移） -->
        <template v-else-if="addItemMode === 'out-order'">
          <el-form-item label="出库单品" required>
            <el-select v-model="addItemForm.po_item_id" placeholder="选择出库单产品" style="width:100%" @change="onOutOrderItemSelected">
              <el-option
                v-for="oi in outOrderItems"
                :key="oi.id"
                :label="`${oi.item_name} (${oi.unit}) 待入:${oi.quantity - (oi.linked_in_quantity || 0)}/${oi.quantity}`"
                :value="oi.id"
              />
            </el-select>
          </el-form-item>
          <template v-if="addItemForm.po_item_id">
            <el-form-item label="管理方式">
              <el-switch v-model="addItemForm.is_asset" active-text="计件" inactive-text="计数" />
            </el-form-item>
            <template v-if="addItemForm.is_asset">
              <div v-for="(bc, idx) in scannedBarcodes" :key="idx"
                style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                <el-tag type="success">{{ bc }}</el-tag>
                <el-button text type="danger" size="small" @click="scannedBarcodes.splice(idx,1)">删除</el-button>
              </div>
              <el-form-item label="扫码">
                <el-input ref="barcodeInput" v-model="currentBarcode" placeholder="扫描或输入条码，回车保存" @keyup.enter="addBarcode">
                  <template #append><el-button @click="addBarcode">保存</el-button></template>
                </el-input>
              </el-form-item>
              <div style="color:#909399;font-size:12px">已扫描 {{ scannedBarcodes.length }} / {{ selectedOutOrderItem?.max_qty }}</div>
            </template>
            <template v-else>
              <el-form-item label="数量" required>
                <el-input-number v-model="addItemForm.quantity" :min="0.01" :step="1" :precision="2" :max="selectedOutOrderItem?.max_qty" style="width:200px" />
                <span style="margin-left:6px;color:#909399">{{ selectedOutOrderItem?.unit || '件' }}</span>
              </el-form-item>
              <el-form-item label="单价">
                <el-input-number v-model="addItemForm.unit_price" :min="0" :precision="2" style="width:200px" />
                <span style="margin-left:4px;font-size:12px;color:#909399">元</span>
              </el-form-item>
              <el-form-item label="备注">
                <el-input v-model="addItemForm.remark" placeholder="明细备注" maxlength="200" />
              </el-form-item>
            </template>
          </template>
        </template>

        <!-- 销售单关联模式（出库 sale 类型用） -->
        <template v-else-if="addItemMode === 'sale'">
          <el-form-item label="销售产品" required>
            <el-select v-model="addItemForm.po_item_id" placeholder="选择销售单产品" style="width:100%" @change="onSOItemSelected">
              <el-option
                v-for="si in soItems"
                :key="si.id"
                :label="`${si.product_name || '产品#'+si.product_id} 待发:${si.quantity - (si.shipped_quantity || 0)}/${si.quantity}`"
                :value="si.id"
              />
            </el-select>
          </el-form-item>
          <template v-if="addItemForm.po_item_id">
            <template v-if="addItemForm.is_asset">
              <div v-for="(bc, idx) in scannedBarcodes" :key="idx"
                style="display:flex;align-items:center;gap:8px;margin-bottom:6px">
                <el-tag type="success">{{ bc }}</el-tag>
                <el-button text type="danger" size="small" @click="scannedBarcodes.splice(idx,1)">删除</el-button>
              </div>
              <el-form-item label="扫码">
                <el-input ref="barcodeInput" v-model="currentBarcode" placeholder="扫描或输入条码，回车保存" @keyup.enter="addBarcode">
                  <template #append><el-button @click="addBarcode">保存</el-button></template>
                </el-input>
              </el-form-item>
              <div style="color:#909399;font-size:12px">已扫描 {{ scannedBarcodes.length }} / 待发 {{ addItemForm.max_qty }}</div>
            </template>
            <template v-else>
              <el-form-item label="数量" required>
                <el-input-number v-model="addItemForm.quantity" :min="1" :step="1" :precision="0" :max="selectedSOItem?.max_qty" style="width:200px" />
                <span style="margin-left:6px;color:#909399">{{ selectedSOItem?.unit || '件' }}</span>
              </el-form-item>
              <el-form-item label="单价">
                <el-input-number v-model="addItemForm.unit_price" :min="0" :precision="2" style="width:200px" />
                <span style="margin-left:4px;font-size:12px;color:#909399">元</span>
              </el-form-item>
              <el-form-item label="备注">
                <el-input v-model="addItemForm.remark" placeholder="明细备注" maxlength="200" />
              </el-form-item>
            </template>
          </template>
        </template>

        <!-- 扫码模式（返厂维修/报废出库） -->
        <template v-else-if="addItemMode === 'scan'">
          <el-form-item label="选择物品" required>
            <el-select v-model="addItemForm.item_id" placeholder="搜索物品名称" filterable style="width:100%" @change="onItemSelected">
              <el-option
                v-for="it in searchItemOptions"
                :key="it.id"
                :label="`${it.name} (${it.unit})${it.tracking_mode === 'asset' ? ' [逐件]' : ''} - 库存:${it.quantity}`"
                :value="it.id"
              >
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <span>{{ it.name }}<el-tag v-if="it.tracking_mode === 'asset'" size="small" type="info" style="margin-left:4px">逐件</el-tag></span>
                  <span style="color:#909399;font-size:12px">库存:{{ it.quantity }} {{ it.unit }}</span>
                </div>
              </el-option>
            </el-select>
          </el-form-item>
          <el-form-item v-if="selectedSearchItem" label="条码" required>
            <el-input ref="barcodeInput" v-model="addItemForm.asset_barcode" placeholder="扫描或输入条码" @keyup.enter="doAddItem" />
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model="addItemForm.remark" placeholder="明细备注" maxlength="200" />
          </el-form-item>
        </template>

        <!-- 通用物品选择模式 -->
        <template v-else>
          <el-form-item label="选择物品" required>
            <el-select v-model="addItemForm.item_id" placeholder="搜索物品名称" filterable style="width:100%" @change="onItemSelected">
              <el-option
                v-for="it in searchItemOptions"
                :key="it.id"
                :label="`${it.name} (${it.unit})${it.tracking_mode === 'asset' ? ' [逐件]' : ''} - 库存:${it.quantity}`"
                :value="it.id"
              >
                <div style="display:flex;justify-content:space-between;align-items:center">
                  <span>{{ it.name }}<el-tag v-if="it.tracking_mode === 'asset'" size="small" type="info" style="margin-left:4px">逐件</el-tag></span>
                  <span style="color:#909399;font-size:12px">库存:{{ it.quantity }} {{ it.unit }}</span>
                </div>
              </el-option>
            </el-select>
          </el-form-item>
          <el-form-item v-if="selectedSearchItem?.tracking_mode === 'asset' && header.type === 'out'" label="资产条码">
            <el-input v-model="addItemForm.asset_barcode" placeholder="请输入资产条码" />
          </el-form-item>
          <el-form-item v-if="selectedSearchItem?.tracking_mode === 'asset' && header.type === 'in'" label="资产条码">
            <el-input v-model="addItemForm.asset_barcode" placeholder="入库资产条码（选填）" />
          </el-form-item>
          <el-form-item v-if="selectedSearchItem?.tracking_mode !== 'asset'" label="数量" required>
            <el-input-number v-model="addItemForm.quantity" :min="0.01" :step="1" :precision="2" style="width:200px" />
            <span style="margin-left:6px;color:#909399">{{ selectedSearchItem?.unit || '件' }}</span>
          </el-form-item>
          <el-form-item label="单价">
            <el-input-number v-model="addItemForm.unit_price" :min="0" :precision="2" style="width:200px" />
            <span style="margin-left:4px;font-size:12px;color:#909399">元</span>
          </el-form-item>
          <el-form-item label="备注">
            <el-input v-model="addItemForm.remark" placeholder="明细备注" maxlength="200" />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button @click="addItemVisible = false">取消</el-button>
        <el-button type="primary" @click="doAddItem">添加</el-button>
      </template>
    </el-dialog>

    <!-- 采购单选择弹窗 -->
    <el-dialog v-model="poDialogVisible" title="选择未完成采购单" width="700px" :close-on-click-modal="false">
      <el-table :data="pendingOrders" @row-click="onPOSelected" highlight-current-row style="cursor:pointer">
        <el-table-column prop="order_no" label="采购单号" width="180" />
        <el-table-column prop="supplier_name" label="供应商" min-width="150" />
        <el-table-column prop="status" label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === 'pending' ? 'warning' : 'info'" size="small">
              {{ row.status === 'pending' ? '待收货' : '部分收货' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="item_count" label="品种数" width="70" align="center" />
        <el-table-column prop="created_at" label="创建时间" width="110" />
      </el-table>
      <div v-if="pendingOrders.length === 0" style="text-align:center;padding:40px;color:#909399">
        暂无未完成的采购单
      </div>
      <template #footer>
        <el-button @click="poDialogVisible = false">取消</el-button>
      </template>
    </el-dialog>

    <!-- 出库单选择弹窗（入库借调入/迁移关联用） -->
    <el-dialog v-model="outOrderDialogVisible" title="选择已确认的出库单" width="700px" :close-on-click-modal="false">
      <el-table :data="pendingOutOrders" @row-click="onOutOrderSelected" highlight-current-row style="cursor:pointer">
        <el-table-column prop="order_no" label="出库单号" width="180" />
        <el-table-column prop="warehouse_name" label="来源仓库" min-width="140" />
        <el-table-column prop="source_type" label="类型" width="90">
          <template #default="{ row }">
            <el-tag size="small">{{ row.source_type === 'borrow_out' ? '借调出' : '迁移出' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="item_count" label="品种数" width="70" align="center" />
        <el-table-column prop="created_at" label="创建时间" width="110" />
      </el-table>
      <div v-if="pendingOutOrders.length === 0" style="text-align:center;padding:40px;color:#909399">
        暂无可关联的出库单
      </div>
      <template #footer>
        <el-button @click="outOrderDialogVisible = false">取消</el-button>
      </template>
    </el-dialog>

    <!-- 销售单选择弹窗（出库 sale 类型关联用） -->
    <el-dialog v-model="soDialogVisible" title="选择已确认的销售订单" width="700px" :close-on-click-modal="false">
      <el-table :data="pendingSOOrders" @row-click="onSOSelected" highlight-current-row style="cursor:pointer">
        <el-table-column prop="order_no" label="销售单号" width="180" />
        <el-table-column prop="customer_name" label="客户" min-width="140" />
        <el-table-column prop="status" label="状态" width="90">
          <template #default="{ row }">
            <el-tag size="small" type="success">已确认</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="item_count" label="品种数" width="70" align="center" />
        <el-table-column prop="created_at" label="创建时间" width="110" />
      </el-table>
      <div v-if="pendingSOOrders.length === 0" style="text-align:center;padding:40px;color:#909399">
        暂无可关联的销售订单
      </div>
      <template #footer>
        <el-button @click="soDialogVisible = false">取消</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft } from '@element-plus/icons-vue'
import { warehouseApi, userApi, purchaseApi, salesApi } from '../../api'

const route = useRoute()
const router = useRouter()
const warehouseId = route.params.id
const orderId = computed(() => route.params.orderId || undefined)

const isNew = computed(() => !orderId.value)

// =========== 单据头 ===========
const order = ref(null)
const header = reactive({
  type: 'in',
  source_type: '',
  source_ref: '',
  target_person: '',
  remark: ''
})

const readonly = computed(() => {
  if (isNew.value) return false
  return order.value?.status !== 'draft'
})

const pageTitle = computed(() => {
  if (isNew.value) return '新建出入库单'
  if (order.value) return `单据 ${order.value.order_no}`
  return '单据详情'
})

// =========== 来源/去向枚举 ===========
const sourceTypes = ref({ in: [], out: [] })

const currentSourceOptions = computed(() =>
  header.type === 'in' ? sourceTypes.value.in : sourceTypes.value.out
)

async function fetchSourceTypes() {
  try {
    const res = await warehouseApi.getSourceTypes()
    sourceTypes.value = res.data || { in: [], out: [] }
  } catch { /* 非关键 */ }
}

// =========== 经手人 ===========
const keeperUsers = ref([])

async function fetchKeeperUsers() {
  try {
    const res = await userApi.getByRole('keeper')
    keeperUsers.value = res.data || []
  } catch { /* 非关键 */ }
}

// =========== 采购单关联 ===========
const poDialogVisible = ref(false)
const pendingOrders = ref([])
const selectedPOId = ref(null)
const poItems = ref([])

// =========== 出库单关联（入库借调入/迁移用） ===========
const outOrderDialogVisible = ref(false)
const pendingOutOrders = ref([])
const selectedOutOrderId = ref(null)
const outOrderItems = ref([])

// =========== 销售单关联（出库 sale 类型用） ===========
const soDialogVisible = ref(false)
const pendingSOOrders = ref([])
const selectedSOId = ref(null)
const soItems = ref([])

async function openSODialog() {
  if (!(header.type === 'out' && header.source_type === 'sale')) {
    ElMessage.warning('请先将类型设为「出库单」且来源类型为「销售出库」')
    return
  }
  try {
    const res = await salesApi.getPendingOrders({ warehouse_id: warehouseId })
    pendingSOOrders.value = res.data.list || []
    if (pendingSOOrders.value.length === 0) {
      ElMessage.info('暂无已确认的销售订单')
    }
    soDialogVisible.value = true
  } catch {
    ElMessage.error('获取销售单列表失败')
  }
}

async function onSOSelected(row) {
  try {
    const res = await salesApi.getOrderDetail(row.id)
    const soData = res.data
    const items = (soData.items || []).filter(it => it.quantity > (it.shipped_quantity || 0))
    // 查询每个物品的 tracking_mode（逐件管理需扫码出库）
    for (const item of items) {
      if (item.item_id) {
        try {
          const whRes = await warehouseApi.getItemDetail(warehouseId, item.item_id)
          item.tracking_mode = (whRes.data?.item || whRes.data)?.tracking_mode || 'quantity'
        } catch { item.tracking_mode = 'quantity' }
      } else {
        item.tracking_mode = 'quantity'
      }
    }
    soItems.value = items
    selectedSOId.value = row.id
    header.source_ref = row.order_no
    items.value = []
    soDialogVisible.value = false
    ElMessage.success(`已关联销售单 ${row.order_no}，可添加 ${soItems.value.length} 种产品`)
  } catch {
    ElMessage.error('获取销售单详情失败')
  }
}

function clearSO() {
  header.source_ref = ''
  selectedSOId.value = null
  soItems.value = []
  items.value = []
}

async function openOutOrderDialog() {
  if (!(header.type === 'in' && (header.source_type === 'borrow_in' || header.source_type === 'transfer'))) {
    ElMessage.warning('请先将类型设为「入库单」且来源类型为「借调入」或「迁移入库」')
    return
  }
  try {
    const res = await warehouseApi.getPendingOutOrders(warehouseId)
    pendingOutOrders.value = res.data.list || []
    if (pendingOutOrders.value.length === 0) {
      ElMessage.info('暂无其他仓库已确认的出库单')
    }
    outOrderDialogVisible.value = true
  } catch {
    ElMessage.error('获取出库单列表失败')
  }
}

async function onOutOrderSelected(row) {
  try {
    const res = await warehouseApi.getOrderDetail(row.warehouse_id, row.id)
    const outData = res.data
    outOrderItems.value = (outData.items || []).filter(it => (it.linked_in_quantity || 0) < it.quantity)
    selectedOutOrderId.value = row.id
    header.source_ref = row.order_no
    items.value = []
    outOrderDialogVisible.value = false
    ElMessage.success(`已关联出库单 ${row.order_no}，可添加 ${outOrderItems.value.length} 种物品`)
  } catch {
    ElMessage.error('获取出库单详情失败')
  }
}

function clearOutOrder() {
  header.source_ref = ''
  selectedOutOrderId.value = null
  outOrderItems.value = []
  items.value = []
}

async function openPODialog() {
  if (header.source_type !== 'purchase') { ElMessage.warning('请先将来源类型设为「采购入库」'); return }
  try {
    const res = await purchaseApi.getPendingOrders({ warehouse_id: warehouseId })
    pendingOrders.value = res.data.list || []
    if (pendingOrders.value.length === 0) {
      ElMessage.info('暂无未完成的采购单')
    }
    poDialogVisible.value = true
  } catch {
    ElMessage.error('获取采购单列表失败')
  }
}

async function onPOSelected(row) {
  try {
    const res = await purchaseApi.getOrderDetail(row.id)
    const poData = res.data
    // 筛选未收齐的明细行
    poItems.value = (poData.items || []).filter(it => it.quantity > it.received_quantity)
    selectedPOId.value = row.id
    header.source_ref = row.order_no
    items.value = []
    poDialogVisible.value = false
    ElMessage.success(`已关联采购单 ${row.order_no}，可添加 ${poItems.value.length} 种物品`)
  } catch {
    ElMessage.error('获取采购单详情失败')
  }
}

function clearSourceLink() {
  header.source_ref = ''
  if (selectedPOId.value) {
    selectedPOId.value = null
    poItems.value = []
  }
  if (selectedOutOrderId.value) {
    selectedOutOrderId.value = null
    outOrderItems.value = []
  }
  if (selectedSOId.value) {
    selectedSOId.value = null
    soItems.value = []
  }
  items.value = []
}

// =========== 明细行 ===========
const items = ref([])

// =========== 加载已有单据 ===========
async function fetchOrder() {
  if (isNew.value) return
  loadingOrder.value = true
  try {
    const res = await warehouseApi.getOrderDetail(warehouseId, orderId.value)
    const data = res.data
    order.value = data
    header.type = data.type
    header.source_type = data.source_type || ''
    header.source_ref = data.source_ref || ''
    header.target_person = data.target_person || ''
    header.remark = data.remark || ''
    items.value = (data.items || []).map(it => ({
      ...it,
      item_name: it.item_name || '物品#' + it.item_id,
      unit: it.unit || '',
      tracking_mode: it.tracking_mode || 'quantity',
      stock_qty: it.stock_qty,
      _orig: { ...it }
    }))
  } catch {
    ElMessage.error('单据不存在')
    router.push(`/admin/warehouse/${warehouseId}/orders`)
  } finally {
    // 等待 watch(header.type) 回调执行完毕后再重置标记
    // （watch 默认 flush:'pre' 以微任务异步执行，
    //   nextTick 确保 watch 先运行并因 loadingOrder=true 跳过）
    await nextTick()
    loadingOrder.value = false
  }
}

// =========== 添加物品搜索 ===========
const addItemVisible = ref(false)
const itemSearching = ref(false)
const searchItemOptions = ref([])
const selectedSearchItem = ref(null)
const addItemMode = ref('select')  // select | scan | po | sale | out-order

const addItemForm = reactive({
  item_id: null,
  po_item_id: null,
  asset_barcode: '',
  quantity: 1,
  unit_price: 0,
  remark: '',
  is_asset: false,
  max_qty: 0
})

// 采购单模式下当前选中的产品
const selectedPOItem = computed(() =>
  poItems.value.find(pi => pi.id === addItemForm.po_item_id) || null
)

// 出库单关联模式下当前选中的产品
const selectedOutOrderItem = computed(() => {
  const oi = outOrderItems.value.find(it => it.id === addItemForm.po_item_id)
  if (!oi) return null
  return { ...oi, max_qty: oi.quantity - (oi.linked_in_quantity || 0), unit: oi.unit || '件' }
})

// 销售单关联模式下当前选中的产品
const selectedSOItem = computed(() => {
  const si = soItems.value.find(it => it.id === addItemForm.po_item_id)
  if (!si) return null
  return { ...si, max_qty: si.quantity - (si.shipped_quantity || 0), unit: si.unit || '件' }
})

function onSOItemSelected(val) {
  const si = soItems.value.find(it => it.id === val)
  if (si) {
    addItemForm.max_qty = si.quantity - (si.shipped_quantity || 0)
    addItemForm.quantity = 1
    addItemForm.unit_price = si.unit_price || 0
    addItemForm.remark = ''
    addItemForm.is_asset = (si.tracking_mode === 'asset')
    scannedBarcodes.value = []
    currentBarcode.value = ''
  }
}

function onOutOrderItemSelected(val) {
  const oi = outOrderItems.value.find(it => it.id === val)
  if (oi) {
    addItemForm.max_qty = oi.quantity - (oi.linked_in_quantity || 0)
    addItemForm.quantity = 1
    addItemForm.unit_price = oi.unit_price || 0
    addItemForm.remark = ''
    addItemForm.is_asset = false
    scannedBarcodes.value = []
    currentBarcode.value = ''
  }
}

// 弹窗标题
const addItemDialogTitle = computed(() => {
  switch (addItemMode.value) {
    case 'po': return '添加采购物品'
    case 'out-order': return '添加入库物品（关联出库单）'
    case 'scan': return '扫码出库'
    case 'sale': return '添加销售物品'
    default: return '添加物品'
  }
})

// 计件扫码相关
const currentBarcode = ref('')
const scannedBarcodes = ref([])
const barcodeInput = ref(null)

function openAddItemDialog() {
  addItemForm.item_id = null
  addItemForm.po_item_id = null
  addItemForm.asset_barcode = ''
  addItemForm.quantity = 1
  addItemForm.unit_price = 0
  addItemForm.remark = ''
  addItemForm.is_asset = false
  addItemForm.max_qty = 0
  selectedSearchItem.value = null
  searchItemOptions.value = []
  scannedBarcodes.value = []
  currentBarcode.value = ''

  // ---- 入库类型判断 ----
  if (header.type === 'in') {
    const st = header.source_type
    if ((st === 'borrow_in' || st === 'transfer') && !selectedOutOrderId.value) {
      // 先弹出出库单选择弹窗
      openOutOrderDialog()
      return
    }
    if (selectedOutOrderId.value) {
      addItemMode.value = 'out-order'
      addItemVisible.value = true
      nextTick(() => barcodeInput.value?.focus())
      return
    }
    if (selectedPOId.value) {
      addItemMode.value = 'po'
      addItemVisible.value = true
      nextTick(() => barcodeInput.value?.focus())
      return
    }
    // 其他入库类型：物品选择
    addItemMode.value = 'select'
    searchItems('')
    addItemVisible.value = true
    return
  }

  // ---- 出库类型判断 ----
  const st = header.source_type
  if (st === 'repair' || st === 'scrap') {
    addItemMode.value = 'scan'
    searchItems('')
    addItemVisible.value = true
    nextTick(() => barcodeInput.value?.focus())
  } else if (st === 'sale') {
    if (!selectedSOId.value) {
      // 先弹出销售单选择弹窗
      openSODialog()
      return
    }
    addItemMode.value = 'sale'
    addItemVisible.value = true
  } else {
    // borrow_out / other_out: 通用物品选择
    addItemMode.value = 'select'
    searchItems('')
    addItemVisible.value = true
  }
}

async function searchItems(query) {
  itemSearching.value = true
  try {
    const res = await warehouseApi.getItems(warehouseId, { keyword: query || '', pageSize: 200 })
    searchItemOptions.value = res.data.list || []
  } catch { /* handled */ } finally { itemSearching.value = false }
}

function onItemSelected(val) {
  const found = searchItemOptions.value.find(it => it.id === val)
  selectedSearchItem.value = found || null
  if (found) {
    addItemForm.quantity = 1
    addItemForm.asset_barcode = ''
    addItemForm.unit_price = 0
    addItemForm.remark = ''
  }
}

function onPOItemSelected(val) {
  const pi = poItems.value.find(it => it.id === val)
  if (pi) {
    addItemForm.max_qty = pi.quantity - pi.received_quantity
    addItemForm.quantity = 1
    addItemForm.unit_price = pi.unit_price || 0
    addItemForm.remark = ''
    addItemForm.is_asset = false
    scannedBarcodes.value = []
    currentBarcode.value = ''
  }
}

function addBarcode() {
  const bc = currentBarcode.value.trim()
  if (!bc) return
  if (scannedBarcodes.value.includes(bc)) {
    ElMessage.warning('该条码已扫描')
    return
  }
  if (scannedBarcodes.value.length >= addItemForm.max_qty) {
    ElMessage.warning(`最多扫描 ${addItemForm.max_qty} 个条码`)
    return
  }
  scannedBarcodes.value.push(bc)
  currentBarcode.value = ''
  nextTick(() => barcodeInput.value?.focus())
}

function doAddItem() {
  // 采购单模式
  if (addItemMode.value === 'po') {
    if (!addItemForm.po_item_id) { ElMessage.warning('请选择采购单产品'); return }
    const pi = selectedPOItem.value
    if (!pi) { ElMessage.warning('产品信息加载异常，请重新选择'); return }

    if (addItemForm.is_asset) {
      if (scannedBarcodes.value.length === 0) { ElMessage.warning('请至少扫描一个条码'); return }
      for (const bc of scannedBarcodes.value) {
        const dup = items.value.find(it => it.asset_barcode === bc)
        if (dup) { ElMessage.warning(`条码 ${bc} 已在明细中，已跳过`); continue }
        items.value.push({
          item_id: pi.item_id || null,
          product_id: pi.product_id,
          po_item_id: pi.id,
          item_name: pi.product_name,
          unit: pi.unit || '件',
          tracking_mode: 'asset',
          stock_qty: undefined,
          asset_barcode: bc,
          quantity: 1,
          unit_price: addItemForm.unit_price || 0,
          remark: pi.product_name
        })
      }
    } else {
      if (!addItemForm.quantity || addItemForm.quantity <= 0) { ElMessage.warning('请输入数量'); return }
      if (addItemForm.quantity > addItemForm.max_qty) { ElMessage.warning(`数量不能超过待收量 ${addItemForm.max_qty}`); return }
      const dup = items.value.find(it => it.item_id === pi.item_id && it.tracking_mode !== 'asset')
      if (dup) { ElMessage.warning('该产品已在明细中，如需追加数量请编辑已有行'); return }
      items.value.push({
        item_id: pi.item_id || null,
        product_id: pi.product_id,
        po_item_id: pi.id,
        item_name: pi.product_name,
        unit: pi.unit || '件',
        tracking_mode: 'quantity',
        stock_qty: undefined,
        asset_barcode: '',
        quantity: addItemForm.quantity,
        unit_price: addItemForm.unit_price || 0,
        remark: addItemForm.remark || ''
      })
    }

    addItemVisible.value = false
    ElMessage.success('已添加明细行')
    return
  }

  // 出库单关联模式（入库借调入/迁移）
  if (addItemMode.value === 'out-order') {
    if (!addItemForm.po_item_id) { ElMessage.warning('请选择出库单品'); return }
    const oi = selectedOutOrderItem.value
    if (!oi) { ElMessage.warning('产品信息加载异常，请重新选择'); return }

    if (addItemForm.is_asset) {
      if (scannedBarcodes.value.length === 0) { ElMessage.warning('请至少扫描一个条码'); return }
      for (const bc of scannedBarcodes.value) {
        const dup = items.value.find(it => it.asset_barcode === bc)
        if (dup) { ElMessage.warning(`条码 ${bc} 已在明细中，已跳过`); continue }
        items.value.push({
          item_id: oi.item_id || null,
          product_id: oi.product_id || undefined,
          po_item_id: undefined,
          out_order_item_id: oi.id,
          item_name: oi.item_name,
          unit: oi.unit || '件',
          tracking_mode: 'asset',
          stock_qty: undefined,
          asset_barcode: bc,
          quantity: 1,
          unit_price: addItemForm.unit_price || 0,
          remark: oi.item_name
        })
      }
    } else {
      if (!addItemForm.quantity || addItemForm.quantity <= 0) { ElMessage.warning('请输入数量'); return }
      if (addItemForm.quantity > addItemForm.max_qty) { ElMessage.warning(`数量不能超过待入量 ${addItemForm.max_qty}`); return }
      const dup = items.value.find(it => it.out_order_item_id === oi.id && it.tracking_mode !== 'asset')
      if (dup) { ElMessage.warning('该产品已在明细中，如需追加数量请编辑已有行'); return }
      items.value.push({
        item_id: oi.item_id || null,
        product_id: oi.product_id || undefined,
        po_item_id: undefined,
        out_order_item_id: oi.id,
        item_name: oi.item_name,
        unit: oi.unit || '件',
        tracking_mode: 'quantity',
        stock_qty: undefined,
        asset_barcode: '',
        quantity: addItemForm.quantity,
        unit_price: addItemForm.unit_price || 0,
        remark: addItemForm.remark || ''
      })
    }

    addItemVisible.value = false
    ElMessage.success('已添加明细行')
    return
  }

  // 销售单关联模式（出库 sale 类型）
  if (addItemMode.value === 'sale') {
    if (!addItemForm.po_item_id) { ElMessage.warning('请选择销售产品'); return }
    const si = selectedSOItem.value
    if (!si) { ElMessage.warning('产品信息加载异常，请重新选择'); return }

    if (addItemForm.is_asset) {
      // 逐件管理：按扫描条码逐个添加
      if (scannedBarcodes.value.length === 0) { ElMessage.warning('请至少扫描一个条码'); return }
      for (const bc of scannedBarcodes.value) {
        const dup = items.value.find(it => it.asset_barcode === bc)
        if (dup) { ElMessage.warning(`条码 ${bc} 已在明细中，已跳过`); continue }
        items.value.push({
          item_id: si.item_id || null,
          product_id: si.product_id || undefined,
          po_item_id: undefined,
          out_order_item_id: undefined,
          so_item_id: si.id,
          item_name: si.product_name || ('产品#' + si.product_id),
          unit: si.unit || '件',
          tracking_mode: 'asset',
          stock_qty: si.stock_qty,
          asset_barcode: bc,
          quantity: 1,
          unit_price: addItemForm.unit_price || 0,
          remark: si.product_name || ''
        })
      }
    } else {
      // 计数管理：按数量添加
      if (!addItemForm.quantity || addItemForm.quantity <= 0) { ElMessage.warning('请输入数量'); return }
      if (addItemForm.quantity > addItemForm.max_qty) { ElMessage.warning(`数量不能超过待发量 ${addItemForm.max_qty}`); return }
      const dup = items.value.find(it => it.so_item_id === si.id && it.tracking_mode !== 'asset')
      if (dup) { ElMessage.warning('该产品已在明细中，如需追加数量请编辑已有行'); return }
      items.value.push({
        item_id: si.item_id || null,
        product_id: si.product_id || undefined,
        po_item_id: undefined,
        out_order_item_id: undefined,
        so_item_id: si.id,
        item_name: si.product_name || ('产品#' + si.product_id),
        unit: si.unit || '件',
        tracking_mode: si.tracking_mode || 'quantity',
        stock_qty: si.stock_qty,
        asset_barcode: '',
        quantity: addItemForm.quantity,
        unit_price: addItemForm.unit_price || 0,
        remark: addItemForm.remark || ''
      })
    }

    addItemVisible.value = false
    ElMessage.success('已添加明细行')
    return
  }

  // 扫码模式（返厂维修/报废出库）
  if (addItemMode.value === 'scan') {
    if (!addItemForm.item_id) { ElMessage.warning('请选择物品'); return }
    if (!addItemForm.asset_barcode.trim()) { ElMessage.warning('请扫描/输入条码'); return }
    const s = selectedSearchItem.value
    if (!s) { ElMessage.warning('物品信息加载异常，请重新选择'); return }
    const dup = items.value.find(it => it.asset_barcode === addItemForm.asset_barcode.trim())
    if (dup) { ElMessage.warning('该条码已在明细中'); return }

    items.value.push({
      item_id: s.id,
      item_name: s.name,
      unit: s.unit || '件',
      tracking_mode: s.tracking_mode || 'quantity',
      stock_qty: s.quantity,
      asset_barcode: addItemForm.asset_barcode.trim(),
      quantity: 1,
      unit_price: 0,
      remark: addItemForm.remark || ''
    })
    // 重置以快速连续扫码
    addItemForm.asset_barcode = ''
    addItemForm.item_id = null
    selectedSearchItem.value = null
    ElMessage.success('已添加明细行，可继续扫码')
    nextTick(() => barcodeInput.value?.focus())
    return
  }

  // 通用物品选择模式
  if (!addItemForm.item_id) { ElMessage.warning('请选择物品'); return }
  if (!selectedSearchItem.value) { ElMessage.warning('物品信息加载异常，请重新选择'); return }

  const s = selectedSearchItem.value
  const isAsset = s.tracking_mode === 'asset'

  const dup = items.value.find(it => it.item_id === addItemForm.item_id)
  if (dup) {
    if (!isAsset || !addItemForm.asset_barcode) {
      ElMessage.warning('该物品已在明细中，如需追加数量请编辑已有行')
      return
    }
    if (dup.asset_barcode === addItemForm.asset_barcode) {
      ElMessage.warning('该条码已在明细中')
      return
    }
  }

  items.value.push({
    item_id: s.id,
    item_name: s.name,
    unit: s.unit || '件',
    tracking_mode: s.tracking_mode || 'quantity',
    stock_qty: s.quantity,
    asset_barcode: addItemForm.asset_barcode,
    quantity: isAsset ? 1 : (addItemForm.quantity || 1),
    unit_price: addItemForm.unit_price || 0,
    remark: addItemForm.remark || ''
  })

  addItemVisible.value = false
  ElMessage.success('已添加明细行')
}

function removeItem(index) {
  items.value.splice(index, 1)
}

// =========== 保存 ===========
const saving = ref(false)
const confirming = ref(false)

async function handleSaveDraft() {
  if (items.value.length === 0) { ElMessage.warning('请至少添加一个物品'); return }
  saving.value = true
  try {
    const body = {
      type: header.type,
      source_type: header.source_type,
      source_ref: header.source_ref,
      target_person: header.target_person,
      remark: header.remark,
      status: 'draft',
      items: items.value.map(it => ({
        item_id: it.item_id,
        product_id: it.product_id || undefined,
        po_item_id: it.po_item_id || undefined,
        out_order_item_id: it.out_order_item_id || undefined,
        so_item_id: it.so_item_id || undefined,
        tracking_mode: it.tracking_mode || 'quantity',
        asset_barcode: it.asset_barcode || '',
        quantity: it.quantity,
        unit_price: it.unit_price || 0,
        remark: it.remark || ''
      }))
    }

    if (isNew.value) {
      const res = await warehouseApi.createOrder(warehouseId, body)
      ElMessage.success('草稿已保存')
      router.replace(`/admin/warehouse/${warehouseId}/orders/${res.data.id}`)
    } else {
      await warehouseApi.updateOrder(warehouseId, orderId.value, {
        source_type: header.source_type,
        source_ref: header.source_ref,
        target_person: header.target_person,
        remark: header.remark
      })
      const oldIds = items.value.map(it => it.id).filter(Boolean)
      for (const oiId of oldIds) {
        await warehouseApi.deleteOrderItem(warehouseId, orderId.value, oiId)
      }
      for (const it of items.value) {
        await warehouseApi.addOrderItem(warehouseId, orderId.value, {
          item_id: it.item_id,
          product_id: it.product_id || undefined,
          po_item_id: it.po_item_id || undefined,
          out_order_item_id: it.out_order_item_id || undefined,
          so_item_id: it.so_item_id || undefined,
          tracking_mode: it.tracking_mode || 'quantity',
          asset_barcode: it.asset_barcode || '',
          quantity: it.quantity,
          unit_price: it.unit_price || 0,
          remark: it.remark || ''
        })
      }
      ElMessage.success('草稿已更新')
      await fetchOrder()
    }
  } catch { /* handled */ } finally { saving.value = false }
}

async function handleConfirmAndGo() {
  if (items.value.length === 0) { ElMessage.warning('请至少添加一个物品'); return }

  if (header.type === 'out') {
    for (const it of items.value) {
      if (it.tracking_mode === 'asset' && !it.asset_barcode) {
        ElMessage.warning(`物品「${it.item_name}」为逐件管理，出库必须填写资产条码`)
        return
      }
    }
  }

  confirming.value = true
  try {
    const body = {
      type: header.type,
      source_type: header.source_type,
      source_ref: header.source_ref,
      target_person: header.target_person,
      remark: header.remark,
      status: 'confirmed',
      items: items.value.map(it => ({
        item_id: it.item_id,
        product_id: it.product_id || undefined,
        po_item_id: it.po_item_id || undefined,
        out_order_item_id: it.out_order_item_id || undefined,
        so_item_id: it.so_item_id || undefined,
        tracking_mode: it.tracking_mode || 'quantity',
        asset_barcode: it.asset_barcode || '',
        quantity: it.quantity,
        unit_price: it.unit_price || 0,
        remark: it.remark || ''
      }))
    }

    if (isNew.value) {
      const res = await warehouseApi.createOrder(warehouseId, body)
      ElMessage.success('出入库已确认')
      router.replace(`/admin/warehouse/${warehouseId}/orders/${res.data.id}`)
    } else {
      const oldIds = items.value.map(it => it.id).filter(Boolean)
      for (const oiId of oldIds) {
        await warehouseApi.deleteOrderItem(warehouseId, orderId.value, oiId)
      }
      for (const it of items.value) {
        await warehouseApi.addOrderItem(warehouseId, orderId.value, {
          item_id: it.item_id,
          product_id: it.product_id || undefined,
          po_item_id: it.po_item_id || undefined,
          out_order_item_id: it.out_order_item_id || undefined,
          so_item_id: it.so_item_id || undefined,
          tracking_mode: it.tracking_mode || 'quantity',
          asset_barcode: it.asset_barcode || '',
          quantity: it.quantity,
          unit_price: it.unit_price || 0,
          remark: it.remark || ''
        })
      }
      await warehouseApi.updateOrder(warehouseId, orderId.value, {
        source_type: header.source_type,
        source_ref: header.source_ref,
        target_person: header.target_person,
        remark: header.remark
      })
      await warehouseApi.confirmOrder(warehouseId, orderId.value)
      ElMessage.success('出入库已确认')
      await fetchOrder()
    }
  } catch { /* handled */ } finally { confirming.value = false }
}

// =========== 状态工具 ===========
function statusTagType(status) {
  const map = { draft: 'info', confirmed: 'success', cancelled: 'danger' }
  return map[status] || 'info'
}

function statusLabel(status) {
  const map = { draft: '草稿', confirmed: '已确认', cancelled: '已作废' }
  return map[status] || status
}

// =========== 加载单据中标记（阻止 watch 误清空） ===========
const loadingOrder = ref(false)

// =========== 切换类型时清空来源 ===========
watch(() => header.type, () => {
  if (loadingOrder.value) return   // 加载已有单据时跳过
  header.source_type = ''
  clearSourceLink()
})

// =========== 监听来源类型切换 ===========
watch(() => header.source_type, (newVal) => {
  // 切换来源类型时，清除所有关联（采购单、出库单）
  if (selectedPOId.value || selectedOutOrderId.value) {
    clearSourceLink()
  }
})

onMounted(async () => {
  await Promise.all([fetchSourceTypes(), fetchKeeperUsers()])
  if (!isNew.value) await fetchOrder()
})

// 路由参数变化（router.replace 跳转到新单据后）重新加载
watch(orderId, (newId, oldId) => {
  if (newId && newId !== oldId) {
    fetchOrder()
  }
})
</script>

<style scoped>
.order-form-page { display: flex; flex-direction: column; gap: 12px; }
.of-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.of-back { display: flex; align-items: center; gap: 12px; }
.of-back h2 { margin: 0; font-size: 18px; }
.of-card {
  background: #fff; padding: 16px 20px; border-radius: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.of-card h3 { margin: 0 0 12px 0; font-size: 15px; color: #303133; }
.of-header-form { margin-top: 4px; }
.of-items-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.of-items-header h3 { margin: 0; }

@media (max-width: 768px) {
  .order-form-page { gap: 8px; }
  .of-topbar {
    flex-direction: column;
    gap: 8px;
    align-items: flex-start;
    padding: 10px 14px;
  }
  .of-back { flex-wrap: wrap; gap: 4px; }
  .of-back h2 { font-size: 14px; white-space: nowrap; }
  .of-card { padding: 10px 12px; }
  .of-card h3 { font-size: 14px; }
  .of-header-form :deep(.el-radio-group) { display: flex; gap: 8px; }
  .of-items-header { flex-wrap: wrap; gap: 6px; }
  :deep(.el-table) { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
  :deep(.el-table .el-table__header-wrapper) { min-width: 750px; }
  :deep(.el-dialog) { width: 95% !important; max-width: 95vw !important; }
}
</style>
