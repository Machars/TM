<template>
  <div class="warehouse-detail">
    <!-- 顶部信息栏 -->
    <div class="wh-topbar" v-if="warehouse">
      <div class="wh-info">
        <el-button text @click="router.push('/admin/warehouse/list')" style="margin-right:8px">← 返回</el-button>
        <h2>📦 {{ warehouse.name }}</h2>
        <el-tag size="small">{{ warehouse.code }}</el-tag>
        <span class="wh-stats">📍 {{ warehouse.location || '未设置地址' }}</span>
        <span class="wh-stats">👤 {{ warehouse.owner_nickname }}</span>
      </div>
      <div class="wh-counts">
        <el-button type="primary" size="small" @click="router.push(`/admin/warehouse/${warehouseId}/orders`)">📋 出入库单据</el-button>
        <span>📂 {{ categories.length }} 分类</span>
        <span>📦 {{ total }} 件物品</span>
        <span v-if="warehouse.low_stock_count > 0" class="wh-low-stock">
          <el-icon><WarningFilled /></el-icon>
          {{ warehouse.low_stock_count }} 低库存
        </span>
      </div>
    </div>

    <!-- 扫码快速操作区（折叠面板） -->
    <div class="wh-scan-bar">
      <el-collapse v-model="scanCollapseActive">
        <el-collapse-item title="📷 扫码出入库（逐件管理 - 每件一个唯一条码）" name="scan">
          <BarcodeScanner
            v-if="warehouseId"
            :warehouse-id="warehouseId"
            :api-get-by-barcode="warehouseApi.getItemByBarcode"
            :api-scan-in="warehouseApi.scanIn"
            :api-scan-out="warehouseApi.scanOut"
            :api-add-record="warehouseApi.addRecord"
            :items="allAssetItems"
            @record-done="onScanRecordDone"
          />
        </el-collapse-item>
      </el-collapse>
    </div>

    <div class="wh-body">
      <!-- 左侧分类树 -->
      <div class="wh-categories">
        <div class="cat-header">
          <strong>物品分类</strong>
          <el-button link type="primary" size="small" @click="openCatDialog()">+ 新增</el-button>
        </div>
        <el-menu class="cat-menu" :default-active="activeCategory" @select="handleCatSelect">
          <el-menu-item index="">
            <el-icon><Folder /></el-icon>
            <span>全部物品</span>
          </el-menu-item>
          <el-menu-item index="_low_stock">
            <el-icon><WarningFilled /></el-icon>
            <span style="color:#f56c6c">⚠️ 低库存</span>
          </el-menu-item>
          <el-menu-item v-for="cat in categories" :key="cat.id" :index="String(cat.id)">
            <el-icon><Folder /></el-icon>
            <span>{{ cat.name }}</span>
            <template #title>
              <div style="display:flex;justify-content:space-between;align-items:center;width:100%">
                <span>{{ cat.name }}</span>
                <span style="display:flex;gap:4px">
                  <el-button link size="small" @click.stop="openCatDialog(cat)"><el-icon><Edit /></el-icon></el-button>
                  <el-popconfirm title="确定删除该分类？" @confirm="handleDeleteCat(cat.id)" @click.stop>
                    <template #reference>
                      <el-button link size="small" type="danger" @click.stop><el-icon><Delete /></el-icon></el-button>
                    </template>
                  </el-popconfirm>
                </span>
              </div>
            </template>
          </el-menu-item>
        </el-menu>
      </div>

      <!-- 右侧物品表格 -->
      <div class="wh-items">
        <div class="item-toolbar">
          <el-input v-model="itemQuery.keyword" placeholder="搜索名称/编号" clearable @clear="fetchItems" @keyup.enter="fetchItems" style="width:200px" />
          <el-select v-model="itemQuery.status" placeholder="状态" clearable @change="fetchItems" style="width:100px">
            <el-option label="正常" value="normal" />
            <el-option label="损坏" value="damaged" />
            <el-option label="借出" value="lent" />
            <el-option label="遗失" value="lost" />
          </el-select>
          <el-button type="primary" @click="fetchItems">查询</el-button>
          <div style="flex:1" />
          <el-button type="success" @click="openItemDialog()">📦 新增物品</el-button>
        </div>

        <el-table :data="items" v-loading="itemLoading" stripe :row-class-name="tableRowClass">
          <el-table-column prop="id" label="ID" width="50" />
          <el-table-column label="物品信息" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">
              <div style="cursor:pointer" @click="goItemDetail(row)">
                <div style="color:#409EFF;font-weight:500">{{ row.name }}</div>
                <div v-if="row.brand || row.model" style="color:#909399;font-size:11px;line-height:1.3">
                  {{ [row.brand, row.model].filter(Boolean).join(' · ') }}
                </div>
                <div v-if="row.spec" style="color:#c0c4cc;font-size:10px;line-height:1.2">{{ row.spec }}</div>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="管理方式" width="90" align="center">
            <template #default="{ row }">
              <el-tag :type="row.tracking_mode === 'asset' ? '' : 'info'" size="small">
                {{ row.tracking_mode === 'asset' ? '📱 逐件' : '📦 数量' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="measure_type" label="计量" width="55" align="center">
            <template #default="{ row }">
              <span v-if="row.measure_type === 'weight'" title="称重">⚖️</span>
              <span v-else-if="row.measure_type === 'length'" title="长度">📏</span>
              <span v-else-if="row.measure_type === 'area'" title="面积">📐</span>
              <span v-else-if="row.measure_type === 'volume'" title="体积">🧊</span>
              <span v-else title="计数">📦</span>
            </template>
          </el-table-column>
          <el-table-column prop="code" label="编号" width="90" show-overflow-tooltip />
          <el-table-column prop="category_name" label="分类" width="70" />
          <el-table-column prop="quantity" label="库存" width="105" align="right">
            <template #default="{ row }">
              <span :style="{ color: row.is_low_stock ? '#f56c6c' : '', fontWeight: row.is_low_stock ? 'bold' : '' }">
                {{ formatQuantity(row) }}
              </span>
              <el-tag v-if="row.is_low_stock" type="danger" size="small" style="margin-left:4px">低</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="shelf_no" label="库位" width="80" show-overflow-tooltip>
            <template #default="{ row }">{{ row.shelf_no || row.location || '-' }}</template>
          </el-table-column>
          <el-table-column label="条码" width="100" align="center">
            <template #default="{ row }">
              <template v-if="row.barcode">
                <el-button link type="success" size="small" @click="previewBarcode(row.barcode)">{{ row.barcode }}</el-button>
              </template>
              <span v-else style="color:#c0c4cc">-</span>
            </template>
          </el-table-column>
          <el-table-column prop="status" label="状态" width="65" align="center">
            <template #default="{ row }">
              <el-tag :type="statusTagType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="keeper_name" label="保管人" width="75" />
          <el-table-column label="操作" width="230" fixed="right">
            <template #default="{ row }">
              <template v-if="row.tracking_mode === 'asset'">
                <el-button link type="success" size="small" @click="openScanForItem(row, 'in')">扫码入库</el-button>
                <el-button link type="warning" size="small" @click="openScanForItem(row, 'out')">扫码出库</el-button>
              </template>
              <template v-else>
                <el-button link type="success" size="small" @click="openRecordDialog(row, 'in')">入库</el-button>
                <el-button link type="warning" size="small" @click="openRecordDialog(row, 'out')">出库</el-button>
              </template>
              <el-button link type="primary" size="small" @click="openItemDialog(row)">编辑</el-button>
              <el-popconfirm title="确定要删除该物品吗？" @confirm="handleDeleteItem(row.id)">
                <template #reference>
                  <el-button link type="danger" size="small">删除</el-button>
                </template>
              </el-popconfirm>
            </template>
          </el-table-column>
        </el-table>

        <el-pagination
          class="pagination"
          v-model:current-page="itemQuery.page"
          v-model:page-size="itemQuery.pageSize"
          :page-sizes="[10, 20, 50]"
          :total="total"
          layout="total, sizes, prev, pager, next"
          @size-change="fetchItems"
          @current-change="fetchItems"
          background
        />
      </div>
    </div>

    <!-- 分类弹窗 -->
    <el-dialog v-model="catVisible" :title="editingCat ? '编辑分类' : '新增分类'" width="420px" :close-on-click-modal="false">
      <el-form :model="catForm" label-width="80px">
        <el-form-item label="分类名称" required>
          <el-input v-model="catForm.name" placeholder="请输入分类名称" maxlength="20" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="catForm.description" placeholder="分类描述（选填）" maxlength="200" />
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="catForm.sort_order" :min="0" :max="999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="catVisible = false">取消</el-button>
        <el-button type="primary" :loading="catSubmitting" @click="handleSaveCat">{{ editingCat ? '保存' : '创建' }}</el-button>
      </template>
    </el-dialog>

    <!-- 物品表单弹窗 -->
    <el-dialog v-model="itemVisible" :title="editingItem ? '编辑物品' : '新增物品'" width="680px" :close-on-click-modal="false" @closed="resetItemForm">
      <el-form ref="itemFormRef" :model="itemForm" :rules="itemRules" label-width="90px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="管理方式" prop="tracking_mode">
              <el-radio-group v-model="itemForm.tracking_mode">
                <el-radio value="quantity">📦 数量管理</el-radio>
                <el-radio value="asset">📱 逐件管理</el-radio>
              </el-radio-group>
              <div class="form-hint">逐件管理：每件物品有唯一条码，需逐台扫码出入库</div>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item v-if="!editingItem" label="初始数量">
              <el-input-number v-model="itemForm.quantity" :min="0" :step="1" style="width:100%" />
              <div class="form-hint">如已有库存请随后补做入库单</div>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="16">
            <el-form-item label="关联产品" prop="product_id">
              <el-select v-model="itemForm.product_id" placeholder="选择产品型号（必选）" filterable clearable style="width:100%" @change="onProductChange">
                <el-option-group v-for="group in productsGrouped" :key="group.brand" :label="'🏷️ ' + group.brand">
                  <el-option v-for="p in group.list" :key="p.id" :label="`${p.name}${p.model ? ' · ' + p.model : ''}${p.spec ? ' · ' + p.spec : ''}`" :value="p.id" />
                </el-option-group>
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label=" ">
              <el-button link type="primary" @click="openProductQuick()">+ 快速创建产品</el-button>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16" v-if="selectedProduct">
          <el-col :span="24">
            <div style="margin-left:90px;padding:6px 12px;background:#f5f7fa;border-radius:6px;font-size:12px;color:#606266;line-height:1.8">
              <span>品牌：<b>{{ selectedProduct.brand_name || '未设置' }}</b></span>
              <el-divider direction="vertical" />
              <span>型号：<b>{{ selectedProduct.model || '未设置' }}</b></span>
              <el-divider direction="vertical" />
              <span>规格：<b>{{ selectedProduct.spec || '未设置' }}</b></span>
              <el-divider direction="vertical" />
              <span>计量：<b>{{ measureTypeLabel(selectedProduct.measure_type) }}</b></span>
              <el-divider direction="vertical" />
              <span>单位：<b>{{ selectedProduct.unit || '件' }}</b></span>
            </div>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="状态">
              <el-select v-model="itemForm.status" style="width:100%">
                <el-option label="正常" value="normal" />
                <el-option label="损坏" value="damaged" />
                <el-option label="借出" value="lent" />
                <el-option label="遗失" value="lost" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="最低库存">
              <el-input-number v-model="itemForm.min_stock" :min="0" :step="1" :precision="2" style="width:100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16" v-if="itemForm.tracking_mode === 'quantity'">
          <el-col :span="8">
            <el-form-item label="子单位">
              <el-input v-model="itemForm.sub_unit" placeholder="如: 颗/粒" maxlength="10" />
              <div class="form-hint">最小计数单位（零散件用）</div>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="换算比例">
              <el-input-number v-model="itemForm.sub_unit_ratio" :min="1" :step="1" style="width:100%" />
              <div class="form-hint">1{{ selectedProduct?.unit || '件' }} = ?{{ itemForm.sub_unit || '个' }}</div>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="库位/货架">
              <el-input v-model="itemForm.shelf_no" placeholder="A-01-03" maxlength="50" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="存放位置">
              <el-input v-model="itemForm.location" placeholder="房间/区域" maxlength="100" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="保管人">
              <el-input v-model="itemForm.keeper_name" placeholder="保管人姓名" maxlength="20" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="获取日期">
          <el-date-picker v-model="itemForm.acquired_date" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width:200px" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="itemForm.description" type="textarea" :rows="2" placeholder="物品描述（选填）" maxlength="500" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="itemForm.remarks" type="textarea" :rows="2" placeholder="备注信息（选填）" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="itemVisible = false">取消</el-button>
        <el-button type="primary" :loading="itemSubmitting" @click="handleSaveItem">{{ editingItem ? '保存' : '添加' }}</el-button>
      </template>
    </el-dialog>

    <!-- 快速创建产品弹窗 -->
    <el-dialog v-model="productQuickVisible" title="快速创建产品" width="520px" :close-on-click-modal="false">
      <el-form ref="productFormRef" :model="productForm" :rules="productRules" label-width="80px">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="产品名称" prop="name">
              <el-input v-model="productForm.name" placeholder="产品型号名称" maxlength="80" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="品牌">
              <el-select v-model="productForm.brand_id" placeholder="选择品牌" clearable filterable style="width:100%">
                <el-option v-for="b in brands" :key="b.id" :label="b.name" :value="b.id" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="型号">
              <el-input v-model="productForm.model" placeholder="如：KFR-35GW" maxlength="50" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="规格">
              <el-input v-model="productForm.spec" placeholder="如：1.5匹" maxlength="100" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="所属分类">
              <el-select v-model="productForm.category_id" placeholder="选择分类" clearable style="width:100%">
                <el-option v-for="cat in categories" :key="cat.id" :label="cat.name" :value="cat.id" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="主单位">
              <el-input v-model="productForm.unit" placeholder="件/个/箱" maxlength="10" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="计量方式">
              <el-select v-model="productForm.measure_type" style="width:100%">
                <el-option label="📦 计数" value="count" />
                <el-option label="⚖️ 称重 (kg)" value="weight" />
                <el-option label="📏 长度 (m)" value="length" />
                <el-option label="📐 面积 (m²)" value="area" />
                <el-option label="🧊 体积 (m³)" value="volume" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="产品图片">
          <el-input v-model="productForm.image_url" placeholder="图片URL（选填）" maxlength="500" clearable />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="productQuickVisible = false">取消</el-button>
        <el-button type="primary" :loading="productSubmitting" @click="handleSaveProduct">创建产品</el-button>
      </template>
    </el-dialog>

    <!-- 出入库弹窗（数量管理模式） -->
    <el-dialog v-model="recordVisible" :title="recordType === 'in' ? '📥 入库操作' : '📤 出库操作'" width="450px" :close-on-click-modal="false">
      <el-form :model="recordForm" label-width="80px">
        <el-form-item label="物品">
          <span style="font-weight:500">{{ recordTarget?.name }}</span>
          <span style="color:#909399;margin-left:8px">
            <span :style="{ color: recordTarget?.is_low_stock ? '#f56c6c' : '' }">
              库存：{{ recordTarget?.quantity }} {{ recordTarget?.unit }}
            </span>
          </span>
        </el-form-item>
        <el-form-item label="数量" required>
          <el-input-number v-model="recordForm.quantity" :min="0.01" :step="1" :precision="2" style="width:200px" />
          <span style="margin-left:8px;color:#909399">{{ recordTarget?.unit || '件' }}</span>
        </el-form-item>
        <el-form-item v-if="recordTarget?.sub_unit" label=" ">
          <span style="color:#67c23a;font-size:12px">
            💡 {{ formatSubUnit(recordTarget, recordForm.quantity) }}
          </span>
        </el-form-item>
        <el-form-item label="批次号">
          <el-input v-model="recordForm.batch_no" placeholder="批次号（选填）" maxlength="50" style="width:200px" />
        </el-form-item>
        <el-form-item :label="recordType === 'in' ? '来源' : '去向'">
          <el-select v-model="recordForm.source_type" :placeholder="'选择' + (recordType === 'in' ? '来源' : '去向') + '类型'" clearable style="width:100%">
            <el-option v-for="opt in currentSourceOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
          </el-select>
        </el-form-item>
        <el-form-item label="经手人">
          <el-select v-model="recordForm.target_person" :placeholder="'选择' + (recordType === 'in' ? '入库' : '出库') + '经手人'" clearable filterable allow-create style="width:100%">
            <el-option v-for="u in keeperUsers" :key="u.id" :label="u.nickname" :value="u.nickname" />
          </el-select>
        </el-form-item>
        <el-form-item label="说明">
          <el-input v-model="recordForm.description" type="textarea" :rows="2" placeholder="操作说明（选填）" maxlength="500" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="recordVisible = false">取消</el-button>
        <el-button :type="recordType === 'in' ? 'success' : 'warning'" :loading="recordSubmitting" @click="handleSaveRecord">
          {{ recordType === 'in' ? '确认入库' : '确认出库' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 逐件扫码弹窗（针对单个物品） -->
    <el-dialog v-model="scanItemVisible" :title="`${scanItemMode === 'in' ? '📥 扫码入库' : '📤 扫码出库'}：${scanItemTarget?.name}`" width="600px" :close-on-click-modal="false">
      <div v-if="scanItemVisible" style="margin-bottom:12px">
        <span style="margin-right:8px;color:#606266;font-size:14px">{{ scanItemMode === 'in' ? '来源' : '去向' }}：</span>
        <el-select v-model="scanItemSourceType" placeholder="选择类型" clearable size="small" style="width:180px">
          <el-option v-for="opt in currentScanSourceOptions" :key="opt.value" :label="opt.label" :value="opt.value" />
        </el-select>
      </div>
      <BarcodeScanner
        v-if="scanItemVisible"
        :warehouse-id="warehouseId"
        :api-get-by-barcode="warehouseApi.getItemByBarcode"
        :api-scan-in="warehouseApi.scanIn"
        :api-scan-out="warehouseApi.scanOut"
        :api-add-record="warehouseApi.addRecord"
        :items="[scanItemTarget]"
        :source-type="scanItemSourceType"
        @record-done="onScanRecordDone"
      />
    </el-dialog>

    <!-- 条码预览弹窗 -->
    <el-dialog v-model="barcodeDialogVisible" title="🔖 物品条码" width="380px" :close-on-click-modal="false">
      <BarcodeDisplay v-if="previewBarcodeCode" :code="previewBarcodeCode" />
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { Folder, Edit, Delete, WarningFilled } from '@element-plus/icons-vue'
import { warehouseApi, userApi } from '../../api'
import BarcodeScanner from '../../components/BarcodeScanner.vue'
import BarcodeDisplay from '../../components/BarcodeDisplay.vue'

// =========== 条码预览 ===========
const barcodeDialogVisible = ref(false)
const previewBarcodeCode = ref('')
function previewBarcode(code) {
  previewBarcodeCode.value = code
  barcodeDialogVisible.value = true
}

const route = useRoute()
const router = useRouter()
const warehouseId = route.params.id

// =========== 仓库信息 ===========
const warehouse = ref(null)
const categories = ref([])
const activeCategory = ref('')
const scanCollapseActive = ref([])

async function fetchWarehouse() {
  try {
    const res = await warehouseApi.getDetail(warehouseId)
    warehouse.value = res.data
  } catch { router.push('/admin/warehouse/list') }
}

async function fetchCategories() {
  try {
    const res = await warehouseApi.getCategories(warehouseId)
    categories.value = res.data
  } catch { /* handled */ }
}

// =========== 品牌 & 产品 ===========
const brands = ref([])
const products = ref([])

async function fetchBrands() {
  try {
    const res = await warehouseApi.getBrands({ pageSize: 1000 })
    brands.value = res.data.list || res.data || []
  } catch { /* handled */ }
}

async function fetchProducts() {
  try {
    const res = await warehouseApi.getProducts({ pageSize: 1000 })
    products.value = res.data.list || res.data || []
  } catch { /* handled */ }
}

const selectedProduct = computed(() => {
  if (!itemForm.product_id) return null
  return products.value.find(p => p.id === itemForm.product_id) || null
})

// 按品牌分组产品
const productsGrouped = computed(() => {
  const map = new Map()
  for (const p of products.value) {
    const brandName = p.brand_name || '未设置品牌'
    if (!map.has(brandName)) map.set(brandName, [])
    map.get(brandName).push(p)
  }
  // 转为数组，未设置品牌放最后
  const groups = []
  for (const [brand, list] of map) {
    groups.push({ brand, list })
  }
  // 把"未设置品牌"排到最后
  groups.sort((a, b) => {
    if (a.brand === '未设置品牌') return 1
    if (b.brand === '未设置品牌') return -1
    return a.brand.localeCompare(b.brand, 'zh')
  })
  return groups
})

function onProductChange() {
  // 选中产品后自动带入单位
  if (selectedProduct.value && !editingItem.value) {
    itemForm.unit = selectedProduct.value.unit || '件'
  }
}

function measureTypeLabel(mt) {
  const map = { count: '📦 计数', weight: '⚖️ 称重 (kg)', length: '📏 长度 (m)', area: '📐 面积 (m²)', volume: '🧊 体积 (m³)' }
  return map[mt] || '📦 计数'
}

// =========== 所有逐件管理物品（给扫码器选择） ===========
const allAssetItems = computed(() => {
  // 从已加载的物品列表中筛选逐件模式的
  // 注意：这可能只包含当前页，所以在 getItems 时不做分页或放宽分页
  return items.value.filter(it => it.tracking_mode === 'asset')
})

// =========== 分类管理 ===========
const catVisible = ref(false)
const catSubmitting = ref(false)
const editingCat = ref(null)
const catForm = reactive({ name: '', description: '', sort_order: 0 })

function openCatDialog(cat) {
  if (cat) {
    editingCat.value = cat; catForm.name = cat.name; catForm.description = cat.description || ''; catForm.sort_order = cat.sort_order || 0
  } else {
    editingCat.value = null; catForm.name = ''; catForm.description = ''; catForm.sort_order = 0
  }
  catVisible.value = true
}

async function handleSaveCat() {
  if (!catForm.name.trim()) { ElMessage.warning('请输入分类名称'); return }
  catSubmitting.value = true
  try {
    if (editingCat.value) {
      await warehouseApi.updateCategory(warehouseId, editingCat.value.id, { ...catForm }); ElMessage.success('分类已更新')
    } else {
      await warehouseApi.createCategory(warehouseId, { ...catForm }); ElMessage.success('分类已创建')
    }
    catVisible.value = false; fetchCategories()
  } catch { /* handled */ } finally { catSubmitting.value = false }
}

async function handleDeleteCat(catId) {
  try { await warehouseApi.deleteCategory(warehouseId, catId); ElMessage.success('分类已删除'); fetchCategories() } catch { /* handled */ }
}

function handleCatSelect(index) {
  activeCategory.value = index
  if (index === '_low_stock') { itemQuery.low_stock = '1'; itemQuery.category_id = '' }
  else { itemQuery.low_stock = ''; itemQuery.category_id = index }
  itemQuery.page = 1; fetchItems()
}

// =========== 物品列表 ===========
const items = ref([])
const total = ref(0)
const itemLoading = ref(false)
const itemQuery = reactive({ page: 1, pageSize: 20, keyword: '', category_id: '', status: '', low_stock: '' })

async function fetchItems() {
  itemLoading.value = true
  try {
    const params = { ...itemQuery }
    if (!params.category_id) delete params.category_id
    if (!params.status) delete params.status
    if (!params.keyword) delete params.keyword
    if (!params.low_stock) delete params.low_stock
    const res = await warehouseApi.getItems(warehouseId, params)
    items.value = res.data.list
    total.value = res.data.total
  } catch { /* handled */ } finally { itemLoading.value = false }
}

function tableRowClass({ row }) { return row.is_low_stock ? 'row-low-stock' : '' }

// =========== 物品表单 ===========
const itemVisible = ref(false)
const itemSubmitting = ref(false)
const editingItem = ref(null)
const itemFormRef = ref(null)
const itemForm = reactive({
  product_id: null, status: 'normal',
  quantity: 0, unit: '件', location: '',
  keeper_name: '', acquired_date: '', description: '', remarks: '',
  min_stock: 0, sub_unit: '', sub_unit_ratio: 1, shelf_no: '',
  tracking_mode: 'quantity'
})
const itemRules = {
  product_id: [{ required: true, message: '请选择关联产品', trigger: 'change' }]
}

function openItemDialog(item) {
  if (item) {
    editingItem.value = item
    Object.assign(itemForm, {
      product_id: item.product_id || null,
      status: item.status,
      quantity: item.quantity, unit: item.unit,
      location: item.location || '', keeper_name: item.keeper_name || '',
      acquired_date: item.acquired_date || '', description: item.description || '',
      remarks: item.remarks || '', min_stock: item.min_stock || 0,
      sub_unit: item.sub_unit || '', sub_unit_ratio: item.sub_unit_ratio || 1,
      shelf_no: item.shelf_no || '', tracking_mode: item.tracking_mode || 'quantity'
    })
  } else {
    editingItem.value = null; resetItemForm()
  }
  itemVisible.value = true
}

function resetItemForm() {
  Object.assign(itemForm, {
    product_id: null, status: 'normal',
    quantity: 0, unit: '件', location: '',
    keeper_name: '', acquired_date: '', description: '', remarks: '',
    min_stock: 0, sub_unit: '', sub_unit_ratio: 1, shelf_no: '', tracking_mode: 'quantity'
  })
}

async function handleSaveItem() {
  const valid = await itemFormRef.value.validate().catch(() => false)
  if (!valid) return
  itemSubmitting.value = true
  try {
    const data = { ...itemForm }
    // 逐件管理不需要 quantity/sub_unit
    if (data.tracking_mode === 'asset') {
      data.quantity = undefined
    }
    if (editingItem.value) {
      await warehouseApi.updateItem(warehouseId, editingItem.value.id, data); ElMessage.success('物品已更新')
    } else {
      await warehouseApi.createItem(warehouseId, data); ElMessage.success('物品已添加')
    }
    itemVisible.value = false; fetchItems()
  } catch { /* handled */ } finally { itemSubmitting.value = false }
}

async function handleDeleteItem(itemId) {
  try { await warehouseApi.deleteItem(warehouseId, itemId); ElMessage.success('物品已删除'); fetchItems() } catch { /* handled */ }
}

// =========== 快速创建产品 ===========
const productQuickVisible = ref(false)
const productSubmitting = ref(false)
const productFormRef = ref(null)
const productForm = reactive({
  name: '', brand_id: null, model: '', spec: '', category_id: null,
  unit: '件', measure_type: 'count', image_url: ''
})
const productRules = { name: [{ required: true, message: '请输入产品名称', trigger: 'blur' }] }

function openProductQuick() {
  Object.assign(productForm, {
    name: '', brand_id: null, model: '', spec: '', category_id: null,
    unit: '件', measure_type: 'count', image_url: ''
  })
  productQuickVisible.value = true
}

async function handleSaveProduct() {
  const valid = await productFormRef.value.validate().catch(() => false)
  if (!valid) return
  productSubmitting.value = true
  try {
    const res = await warehouseApi.createProduct({ ...productForm })
    ElMessage.success('产品已创建')
    productQuickVisible.value = false
    await fetchProducts()
    // 自动选中刚创建的产品
    itemForm.product_id = res.data.id
  } catch { /* handled */ } finally { productSubmitting.value = false }
}

// =========== 数量型出入库 ===========
const recordVisible = ref(false)
const recordSubmitting = ref(false)
const recordType = ref('in')
const recordTarget = ref(null)
const recordForm = reactive({ quantity: 1, target_person: '', description: '', batch_no: '', source_type: '' })
const keeperUsers = ref([])

const sourceTypes = ref({ in: [], out: [] })
const currentSourceOptions = computed(() => recordType.value === 'in' ? sourceTypes.value.in : sourceTypes.value.out)

async function fetchSourceTypes() {
  try {
    const res = await warehouseApi.getSourceTypes()
    sourceTypes.value = res.data || { in: [], out: [] }
  } catch { /* 非关键功能 */ }
}

async function fetchKeeperUsers() {
  try {
    const res = await userApi.getByRole('keeper')
    keeperUsers.value = res.data || []
  } catch { /* 非关键功能 */ }
}

function openRecordDialog(item, type) {
  recordTarget.value = item; recordType.value = type
  recordForm.quantity = 1; recordForm.target_person = ''; recordForm.description = ''; recordForm.batch_no = ''; recordForm.source_type = ''
  if (keeperUsers.value.length === 0) fetchKeeperUsers()
  if (sourceTypes.value.in.length === 0) fetchSourceTypes()
  recordVisible.value = true
}

async function handleSaveRecord() {
  if (!recordForm.quantity || recordForm.quantity <= 0) { ElMessage.warning('请输入有效数量'); return }
  recordSubmitting.value = true
  try {
    const res = await warehouseApi.addRecord(warehouseId, recordTarget.value.id, {
      type: recordType.value, quantity: recordForm.quantity,
      target_person: recordForm.target_person, description: recordForm.description,
      batch_no: recordForm.batch_no, source_type: recordForm.source_type
    })
    ElMessage.success(res.message || (recordType.value === 'in' ? '入库成功' : '出库成功'))
    recordVisible.value = false; fetchItems()
  } catch { /* handled */ } finally { recordSubmitting.value = false }
}

// =========== 逐件扫码（针对单个物品的弹窗） ===========
const scanItemVisible = ref(false)
const scanItemTarget = ref(null)
const scanItemMode = ref('in')
const scanItemSourceType = ref('')
const currentScanSourceOptions = computed(() => scanItemMode.value === 'in' ? sourceTypes.value.in : sourceTypes.value.out)

function openScanForItem(item, mode) {
  scanItemTarget.value = item; scanItemMode.value = mode; scanItemSourceType.value = ''; scanItemVisible.value = true
  if (sourceTypes.value.in.length === 0) fetchSourceTypes()
}

function onScanRecordDone() { fetchItems(); fetchWarehouse() }

// =========== 物品详情页面跳转 ===========
function goItemDetail(item) {
  router.push(`/admin/warehouse/${warehouseId}/items/${item.id}`)
}

// =========== 工具函数 ===========
function statusTagType(status) { const map = { normal: 'success', damaged: 'warning', lent: 'info', lost: 'danger' }; return map[status] || 'info' }
function statusLabel(status) { const map = { normal: '正常', damaged: '损坏', lent: '借出', lost: '遗失' }; return map[status] || status }

function formatQuantity(item) {
  if (!item) return ''
  if (item.tracking_mode === 'asset') return item.quantity + ' ' + (item.unit || '件')
  let text = item.quantity + ' ' + (item.unit || '件')
  if (item.sub_unit && item.sub_unit_ratio) {
    const mainQty = Math.floor(item.quantity)
    const subQty = Math.round((item.quantity - mainQty) * item.sub_unit_ratio * 100) / 100
    if (mainQty > 0 && subQty > 0) text = mainQty + (item.unit || '件') + ' + ' + subQty + item.sub_unit
    else if (mainQty === 0 && subQty > 0) text = subQty + ' ' + item.sub_unit
  }
  return text
}

function formatSubUnit(item, qty) {
  if (!item || !item.sub_unit || !item.sub_unit_ratio) return ''
  const mainQty = Math.floor(qty)
  const subQty = Math.round((qty - mainQty) * item.sub_unit_ratio * 100) / 100
  if (mainQty > 0 && subQty > 0) return `≈ ${mainQty}${item.unit} + ${subQty}${item.sub_unit}（零散件）`
  else if (mainQty === 0 && subQty > 0) return `≈ ${subQty}${item.sub_unit}（零散件）`
  return ''
}

onMounted(async () => {
  await fetchWarehouse(); await fetchCategories(); await fetchBrands(); await fetchProducts(); await fetchItems()
})
</script>

<style scoped>
.warehouse-detail { display: flex; flex-direction: column; gap: 0; }
.wh-topbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 12px 20px; background: #fff; border-radius: 8px; margin-bottom: 12px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.wh-info { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.wh-info h2 { margin: 0; font-size: 18px; }
.wh-stats { color: #909399; font-size: 13px; }
.wh-counts { display: flex; gap: 16px; color: #606266; font-size: 14px; align-items: center; flex-wrap: wrap; }
.wh-low-stock { color: #f56c6c; font-weight: 500; display: flex; align-items: center; gap: 4px; }
.wh-scan-bar { margin-bottom: 12px; }
.wh-scan-bar :deep(.el-collapse-item__header) { padding: 0 16px; font-weight: 500; background: #f5f7fa; border-radius: 8px; }
.wh-body { display: flex; gap: 16px; min-height: 500px; }
.wh-categories {
  width: 220px; flex-shrink: 0; background: #fff; border-radius: 8px;
  padding: 12px 0; box-shadow: 0 1px 4px rgba(0,0,0,0.06);
}
.cat-header { display: flex; justify-content: space-between; align-items: center; padding: 0 16px 8px; border-bottom: 1px solid #ebeef5; margin-bottom: 4px; }
.cat-menu { border-right: none; }
.wh-items { flex: 1; min-width: 0; background: #fff; border-radius: 8px; padding: 16px; box-shadow: 0 1px 4px rgba(0,0,0,0.06); }
.wh-items :deep(.el-table) { min-width: 700px; }
.item-toolbar { display: flex; gap: 10px; margin-bottom: 16px; align-items: center; flex-wrap: wrap; }
.pagination { margin-top: 16px; display: flex; justify-content: flex-end; }
.form-hint { font-size: 11px; color: #c0c4cc; line-height: 1.2; }
:deep(.row-low-stock) { background-color: #fef0f0 !important; }

/* ==================== 移动端适配 ==================== */
@media (max-width: 768px) {
  .wh-topbar {
    flex-direction: column; gap: 8px; align-items: flex-start;
    padding: 10px 12px;
  }
  .wh-info { gap: 6px; }
  .wh-info h2 { font-size: 16px; }
  .wh-info .wh-stats { display: none; }
  .wh-counts { gap: 8px; font-size: 12px; }

  .wh-body { flex-direction: column; gap: 8px; }
  .wh-categories { width: 100%; padding: 8px 0; }
  .cat-menu { max-height: 200px; overflow-y: auto; }

  .wh-items { padding: 10px; }
  .wh-items :deep(.el-table) {
    display: block;
    overflow-x: auto;
    -webkit-overflow-scrolling: touch;
  }
  .item-toolbar { gap: 6px; }
  .item-toolbar .el-input { width: 120px !important; }
  .item-toolbar .el-select { width: 80px !important; }
  .item-toolbar .el-button { font-size: 12px; padding: 5px 10px; }

  .pagination :deep(.el-pagination__total) { display: none; }
  .pagination :deep(.el-pagination__sizes) { display: none; }

  /* 对话框全屏 */
  :deep(.el-dialog) {
    width: 95% !important;
    max-width: 95vw !important;
    margin-top: 5vh !important;
  }
  :deep(.el-dialog__body) { padding: 12px; }
  :deep(.el-dialog .el-row) { flex-direction: column; }
  :deep(.el-dialog .el-col) { max-width: 100% !important; flex: 0 0 100% !important; margin-bottom: 0; }
}
</style>
