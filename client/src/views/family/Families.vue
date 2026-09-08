<template>
  <div class="family-square">
    <!-- 横幅 -->
    <div class="square-banner">
      <div class="banner-bg"></div>
      <div class="banner-content">
        <h1>🏰 家族广场</h1>
        <p>探寻宗族渊源，传承家族文化</p>
        <div class="banner-btns">
          <el-button v-if="isLoggedIn" type="primary" size="large" round @click="router.push('/families/create')">
            🚩 创建家族
          </el-button>
          <el-button v-if="!isLoggedIn" size="large" round @click="router.push('/login')">
            🔑 登录加入
          </el-button>
        </div>
      </div>
    </div>

    <!-- 搜索 & 筛选 -->
    <div class="search-section">
      <div class="search-row">
        <el-input
          v-model="keyword"
          placeholder="搜索家族名称、姓氏、地区..."
          clearable
          prefix-icon="Search"
          size="large"
          class="search-input"
          @input="onSearch"
        />
        <el-select v-model="region" placeholder="全部地区" clearable size="large" style="width:160px" @change="onFilterChange">
          <el-option v-for="r in regionOptions" :key="r" :label="r" :value="r" />
        </el-select>
      </div>
      <!-- 热门姓氏快捷 -->
      <div class="surname-quick">
        <span class="sq-label">热门姓氏：</span>
        <el-button
          v-for="s in hotSurnames"
          :key="s"
          :type="surname === s ? 'primary' : 'default'"
          size="small"
          round
          @click="pickSurname(s)"
        >{{ s }}氏</el-button>
      </div>
    </div>

    <!-- 我的家族 -->
    <div v-if="myFamilyInfo" class="my-family-bar">
      <span>🏠 我所在的家族：<strong>{{ myFamilyInfo.family_name || myFamilyInfo.name }}</strong></span>
      <el-tag :type="myFamilyInfo.position === 'owner' ? 'danger' : 'warning'" size="small">
        {{ myFamilyInfo.position === 'owner' ? '👑 族长' : myFamilyInfo.position === 'elder' ? '🌟 长老' : '👤 成员' }}
      </el-tag>
      <el-button type="primary" size="small" @click="router.push(`/families/${myFamilyInfo.family_id}/overview`)">进入家族</el-button>
    </div>

    <!-- 卡片网格 -->
    <div v-loading="loading" class="card-section">
      <div v-if="families.length > 0" class="family-grid">
        <div v-for="f in families" :key="f.id" class="f-card" @click="router.push(`/families/${f.id}/overview`)">
          <div class="fc-badge" :class="{ 'badge-free': f.join_mode === 'free' }">
            {{ f.join_mode === 'free' ? '自由加入' : '审批加入' }}
          </div>
          <div class="fc-body">
            <div class="fc-hall" v-if="f.hall_name">{{ f.hall_name }}</div>
            <div class="fc-surname" v-if="f.surname">{{ f.surname }}氏</div>
            <h3 class="fc-name">{{ f.name }}</h3>
            <div class="fc-tags">
              <span v-if="f.branch_name" class="fc-branch">🏠 {{ f.branch_name }}</span>
              <span v-if="f.region" class="fc-region">
                <el-icon><LocationFilled /></el-icon> {{ f.region }}
              </span>
            </div>
            <p class="fc-desc">{{ f.description || '这个家族还没有简介...' }}</p>
          </div>
          <div class="fc-footer">
            <span class="fc-stat">
              <el-icon><UserFilled /></el-icon> {{ f.member_count || 0 }} 族人
            </span>
            <el-tag v-if="myFamilyInfo && myFamilyInfo.family_id === f.id" type="success" size="small">已加入</el-tag>
          </div>
        </div>
      </div>
      <el-empty v-else description="暂未找到匹配的家族，换个关键词试试？" :image-size="120" />
    </div>

    <!-- 分页 -->
    <div class="pagination" v-if="total > pageSize">
      <el-pagination
        v-model:current-page="page" v-model:page-size="pageSize"
        :total="total" layout="prev, pager, next" background
        @change="fetchList"
      />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { LocationFilled, UserFilled } from '@element-plus/icons-vue'
import { familyApi } from '../../api'
import { useUserStore } from '../../stores/user'

const router = useRouter()
const userStore = useUserStore()
const isLoggedIn = computed(() => userStore.isLoggedIn)

const loading = ref(false)
const keyword = ref('')
const surname = ref('')
const region = ref('')
const page = ref(1)
const pageSize = ref(12)
const total = ref(0)
const families = ref([])
const myFamilyInfo = ref(null)

// 热门姓氏（可后续从后端统计获取）
const hotSurnames = ['李', '王', '张', '刘', '陈', '杨', '赵', '黄', '周', '吴']

// 地区选项（可后续统计）
const regionOptions = [
  '山东', '河南', '河北', '山西', '陕西', '甘肃', '青海',
  '江苏', '浙江', '安徽', '福建', '江西', '广东', '广西',
  '湖南', '湖北', '四川', '贵州', '云南', '海南',
  '北京', '上海', '天津', '重庆',
  '东北地区', '海外'
]

let searchTimer = null
// 请求序号：用于竞态防护，搜索防抖/筛选/翻页并发时丢弃过期响应
let listSeq = 0

async function fetchList() {
  const seq = ++listSeq
  loading.value = true
  try {
    const res = await familyApi.getList({
      page: page.value,
      pageSize: pageSize.value,
      keyword: keyword.value,
      surname: surname.value,
      region: region.value
    })
    // 竞态防护：若期间又有新请求发出，说明本次响应已过期，直接丢弃
    if (seq !== listSeq) return
    families.value = res.data.list || []
    total.value = res.data.total || 0
  } catch {
    if (seq !== listSeq) return
  } finally {
    if (seq === listSeq) loading.value = false
  }
}

async function fetchMyFamily() {
  if (!isLoggedIn.value) { myFamilyInfo.value = null; return }
  try {
    const res = await familyApi.myFamily()
    if (res.code === 0 && res.data && res.data.family_id) {
      myFamilyInfo.value = res.data
    }
  } catch { myFamilyInfo.value = null }
}

function pickSurname(s) {
  if (surname.value === s) {
    surname.value = ''
  } else {
    surname.value = s
  }
  page.value = 1
  fetchList()
}

function onSearch() {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(() => {
    page.value = 1
    fetchList()
  }, 300)
}

function onFilterChange() {
  page.value = 1
  fetchList()
}

onMounted(() => {
  fetchList()
  fetchMyFamily()
})
</script>

<style scoped>
.family-square { display: flex; flex-direction: column; gap: 20px; }

/* 横幅 */
.square-banner {
  position: relative;
  border-radius: 16px;
  overflow: hidden;
  min-height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.banner-bg {
  position: absolute;
  inset: 0;
  background: linear-gradient(135deg, #434190 0%, #6b46c1 30%, #7c3aed 60%, #8b5cf6 100%);
  z-index: 0;
}
.banner-bg::after {
  content: '';
  position: absolute;
  inset: 0;
  background: url("data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.06'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E");
  opacity: 0.3;
}
.banner-content {
  position: relative;
  z-index: 1;
  text-align: center;
  color: #fff;
  padding: 40px 20px;
}
.banner-content h1 {
  margin: 0 0 8px;
  font-size: 32px;
  font-weight: 700;
  text-shadow: 0 2px 8px rgba(0,0,0,0.2);
}
.banner-content p {
  margin: 0 0 20px;
  font-size: 16px;
  opacity: 0.85;
}
.banner-btns { display: flex; gap: 12px; justify-content: center; }

/* 搜索区域 */
.search-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.search-row {
  display: flex;
  gap: 12px;
}
.search-input { flex: 1; }

.surname-quick {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.sq-label { color: #909399; font-size: 13px; white-space: nowrap; }

/* 我的家族条 */
.my-family-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  background: #f0f9eb;
  border: 1px solid #c2e7b0;
  border-radius: 8px;
  padding: 12px 16px;
  font-size: 14px;
}

/* 卡片网格 */
.family-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(270px, 1fr));
  gap: 16px;
}
.f-card {
  position: relative;
  background: #fff;
  border-radius: 12px;
  border: 1px solid #ebeef5;
  padding: 20px;
  cursor: pointer;
  transition: all 0.25s;
  display: flex;
  flex-direction: column;
}
.f-card:hover {
  box-shadow: 0 8px 24px rgba(102, 126, 234, 0.12);
  transform: translateY(-3px);
  border-color: #c4d0ff;
}

.fc-badge {
  position: absolute;
  top: 12px;
  right: 12px;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 10px;
  background: #f5f7fa;
  color: #909399;
}
.fc-badge.badge-free { background: #f0f9eb; color: #67c23a; }

.fc-body { flex: 1; text-align: center; padding-top: 4px; }
.fc-hall {
  font-size: 12px;
  color: #b8945c;
  font-family: 'STKaiti', 'KaiTi', '楷体', serif;
  letter-spacing: 2px;
  margin-bottom: 6px;
}
.fc-surname {
  font-size: 13px;
  color: #667eea;
  font-weight: 600;
  margin-bottom: 4px;
}
.fc-name {
  margin: 0 0 6px;
  font-size: 18px;
  color: #303133;
}
.fc-tags {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 6px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.fc-branch {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  color: #8b7355;
  font-size: 11px;
  background: #fdf6ec;
  border: 1px solid #e8d5b0;
  padding: 1px 8px;
  border-radius: 10px;
}
.fc-region {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #909399;
  font-size: 12px;
  background: #f5f7fa;
  padding: 2px 10px;
  border-radius: 10px;
}
.fc-desc {
  color: #909399;
  font-size: 13px;
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 39px;
  margin: 0;
}

.fc-footer {
  display: flex;
  justify-content: center;
  align-items: center;
  padding-top: 12px;
  border-top: 1px solid #f5f7fa;
  margin-top: 8px;
}
.fc-stat {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: #606266;
}

.pagination { display: flex; justify-content: center; padding-top: 8px; }

@media (max-width: 768px) {
  .family-square { gap: 12px; }
  .square-banner { min-height: 140px; border-radius: 10px; }
  .banner-content { padding: 24px 12px; }
  .banner-content h1 { font-size: 22px; }
  .banner-content p { font-size: 13px; margin-bottom: 12px; }
  .banner-btns { flex-direction: column; align-items: center; gap: 8px; }
  .search-row {
    flex-direction: column;
    gap: 8px;
  }
  .search-input { width: 100% !important; }
  .my-family-bar {
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    font-size: 12px;
    padding: 10px 12px;
  }
  .family-grid {
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
    gap: 10px;
  }
  .f-card { padding: 14px; border-radius: 10px; }
  .fc-name { font-size: 15px; }
  .fc-desc { font-size: 12px; -webkit-line-clamp: 2; }
}
</style>
