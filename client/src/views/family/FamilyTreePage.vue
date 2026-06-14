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

// 优先用 publicDetail 已返回的成员数据（游客路径），否则调 getMembers API
const initMembers = () => {
  return props.family?.members?.length ? [...props.family.members] : []
}

async function loadMembers() {
  loading.value = true
  // 游客走 publicDetail → family.members 已有数据
  const cached = initMembers()
  if (cached.length > 0) {
    members.value = cached
    loading.value = false
    return
  }
  // 登录用户走 getMembers API
  if (!userStore.isLoggedIn) {
    loading.value = false
    return
  }
  try {
    const res = await familyApi.getMembers(familyId.value)
    members.value = res.data || []
  } catch {
    members.value = []
  } finally {
    loading.value = false
  }
}

// 监听 member_count 变化自动刷新（添丁/踢人后触发）
watch(() => props.family?.member_count, (n, o) => {
  if (n !== o && n !== undefined) {
    loadMembers()
  }
})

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
