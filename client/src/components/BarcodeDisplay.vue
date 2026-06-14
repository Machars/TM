<template>
  <div class="barcode-wrapper">
    <svg ref="barcodeSvg"></svg>
    <div class="barcode-text">{{ code }}</div>
    <el-button size="small" @click="printBarcode">🖨️ 打印条码</el-button>
  </div>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue'
import JsBarcode from 'jsbarcode'

const props = defineProps({
  code: { type: String, required: true }
})

const barcodeSvg = ref(null)

function render() {
  if (barcodeSvg.value && props.code) {
    JsBarcode(barcodeSvg.value, props.code, {
      format: 'CODE128',
      width: 2,
      height: 60,
      displayValue: true,
      fontSize: 14,
      margin: 10
    })
  }
}

onMounted(render)
watch(() => props.code, render)

function printBarcode() {
  const svgHtml = barcodeSvg.value?.parentElement?.innerHTML || ''
  const win = window.open('', '_blank')
  win.document.write(`<html><body style="text-align:center;padding:20px">${svgHtml}</body></html>`)
  win.document.close()
  setTimeout(() => win.print(), 300)
}
</script>

<style scoped>
.barcode-wrapper {
  text-align: center;
  padding: 8px;
}
.barcode-wrapper svg {
  max-width: 100%;
}
.barcode-text {
  font-family: monospace;
  font-size: 12px;
  color: #606266;
  margin: 4px 0;
}
</style>
