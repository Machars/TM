<template>
  <div class="admin-index" v-loading="redirecting">
    <el-empty v-if="!redirecting && !hasAny" description="暂无管理后台权限，请联系管理员" />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useUserStore } from '../../stores/user'

const router = useRouter()
const userStore = useUserStore()

const redirecting = ref(true)
const hasAny = ref(false)

const permRoutes = [
  { perm: 'user:read', path: '/admin/users' },
  { perm: 'role:read', path: '/admin/roles' },
  { perm: 'permission:read', path: '/admin/permissions' },
  { perm: 'warehouse:read', path: '/admin/warehouse/list' }
]

onMounted(() => {
  for (const { perm, path } of permRoutes) {
    if (userStore.hasPermission(perm)) {
      hasAny.value = true
      router.replace(path)
      return
    }
  }
  redirecting.value = false
})
</script>

<style scoped>
.admin-index { padding: 40px; text-align: center; }
</style>
