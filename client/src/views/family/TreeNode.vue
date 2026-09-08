<template>
  <div class="tree-node-wrapper">
    <!-- 连接线（从父节点到当前节点） -->
    <div class="tree-connector" v-if="!isRoot">
      <div class="connector-v"></div>
      <div class="connector-h"></div>
    </div>

    <!-- 节点卡片 -->
    <el-popover placement="right" :width="260" trigger="hover" :show-after="400">
      <template #reference>
        <div class="tree-node-card" :class="{
          'has-children': hasChildren,
          'expanded': expanded,
          'married-out': node.lineage_status === 'married_out',
          'uxorilocal': node.lineage_status === 'uxorilocal'
        }" @click="canToggleExpand && toggleExpand()">
          <div class="node-avatar">
            <el-avatar :size="44" :src="node.user_avatar" :style="{ backgroundColor: avatarBgColor }">
              {{ (node.real_name || node.nickname || '?').charAt(0) }}
            </el-avatar>
            <span class="node-gender" :class="node.gender">
              {{ node.gender === 'male' ? '♂' : node.gender === 'female' ? '♀' : '' }}
            </span>
          </div>
          <div class="node-info">
            <div class="node-name">{{ node.real_name || node.nickname }}</div>
            <div class="node-nick" v-if="node.real_name && node.nickname">{{ node.nickname }}</div>
            <div class="node-gen">
              <span v-if="node.generation_char" class="gen-char-badge">{{ node.generation_char }}</span>
              {{ node.generation || '-' }}
            </div>
            <div class="node-role" v-if="node.position === 'owner'">👑 族长</div>
            <div class="node-role elder" v-else-if="node.position === 'elder'">🌟 长老</div>
            <!-- 世系标签 -->
            <div class="lineage-tag" v-if="node.lineage_status === 'married_out'" :class="node.lineage_status">嫁出</div>
            <div class="lineage-tag" v-else-if="node.lineage_status === 'uxorilocal'" :class="node.lineage_status">招赘</div>
            <div class="lineage-tag" v-else-if="node.lineage_status === 'adopted'" :class="node.lineage_status">过继</div>
          </div>
          <!-- 展开指示器 -->
          <div class="expand-icon" v-if="hasChildren && canToggleExpand">
            <el-icon><ArrowDown v-if="!expanded" /><ArrowUp v-else /></el-icon>
          </div>
          <div class="expand-icon locked" v-else-if="hasChildren && !canToggleExpand" title="当前族谱设置不展示此支系">
            <el-icon><Lock /></el-icon>
          </div>
        </div>
      </template>
      <div class="node-popover">
        <div class="np-name">{{ node.real_name || node.nickname || node.username }}</div>
        <div class="np-sub" v-if="node.real_name && node.nickname">昵称: {{ node.nickname }}</div>
        <div class="np-row" v-if="node.style_name || node.alias">
          <span v-if="node.style_name">字: {{ node.style_name }}</span>
          <span v-if="node.alias">号: {{ node.alias }}</span>
        </div>
        <div class="np-row" v-if="node.generation_char || node.generation || node.sibling_rank">
          <span v-if="node.generation_char" class="np-char">{{ node.generation_char }}</span>
          <span v-if="node.generation">📜 {{ node.generation }}</span>
          <span v-if="node.sibling_rank">行{{ node.sibling_rank }}</span>
        </div>
        <div class="np-row" v-if="node.birth_date || node.death_date">
          <span v-if="node.birth_date">生: {{ node.birth_date }}</span>
          <span v-if="node.death_date">卒: {{ node.death_date }}</span>
        </div>
        <div class="np-row" v-if="node.occupation">💼 {{ node.occupation }}</div>
        <div class="np-row" v-if="node.education">🎓 {{ node.education }}</div>
        <!-- 婚姻信息 -->
        <div class="np-row" v-if="node.spouse_name">
          <span>💑 配: {{ node.spouse_name }}</span>
        </div>
        <div class="np-row" v-if="marriageDetail">
          <span class="np-marriage">{{ marriageDetail }}</span>
        </div>
        <div class="np-row" v-if="node.lineage_status && node.lineage_status !== 'main'">
          <span>🏷️ {{ lineageLabel }}</span>
        </div>
      </div>
    </el-popover>

    <!-- 配偶附属节点 -->
    <div class="spouse-node" v-if="showSpouse && (node.spouse_name || marriageDetail)">
      <span class="spouse-text">💑 {{ node.spouse_name || '配偶' }}</span>
      <span class="spouse-detail" v-if="marriageDetail">{{ marriageDetail }}</span>
    </div>

    <!-- 父节点"小尾巴"：有子节点时卡片下方垂下短竖线 -->
    <div class="tail-line" v-if="hasChildren && canToggleExpand && expanded"></div>

    <!-- 子节点（展开时显示） -->
    <div
      class="tree-children"
      v-if="hasChildren && expanded && canToggleExpand"
      ref="treeChildrenRef"
      :style="hlineStyle"
    >
      <TreeNode
        v-for="child in children"
        :key="child.id"
        :node="child"
        :all-members="allMembers"
        :family="family"
        :ancestor-ids="childAncestorIds"
      />
      <div v-if="cycleChildren.length > 0" class="cycle-warning" title="检测到循环引用：以下子节点因祖先链中出现自身而被跳过">
        ⚠️ {{ cycleChildren.length }}个节点因循环引用被跳过
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, inject, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { ArrowDown, ArrowUp, Lock } from '@element-plus/icons-vue'
import TreeNode from './TreeNode.vue'

const props = defineProps({
  node: { type: Object, required: true },
  allMembers: { type: Array, required: true },
  family: { type: Object, default: () => ({}) },
  ancestorIds: { type: Array, default: () => [] }
})

const isRoot = computed(() => !props.node.parent_id)

// 检测循环引用
const isAncestorCycle = computed(() =>
  props.ancestorIds.includes(props.node.id)
)

// 构建传递给子节点的祖先ID列表
const childAncestorIds = computed(() =>
  [...props.ancestorIds, props.node.id]
)

// 所有子节点（含外嫁）
const allChildren = computed(() =>
  props.allMembers.filter(m => m.parent_id === props.node.id)
)

// 安全子节点（循环引用防护）
const safeChildren = computed(() => {
  const ancestorSet = new Set(childAncestorIds.value)
  return allChildren.value.filter(m => !ancestorSet.has(m.id))
})

// 被循环过滤掉的子节点
const cycleChildren = computed(() => {
  const ancestorSet = new Set(childAncestorIds.value)
  return allChildren.value.filter(m => ancestorSet.has(m.id))
})

// 可展示的子节点（根据配置过滤）
const children = computed(() => {
  const includeDaughters = props.family?.include_daughters === 1
  if (includeDaughters) return safeChildren.value
  return safeChildren.value.filter(m => m.lineage_status !== 'married_out')
})

const hasChildren = computed(() => allChildren.value.length > 0)

// 可切换展开
const canToggleExpand = computed(() => {
  if (isAncestorCycle.value) return false
  if (props.node.lineage_status === 'married_out' && props.family?.include_daughters !== 1) {
    return false
  }
  return true
})

// 是否显示配偶节点
const showSpouse = computed(() =>
  props.family?.include_spouses === 1 && (props.node.spouse_name || props.node.marriage_info)
)

// 婚姻详情解析
const marriageDetail = computed(() => {
  const info = props.node.marriage_info
  if (!info) return null
  try {
    const obj = JSON.parse(info)
    const parts = []
    if (obj.location) parts.push(`\u{1F4CD}${obj.location}`)
    if (obj.spouse_family) parts.push(`${obj.spouse_family}\u6C0F`)
    if (obj.notes) parts.push(obj.notes)
    return parts.join(' \u00B7 ') || null
  } catch { return null }
})

// 世系标签
const lineageLabel = computed(() => {
  const map = { married_out: '\u5916\u5AC1', uxorilocal: '\u62DB\u8D58', adopted: '\u8FC7\u7EE7' }
  return map[props.node.lineage_status] || props.node.lineage_status
})

// 兜底头像颜色
const avatarColors = ['#409eff', '#67c23a', '#e6a23c', '#f56c6c', '#909399', '#8e71c7']
const avatarBgColor = computed(() => {
  if (props.node.user_avatar) return undefined
  const seed = props.node.id || props.node.real_name || props.node.nickname || ''
  const hash = String(seed).split('').reduce((s, c) => s + c.charCodeAt(0), 0)
  return avatarColors[hash % avatarColors.length]
})

// 展开状态统一由 FamilyTree 的 expandedMap 管理（provide/inject，键为成员 id），
// 深层节点读写同一份 map，折叠状态可持久，collapseAll/expandAll 全局生效
const expandedMap = inject('expandedMap', null)
const expanded = computed({
  get: () => (expandedMap ? expandedMap[props.node.id] ?? true : true),
  set: (v) => { if (expandedMap) expandedMap[props.node.id] = v }
})

// 点击节点展开/收起
function toggleExpand() {
  expanded.value = !expanded.value
}

// ===== 动态水平连接线：用 JS 测量子节点实际位置，消除两侧"刺" =====
const treeChildrenRef = ref(null)
const hlineStyle = ref({})

function recalcHLine() {
  const el = treeChildrenRef.value
  if (!el || children.value.length === 0) {
    hlineStyle.value = {}
    return
  }
  const wrappers = Array.from(el.children).filter(c => c.classList.contains('tree-node-wrapper'))
  if (wrappers.length === 0) {
    hlineStyle.value = {}
    return
  }
  const first = wrappers[0]
  const last = wrappers[wrappers.length - 1]
  const containerLeft = el.getBoundingClientRect().left
  const firstCenter = first.getBoundingClientRect().left + first.offsetWidth / 2 - containerLeft
  const lastCenter = last.getBoundingClientRect().left + last.offsetWidth / 2 - containerLeft
  hlineStyle.value = {
    '--hline-left': `${firstCenter}px`,
    '--hline-right': `${el.offsetWidth - lastCenter}px`
  }
}

// children 变化时重新测量
watch(children, () => {
  nextTick(() => recalcHLine())
}, { deep: true })

onMounted(() => {
  recalcHLine()
})
</script>

<style scoped>
.tree-node-wrapper {
  display: flex;
  flex-direction: column;
  align-items: center;
  position: relative;
}

.tree-connector {
  display: flex;
  flex-direction: column;
  align-items: center;
}
.connector-v {
  width: 2px;
  height: 20px;
  background: #d4c5a9;
}
.connector-h {
  width: 30px;
  height: 2px;
  background: #d4c5a9;
}

/* 父节点"小尾巴"：卡片正下方垂下的短竖线 */
.tail-line {
  width: 2px;
  height: 12px;
  background: #d4c5a9;
  flex-shrink: 0;
}

.tree-node-card {
  display: flex;
  align-items: center;
  gap: 10px;
  background: #fff;
  border: 2px solid #e8e0d0;
  border-radius: 12px;
  padding: 10px 14px;
  cursor: pointer;
  transition: all 0.2s;
  min-width: 160px;
  max-width: 220px;
  position: relative;
}
.tree-node-card:hover {
  border-color: #c4a87c;
  box-shadow: 0 4px 12px rgba(180, 140, 80, 0.12);
}
.tree-node-card.has-children {
  border-color: #d4b896;
}
.tree-node-card.expanded {
  border-color: #b8945c;
  background: #fefcf7;
}
/* 外嫁女儿样式 */
.tree-node-card.married-out {
  border-style: dashed;
  border-color: #e8b4b8;
  background: #fefafa;
}
.tree-node-card.married-out:hover {
  border-color: #d48187;
}
.tree-node-card.uxorilocal {
  border-style: solid;
  border-color: #d4a0e0;
  background: #fdfafe;
}

.node-avatar {
  position: relative;
  flex-shrink: 0;
}
.node-gender {
  position: absolute;
  bottom: -2px;
  right: -2px;
  font-size: 12px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #fff;
}
.node-gender.male { color: #409eff; }
.node-gender.female { color: #f56c6c; }

.node-info {
  min-width: 0;
}
.node-name {
  font-weight: 600;
  font-size: 14px;
  color: #5c4033;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: 'STKaiti','KaiTi','楷体',serif;
}
.node-nick {
  font-size: 11px;
  color: #909399;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.node-gen {
  font-size: 11px;
  color: #b8945c;
  margin-top: 2px;
  display: flex;
  align-items: center;
  gap: 4px;
}
.gen-char-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  font-size: 11px;
  font-weight: 700;
  color: #fff;
  background: #8b5e3c;
  border-radius: 3px;
  font-family: 'STKaiti','KaiTi','楷体',serif;
  flex-shrink: 0;
}
.node-role {
  font-size: 11px;
  color: #e6a23c;
  margin-top: 1px;
}
.node-role.elder { color: #67c23a; }

/* 世系标签 */
.lineage-tag {
  font-size: 10px;
  padding: 0 4px;
  border-radius: 4px;
  margin-top: 2px;
  display: inline-block;
  line-height: 16px;
}
.lineage-tag.married_out {
  color: #c45656;
  background: #fef0f0;
  border: 1px solid #f5c6cb;
}
.lineage-tag.uxorilocal {
  color: #8e44ad;
  background: #f5eef8;
  border: 1px solid #d4a0e0;
}
.lineage-tag.adopted {
  color: #2980b9;
  background: #eef6fb;
  border: 1px solid #aed6f1;
}

.expand-icon {
  font-size: 14px;
  color: #c0b090;
  margin-left: 4px;
}
.expand-icon.locked {
  color: #d4c5a9;
}

/* -- 子节点区域 -- */
.tree-children {
  display: flex;
  flex-wrap: nowrap;
  justify-content: flex-start;
  gap: 16px;
  padding-top: 14px;
  position: relative;
}
.tree-children::before {
  content: '';
  position: absolute;
  top: 0;
  left: var(--hline-left, 0);
  right: var(--hline-right, 0);
  height: 2px;
  background: #d4c5a9;
}
.tree-children > .tree-node-wrapper {
  position: relative;
}
.tree-children > .tree-node-wrapper::before {
  content: '';
  position: absolute;
  top: -14px;
  left: 50%;
  width: 2px;
  height: 14px;
  background: #d4c5a9;
}

/* 浮层 */
.node-popover {
  font-size: 13px;
}
.np-name {
  font-weight: 600;
  font-size: 15px;
  color: #5c4033;
  font-family: 'STKaiti','KaiTi','楷体',serif;
  margin-bottom: 4px;
}
.np-sub {
  font-size: 12px;
  color: #909399;
  margin-bottom: 6px;
}
.np-row {
  display: flex;
  gap: 12px;
  margin-top: 4px;
  color: #606266;
  font-size: 12px;
}
.np-marriage {
  font-size: 11px;
  color: #8b7355;
  font-style: italic;
}
.np-char {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 3px;
  font-size: 12px;
  font-weight: 700;
  color: #fff;
  background: #8b5e3c;
  border-radius: 3px;
  font-family: 'STKaiti','KaiTi','楷体',serif;
}

/* 配偶附属节点 */
.spouse-node {
  margin-top: 2px;
  padding: 2px 10px;
  background: #faf8f5;
  border: 1px dashed #d4c5a9;
  border-radius: 6px;
  font-size: 11px;
  color: #909399;
  text-align: center;
  max-width: 180px;
}
.spouse-text {
  font-weight: 500;
  color: #8b7355;
}
.spouse-detail {
  display: block;
  font-size: 10px;
  color: #c0b090;
  margin-top: 1px;
}

/* 循环引用警告 */
.cycle-warning {
  padding: 4px 12px;
  font-size: 11px;
  color: #e6a23c;
  background: #fdf6ec;
  border: 1px dashed #e6a23c;
  border-radius: 6px;
  white-space: nowrap;
  display: flex;
  align-items: center;
}
</style>
