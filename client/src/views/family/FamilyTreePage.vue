<template>
  <div class="tree-page" v-loading="loading">
    <FamilyTree v-if="members.length > 0" :members="members" :family="family" />
    <el-empty v-else-if="!loading" description="暂无家族成员，无法生成族谱树" :image-size="120" />
  </div>
</template>

<script setup>
import { ref, inject, computed, watch, onMounted } from 'vue'
import { familyApi } from '../../api'
import { useUserStore } from '../../stores/user'
import FamilyTree from './FamilyTree.vue'

const props = defineProps({
  family: { type: Object, default: () => ({}) },
  myMember: Object,
  refreshFamily: Function,
  refreshMyMember: Function
})

const userStore = useUserStore()
const familyId = inject('familyId')
const members = ref([])
const loading = ref(true)

// 请求序号：防止快速切换家族/刷新时旧响应覆盖新响应
let loadSeq = 0

async function loadMembers() {
  const seq = ++loadSeq
  loading.value = true
  // 仅当 family 对象属于当前路由家族时，才可信其 members 缓存（游客走 publicDetail 的公开路径）
  const isCurrentFamily = props.family && Number(props.family.id) === Number(familyId.value)
  const cached = isCurrentFamily && props.family?.members?.length ? [...props.family.members] : []
  if (cached.length > 0) {
    members.value = cached
    loading.value = false
    return
  }
  // 游客：公开详情（含 members）尚未就绪时保持加载态，等 FamilyHome 刷新 family 后由 watch 再次触发
  if (!userStore.isLoggedIn) {
    return
  }
  // 登录用户（成员）走 getMembers API
  try {
    const res = await familyApi.getMembers(familyId.value)
    if (seq !== loadSeq) return // 过期响应丢弃
    members.value = res.data || []
  } catch {
    if (seq !== loadSeq) return
    members.value = []
  } finally {
    if (seq === loadSeq) loading.value = false
  }
}

// 监听：家族 id 切换、成员数变化或整份 family 对象更新时重新加载成员
// （family.id 变化 = FamilyHome 已拉到新家族的详情，需重算 members 缓存归属）
watch(
  [familyId, () => props.family?.member_count, () => props.family?.id],
  () => { loadMembers() }
)

onMounted(() => {
  loadMembers()
})

defineExpose({ loadMembers })
</script>

<style scoped>
.tree-page {
  width: 100%;
}
</style>
