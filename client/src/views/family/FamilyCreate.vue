<template>
  <div class="page">
    <el-card class="create-card">
      <div class="create-header">
        <h2>🏰 创建家族</h2>
        <p class="subtitle">填写基本信息，即刻创建属于你的家族</p>
      </div>

      <el-form ref="formRef" :model="form" :rules="rules" label-width="100px" style="max-width: 560px; margin: 30px auto 0;">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="家族姓氏" prop="surname">
              <el-input v-model="form.surname" placeholder="如：李" maxlength="10" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="所在地区" prop="region">
              <el-input v-model="form.region" placeholder="如：广东梅州" maxlength="30" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="家族名称" prop="name">
          <el-input v-model="form.name" placeholder="请输入家族名称，如：李氏·陇西堂" maxlength="30" show-word-limit />
        </el-form-item>
        <el-form-item label="唯一标识" prop="code">
          <el-input v-model="form.code" placeholder="以字母开头的字母/数字/下划线，如：lee_longxi" maxlength="30" show-word-limit>
            <template #prepend>@</template>
          </el-input>
          <div class="form-tip">标识将作为家族的唯一识别码，创建后不可修改</div>
        </el-form-item>

        <!-- 广东宗族文化字段 -->
        <el-divider content-position="left">
          <span style="font-size:13px;color:#909399">🏛️ 宗族渊源（选填，可在家族设置中补充）</span>
        </el-divider>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="堂号">
              <el-input v-model="form.hall_name" placeholder="如：陇西堂、颍川堂" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="郡望">
              <el-input v-model="form.ancestral_home" placeholder="如：陇西郡、颍川郡" maxlength="20" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="房系分支">
              <el-input v-model="form.branch_name" placeholder="如：长房、二房" maxlength="20" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="始迁祖">
              <el-input v-model="form.founding_ancestor" placeholder="始迁祖姓名" maxlength="30" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="迁出地">
              <el-input v-model="form.migrated_from" placeholder="如：福建莆田" maxlength="30" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="迁入时间">
              <el-input v-model="form.migration_time" placeholder="如：南宋绍兴年间" maxlength="30" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="字辈谱">
          <el-input v-model="form.generation_poem" type="textarea" :rows="3" placeholder="如：德永昌盛 仁义礼智 信守家邦..." maxlength="500" show-word-limit />
          <div class="form-tip">家族辈分排行诗，每代取一字为名</div>
        </el-form-item>

        <el-divider />
        <el-form-item label="简介" prop="description">
          <el-input v-model="form.description" type="textarea" :rows="3" placeholder="简要介绍你的家族..." maxlength="200" show-word-limit />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" size="large" :loading="submitting" @click="handleCreate" style="width: 100%">
            🎉 立即创建
          </el-button>
        </el-form-item>
      </el-form>

      <div class="create-tips">
        <el-alert type="info" :closable="false" show-icon>
          <template #title>
            <span>创建后你将自动成为<strong>族长</strong>，创建后可在家族设置中完善族谱信息</span>
          </template>
        </el-alert>
      </div>
    </el-card>
  </div>
</template>

<script setup>
import { ref, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { familyApi } from '../../api'

const router = useRouter()
const formRef = ref(null)
const submitting = ref(false)

const form = reactive({
  name: '',
  code: '',
  surname: '',
  region: '',
  hall_name: '',
  ancestral_home: '',
  generation_poem: '',
  founding_ancestor: '',
  migrated_from: '',
  migration_time: '',
  branch_name: '',
  description: ''
})

const rules = {
  name: [
    { required: true, message: '请输入家族名称', trigger: 'blur' },
    { min: 2, max: 30, message: '名称长度为2-30个字符', trigger: 'blur' }
  ],
  code: [
    { required: true, message: '请输入唯一标识', trigger: 'blur' },
    { pattern: /^[a-zA-Z][a-zA-Z0-9_]{2,29}$/, message: '以字母开头，仅含字母/数字/下划线，共3-30位（不含连字符）', trigger: 'blur' }
  ]
}

async function handleCreate() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return

  submitting.value = true
  try {
    await familyApi.create(form)
    // 创建成功后查询新家族 id 并跳转其概览页，便于族长立即完善信息
    let familyId = null
    try {
      const my = await familyApi.myFamily()
      if (my.code === 0 && my.data && my.data.family_id) {
        familyId = my.data.family_id
      }
    } catch { /* myFamily 查询失败则退回广场 */ }
    ElMessage.success('家族创建成功，您已成为族长')
    if (familyId) {
      router.push(`/families/${familyId}/overview`)
    } else {
      router.push('/families')
    }
  } catch { /* handled by interceptor */ }
  finally { submitting.value = false }
}
</script>

<style scoped>
.page { padding: 0; }
.create-card { max-width: 800px; margin: 0 auto; }
.create-header { text-align: center; margin-bottom: 8px; }
.create-header h2 { margin: 0 0 6px; font-size: 22px; }
.create-header .subtitle { color: #909399; margin: 0; font-size: 13px; }
.form-tip { color: #c0c4cc; font-size: 12px; margin-top: 4px; }
.create-tips { margin-top: 24px; }
</style>
