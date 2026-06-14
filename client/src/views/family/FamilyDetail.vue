<template>
  <div class="page" v-loading="loading">
    <!-- 家族头部 -->
    <el-card v-if="family" class="header-card">
      <div class="family-header">
        <div class="family-info">
          <h2>{{ family.name }}</h2>
          <p class="family-code">标识: {{ family.code }}</p>
          <p>
            <el-tag :type="family.status === 1 ? 'success' : 'danger'" size="small">{{ family.status === 1 ? '正常' : '已解散' }}</el-tag>
            <span style="margin-left: 12px">族长: {{ family.owner_nickname }}</span>
            <span style="margin-left: 12px">成员: {{ family.member_count }} / {{ family.max_members }}</span>
            <span style="margin-left: 12px">余额: {{ family.balance.toFixed(2) }}</span>
          </p>
        </div>
        <div class="family-actions">
          <template v-if="!myMember">
            <el-button v-if="family.status === 1" type="success" @click="handleApplyJoin">申请加入</el-button>
          </template>
          <template v-else>
            <el-tag type="warning" style="margin-right:8px">{{ positionLabel }}</el-tag>
            <el-button v-if="myMember.position !== 'owner'" type="danger" plain size="small" @click="handleLeave">退出家族</el-button>
          </template>
          <el-button @click="router.back()">返回</el-button>
        </div>
      </div>
    </el-card>

    <!-- Tab 内容 -->
    <el-card v-if="family" class="tab-card">
      <el-tabs v-model="activeTab" type="border-card">
        <!-- 家族介绍 -->
        <el-tab-pane label="家族介绍" name="intro">
          <div class="tab-content">
            <div class="intro-section">
              <el-descriptions :column="2" border>
                <el-descriptions-item label="家族名称">{{ family.name }}</el-descriptions-item>
                <el-descriptions-item label="唯一标识">{{ family.code }}</el-descriptions-item>
                <el-descriptions-item label="族长">{{ family.owner_nickname }}</el-descriptions-item>
                <el-descriptions-item label="加入方式">{{ family.join_mode === 'approval' ? '审批加入' : '自由加入' }}</el-descriptions-item>
                <el-descriptions-item label="成员上限">{{ family.max_members }}</el-descriptions-item>
                <el-descriptions-item label="当前余额">{{ family.balance.toFixed(2) }}</el-descriptions-item>
                <el-descriptions-item label="简介" :span="2">{{ family.description || '暂无简介' }}</el-descriptions-item>
              </el-descriptions>
              <div class="edit-btn" v-if="canEdit">
                <el-button type="primary" size="small" @click="openEditDialog">编辑家族信息</el-button>
              </div>
            </div>

            <el-divider />

            <!-- 家族介绍（富文本区域） -->
            <div class="intro-section">
              <div class="section-header">
                <h3>📖 家族介绍</h3>
              </div>
              <div class="text-content" v-if="family.introduction">{{ family.introduction }}</div>
              <el-empty v-else description="暂无家族介绍" :image-size="60" />
            </div>

            <el-divider />

            <!-- 历史渊源 -->
            <div class="intro-section">
              <div class="section-header">
                <h3>📜 历史渊源</h3>
              </div>
              <div class="text-content" v-if="family.history">{{ family.history }}</div>
              <el-empty v-else description="暂无历史渊源" :image-size="60" />
            </div>

            <el-divider />

            <!-- 发展过程 -->
            <div class="intro-section">
              <div class="section-header">
                <h3>🚀 发展过程</h3>
              </div>
              <div class="text-content" v-if="family.development">{{ family.development }}</div>
              <el-empty v-else description="暂无发展过程" :image-size="60" />
            </div>

            <el-divider />

            <!-- 族规族训 -->
            <div class="intro-section">
              <div class="section-header">
                <h3>⚖️ 族规族训</h3>
              </div>
              <div class="text-content" v-if="family.family_rules">{{ family.family_rules }}</div>
              <el-empty v-else description="暂无族规族训" :image-size="60" />
            </div>
          </div>
        </el-tab-pane>

        <!-- 成员列表 -->
        <el-tab-pane label="成员列表" name="members">
          <div class="tab-content">
            <el-table :data="members" stripe border>
              <el-table-column prop="nickname" label="昵称" min-width="120" />
              <el-table-column prop="username" label="用户名" min-width="120" />
              <el-table-column prop="email" label="邮箱" min-width="160" />
              <el-table-column prop="position" label="身份" width="100" align="center">
                <template #default="{ row }">
                  <el-tag :type="positionType(row.position)" size="small">{{ positionLabelMap[row.position] || row.position }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="contribution" label="贡献值" width="90" align="center" />
              <el-table-column prop="joined_at" label="加入时间" width="170" />
              <el-table-column v-if="canManageMembers" label="操作" width="200" fixed="right">
                <template #default="{ row }">
                  <template v-if="row.position !== 'owner' && myMember && myMember.position === 'owner'">
                    <el-button link type="warning" size="small" @click="handleSetPosition(row, 'elder')" v-if="row.position !== 'elder'">设为长老</el-button>
                    <el-button link type="info" size="small" @click="handleSetPosition(row, 'member')" v-if="row.position === 'elder'">取消长老</el-button>
                    <el-button link type="primary" size="small" @click="handleTransferOwner(row)">转让族长</el-button>
                  </template>
                  <el-popconfirm v-if="row.position !== 'owner' && canManageMembers" title="确定要踢出该成员吗？" @confirm="handleKick(row)">
                    <template #reference>
                      <el-button link type="danger" size="small">踢出</el-button>
                    </template>
                  </el-popconfirm>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </el-tab-pane>

        <!-- 申请审批 -->
        <el-tab-pane v-if="canManageMembers" label="申请审批" name="applications">
          <div class="tab-content">
            <el-table :data="applications" v-loading="appLoading" stripe border>
              <el-table-column prop="nickname" label="申请人" width="120" />
              <el-table-column prop="username" label="用户名" width="120" />
              <el-table-column prop="email" label="邮箱" min-width="160" />
              <el-table-column prop="message" label="申请留言" min-width="180" />
              <el-table-column prop="created_at" label="申请时间" width="170" />
              <el-table-column prop="status" label="状态" width="100" align="center">
                <template #default="{ row }">
                  <el-tag :type="row.status === 'pending' ? 'warning' : row.status === 'approved' ? 'success' : 'danger'" size="small">
                    {{ row.status === 'pending' ? '待审批' : row.status === 'approved' ? '已通过' : '已拒绝' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column v-if="hasPerm('family:member:write')" label="操作" width="160" fixed="right">
                <template #default="{ row }">
                  <template v-if="row.status === 'pending'">
                    <el-button link type="success" size="small" @click="handleApprove(row, 'approved')">通过</el-button>
                    <el-button link type="danger" size="small" @click="handleApprove(row, 'rejected')">拒绝</el-button>
                  </template>
                  <span v-else style="color:#909399">-</span>
                </template>
              </el-table-column>
            </el-table>
            <el-pagination
              class="pagination"
              v-model:current-page="appPage"
              v-model:page-size="appPageSize"
              :total="appTotal"
              layout="total, prev, pager, next"
              @change="fetchApplications"
            />
          </div>
        </el-tab-pane>

        <!-- 财务管理 -->
        <el-tab-pane v-if="canViewFinance" label="财务管理" name="finance">
          <div class="tab-content">
            <div class="finance-header">
              <span class="current-balance">当前余额: <strong>{{ family.balance.toFixed(2) }}</strong></span>
              <el-button v-if="canManageFinance" type="primary" size="small" @click="financeVisible = true">收支记录</el-button>
            </div>
            <el-table :data="financeList" v-loading="financeLoading" stripe border style="margin-top:12px">
              <el-table-column prop="type" label="类型" width="90" align="center">
                <template #default="{ row }">
                  <el-tag :type="row.type === 'income' ? 'success' : 'danger'" size="small">
                    {{ row.type === 'income' ? '收入' : '支出' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="amount" label="金额" width="100" align="right">
                <template #default="{ row }">
                  <span :style="{ color: row.type === 'income' ? '#67C23A' : '#F56C6C' }">
                    {{ row.type === 'income' ? '+' : '-' }}{{ row.amount.toFixed(2) }}
                  </span>
                </template>
              </el-table-column>
              <el-table-column prop="category" label="分类" width="120" />
              <el-table-column prop="description" label="说明" min-width="160" />
              <el-table-column prop="operator_nickname" label="操作人" width="120" />
              <el-table-column prop="balance_before" label="操作前" width="100" align="right">
                <template #default="{ row }">{{ row.balance_before.toFixed(2) }}</template>
              </el-table-column>
              <el-table-column prop="balance_after" label="操作后" width="100" align="right">
                <template #default="{ row }">{{ row.balance_after.toFixed(2) }}</template>
              </el-table-column>
              <el-table-column prop="created_at" label="时间" width="170" />
            </el-table>
            <el-pagination
              class="pagination"
              v-model:current-page="financePage"
              v-model:page-size="financePageSize"
              :total="financeTotal"
              layout="total, prev, pager, next"
              @change="fetchFinance"
            />
          </div>
        </el-tab-pane>

        <!-- 家族公告 -->
        <el-tab-pane v-if="canViewAnnouncements" label="家族公告" name="announcements">
          <div class="tab-content">
            <div style="margin-bottom:12px">
              <el-button v-if="canManageAnnouncements" type="primary" size="small" @click="openAnnDialog()">发布公告</el-button>
            </div>
            <el-table :data="announcements" v-loading="annLoading" stripe border>
              <el-table-column prop="is_pinned" label="置顶" width="70" align="center">
                <template #default="{ row }">
                  <el-icon v-if="row.is_pinned" color="#F56C6C"><Top /></el-icon>
                </template>
              </el-table-column>
              <el-table-column prop="title" label="标题" min-width="200" />
              <el-table-column prop="publisher_nickname" label="发布人" width="120" />
              <el-table-column prop="created_at" label="发布时间" width="170" />
              <el-table-column label="操作" width="160" fixed="right">
                <template #default="{ row }">
                  <el-button link type="primary" size="small" @click="viewAnnouncement(row)">查看</el-button>
                  <el-button v-if="canManageAnnouncements" link type="warning" size="small" @click="openAnnDialog(row)">编辑</el-button>
                  <el-popconfirm v-if="canManageAnnouncements" title="确定删除该公告？" @confirm="handleDeleteAnn(row.id)">
                    <template #reference>
                      <el-button link type="danger" size="small">删除</el-button>
                    </template>
                  </el-popconfirm>
                </template>
              </el-table-column>
            </el-table>
            <el-pagination
              class="pagination"
              v-model:current-page="annPage"
              v-model:page-size="annPageSize"
              :total="annTotal"
              layout="total, prev, pager, next"
              @change="fetchAnnouncements"
            />
          </div>
        </el-tab-pane>

        <!-- 操作日志 -->
        <el-tab-pane v-if="canManageMembers || hasPerm('family:write')" label="操作日志" name="logs">
          <div class="tab-content">
            <el-table :data="logs" v-loading="logLoading" stripe border>
              <el-table-column prop="action" label="操作" width="120" align="center">
                <template #default="{ row }">
                  <el-tag size="small">{{ actionLabel(row.action) }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="operator_nickname" label="操作人" width="120" />
              <el-table-column prop="target_nickname" label="目标" width="120" />
              <el-table-column prop="detail" label="详情" min-width="160" />
              <el-table-column prop="created_at" label="时间" width="170" />
            </el-table>
            <el-pagination
              class="pagination"
              v-model:current-page="logPage"
              v-model:page-size="logPageSize"
              :total="logTotal"
              layout="total, prev, pager, next"
              @change="fetchLogs"
            />
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>

    <!-- 编辑家族信息对话框 -->
    <el-dialog v-model="editVisible" title="编辑家族信息" width="650px" :close-on-click-modal="false">
      <el-form ref="editFormRef" :model="editForm" :rules="editRules" label-width="100px">
        <el-form-item label="家族名称" prop="name">
          <el-input v-model="editForm.name" />
        </el-form-item>
        <el-form-item label="简介" prop="description">
          <el-input v-model="editForm.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="家族介绍" prop="introduction">
          <el-input v-model="editForm.introduction" type="textarea" :rows="4" placeholder="介绍家族的背景和宗旨..." />
        </el-form-item>
        <el-form-item label="历史渊源" prop="history">
          <el-input v-model="editForm.history" type="textarea" :rows="4" placeholder="家族的历史由来..." />
        </el-form-item>
        <el-form-item label="发展过程" prop="development">
          <el-input v-model="editForm.development" type="textarea" :rows="4" placeholder="家族的发展历程..." />
        </el-form-item>
        <el-form-item label="族规族训" prop="family_rules">
          <el-input v-model="editForm.family_rules" type="textarea" :rows="4" placeholder="家族的规矩和训诫..." />
        </el-form-item>
        <el-form-item label="成员上限" prop="max_members">
          <el-input-number v-model="editForm.max_members" :min="10" :max="500" />
        </el-form-item>
        <el-form-item label="加入方式" prop="join_mode">
          <el-radio-group v-model="editForm.join_mode">
            <el-radio value="approval">审批加入</el-radio>
            <el-radio value="free">自由加入</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="editLoading" @click="submitEdit">保存</el-button>
      </template>
    </el-dialog>

    <!-- 财务管理对话框 -->
    <el-dialog v-model="financeVisible" title="财务收支" width="450px" :close-on-click-modal="false">
      <el-form ref="financeFormRef" :model="financeForm" :rules="financeRules" label-width="80px">
        <el-form-item label="类型" prop="type">
          <el-radio-group v-model="financeForm.type">
            <el-radio value="income">收入</el-radio>
            <el-radio value="expense">支出</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="金额" prop="amount">
          <el-input-number v-model="financeForm.amount" :min="0.01" :precision="2" style="width:100%" />
        </el-form-item>
        <el-form-item label="分类" prop="category">
          <el-input v-model="financeForm.category" placeholder="如：会费、活动经费、捐赠" />
        </el-form-item>
        <el-form-item label="说明" prop="description">
          <el-input v-model="financeForm.description" type="textarea" :rows="2" placeholder="收支说明..." />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="financeVisible = false">取消</el-button>
        <el-button type="primary" :loading="financeSubmitting" @click="submitFinance">确认</el-button>
      </template>
    </el-dialog>

    <!-- 公告对话框 -->
    <el-dialog v-model="annVisible" :title="annEditing ? '编辑公告' : '发布公告'" width="550px" :close-on-click-modal="false">
      <el-form ref="annFormRef" :model="annForm" :rules="annRules" label-width="80px">
        <el-form-item label="标题" prop="title">
          <el-input v-model="annForm.title" placeholder="公告标题" />
        </el-form-item>
        <el-form-item label="内容" prop="content">
          <el-input v-model="annForm.content" type="textarea" :rows="6" placeholder="公告内容..." />
        </el-form-item>
        <el-form-item label="置顶">
          <el-switch v-model="annForm.is_pinned" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="annVisible = false">取消</el-button>
        <el-button type="primary" :loading="annSubmitting" @click="submitAnnouncement">
          {{ annEditing ? '保存' : '发布' }}
        </el-button>
      </template>
    </el-dialog>

    <!-- 查看公告对话框 -->
    <el-dialog v-model="annViewVisible" :title="viewingAnn?.title" width="550px">
      <div class="ann-content" v-if="viewingAnn">
        <p class="ann-meta">发布人: {{ viewingAnn.publisher_nickname }} | {{ viewingAnn.created_at }}</p>
        <el-divider />
        <div class="text-content">{{ viewingAnn.content || '暂无内容' }}</div>
      </div>
      <template #footer>
        <el-button @click="annViewVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 申请加入对话框 -->
    <el-dialog v-model="joinVisible" title="申请加入家族" width="450px" :close-on-click-modal="false">
      <el-form :model="joinForm" label-width="80px">
        <el-form-item label="家族名称"><span>{{ family?.name }}</span></el-form-item>
        <el-form-item label="申请留言">
          <el-input v-model="joinForm.message" type="textarea" :rows="3" placeholder="请输入申请理由..." />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="joinVisible = false">取消</el-button>
        <el-button type="primary" :loading="joinLoading" @click="submitJoin">提交申请</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Top } from '@element-plus/icons-vue'
import { familyApi } from '../../api'
import { useUserStore } from '../../stores/user'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()

const family = ref(null)
const loading = ref(true)
const activeTab = ref('intro')

// 当前用户的族内身份
const myMember = ref(null)
const members = ref([])

const familyId = computed(() => route.params.id)

function hasPerm(perm) { return userStore.hasPermission(perm) }

const canEdit = computed(() => {
  if (!family.value || !myMember.value) return false
  return myMember.value.position === 'owner' || userStore.roleCode === 'admin'
})

const canManageMembers = computed(() => {
  if (!myMember.value) return userStore.roleCode === 'admin'
  return ['owner', 'elder'].includes(myMember.value.position) || userStore.roleCode === 'admin'
})

const canViewFinance = computed(() => hasPerm('family:finance:read'))
const canManageFinance = computed(() => hasPerm('family:finance:write') && canManageMembers.value)
const canViewAnnouncements = computed(() => hasPerm('family:announcement:read'))
const canManageAnnouncements = computed(() => hasPerm('family:announcement:write') && canManageMembers.value)

const positionLabel = computed(() => {
  if (!myMember.value) return ''
  return positionLabelMap[myMember.value.position] || '成员'
})

const positionLabelMap = { owner: '族长', elder: '长老', member: '成员' }
function positionType(pos) {
  return pos === 'owner' ? 'danger' : pos === 'elder' ? 'warning' : 'info'
}

function actionLabel(action) {
  const map = {
    create: '创建家族', update: '编辑信息', disband: '解散', join: '加入',
    leave: '退出', kick: '踢出', promote: '任命长老', demote: '取消长老',
    transfer_owner: '转让族长', finance_income: '收入', finance_expense: '支出'
  }
  return map[action] || action
}

// 加载家族详情
async function fetchFamily() {
  loading.value = true
  try {
    const res = await familyApi.getDetail(familyId.value)
    family.value = res.data
  } catch { router.push('/families') }
  finally { loading.value = false }
}

// 加载我的成员信息
async function fetchMyMember() {
  try {
    const res = await familyApi.myFamily()
    if (res.code === 0 && res.data && res.data.family_id === Number(familyId.value)) {
      myMember.value = res.data
    }
  } catch { /* ignore */ }
}

// 加载成员
async function fetchMembers() {
  try {
    const res = await familyApi.getMembers(familyId.value)
    members.value = res.data
  } catch { /* ignore */ }
}

// ============ 编辑家族 ============
const editVisible = ref(false)
const editLoading = ref(false)
const editFormRef = ref(null)
const editForm = reactive({
  name: '', description: '', introduction: '', history: '',
  development: '', family_rules: '', max_members: 100, join_mode: 'approval'
})
const editRules = { name: [{ required: true, message: '请输入家族名称', trigger: 'blur' }] }

function openEditDialog() {
  const f = family.value
  editForm.name = f.name
  editForm.description = f.description || ''
  editForm.introduction = f.introduction || ''
  editForm.history = f.history || ''
  editForm.development = f.development || ''
  editForm.family_rules = f.family_rules || ''
  editForm.max_members = f.max_members
  editForm.join_mode = f.join_mode
  editVisible.value = true
}

async function submitEdit() {
  const valid = await editFormRef.value.validate().catch(() => false)
  if (!valid) return
  editLoading.value = true
  try {
    await familyApi.update(familyId.value, { ...editForm })
    ElMessage.success('更新成功')
    editVisible.value = false
    fetchFamily()
  } catch { /* handled */ }
  finally { editLoading.value = false }
}

// ============ 加入申请 ============
const joinVisible = ref(false)
const joinLoading = ref(false)
const joinForm = reactive({ message: '' })

function handleApplyJoin() {
  joinForm.message = ''
  joinVisible.value = true
}

async function submitJoin() {
  joinLoading.value = true
  try {
    await familyApi.applyJoin(familyId.value, { message: joinForm.message })
    ElMessage.success('申请已提交')
    joinVisible.value = false
  } catch { /* handled */ }
  finally { joinLoading.value = false }
}

// ============ 退出家族 ============
async function handleLeave() {
  try {
    await ElMessageBox.confirm('确定要退出该家族吗？', '提示', { type: 'warning' })
    await familyApi.leave(familyId.value)
    ElMessage.success('已退出家族')
    myMember.value = null
    fetchMembers()
    fetchFamily()
  } catch { /* cancelled */ }
}

// ============ 成员管理 ============
async function handleKick(row) {
  try {
    await familyApi.kickMember(familyId.value, row.user_id)
    ElMessage.success('已踢出成员')
    fetchMembers()
    fetchFamily()
  } catch { /* handled */ }
}

async function handleSetPosition(row, position) {
  try {
    await familyApi.setPosition(familyId.value, row.user_id, { position })
    ElMessage.success('身份调整成功')
    fetchMembers()
  } catch { /* handled */ }
}

async function handleTransferOwner(row) {
  try {
    await ElMessageBox.confirm(`确定将族長转让给「${row.nickname}」吗？转让后您的身份将变为普通成员。`, '转让族长', {
      type: 'warning', confirmButtonText: '确认转让'
    })
    await familyApi.transferOwner(familyId.value, row.user_id)
    ElMessage.success('族长转让成功')
    fetchFamily()
    fetchMembers()
    fetchMyMember()
  } catch { /* cancelled */ }
}

// ============ 申请审批 ============
const applications = ref([])
const appLoading = ref(false)
const appPage = ref(1)
const appPageSize = ref(10)
const appTotal = ref(0)

async function fetchApplications() {
  appLoading.value = true
  try {
    const res = await familyApi.getJoinApplications(familyId.value, { page: appPage.value, pageSize: appPageSize.value })
    applications.value = res.data.list
    appTotal.value = res.data.total
  } catch { /* handled */ }
  finally { appLoading.value = false }
}

async function handleApprove(row, action) {
  try {
    await familyApi.approveJoin(familyId.value, row.id, { action })
    ElMessage.success(action === 'approved' ? '已通过' : '已拒绝')
    fetchApplications()
    fetchMembers()
    fetchFamily()
  } catch { /* handled */ }
}

// ============ 财务管理 ============
const financeList = ref([])
const financeLoading = ref(false)
const financePage = ref(1)
const financePageSize = ref(10)
const financeTotal = ref(0)

async function fetchFinance() {
  financeLoading.value = true
  try {
    const res = await familyApi.getFinance(familyId.value, { page: financePage.value, pageSize: financePageSize.value })
    financeList.value = res.data.list
    financeTotal.value = res.data.total
    if (family.value) family.value.balance = res.data.balance
  } catch { /* handled */ }
  finally { financeLoading.value = false }
}

const financeVisible = ref(false)
const financeSubmitting = ref(false)
const financeFormRef = ref(null)
const financeForm = reactive({ type: 'income', amount: 0, category: '', description: '' })
const financeRules = {
  type: [{ required: true, message: '请选择类型', trigger: 'change' }],
  amount: [{ required: true, message: '请输入金额', trigger: 'blur' }]
}

async function submitFinance() {
  const valid = await financeFormRef.value.validate().catch(() => false)
  if (!valid) return
  financeSubmitting.value = true
  try {
    await familyApi.addFinance(familyId.value, { ...financeForm })
    ElMessage.success('操作成功')
    financeVisible.value = false
    financeForm.amount = 0
    financeForm.category = ''
    financeForm.description = ''
    fetchFinance()
    fetchFamily()
  } catch { /* handled */ }
  finally { financeSubmitting.value = false }
}

// ============ 公告管理 ============
const announcements = ref([])
const annLoading = ref(false)
const annPage = ref(1)
const annPageSize = ref(10)
const annTotal = ref(0)

async function fetchAnnouncements() {
  annLoading.value = true
  try {
    const res = await familyApi.getAnnouncements(familyId.value, { page: annPage.value, pageSize: annPageSize.value })
    announcements.value = res.data.list
    annTotal.value = res.data.total
  } catch { /* handled */ }
  finally { annLoading.value = false }
}

const annVisible = ref(false)
const annSubmitting = ref(false)
const annEditing = ref(false)
const annEditingId = ref(null)
const annFormRef = ref(null)
const annForm = reactive({ title: '', content: '', is_pinned: false })
const annRules = { title: [{ required: true, message: '请输入标题', trigger: 'blur' }] }

function openAnnDialog(row) {
  if (row) {
    annEditing.value = true
    annEditingId.value = row.id
    annForm.title = row.title
    annForm.content = row.content
    annForm.is_pinned = !!row.is_pinned
  } else {
    annEditing.value = false
    annEditingId.value = null
    annForm.title = ''
    annForm.content = ''
    annForm.is_pinned = false
  }
  annVisible.value = true
}

async function submitAnnouncement() {
  const valid = await annFormRef.value.validate().catch(() => false)
  if (!valid) return
  annSubmitting.value = true
  try {
    if (annEditing.value) {
      await familyApi.updateAnnouncement(familyId.value, annEditingId.value, { ...annForm })
      ElMessage.success('公告已更新')
    } else {
      await familyApi.createAnnouncement(familyId.value, { ...annForm })
      ElMessage.success('公告已发布')
    }
    annVisible.value = false
    fetchAnnouncements()
  } catch { /* handled */ }
  finally { annSubmitting.value = false }
}

async function handleDeleteAnn(id) {
  try {
    await familyApi.deleteAnnouncement(familyId.value, id)
    ElMessage.success('公告已删除')
    fetchAnnouncements()
  } catch { /* handled */ }
}

const annViewVisible = ref(false)
const viewingAnn = ref(null)
function viewAnnouncement(row) {
  viewingAnn.value = row
  annViewVisible.value = true
}

// ============ 操作日志 ============
const logs = ref([])
const logLoading = ref(false)
const logPage = ref(1)
const logPageSize = ref(10)
const logTotal = ref(0)

async function fetchLogs() {
  logLoading.value = true
  try {
    const res = await familyApi.getLogs(familyId.value, { page: logPage.value, pageSize: logPageSize.value })
    logs.value = res.data.list
    logTotal.value = res.data.total
  } catch { /* handled */ }
  finally { logLoading.value = false }
}

// Tab 切换时按需加载
function onTabChange(tab) {
  if (tab === 'members') fetchMembers()
  else if (tab === 'applications') fetchApplications()
  else if (tab === 'finance') fetchFinance()
  else if (tab === 'announcements') fetchAnnouncements()
  else if (tab === 'logs') fetchLogs()
}

// 监听 Tab 切换按需加载
watch(activeTab, onTabChange)

onMounted(async () => {
  await fetchFamily()
  await fetchMyMember()
})
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.header-card :deep(.el-card__body) {
  padding: 20px;
}
.family-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
.family-info h2 { margin: 0 0 8px; }
.family-code { color: #909399; font-size: 13px; margin: 0 0 8px; }
.family-actions { flex-shrink: 0; display: flex; align-items: center; gap: 8px; }
.tab-card :deep(.el-card__body) { padding: 0; }
.tab-card :deep(.el-tabs--border-card) { border: none; box-shadow: none; }
.tab-content { padding: 16px; }
.intro-section { margin-bottom: 8px; }
.section-header { display: flex; justify-content: space-between; align-items: center; }
.section-header h3 { margin: 0; }
.edit-btn { margin-top: 12px; }
.text-content { white-space: pre-wrap; line-height: 1.8; color: #333; padding: 12px 0; }
.finance-header { display: flex; justify-content: space-between; align-items: center; }
.current-balance { font-size: 16px; }
.current-balance strong { color: #E6A23C; }
.ann-content { max-height: 400px; overflow-y: auto; }
.ann-meta { color: #909399; font-size: 13px; }
.pagination { margin-top: 16px; justify-content: flex-end; }
</style>
