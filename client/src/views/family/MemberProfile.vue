<template>
  <el-dialog
    v-model="visible"
    title="族谱档案"
    width="600px"
    :close-on-click-modal="false"
    class="profile-dialog"
  >
    <template #header>
      <div class="profile-dialog-header">
        <span class="profile-title">📜 族谱档案</span>
        <span class="profile-subtitle" v-if="member.real_name">{{ member.real_name }}</span>
      </div>
    </template>

    <div class="profile-scroll" v-if="member">
      <!-- 姓名横幅 -->
      <div class="profile-banner">
        <div class="profile-hero-name">
          <span class="hero-real" v-if="member.real_name">{{ member.real_name }}</span>
          <span class="hero-nick">{{ member.nickname || member.username }}</span>
          <el-tag :type="positionType(member.position)" size="small" class="hero-tag">
            {{ positionLabel(member.position) }}
          </el-tag>
        </div>
        <div class="hero-sub" v-if="member.style_name || member.alias">
          <span v-if="member.style_name" class="hero-style">字 {{ member.style_name }}</span>
          <span v-if="member.alias" class="hero-alias">号 {{ member.alias }}</span>
        </div>
        <div class="hero-gen" v-if="member.generation_char || member.generation || member.sibling_rank">
          <span v-if="member.generation_char" class="gen-char-item">{{ member.generation_char }}</span>
          <span v-if="member.generation" class="gen-item">📜 {{ member.generation }}</span>
          <span v-if="member.sibling_rank" class="gen-item">行{{ toChineseRank(member.sibling_rank) }}</span>
        </div>
      </div>

      <!-- 基本信息 -->
      <div class="profile-section">
        <div class="section-title">📋 基本信息</div>
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="姓氏">{{ family?.surname || '-' }}氏</el-descriptions-item>
          <el-descriptions-item label="性别">
            <span :style="{ color: member.gender === 'male' ? '#409eff' : member.gender === 'female' ? '#f56c6c' : '' }">
              {{ member.gender === 'male' ? '♂ 男' : member.gender === 'female' ? '♀ 女' : '-' }}
            </span>
          </el-descriptions-item>
          <el-descriptions-item label="生辰" v-if="member.birth_date">{{ member.birth_date }}</el-descriptions-item>
          <el-descriptions-item label="忌日" v-if="member.death_date">{{ member.death_date }}</el-descriptions-item>
          <el-descriptions-item label="墓地" v-if="member.burial_location">
            {{ member.burial_location }}
            <a v-if="member.burial_lat && member.burial_lng"
              :href="`https://uri.amap.com/marker?position=${member.burial_lng},${member.burial_lat}&name=${encodeURIComponent(member.burial_location)}`"
              target="_blank" class="map-link" title="在地图中查看">📍</a>
          </el-descriptions-item>
          <el-descriptions-item label="学历" v-if="member.education">{{ member.education }}</el-descriptions-item>
          <el-descriptions-item label="职业" v-if="member.occupation">{{ member.occupation }}</el-descriptions-item>
          <el-descriptions-item label="辈分" v-if="member.generation">{{ member.generation }}</el-descriptions-item>
          <el-descriptions-item label="排行" v-if="member.sibling_rank">行{{ toChineseRank(member.sibling_rank) }}</el-descriptions-item>
          <el-descriptions-item label="世系状态" v-if="member.lineage_status && member.lineage_status !== 'main'">
            <el-tag :type="lineageStatusType(member.lineage_status)" size="small">
              {{ lineageStatusLabel(member.lineage_status) }}
            </el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="加入家族">{{ member.joined_at }}</el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 联系方式 -->
      <div class="profile-section" v-if="member.phone || member.wechat || member.qq || member.address">
        <div class="section-title">📞 联系方式</div>
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="电话" v-if="member.phone">{{ member.phone }}</el-descriptions-item>
          <el-descriptions-item label="微信" v-if="member.wechat">{{ member.wechat }}</el-descriptions-item>
          <el-descriptions-item label="QQ" v-if="member.qq">{{ member.qq }}</el-descriptions-item>
          <el-descriptions-item label="住址" v-if="member.address">{{ member.address }}</el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 婚姻信息 -->
      <div class="profile-section" v-if="member.spouse_name || spouseInfo || marriageInfoDetail">
        <div class="section-title">💑 婚姻信息</div>
        <el-descriptions :column="1" border size="small">
          <el-descriptions-item label="配偶" v-if="member.spouse_name">{{ member.spouse_name }}</el-descriptions-item>
          <el-descriptions-item label="详情" v-if="spouseInfo">
            <template v-for="(val, key) in spouseInfo" :key="key">
              <span class="spouse-kv">{{ key }}: {{ val }}</span>
            </template>
          </el-descriptions-item>
          <el-descriptions-item label="婚姻记录" v-if="marriageInfoDetail">
            <template v-for="(val, key) in marriageInfoDetail" :key="key">
              <span class="spouse-kv">{{ key }}: {{ val }}</span>
            </template>
          </el-descriptions-item>
        </el-descriptions>
      </div>

      <!-- 个人传记 -->
      <div class="profile-section" v-if="member.biography">
        <div class="section-title">📖 个人传记</div>
        <div class="biography-text">{{ member.biography }}</div>
      </div>

      <!-- 宗族印记 -->
      <div class="profile-section clan-mark">
        <div class="clan-stamp">
          <div class="stamp-surname" v-if="family?.surname">{{ family.surname }}氏</div>
          <div class="stamp-hall" v-if="family?.hall_name">{{ family.hall_name }}</div>
          <div class="stamp-seal">📜</div>
        </div>
      </div>
    </div>

    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button v-if="canEditProfile" type="primary" @click="openEditDialog">✏️ 编辑档案</el-button>
    </template>
  </el-dialog>

  <!-- 编辑档案弹窗 -->
  <el-dialog v-model="editVisible" title="编辑档案" width="560px" :close-on-click-modal="false" append-to-body>
    <el-form :model="editForm" label-width="80px">
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="族名">
            <el-input v-model="editForm.real_name" placeholder="真实姓名" maxlength="20" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="字">
            <el-input v-model="editForm.style_name" placeholder="字" maxlength="10" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="号">
            <el-input v-model="editForm.alias" placeholder="号" maxlength="10" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="性别">
            <el-select v-model="editForm.gender" placeholder="请选择">
              <el-option label="男" value="male" />
              <el-option label="女" value="female" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="8">
          <el-form-item label="辈分">
            <el-input v-model="editForm.generation" placeholder="如：三世" maxlength="20" />
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="字辈">
            <el-input v-model="editForm.generation_char" placeholder="如：永" maxlength="6" />
            <div class="form-tip">字辈谱对应字符</div>
          </el-form-item>
        </el-col>
        <el-col :span="8">
          <el-form-item label="世代序号">
            <el-input-number v-model="editForm.generation_order" :min="0" :max="999" controls-position="right" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="排行">
            <el-input-number v-model="editForm.sibling_rank" :min="0" :max="20" controls-position="right" style="width:100%" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="生辰">
            <el-input v-model="editForm.birth_date" placeholder="如：庚子年五月" maxlength="30" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="忌日">
            <el-input v-model="editForm.death_date" placeholder="忌日" maxlength="30" />
          </el-form-item>
        </el-col>
      </el-row>

      <!-- 墓地 + 定位 -->
      <el-form-item label="墓地">
        <div style="display:flex;gap:8px;width:100%">
          <el-input v-model="editForm.burial_location" placeholder="安葬地点" maxlength="50" style="flex:1" />
          <el-button size="small" :loading="locating" @click="locateBurial">📍 定位</el-button>
        </div>
        <div class="form-tip" v-if="editForm.burial_lat && editForm.burial_lng">
          已记录坐标：{{ editForm.burial_lat.toFixed(5) }}, {{ editForm.burial_lng.toFixed(5) }}
          <a :href="`https://uri.amap.com/marker?position=${editForm.burial_lng},${editForm.burial_lat}&name=${encodeURIComponent(editForm.burial_location || '墓地')}`" target="_blank" class="map-link-inline">🗺️ 地图查看</a>
        </div>
      </el-form-item>

      <!-- 父节点 -->
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="父节点">
            <el-select v-model="editForm.parent_id" filterable clearable placeholder="选择父节点（留空为始祖）" style="width:100%">
              <el-option
                v-for="m in memberOptions"
                :key="m.id"
                :label="`${m.real_name || m.nickname || m.username || '未名'} (${m.generation || '-'})`"
                :value="m.id"
              />
            </el-select>
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="学历">
            <el-input v-model="editForm.education" placeholder="学历/功名" maxlength="20" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="职业">
            <el-input v-model="editForm.occupation" placeholder="职业" maxlength="30" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="配偶姓名">
            <el-input v-model="editForm.spouse_name" placeholder="配偶姓名" maxlength="20" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="配偶详情">
        <el-input v-model="editForm.spouse_info" type="textarea" :rows="2" placeholder='JSON格式，如：{"籍贯":"同邑","父亲":"张公"}' maxlength="500" />
        <div class="form-tip">配偶详细信息（JSON格式，可选）</div>
      </el-form-item>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="世系状态">
            <el-select v-model="editForm.lineage_status" placeholder="世系状态">
              <el-option label="本支" value="main" />
              <el-option label="外嫁" value="married_out" />
              <el-option label="招赘" value="uxorilocal" />
              <el-option label="过继" value="adopted" />
            </el-select>
          </el-form-item>
        </el-col>
      </el-row>
      <el-form-item label="婚姻记录">
        <el-input v-model="editForm.marriage_info" type="textarea" :rows="2" placeholder='JSON格式，如：{"结婚年份":"庚子年","结婚地点":"本邑"}' maxlength="500" />
        <div class="form-tip">婚姻记录信息（JSON格式，可选）</div>
      </el-form-item>
      <el-form-item label="传记">
        <el-input v-model="editForm.biography" type="textarea" :rows="4" placeholder="个人生平、事迹..." maxlength="1000" show-word-limit />
      </el-form-item>

      <!-- 联系方式 -->
      <el-divider content-position="left">
        <span style="font-size:12px;color:#909399">📞 联系方式</span>
      </el-divider>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="电话">
            <el-input v-model="editForm.phone" placeholder="电话号码" maxlength="20" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="微信">
            <el-input v-model="editForm.wechat" placeholder="微信号" maxlength="30" />
          </el-form-item>
        </el-col>
      </el-row>
      <el-row :gutter="16">
        <el-col :span="12">
          <el-form-item label="QQ">
            <el-input v-model="editForm.qq" placeholder="QQ号" maxlength="20" />
          </el-form-item>
        </el-col>
        <el-col :span="12">
          <el-form-item label="住址">
            <el-input v-model="editForm.address" placeholder="现住地址" maxlength="100" />
          </el-form-item>
        </el-col>
      </el-row>
    </el-form>
    <template #footer>
      <el-button @click="editVisible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="saveProfile">保存</el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, computed, watch, inject } from 'vue'
import { ElMessage } from 'element-plus'
import { familyApi } from '../../api'

const props = defineProps({
  modelValue: Boolean,
  member: Object,
  family: Object,
  myMember: Object,
  refreshMembers: Function
})

const emit = defineEmits(['update:modelValue'])

const visible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const positionLabelMap = { owner: '族长', elder: '长老', member: '成员' }
function positionLabel(pos) { return positionLabelMap[pos] || '成员' }
function positionType(pos) { return pos === 'owner' ? 'danger' : pos === 'elder' ? 'warning' : 'info' }

// 数字转中文排行
// 世系状态标签/类型
function lineageStatusLabel(status) {
  const map = { main: '本支', married_out: '外嫁', uxorilocal: '招赘', adopted: '过继' }
  return map[status] || status
}
function lineageStatusType(status) {
  const map = { main: 'success', married_out: 'danger', uxorilocal: 'warning', adopted: 'info' }
  return map[status] || 'info'
}

function toChineseRank(n) {
  const map = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十']
  if (n <= 10) return map[n]
  return String(n)
}

// 婚姻详情 JSON 解析
const marriageInfoDetail = computed(() => {
  if (!props.member?.marriage_info) return null
  try { return JSON.parse(props.member.marriage_info) } catch { return null }
})

// 配偶详情 JSON 解析
const spouseInfo = computed(() => {
  if (!props.member?.spouse_info) return null
  try { return JSON.parse(props.member.spouse_info) } catch { return null }
})

// 是否可编辑：族长/管理员 或 本人
const canEditProfile = computed(() => {
  if (!props.myMember || !props.member) return false
  // 本人
  if (Number(props.myMember.user_id) === Number(props.member.user_id)) return true
  // 族长或管理员
  return props.myMember.position === 'owner'
})

// 编辑表单
const editVisible = ref(false)
const saving = ref(false)
const locating = ref(false)
const editForm = reactive({
  real_name: '', style_name: '', alias: '',
  generation: '', generation_char: '', generation_order: null, // 世代序号默认空（未排世）
  sibling_rank: 0, gender: '',
  lineage_status: 'main',
  parent_id: null,
  birth_date: '', death_date: '', burial_location: '',
  burial_lat: null, burial_lng: null,
  education: '', occupation: '', biography: '',
  spouse_name: '', spouse_info: '', marriage_info: '',
  phone: '', wechat: '', qq: '', address: ''
})

const familyId = inject('familyId', null)

// 父节点候选列表
const memberOptions = ref([])

async function fetchMemberOptions() {
  if (!familyId.value) return
  try {
    const res = await familyApi.getMembers(familyId.value)
    const list = res.data || []
    // 排除自己，避免自引用
    memberOptions.value = list.filter(m => m.id !== props.member?.id)
  } catch { memberOptions.value = [] }
}

function openEditDialog() {
  const m = props.member
  if (!m) return
  fetchMemberOptions()
  editForm.real_name = m.real_name || ''
  editForm.style_name = m.style_name || ''
  editForm.alias = m.alias || ''
  editForm.generation = m.generation || ''
  editForm.generation_char = m.generation_char || ''
  // 世代序号：未排世（null/空）保持空值，避免被覆盖成 0 而在保存时静默写成“0 世”
  editForm.generation_order = m.generation_order || null
  editForm.sibling_rank = m.sibling_rank || 0
  editForm.gender = m.gender || ''
  editForm.lineage_status = m.lineage_status || 'main'
  editForm.parent_id = m.parent_id || null
  editForm.birth_date = m.birth_date || ''
  editForm.death_date = m.death_date || ''
  editForm.burial_location = m.burial_location || ''
  editForm.burial_lat = m.burial_lat || null
  editForm.burial_lng = m.burial_lng || null
  editForm.education = m.education || ''
  editForm.occupation = m.occupation || ''
  editForm.biography = m.biography || ''
  editForm.spouse_name = m.spouse_name || ''
  editForm.spouse_info = m.spouse_info || ''
  editForm.marriage_info = m.marriage_info || ''
  editForm.phone = m.phone || ''
  editForm.wechat = m.wechat || ''
  editForm.qq = m.qq || ''
  editForm.address = m.address || ''
  editVisible.value = true
}

// 浏览器定位墓地
function locateBurial() {
  if (!navigator.geolocation) {
    ElMessage.warning('当前浏览器不支持定位')
    return
  }
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      editForm.burial_lat = pos.coords.latitude
      editForm.burial_lng = pos.coords.longitude
      ElMessage.success('已获取位置坐标')
      locating.value = false
    },
    () => {
      ElMessage.warning('定位失败，请检查浏览器定位权限')
      locating.value = false
    },
    { enableHighAccuracy: true, timeout: 10000 }
  )
}

// 档案保存成功后通知成员列表页面刷新（FamilyMembers 监听 window 事件后重新拉取，实现列表/卡片即时更新）
function notifyMembersChanged() {
  const fid = props.family?.id ?? familyId.value
  if (fid == null) return
  window.dispatchEvent(new CustomEvent('family:members-updated', { detail: fid }))
}

async function saveProfile() {
  saving.value = true
  try {
    const data = { ...editForm }
    // 对于无账号成员用 memberId，有账号成员用 userId
    if (props.member.user_id) {
      await familyApi.updateMemberProfile(props.family.id, props.member.user_id, data)
    } else {
      await familyApi.updateMemberById(props.member.id, data)
    }
    ElMessage.success('档案更新成功')
    editVisible.value = false
    visible.value = false
    // refreshMembers 可能为空实现，这里额外主动广播刷新信号，保证列表/卡片即时更新
    notifyMembersChanged()
    if (props.refreshMembers) props.refreshMembers()
  } catch { /* handled */ }
  finally { saving.value = false }
}
</script>

<style scoped>
.profile-dialog-header {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.profile-title { font-weight: 600; font-size: 16px; }
.profile-subtitle {
  font-size: 13px;
  color: #8b5e3c;
  font-family: 'STKaiti','KaiTi','楷体',serif;
}

/* 姓名横幅 */
.profile-banner {
  background: linear-gradient(135deg, #fef9f0 0%, #fdf3e0 100%);
  border: 1px solid #e8d5b0;
  border-radius: 8px;
  padding: 20px;
  text-align: center;
  margin-bottom: 16px;
}
.profile-hero-name {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}
.hero-real {
  font-size: 24px;
  font-weight: 700;
  color: #5c4033;
  font-family: 'STKaiti','KaiTi','楷体',serif;
}
.hero-nick {
  font-size: 16px;
  color: #909399;
}
.hero-tag { vertical-align: middle; }
.hero-sub {
  margin-top: 6px;
  display: flex;
  justify-content: center;
  gap: 16px;
  font-size: 14px;
  color: #8b7355;
  font-family: 'STKaiti','KaiTi','楷体',serif;
}
.hero-gen {
  margin-top: 8px;
  display: flex;
  justify-content: center;
  gap: 12px;
}
.gen-item {
  font-size: 12px;
  color: #b8945c;
  background: rgba(255,255,255,0.6);
  padding: 2px 10px;
  border-radius: 10px;
}
.gen-char-item {
  font-size: 28px;
  font-weight: 700;
  color: #fff;
  background: #8b5e3c;
  width: 44px;
  height: 44px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: 'STKaiti','KaiTi','楷体',serif;
  box-shadow: 0 2px 6px rgba(139,94,60,0.3);
}

/* 分段 */
.profile-section {
  margin-bottom: 16px;
}
.section-title {
  font-weight: 600;
  font-size: 14px;
  color: #303133;
  margin-bottom: 8px;
  padding-left: 8px;
  border-left: 3px solid #b8945c;
}

/* 传记 */
.biography-text {
  background: #fdfcf8;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  padding: 16px;
  font-size: 14px;
  line-height: 2;
  color: #303133;
  white-space: pre-wrap;
  font-family: 'STKaiti','KaiTi','楷体',serif;
}

/* 配偶 */
.spouse-kv {
  display: inline-block;
  margin-right: 12px;
  font-size: 13px;
  color: #606266;
}

/* 宗族印记 */
.clan-mark {
  display: flex;
  justify-content: center;
}
.clan-stamp {
  text-align: center;
  border: 3px double #d4c5a9;
  border-radius: 8px;
  padding: 16px 32px;
  background: #fdfcf8;
}
.stamp-surname {
  font-size: 20px;
  font-weight: 700;
  color: #8b5e3c;
  font-family: 'STKaiti','KaiTi','楷体',serif;
}
.stamp-hall {
  font-size: 13px;
  color: #b8945c;
  margin-top: 4px;
}
.stamp-seal { font-size: 24px; margin-top: 4px; }

.map-link { text-decoration: none; font-size: 16px; margin-left: 4px; }
.map-link-inline { font-size: 12px; color: #409eff; text-decoration: none; margin-left: 8px; }

.form-tip { color: #909399; font-size: 12px; margin-top: 4px; }
</style>
