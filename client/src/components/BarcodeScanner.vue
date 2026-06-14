<template>
  <div class="barcode-scanner">
    <!-- 扫描区域 -->
    <div class="scanner-area" v-if="scanning">
      <div id="qr-reader" class="qr-reader"></div>
      <div class="scanner-controls">
        <el-select
          v-if="!isNative"
          v-model="cameraId"
          placeholder="选择摄像头"
          size="small"
          style="width:200px"
          @change="switchCamera"
        >
          <el-option v-for="cam in cameras" :key="cam.id" :label="cam.label" :value="cam.id" />
        </el-select>
        <el-button size="small" @click="stopScanning">关闭扫描</el-button>
      </div>
    </div>

    <!-- 手动输入模式 -->
    <div class="manual-input" v-else-if="mode === 'manual'">
      <el-input
        v-model="manualBarcode"
        placeholder="手动输入资产条码"
        @keyup.enter="onManualSubmit"
        clearable
        style="width:260px"
        ref="manualInputRef"
      >
        <template #append>
          <el-button @click="onManualSubmit" :loading="searching">提交</el-button>
        </template>
      </el-input>
    </div>

    <!-- 模式选择 / 操作按钮 -->
    <div class="scanner-actions" v-if="!scanning">
      <!-- 原生 APP 或摄像头可用 → 扫码按钮 -->
      <el-button
        v-if="cameraSupported"
        type="primary"
        @click="startScanning"
        :icon="Camera"
      >
        {{ isNative ? '扫码' : '打开摄像头扫码' }}{{ scanMode === 'in' ? '入库' : '出库' }}
      </el-button>

      <!-- Web 非安全环境提示 -->
      <el-tag v-else type="warning" size="large" effect="plain">
        ⚠️ 当前环境不支持摄像头
      </el-tag>

      <el-button @click="mode = (mode === 'manual' ? '' : 'manual')">
        {{ mode === 'manual' ? '取消' : '手动输入条码' }}
      </el-button>
      <el-radio-group v-model="scanMode" size="small" style="margin-left:8px">
        <el-radio-button value="in">📥 入库</el-radio-button>
        <el-radio-button value="out">📤 出库</el-radio-button>
      </el-radio-group>

      <!-- 显示当前扫描目标物品，可切换 -->
      <div style="display:flex;align-items:center;gap:8px;margin-left:12px" v-if="selectedItem || items.length > 0">
        <span style="color:#606266;font-size:13px">物品：</span>
        <el-select v-model="selectedItemId" placeholder="选择物品" size="small" style="width:200px" @change="onSelectItem" filterable>
          <el-option v-for="it in items" :key="it.id" :label="`${it.name} (${it.quantity}${it.unit})`" :value="it.id" />
        </el-select>
      </div>
    </div>

    <!-- 扫描计数器 + 扫码日志 -->
    <div v-if="scanCount > 0 || scanLog.length > 0" class="scan-status">
      <div class="scan-counter">
        <el-tag :type="scanMode === 'in' ? 'success' : 'warning'" size="large" effect="dark">
          {{ scanMode === 'in' ? '📥' : '📤' }} 已扫 {{ scanCount }} 件
        </el-tag>
        <el-button size="small" @click="resetScanCount" :disabled="scanning">清零</el-button>
      </div>

      <!-- 最近扫描日志 -->
      <div class="scan-log" v-if="scanLog.length > 0">
        <div v-for="(log, i) in scanLog" :key="i" class="log-item" :class="{ 'log-ok': log.ok, 'log-err': !log.ok }">
          <el-icon v-if="log.ok"><Check /></el-icon>
          <el-icon v-else><Warning /></el-icon>
          <span class="log-barcode">{{ log.barcode }}</span>
          <span class="log-msg">{{ log.msg }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, nextTick, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Camera, Check, Warning } from '@element-plus/icons-vue'
import { useScanner } from '../composables/useScanner'

const props = defineProps({
  warehouseId: { type: [String, Number], required: true },
  apiGetByBarcode: { type: Function, required: true },
  apiScanIn: { type: Function, required: true },
  apiScanOut: { type: Function, required: true },
  apiAddRecord: { type: Function, required: true },
  items: { type: Array, default: () => [] },
  sourceType: { type: String, default: '' }
})

const emit = defineEmits(['record-done'])

// ========== 使用 useScanner 组合式函数 ==========
const {
  isNative,
  cameraSupported,
  scanning,
  cameras,
  cameraId,
  startScan,
  stopScan,
  switchCamera,
  registerCallback
} = useScanner()

// 注册条码回调
registerCallback(onBarcodeCallback)

function onBarcodeCallback(code) {
  processBarcode(code)
}

// 包装 startScan/stopScan 以处理错误
async function startScanning() {
  try {
    await startScan()
    mode.value = ''
  } catch (err) {
    ElMessage.warning(err.message || '无法打开摄像头，请检查权限或使用手动输入')
  }
}

function stopScanning() {
  stopScan()
}

// ========== 手动输入 ==========
const mode = ref('')
const manualBarcode = ref('')
const manualInputRef = ref(null)
const searching = ref(false)

async function onManualSubmit() {
  const code = manualBarcode.value.trim()
  if (!code) return
  searching.value = true
  await processBarcode(code)
  searching.value = false
  manualBarcode.value = ''
  nextTick(() => { manualInputRef.value?.focus() })
}

// ========== 扫描模式与目标物品 ==========
const scanMode = ref('in')
const selectedItemId = ref(null)
const selectedItem = ref(null)

const items = computed(() => props.items || [])

function onSelectItem(val) {
  if (!val) {
    selectedItem.value = null
    return
  }
  selectedItem.value = items.value.find(it => it.id === val) || null
}

watch(() => props.items, (newItems) => {
  if (newItems && newItems.length > 0 && !selectedItemId.value) {
    const assetItem = newItems.find(it => it.tracking_mode === 'asset')
    if (assetItem) {
      selectedItemId.value = assetItem.id
      selectedItem.value = assetItem
    }
  }
}, { immediate: true })

// ========== 扫描计数与日志 ==========
const scanCount = ref(0)
const scanLog = ref([])

function addScanLog(barcode, ok, msg) {
  scanLog.value.unshift({ barcode, ok, msg })
  if (scanLog.value.length > 20) scanLog.value.pop()
}

function resetScanCount() {
  scanCount.value = 0
  scanLog.value = []
}

// ========== 核心：处理条码 ==========
async function processBarcode(code) {
  let lookupResult = null
  try {
    const res = await props.apiGetByBarcode(props.warehouseId, { barcode: code })
    if (res.code === 0 && res.data) {
      lookupResult = res.data
    }
  } catch { /* ignore */ }

  if (scanMode.value === 'in') {
    await handleScanIn(code, lookupResult)
  } else {
    await handleScanOut(code, lookupResult)
  }
}

async function handleScanIn(code, lookupResult) {
  let targetItemId = selectedItemId.value

  if (lookupResult) {
    if (lookupResult.found_by === 'asset') {
      if (lookupResult.status === 'in') {
        addScanLog(code, false, '已在库中')
        ElMessage.warning(`条码 ${code} 已在库中`)
        return
      }
      targetItemId = lookupResult.item_id
    } else if (lookupResult.found_by === 'sku') {
      if (!targetItemId) {
        addScanLog(code, false, '未选择目标物品')
        ElMessage.warning('请先选择要入库到哪个物品')
        return
      }
    }
  }

  if (!targetItemId) {
    addScanLog(code, false, '未选择目标物品')
    ElMessage.warning('请先选择要入库到哪个物品')
    return
  }

  try {
    const res = await props.apiScanIn(props.warehouseId, targetItemId, {
      asset_barcode: code,
      source_type: props.sourceType
    })
    scanCount.value++
    addScanLog(code, true, '入库成功')
    ElMessage.success(res.message || `入库成功 - ${code}`)
    emit('record-done')
  } catch (err) {
    const msg = err?.response?.data?.message || '入库失败'
    addScanLog(code, false, msg)
    ElMessage.error(msg)
  }
}

async function handleScanOut(code, lookupResult) {
  if (!lookupResult || lookupResult.found_by !== 'asset') {
    addScanLog(code, false, '未找到该资产条码')
    ElMessage.warning(`条码 ${code} 不在库中或不是资产条码`)
    return
  }

  if (lookupResult.status !== 'in') {
    addScanLog(code, false, '已出库/不在库中')
    ElMessage.warning(`条码 ${code} 不在库中`)
    return
  }

  try {
    const res = await props.apiScanOut(props.warehouseId, lookupResult.item_id, {
      asset_barcode: code,
      source_type: props.sourceType
    })
    scanCount.value++
    addScanLog(code, true, '出库成功')
    ElMessage.success(res.message || `出库成功 - ${code}`)
    emit('record-done')
  } catch (err) {
    const msg = err?.response?.data?.message || '出库失败'
    addScanLog(code, false, msg)
    ElMessage.error(msg)
  }
}
</script>

<style scoped>
.barcode-scanner { display: flex; flex-direction: column; gap: 10px; align-items: flex-start; }
.qr-reader { width: 300px; max-width: 100%; border-radius: 8px; overflow: hidden; }
.scanner-controls { display: flex; gap: 8px; margin-top: 8px; align-items: center; }
.scanner-actions { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.manual-input { display: flex; gap: 8px; }
.scan-status { display: flex; flex-direction: column; gap: 8px; width: 100%; }
.scan-counter { display: flex; gap: 10px; align-items: center; }
.scan-log { max-height: 200px; overflow-y: auto; border: 1px solid #ebeef5; border-radius: 6px; padding: 6px; background: #fff; }
.log-item { display: flex; align-items: center; gap: 6px; font-size: 13px; padding: 3px 0; border-bottom: 1px solid #f5f5f5; }
.log-item:last-child { border-bottom: none; }
.log-ok { color: #67c23a; }
.log-err { color: #f56c6c; }
.log-barcode { font-family: monospace; font-weight: 500; min-width: 130px; }
.log-msg { color: #606266; }
</style>
