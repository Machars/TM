<template>
  <div class="family-tree-container" :class="{ 'is-fullscreen': isFullscreen }">
    <!-- 工具栏 -->
    <div class="tree-toolbar">
      <h3>🌳 族谱树</h3>
      <div class="toolbar-actions">
        <el-button size="small" @click="expandAll" :disabled="rootNodes.length === 0">全部展开</el-button>
        <el-button size="small" @click="collapseAll" :disabled="rootNodes.length === 0">全部收起</el-button>
        <el-button size="small" @click="toggleFullscreen" :disabled="rootNodes.length === 0">
          <el-icon style="margin-right:4px"><FullScreen v-if="!isFullscreen"/><Close v-else/></el-icon>
          {{ isFullscreen ? '退出全屏' : '全屏查看' }}
        </el-button>
        <el-tag size="small" type="info">{{ allMembers.length }} 人</el-tag>
      </div>
    </div>

    <!-- 树状图区域 -->
    <div
      class="tree-area"
      v-if="rootNodes.length > 0"
      ref="treeAreaRef"
      :class="{ 'is-dragging': isDragging }"
      @mousedown="onDragStart"
    >
      <!-- 全屏模式下的提示栏 -->
      <div v-if="isFullscreen" class="fullscreen-hint-bar">
        <span>🖱️ 按住鼠标拖动平移 · 滚轮缩放 · ESC 退出全屏</span>
        <el-button size="small" circle @click="toggleFullscreen">✕</el-button>
      </div>
      <div
        class="tree-roots"
        :style="{ transform: `translate(${panX}px, ${panY}px) scale(${scale})`, transformOrigin: 'top left' }"
      >
        <div v-for="root in rootNodes" :key="root.id" class="root-column">
          <TreeNode :node="root" :all-members="allMembers" :family="family" />
        </div>
      </div>
    </div>

    <!-- 空状态 -->
    <div class="tree-empty" v-else-if="allMembers.length > 0">
      <el-empty description="尚未构建族谱树，请设置成员的父节点和世代信息" :image-size="100" />
    </div>
    <div class="tree-empty" v-else>
      <el-empty description="暂无家族成员" :image-size="100" />
    </div>

    <!-- 图例 -->
    <div class="tree-legend" v-if="allMembers.length > 0">
      <span class="legend-item"><span class="dot male"></span> 男</span>
      <span class="legend-item"><span class="dot female"></span> 女</span>
      <span class="legend-item"><span class="dot owner"></span> 族长</span>
      <span class="legend-item"><span class="dot elder"></span> 长老</span>
      <span class="legend-item">👆 点击节点展开/收起</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, reactive, provide, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { watch } from 'vue'
import { FullScreen, Close } from '@element-plus/icons-vue'
import TreeNode from './TreeNode.vue'

const props = defineProps({
  members: { type: Array, default: () => [] },
  family: { type: Object, default: () => ({}) }
})

const allMembers = computed(() => props.members || [])

// 根节点（没有 parent_id 的节点）
const rootNodes = computed(() =>
  allMembers.value.filter(m => !m.parent_id || m.generation === '始祖')
)

// 展开状态管理
const expandedMap = reactive({})

// 通过 provide 把展开状态 Map 共享给所有后代节点（键为 family_members.id），
// 任意层级节点都读写同一份 map，收起/展开才能持久且全局生效
provide('expandedMap', expandedMap)

// 初始化：全部展开
function initExpand() {
  allMembers.value.forEach(m => {
    const hasKids = allMembers.value.some(c => c.parent_id === m.id)
    if (hasKids && !(m.id in expandedMap)) {
      expandedMap[m.id] = true
    }
  })
}

function expandAll() {
  allMembers.value.forEach(m => { expandedMap[m.id] = true })
}
function collapseAll() {
  allMembers.value.forEach(m => { expandedMap[m.id] = false })
}

// 当 members 变化时重新初始化
watch(() => props.members, () => { initExpand() }, { immediate: true })

// ===== 全屏功能 =====
const isFullscreen = ref(false)

function toggleFullscreen() {
  isFullscreen.value = !isFullscreen.value
  if (isFullscreen.value) {
    // 进入全屏时重置视口
    panX.value = 0
    panY.value = 0
    scale.value = 1
    document.addEventListener('keydown', onFullscreenKeydown)
    nextTick(() => {
      // 自动居中
      autoCenter()
    })
  } else {
    document.removeEventListener('keydown', onFullscreenKeydown)
    panX.value = 0
    panY.value = 0
    scale.value = 1
  }
}

function onFullscreenKeydown(e) {
  if (e.key === 'Escape') {
    isFullscreen.value = false
    document.removeEventListener('keydown', onFullscreenKeydown)
    panX.value = 0
    panY.value = 0
    scale.value = 1
  }
}

// ===== 拖动平移 & 缩放 =====
const treeAreaRef = ref(null)
const isDragging = ref(false)
const panX = ref(0)
const panY = ref(0)
const scale = ref(1)

let dragStartX = 0
let dragStartY = 0
let panStartX = 0
let panStartY = 0

function onDragStart(e) {
  // 只在按鼠标左键时启动拖动（避免右键/中键干扰）
  if (e.button !== 0) return
  // 如果点击目标是按钮/链接/输入框，不拖动
  const target = e.target
  if (target.closest('button, a, input, .el-button, .el-popover, .el-popover__reference')) return

  isDragging.value = true
  dragStartX = e.clientX
  dragStartY = e.clientY
  panStartX = panX.value
  panStartY = panY.value

  window.addEventListener('mousemove', onDragMove)
  window.addEventListener('mouseup', onDragEnd)
  // 阻止文本选中
  e.preventDefault()
}

function onDragMove(e) {
  if (!isDragging.value) return
  panX.value = panStartX + (e.clientX - dragStartX)
  panY.value = panStartY + (e.clientY - dragStartY)
}

function onDragEnd() {
  isDragging.value = false
  window.removeEventListener('mousemove', onDragMove)
  window.removeEventListener('mouseup', onDragEnd)
}

function onWheel(e) {
  e.preventDefault()
  const delta = e.deltaY > 0 ? -0.08 : 0.08
  const newScale = Math.min(3, Math.max(0.3, scale.value + delta))

  // 以鼠标位置为缩放中心
  const rect = treeAreaRef.value?.getBoundingClientRect()
  if (rect) {
    const mouseX = e.clientX - rect.left
    const mouseY = e.clientY - rect.top
    const scaleRatio = newScale / scale.value
    panX.value = mouseX - scaleRatio * (mouseX - panX.value)
    panY.value = mouseY - scaleRatio * (mouseY - panY.value)
  }
  scale.value = newScale
}

function autoCenter() {
  const area = treeAreaRef.value
  const roots = area?.querySelector('.tree-roots')
  if (!roots || !area) return
  const areaW = area.clientWidth
  const areaH = area.clientHeight
  const rootsW = roots.scrollWidth
  const rootsH = roots.scrollHeight
  panX.value = Math.max(0, (areaW - rootsW) / 2)
  panY.value = Math.max(0, (areaH - rootsH) / 2)
}

onMounted(() => {
  const area = treeAreaRef.value
  if (area) {
    area.addEventListener('wheel', onWheel, { passive: false })
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onFullscreenKeydown)
  window.removeEventListener('mousemove', onDragMove)
  window.removeEventListener('mouseup', onDragEnd)
  const area = treeAreaRef.value
  if (area) {
    area.removeEventListener('wheel', onWheel)
  }
})
</script>

<style scoped>
.family-tree-container {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* 全屏模式 */
.family-tree-container.is-fullscreen {
  position: fixed;
  inset: 0;
  z-index: 3000;
  background: #fdfcf8;
  padding: 16px 24px;
  gap: 12px;
}
.is-fullscreen .tree-toolbar h3 {
  font-size: 20px;
}

.tree-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 4px;
}
.tree-toolbar h3 {
  margin: 0;
  font-size: 16px;
  color: #303133;
}
.toolbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.tree-area {
  background: linear-gradient(180deg, #fdfcf8 0%, #f9f5eb 100%);
  border: 1px solid #e8e0d0;
  border-radius: 12px;
  padding: 32px 16px 24px;
  overflow: hidden;
  min-height: 200px;
  cursor: grab;
  position: relative;
}
.is-fullscreen .tree-area {
  flex: 1;
  min-height: 0;
  border-radius: 16px;
  border-color: #d4c5a9;
}
.tree-area.is-dragging {
  cursor: grabbing;
}

/* 全屏提示栏 */
.fullscreen-hint-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  margin-bottom: 12px;
  background: #fef9e7;
  border-radius: 8px;
  font-size: 13px;
  color: #b8945c;
  border: 1px solid #f0e4c8;
}

.tree-roots {
  display: flex;
  flex-wrap: nowrap;
  justify-content: flex-start;
  gap: 32px;
  min-width: fit-content;
  will-change: transform;
}
.root-column {
  display: flex;
  flex-direction: column;
  align-items: center;
}

.tree-empty {
  padding: 32px 0;
}

.tree-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  justify-content: center;
  padding: 8px 0;
  font-size: 12px;
  color: #909399;
}
.is-fullscreen .tree-legend {
  margin-top: auto;
  padding-top: 4px;
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 4px;
}
.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  display: inline-block;
}
.dot.male { background: #409eff; }
.dot.female { background: #f56c6c; }
.dot.owner { background: #e6a23c; }
.dot.elder { background: #67c23a; }
</style>
