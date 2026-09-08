<template>
  <div class="rich-editor">
    <div class="rt-toolbar" @mousedown.prevent>
      <button type="button" class="rt-btn" title="加粗" @click="exec('bold')"><b>B</b></button>
      <button type="button" class="rt-btn" title="斜体" @click="exec('italic')"><i>I</i></button>
      <button type="button" class="rt-btn" title="下划线" @click="exec('underline')"><u>U</u></button>
      <button type="button" class="rt-btn" title="删除线" @click="exec('strikeThrough')"><s>S</s></button>
      <span class="rt-sep"></span>
      <button type="button" class="rt-btn" title="标题" @click="setBlock('H3')">H</button>
      <button type="button" class="rt-btn" title="正文" @click="setBlock('P')">¶</button>
      <span class="rt-sep"></span>
      <button type="button" class="rt-btn" title="无序列表" @click="exec('insertUnorderedList')">•≡</button>
      <button type="button" class="rt-btn" title="有序列表" @click="exec('insertOrderedList')">1≡</button>
      <span class="rt-sep"></span>
      <button type="button" class="rt-btn" title="插入链接" @click="addLink">🔗</button>
      <button type="button" class="rt-btn" title="取消链接" @click="exec('unlink')">🔗✕</button>
      <span class="rt-sep"></span>
      <button type="button" class="rt-btn" title="清除格式" @click="exec('removeFormat')">✕</button>
    </div>
    <div
      ref="editorRef"
      class="rt-content"
      contenteditable="true"
      :data-placeholder="placeholder"
      @input="onInput"
      @paste="onPaste"
    ></div>
  </div>
</template>

<script setup>
import { ref, watch, onMounted, nextTick } from 'vue'
import { sanitizeHtml } from '../../utils/sanitizeHtml'

const props = defineProps({
  modelValue: { type: String, default: '' },
  placeholder: { type: String, default: '请输入内容…' }
})
const emit = defineEmits(['update:modelValue'])

const editorRef = ref(null)
let internal = false

function renderModel() {
  if (editorRef.value && (editorRef.value.innerHTML || '') !== (props.modelValue || '')) {
    editorRef.value.innerHTML = props.modelValue || ''
  }
}

function sync() {
  internal = true
  const html = sanitizeHtml(editorRef.value?.innerHTML || '')
  emit('update:modelValue', html)
  nextTick(() => { internal = false })
}

function onInput() { sync() }

function exec(command, value) {
  const el = editorRef.value
  if (!el) return
  el.focus()
  document.execCommand(command, false, value || null)
  sync()
}

function setBlock(tag) {
  const el = editorRef.value
  if (!el) return
  el.focus()
  // formatBlock 要求传入标签名（部分浏览器需带尖括号）
  try { document.execCommand('formatBlock', false, tag) }
  catch { document.execCommand('formatBlock', false, `<${tag.toLowerCase()}>`) }
  sync()
}

function addLink() {
  const url = window.prompt('请输入链接地址（https://…）')
  if (url && /^(https?:|mailto:)/i.test(url.trim())) {
    exec('createLink', url.trim())
  }
}

function onPaste(e) {
  e.preventDefault()
  const text = (e.clipboardData?.getData('text/plain') || '').slice(0, 5000)
  document.execCommand('insertText', false, text)
  sync()
}

watch(() => props.modelValue, () => {
  if (!internal) renderModel()
})

onMounted(() => { renderModel() })
</script>

<style scoped>
.rich-editor {
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  overflow: hidden;
}
.rt-toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 2px;
  padding: 4px 6px;
  background: #f5f7fa;
  border-bottom: 1px solid #ebeef5;
}
.rt-btn {
  min-width: 26px;
  height: 24px;
  line-height: 1;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: 4px;
  background: transparent;
  cursor: pointer;
  font-size: 13px;
  color: #606266;
}
.rt-btn:hover { background: #e6e8eb; border-color: #dcdfe6; }
.rt-sep { width: 1px; height: 16px; background: #dcdfe6; margin: 0 4px; }
.rt-content {
  min-height: 140px;
  max-height: 360px;
  overflow-y: auto;
  padding: 8px 12px;
  outline: none;
  font-size: 14px;
  line-height: 1.7;
  word-break: break-word;
}
.rt-content:empty::before {
  content: attr(data-placeholder);
  color: #c0c4cc;
  pointer-events: none;
}
/* 内容排版（contenteditable 内联样式作用域受限，故直接作用于元素） */
.rt-content :deep(p) { margin: 4px 0; }
.rt-content :deep(h1),
.rt-content :deep(h2),
.rt-content :deep(h3),
.rt-content :deep(h4) { margin: 8px 0 4px; font-weight: 600; }
.rt-content :deep(ul),
.rt-content :deep(ol) { padding-left: 22px; margin: 4px 0; }
.rt-content :deep(blockquote) {
  margin: 6px 0; padding: 4px 12px;
  border-left: 3px solid #dcdfe6; color: #606266; background: #fafafa;
}
.rt-content :deep(pre) { background: #f5f7fa; padding: 8px; border-radius: 4px; overflow-x: auto; }
.rt-content :deep(img) { max-width: 100%; }
</style>
