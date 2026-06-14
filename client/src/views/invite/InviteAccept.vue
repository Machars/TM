<template>
  <div class="invite-page">
    <div class="invite-card" v-loading="loading">
      <template v-if="error">
        <el-result icon="error" :title="error" sub-title="邀请链接无效或已失效">
          <template #extra>
            <el-button type="primary" @click="$router.push('/families')">返回家族广场</el-button>
          </template>
        </el-result>
      </template>

      <template v-else-if="invite">
        <div class="invite-header">
          <el-avatar :size="72" :src="invite.family_avatar" class="family-avatar">
            {{ (invite.family_name || '?')[0] }}
          </el-avatar>
          <h2 class="family-name">{{ invite.family_name }}</h2>
          <p class="family-surname" v-if="invite.family_surname">{{ invite.family_surname }}氏家族</p>
        </div>

        <div class="invite-body">
          <div class="invite-row">
            <span class="label">邀请人</span>
            <span class="value">{{ invite.inviter_nickname || '族长/长老' }}</span>
          </div>
          <div class="invite-row" v-if="invite.max_uses > 0">
            <span class="label">剩余次数</span>
            <span class="value">{{ invite.remaining }} / {{ invite.max_uses }}</span>
          </div>
          <div class="invite-row" v-if="invite.expires_at">
            <span class="label">有效期至</span>
            <span class="value">{{ invite.expires_at }}</span>
          </div>
        </div>

        <div class="invite-footer">
          <el-button type="primary" size="large" :loading="joining" @click="handleJoin" :disabled="joined">
            {{ joined ? '✅ 已加入' : '🎉 加入家族' }}
          </el-button>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { familyApi } from '../../api'
import { useUserStore } from '../../stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const code = route.params.code
const loading = ref(true)
const joining = ref(false)
const joined = ref(false)
const invite = ref(null)
const error = ref('')

onMounted(async () => {
  // 需登录
  if (!userStore.isLoggedIn) {
    router.push(`/login?redirect=/invite/${code}`)
    return
  }

  try {
    const res = await familyApi.getInvite(code)
    invite.value = res.data
  } catch (err) {
    error.value = err.response?.data?.message || '邀请链接无效'
  } finally {
    loading.value = false
  }
})

async function handleJoin() {
  joining.value = true
  try {
    const res = await familyApi.acceptInvite(code)
    ElMessage.success(res.data?.message || '加入成功！')
    joined.value = true
    setTimeout(() => {
      router.push(`/families/${res.data?.family_id || ''}`)
    }, 800)
  } catch (err) {
    error.value = err.response?.data?.message || '加入失败'
  } finally {
    joining.value = false
  }
}
</script>

<style scoped>
.invite-page {
  min-height: 60vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
}
.invite-card {
  background: #fff;
  border-radius: 12px;
  padding: 40px;
  box-shadow: 0 4px 24px rgba(0,0,0,0.08);
  max-width: 440px;
  width: 100%;
}
.invite-header {
  text-align: center;
  margin-bottom: 32px;
}
.family-avatar {
  margin-bottom: 12px;
}
.family-name {
  font-size: 22px;
  font-weight: 700;
  margin: 0 0 4px;
}
.family-surname {
  color: #8b5e3c;
  font-family: 'STKaiti','KaiTi','楷体',serif;
  margin: 0;
}
.invite-body {
  background: #fafafa;
  border-radius: 8px;
  padding: 20px;
  margin-bottom: 24px;
}
.invite-row {
  display: flex;
  justify-content: space-between;
  padding: 8px 0;
  border-bottom: 1px solid #ebeef5;
}
.invite-row:last-child { border-bottom: none; }
.label { color: #909399; font-size: 14px; }
.value { color: #303133; font-weight: 500; }
.invite-footer { text-align: center; }
</style>
