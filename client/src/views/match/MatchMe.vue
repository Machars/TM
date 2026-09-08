<template>
  <div class="match-me">
    <div class="me-header">
      <div>
        <h2>💌 我的缘分</h2>
        <p class="text-secondary">管理相亲档案，查看关注与匹配（同族成员自动屏蔽）</p>
      </div>
      <div class="head-btns">
        <el-button @click="router.push('/match/family-reviews')">👨‍👩‍👧 族内评价</el-button>
        <el-button @click="router.push('/match/events')">🎪 联谊活动</el-button>
        <el-button @click="router.push('/match/plaza')">← 返回广场</el-button>
      </div>
    </div>

    <!-- 我的档案 -->
    <el-card shadow="never" class="card">
      <template #header>
        <div class="card-title">
          <span>📋 我的相亲档案</span>
          <span v-if="myProfile" class="text-secondary small">
            <el-tag :type="myProfile.status === 1 ? 'success' : 'info'" size="small">
              {{ myProfile.status === 1 ? '开放中' : '已下架' }}
            </el-tag>
          </span>
        </div>
      </template>

      <div v-if="!myProfile" class="empty-profile">
        <el-empty description="尚未开通相亲档案" :image-size="90">
          <el-button type="primary" @click="openEdit()">立即开通</el-button>
        </el-empty>
        <el-alert type="info" :closable="false" title="开通说明：需为某家族族谱成员（族长/成员均可）；档案仅展示相亲信息，电话/住址等敏感字段不会公开。" />
      </div>

      <div v-else class="profile-view">
        <el-alert
          v-if="myProfile.is_parent" type="danger" :closable="false" class="mb-16"
          :title="`你正以家长身份（${myProfile.account_name}）为子女「${myProfile.child_name}（${myProfile.child_relation || '子女'}）」代发档案：广场显示为「${myProfile.child_name}·家长严选」，对方点赞/回赞/私聊都会连接到你这个家长账号`"
        />
        <el-descriptions :column="2" border size="small">
          <el-descriptions-item label="展示名">{{ myProfile.name }}</el-descriptions-item>
          <el-descriptions-item label="性别">{{ myProfile.gender === 'female' ? '女' : '男' }}</el-descriptions-item>
          <el-descriptions-item label="年龄">{{ myProfile.age != null ? myProfile.age + '岁' : '—' }}</el-descriptions-item>
          <el-descriptions-item label="身高">{{ myProfile.height_cm ? myProfile.height_cm + 'cm' : '—' }}</el-descriptions-item>
          <el-descriptions-item label="学历">{{ myProfile.education || '—' }}</el-descriptions-item>
          <el-descriptions-item label="职业">{{ myProfile.occupation || '—' }}</el-descriptions-item>
          <el-descriptions-item label="现居城市">{{ myProfile.city || '—' }}</el-descriptions-item>
          <el-descriptions-item label="家乡">{{ myProfile.hometown || '—' }}</el-descriptions-item>
          <el-descriptions-item label="所属家族">
            {{ myProfile.family_name }}（{{ myProfile.hall_name || '—' }}）
          </el-descriptions-item>
          <el-descriptions-item label="期望对象">
            {{ targetLabel(myProfile) }}
          </el-descriptions-item>
          <el-descriptions-item label="自我介绍" :span="2">
            <span style="white-space: pre-wrap">{{ myProfile.introduce || '—' }}</span>
          </el-descriptions-item>
        </el-descriptions>

        <div class="media-block mt-16" v-if="myProfile.photos?.length || myProfile.audio_url || myProfile.video_url">
          <div v-if="myProfile.photos?.length" class="pic-grid">
            <el-image
              v-for="(u, i) in myProfile.photos" :key="u + i" :src="u" fit="cover"
              :preview-src-list="myProfile.photos" preview-teleported class="pic-thumb"
            />
          </div>
          <div class="media-row" v-if="myProfile.audio_url">
            <span class="m-label">🎤 语音介绍</span>
            <audio :src="myProfile.audio_url" controls preload="none" style="height: 32px" />
          </div>
          <div class="media-row" v-if="myProfile.video_url">
            <span class="m-label">🎬 视频展示</span>
            <video :src="myProfile.video_url" controls preload="metadata" style="width: 100%; max-height: 260px; border-radius: 8px" />
          </div>
        </div>

        <div class="deep-block mt-16" v-if="myProfile.hobbies || myProfile.showcase || myProfile.worldview || myProfile.partner_reqs">
          <div v-if="myProfile.hobbies" class="deep-row"><span class="d-label">🎯 兴趣爱好</span><span>{{ myProfile.hobbies }}</span></div>
          <div v-if="myProfile.showcase" class="deep-row"><span class="d-label">✨ 个人展示</span><span class="pre">{{ myProfile.showcase }}</span></div>
          <div v-if="myProfile.worldview" class="deep-row"><span class="d-label">🧭 我的三观</span><span class="pre">{{ myProfile.worldview }}</span></div>
          <div v-if="myProfile.partner_reqs" class="deep-row"><span class="d-label">💞 对TA的要求</span><span class="pre">{{ myProfile.partner_reqs }}</span></div>
        </div>

        <div class="profile-actions mt-16">
          <el-button type="primary" @click="openEdit()">✏️ 编辑档案</el-button>
          <el-button :type="myProfile.status === 1 ? 'warning' : 'success'" plain @click="toggleStatus">
            {{ myProfile.status === 1 ? '暂时下架' : '重新开放' }}
          </el-button>
        </div>

        <!-- 族人眼中的我：同族评价（家人背书）+ 系统分 -->
        <div class="my-reviews mt-16">
          <div class="panel-title">
            <span>👨‍👩‍👧 族人眼中的我</span>
            <span class="text-secondary small">
              系统分 <el-tag size="small" type="primary" effect="plain">{{ myProfile.system_score ?? '—' }}</el-tag>
              （资料/信用/活跃 客观分，与家人评价分开看）
            </span>
          </div>
          <div v-if="myReviews.loading" class="rev-muted">加载中…</div>
          <div v-else-if="!myProfile || myReviews.count === 0" class="rev-muted">
            暂无同族评价。开通档案后，同族家人可在「族内评价」为你背书。
          </div>
          <div v-else>
            <div class="rev-summary">
              ⭐ {{ myReviews.avg }} 分 · {{ myReviews.count }} 条评价
              <span v-if="myReviews.endorsed"> · ✓ {{ myReviews.endorsed }} 条已由族长/长老核实</span>
              <el-tag v-for="(c, tg) in myReviews.tag_cloud" :key="tg" size="small" effect="plain" class="ml-tag">{{ tg }} ×{{ c }}</el-tag>
            </div>
            <div v-for="r in myReviews.list" :key="r.id" class="my-rev-row">
              <span class="rev-from">{{ r.reviewer_name }}</span>
              <el-tag v-if="r.reviewer_position === 'owner'" size="small" type="danger">族长</el-tag>
              <el-tag v-if="r.endorsed" size="small" type="success">✓ 已核实</el-tag>
              <span class="rev-rating">⭐ {{ r.rating }}</span>
              <span class="rev-text">{{ r.comment }}</span>
              <el-button
                v-if="myProfile"
                size="small" text :type="r.appealed ? 'warning' : 'info'"
                @click="toggleAppeal(r)"
              >{{ r.appealed ? '已申诉（点击撤回）' : '申诉该评价' }}</el-button>
            </div>
          </div>
        </div>
      </div>
    </el-card>

    <!-- 统计 -->
    <div class="stat-row">
      <div class="stat-box" @click="tab = 'likedMe'">
        <div class="num">{{ likedMe.length }}</div><div class="label">关注了我</div>
      </div>
      <div class="stat-box" @click="tab = 'iLiked'">
        <div class="num">{{ iLiked.length }}</div><div class="label">我关注的</div>
      </div>
      <div class="stat-box accent" @click="tab = 'matches'">
        <div class="num">{{ matches.length }}</div><div class="label">互有好感 💘</div>
      </div>
    </div>

    <el-tabs v-model="tab" class="list-tabs">
      <!-- 谁喜欢我 -->
      <el-tab-pane label="关注了我" name="likedMe">
        <el-empty v-if="likedMe.length === 0" description="还没有人关注你，先去广场逛逛吧" :image-size="90" />
        <div v-else class="people-grid">
          <div v-for="p in likedMe" :key="p.profile_id" class="person">
            <el-avatar :src="p.avatar">{{ (p.name || '?')[0] }}</el-avatar>
            <div class="p-info">
              <div class="p-name">{{ p.name }} <el-tag size="small" type="info" v-if="p.age != null">{{ p.age }}岁</el-tag>
                <el-tag v-if="p.is_parent" size="small" type="danger" effect="dark">家长代发</el-tag>
              </div>
              <div class="p-sub">{{ p.family_name }} · {{ p.city || p.family_region || '—' }}</div>
              <div class="p-sub parent" v-if="p.is_parent">👨‍👩‍👧 {{ p.child_relation || '家长' }}的家长 · 操作账号 {{ p.account_name }}</div>
            </div>
            <div class="p-act">
              <template v-if="p.like === 'liked_me'">
                <el-button size="small" type="primary" round @click="returnLike(p)">回赞 💘</el-button>
              </template>
              <template v-else-if="p.like === 'matched'">
                <el-button size="small" type="success" round :loading="chattingId === p.profile_id" @click="startChatting(p)">💬 私聊</el-button>
              </template>
              <el-tag v-else size="small" type="success">已匹配</el-tag>
            </div>
          </div>
        </div>
      </el-tab-pane>

      <!-- 我喜欢的 -->
      <el-tab-pane label="我关注的" name="iLiked">
        <el-empty v-if="iLiked.length === 0" description="你还没有关注任何人" :image-size="90" />
        <div v-else class="people-grid">
          <div v-for="p in iLiked" :key="p.profile_id" class="person">
            <el-avatar :src="p.avatar">{{ (p.name || '?')[0] }}</el-avatar>
            <div class="p-info">
              <div class="p-name">{{ p.name }} <el-tag size="small" type="info" v-if="p.age != null">{{ p.age }}岁</el-tag>
                <el-tag v-if="p.is_parent" size="small" type="danger" effect="dark">家长代发</el-tag>
              </div>
              <div class="p-sub">{{ p.family_name }} · {{ p.city || p.family_region || '—' }}</div>
              <div class="p-sub parent" v-if="p.is_parent">👨‍👩‍👧 {{ p.child_relation || '家长' }}的家长 · 操作账号 {{ p.account_name }}</div>
            </div>
            <div class="p-act">
              <el-tag v-if="p.like === 'matched'" size="small" type="success">互有好感</el-tag>
              <el-button v-else size="small" text type="info" @click="unlikePerson(p)">取消</el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>

      <!-- 匹配 -->
      <el-tab-pane label="互有好感" name="matches">
        <el-empty v-if="matches.length === 0" description="还没有匹配——先对某人表达感兴趣吧" :image-size="90" />
        <div v-else class="people-grid">
          <div v-for="p in matches" :key="p.profile_id" class="person matched">
            <el-avatar :src="p.avatar">{{ (p.name || '?')[0] }}</el-avatar>
            <div class="p-info">
              <div class="p-name">💘 {{ p.name }} <el-tag size="small" type="success" v-if="p.age != null">{{ p.age }}岁</el-tag>
                <el-tag v-if="p.is_parent" size="small" type="danger" effect="dark">家长代发</el-tag>
              </div>
              <div class="p-sub">{{ p.family_name }}（{{ p.hall_name || '—' }}）· {{ p.city || p.family_region || '—' }}</div>
              <div class="p-sub parent" v-if="p.is_parent">👨‍👩‍👧 {{ p.child_relation || '家长' }}的家长 · 操作账号 {{ p.account_name }}</div>
              <div class="p-intro">{{ p.introduce || '' }}</div>
            </div>
            <div class="p-act">
              <el-button
                size="small" type="success" round :loading="chattingId === p.profile_id"
                @click="startChatting(p)"
              >💬 私聊</el-button>
              <el-button size="small" type="danger" plain @click="registerUnion(p)">💍 订亲</el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>

      <!-- 喜事记录 -->
      <el-tab-pane label="喜事记录" name="unions">
        <el-empty v-if="unions.length === 0" description="暂无订婚记录——双方互有好感后可在匹配页点「订亲」" :image-size="90" />
        <div v-else class="people-grid">
          <div v-for="u in unions" :key="u.id" class="person matched">
            <el-avatar :src="u.other_avatar">{{ (u.other_name || '?')[0] }}</el-avatar>
            <div class="p-info">
              <div class="p-name">
                💍 {{ u.other_name }}
                <el-tag v-if="u.status === 'pending'" type="warning" size="small">{{ u.requested_by_me ? '等待对方确认' : '待你确认' }}</el-tag>
                <el-tag v-else-if="u.status === 'confirmed'" type="success" size="small">已定婚 🎉</el-tag>
                <el-tag v-else type="info" size="small">已取消</el-tag>
              </div>
              <div class="p-sub" v-if="u.status === 'confirmed'">喜讯公告已同步至两家族公告</div>
              <div class="p-sub" v-else>发起于 {{ u.created_at }}</div>
            </div>
            <div class="p-act">
              <template v-if="u.status === 'pending'">
                <el-button v-if="!u.requested_by_me" size="small" type="success" round @click="confirmUnion(u)">确认订婚</el-button>
                <el-button v-else size="small" text type="info" @click="cancelUnion(u)">取消</el-button>
              </template>
              <el-button v-else-if="u.status === 'confirmed'" size="small" round disabled>已成婚约</el-button>
            </div>
          </div>
        </div>
      </el-tab-pane>
    </el-tabs>

    <!-- 编辑档案对话框 -->
    <el-dialog v-model="editVisible" :title="myProfile ? '编辑相亲档案' : '开通相亲档案'" width="560px" :close-on-click-modal="false">
      <el-form ref="formRef" :model="form" :rules="rules" label-width="90px">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="展示名" prop="name">
              <el-input v-model="form.name" :disabled="form.is_parent" placeholder="族名或化名" maxlength="20" show-word-limit />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="性别" prop="gender">
              <el-radio-group v-model="form.gender">
                <el-radio value="male">男</el-radio>
                <el-radio value="female">女</el-radio>
              </el-radio-group>
            </el-form-item>
          </el-col>
        </el-row>
        <!-- 家长严选模式 -->
        <el-form-item label="家长代发">
          <el-switch v-model="form.is_parent" active-text="为成年子女发布（需子女同意）" @change="onParentModeChange" />
        </el-form-item>
        <template v-if="form.is_parent">
          <el-form-item label="选择子女" required>
            <el-select v-model="form.child_user_id" placeholder="选择本家族成年族谱成员" style="width:100%" filterable @change="onChildPick">
              <el-option
                v-for="c in childOptions" :key="c.user_id" :value="c.user_id"
                :label="(c.real_name || c.nickname || c.username) + (c.birth_date ? '（' + c.birth_date + '）' : '')"
              />
            </el-select>
          </el-form-item>
          <el-row :gutter="12">
            <el-col :span="12">
              <el-form-item label="与子女关系">
                <el-select v-model="form.child_relation" style="width:100%">
                  <el-option label="女儿" value="女儿" />
                  <el-option label="儿子" value="儿子" />
                </el-select>
              </el-form-item>
            </el-col>
            <el-col :span="12">
              <el-form-item label="子女同意">
                <el-checkbox v-model="form.child_consent">已与子女确认（年满18岁）</el-checkbox>
              </el-form-item>
            </el-col>
          </el-row>
        </template>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="出生日期" prop="birth_date">
              <el-date-picker v-model="form.birth_date" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="身高(cm)">
              <el-input-number v-model="form.height_cm" :min="100" :max="250" style="width:100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="学历">
              <el-select v-model="form.education" style="width:100%">
                <el-option v-for="e in educations" :key="e" :label="e" :value="e" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="职业">
              <el-input v-model="form.occupation" maxlength="30" placeholder="如：教师" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="现居城市">
              <el-input v-model="form.city" maxlength="30" placeholder="如：深圳" />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="家乡">
              <el-input v-model="form.hometown" maxlength="30" placeholder="如：广东梅州" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="12">
          <el-col :span="8">
            <el-form-item label="想找">
              <el-select v-model="form.target_gender" style="width:100%">
                <el-option label="不限" value="any" />
                <el-option label="男士" value="male" />
                <el-option label="女士" value="female" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="年龄下限">
              <el-input-number v-model="form.target_min_age" :min="18" :max="100" style="width:100%" />
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="年龄上限">
              <el-input-number v-model="form.target_max_age" :min="18" :max="100" style="width:100%" />
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="自我介绍">
          <el-input v-model="form.introduce" type="textarea" :rows="3" maxlength="1500" show-word-limit placeholder="介绍一下自己：性格、生活习惯、工作生活状态、对未来的期待…" />
        </el-form-item>
        <el-form-item label="兴趣爱好">
          <el-input v-model="form.hobbies" maxlength="500" show-word-limit placeholder="如：爬山、摄影、烘焙、跑步、阅读…" />
        </el-form-item>
        <el-form-item label="个人展示">
          <el-input v-model="form.showcase" type="textarea" :rows="3" maxlength="2000" show-word-limit placeholder="经历/作品/闪光点：学业工作、公益、爱好作品、难忘经历等" />
        </el-form-item>
        <el-form-item label="我的三观">
          <el-input v-model="form.worldview" type="textarea" :rows="3" maxlength="2000" show-word-limit placeholder="对家庭、金钱、责任、生活的看法；原则与底线" />
        </el-form-item>
        <el-form-item label="对TA的要求">
          <el-input v-model="form.partner_reqs" type="textarea" :rows="3" maxlength="2000" show-word-limit placeholder="期望对方的性格、生活态度、条件与地域（真诚写就好）" />
        </el-form-item>

        <!-- 媒体：生活照 / 语音 / 视频 -->
        <el-form-item label="生活照">
          <div class="photo-list">
            <div v-for="(u, i) in form.photos" :key="u + i" class="photo-cell">
              <el-image :src="u" fit="cover" :preview-src-list="form.photos" preview-teleported class="photo-img" />
              <span class="photo-del" @click="form.photos.splice(i, 1)">✕</span>
            </div>
            <div class="photo-cell add" @click="photoInput.click()">
              <span class="add-txt">{{ uploadingMedia ? '上传中…' : '＋ 添加照片' }}</span>
              <input ref="photoInput" type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple hidden @change="onPhotosPick" />
            </div>
          </div>
          <div class="hint">支持 jpg/png/gif/webp，单张 ≤10MB，最多 9 张</div>
        </el-form-item>
        <el-form-item label="语音介绍">
          <template v-if="form.audio_url">
            <audio :src="form.audio_url" controls preload="none" style="height: 32px" />
            <el-button text type="danger" size="small" @click="form.audio_url = ''">移除</el-button>
          </template>
          <el-button size="small" @click="audioInput.click()" :loading="uploadingMedia">上传语音（≤30MB mp3/wav/ogg/m4a）</el-button>
          <input ref="audioInput" type="file" accept="audio/*" hidden @change="onAudioPick" />
        </el-form-item>
        <el-form-item label="视频展示">
          <template v-if="form.video_url">
            <video :src="form.video_url" controls preload="metadata" style="width: 100%; max-height: 220px; border-radius: 8px" />
            <el-button text type="danger" size="small" @click="form.video_url = ''">移除</el-button>
          </template>
          <el-button size="small" @click="videoInput.click()" :loading="uploadingMedia">上传视频（≤120MB mp4/webm/mov）</el-button>
          <input ref="videoInput" type="file" accept="video/*" hidden @change="onVideoPick" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submitForm">{{ myProfile ? '保存修改' : '开通档案' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { matchApi, familyApi } from '../../api'

const router = useRouter()
const myProfile = ref(null)
const likedMe = ref([])
const iLiked = ref([])
const matches = ref([])
const tab = ref('likedMe')
const myReviews = ref({ count: 0, avg: 0, endorsed: 0, tag_cloud: {}, list: [], loading: true })
const unions = ref([])

async function fetchUnions() {
  try {
    const res = await matchApi.myUnions()
    unions.value = res.data || []
  } catch { /* handled */ }
}

async function registerUnion(p) {
  try {
    await matchApi.createUnion(p.profile_id)
    ElMessage.success('订婚登记已发起，等待对方确认')
    await fetchUnions()
    tab.value = 'unions'
  } catch { /* handled */ }
}
async function confirmUnion(u) {
  try {
    await matchApi.confirmUnion(u.id)
    ElMessage.success('订婚确认成功，两家族喜讯公告已发布 🎉')
    await fetchUnions()
    await fetchMy()
  } catch { /* handled */ }
}
async function cancelUnion(u) {
  try {
    await matchApi.cancelUnion(u.id)
    ElMessage.success('已取消订婚登记')
    await fetchUnions()
  } catch { /* handled */ }
}

const educations = ['初中', '高中/中专', '大专', '本科', '硕士', '博士', '其他']

function targetLabel(p) {
  const t = p.target_gender === 'any' ? '不限' : p.target_gender === 'male' ? '男士' : '女士'
  const min = p.target_min_age || 18
  const max = p.target_max_age >= 100 ? '不限' : p.target_max_age
  return `${t}（${min}-${max}岁）`
}

async function fetchMy() {
  try {
    const res = await matchApi.my()
    myProfile.value = res.data.profile
    likedMe.value = res.data.liked_me || []
    iLiked.value = res.data.i_liked || []
    matches.value = res.data.matches || []
    await fetchMyReviews()
  } catch { /* handled */ }
}

// 收到的同族评价（家人背书），带申诉能力
async function fetchMyReviews() {
  if (!myProfile.value?.profile_id) {
    myReviews.value = { count: 0, avg: 0, endorsed: 0, tag_cloud: {}, list: [], loading: false }
    return
  }
  myReviews.value.loading = true
  try {
    const r = await matchApi.getReviews(myProfile.value.profile_id)
    const { count, avg, endorsed, tag_cloud, list } = r.data
    myReviews.value = { count, avg, endorsed, tag_cloud: tag_cloud || {}, list: list || [], loading: false }
  } catch {
    myReviews.value = { count: 0, avg: 0, endorsed: 0, tag_cloud: {}, list: [], loading: false }
  }
}

async function toggleAppeal(r) {
  try {
    await matchApi.appealReview(r.id)
    ElMessage.success(r.appealed ? '已撤回申诉' : '已申诉该评价')
    await fetchMyReviews()
  } catch { /* handled */ }
}

// 编辑
const editVisible = ref(false)
const saving = ref(false)
const formRef = ref(null)
const form = reactive({
  name: '', gender: 'male', birth_date: '', height_cm: null,
  education: '', occupation: '', city: '', hometown: '',
  introduce: '', target_gender: 'any', target_min_age: 18, target_max_age: 60,
  is_parent: false, child_user_id: null, child_name: '', child_birth_date: '',
  child_relation: '女儿', child_consent: false,
  photos: [], audio_url: '', video_url: '',
  hobbies: '', showcase: '', worldview: '', partner_reqs: ''
})
const uploadingMedia = ref(false)
const photoInput = ref(null)
const audioInput = ref(null)
const videoInput = ref(null)

async function uploadOne(file) {
  const res = await matchApi.uploadFile(file)
  return res.data.url
}
async function onPhotosPick(e) {
  const files = Array.from(e.target.files || [])
  e.target.value = ''
  if (!files.length) return
  uploadingMedia.value = true
  try {
    for (const f of files) {
      if (form.photos.length >= 9) { ElMessage.warning('最多 9 张生活照'); break }
      const url = await uploadOne(f)
      form.photos.push(url)
    }
  } catch { /* handled */ }
  finally { uploadingMedia.value = false }
}
async function onAudioPick(e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  uploadingMedia.value = true
  try { form.audio_url = await uploadOne(f) } catch { /* handled */ }
  finally { uploadingMedia.value = false }
}
async function onVideoPick(e) {
  const f = e.target.files?.[0]
  e.target.value = ''
  if (!f) return
  uploadingMedia.value = true
  try { form.video_url = await uploadOne(f) } catch { /* handled */ }
  finally { uploadingMedia.value = false }
}
const childOptions = ref([])

async function loadChildOptions() {
  childOptions.value = []
  const fid = myProfile.value?.family_id
  if (!fid) return
  try {
    const res = await familyApi.getMembers(fid)
    childOptions.value = (res.data || []).filter(m => m.user_id && Number(m.user_id) !== Number(myProfile.value?.user_id))
  } catch { /* ignore */ }
}
function onParentModeChange(v) {
  if (v) {
    loadChildOptions()
    form.name = ''
    form.birth_date = ''
  } else {
    form.child_user_id = null
    form.child_name = ''
    form.child_birth_date = ''
  }
}
function onChildPick(uid) {
  const c = childOptions.value.find(x => Number(x.user_id) === Number(uid))
  if (c) {
    form.child_name = c.real_name || c.nickname || ''
    form.child_birth_date = c.birth_date || ''
    form.name = form.child_name
  }
}

const rules = {
  name: [{ required: true, message: '请输入展示名', trigger: 'blur' }],
  gender: [{ required: true, message: '请选择性别', trigger: 'change' }]
}

function openEdit() {
  const p = myProfile.value
  form.is_parent = !!(p?.is_parent)
  form.name = p?.is_parent ? (p.child_name || '') : (p?.name || '')
  form.gender = p?.gender || 'male'
  form.birth_date = p?.is_parent ? (p.child_birth_date || '') : (p?.birth_date || '')
  form.height_cm = p?.height_cm ?? null
  form.education = p?.education || ''
  form.occupation = p?.occupation || ''
  form.city = p?.city || ''
  form.hometown = p?.hometown || ''
  form.introduce = p?.introduce || ''
  form.target_gender = p?.target_gender || 'any'
  form.target_min_age = p?.target_min_age || 18
  form.target_max_age = p?.target_max_age >= 100 ? 100 : (p?.target_max_age || 60)
  form.child_user_id = p?.is_parent ? (p.child_user_id || null) : null
  form.child_name = p?.is_parent ? (p.child_name || '') : ''
  form.child_birth_date = p?.is_parent ? (p.child_birth_date || '') : ''
  form.child_relation = p?.child_relation || '女儿'
  form.child_consent = !!p?.is_parent
  form.photos = Array.isArray(p?.photos) ? [...p.photos] : []
  form.audio_url = p?.audio_url || ''
  form.video_url = p?.video_url || ''
  form.hobbies = p?.hobbies || ''
  form.showcase = p?.showcase || ''
  form.worldview = p?.worldview || ''
  form.partner_reqs = p?.partner_reqs || ''
  if (form.is_parent) loadChildOptions()
  editVisible.value = true
}

async function submitForm() {
  const valid = await formRef.value.validate().catch(() => false)
  if (!valid) return
  saving.value = true
  try {
    await matchApi.save({ ...form })
    ElMessage.success('档案已保存')
    editVisible.value = false
    fetchMy()
  } catch { /* handled */ }
  finally { saving.value = false }
}

async function toggleStatus() {
  try {
    await matchApi.save({ gender: myProfile.value.gender, status: myProfile.value.status === 1 ? 0 : 1 })
    ElMessage.success(myProfile.value.status === 1 ? '档案已下架' : '档案已重新开放')
    fetchMy()
  } catch { /* handled */ }
}

async function returnLike(p) {
  try {
    const res = await matchApi.like(p.profile_id)
    if (res.data?.matched) ElMessage.success('互有好感，匹配成功！')
    else ElMessage.success('已回赞')
    fetchMy()
  } catch { /* handled */ }
}

async function unlikePerson(p) {
  try {
    await matchApi.unlike(p.profile_id)
    ElMessage.success('已取消关注')
    fetchMy()
  } catch { /* handled */ }
}

// 互赞后开启相亲私聊并跳转聊天室
const chattingId = ref(null)
async function startChatting(p) {
  chattingId.value = p.profile_id
  try {
    const res = await matchApi.startChat(p.profile_id)
    router.push(`/app/chat/${res.data.id}`)
  } catch { /* handled */ }
  finally { chattingId.value = null }
}

onMounted(() => {
  fetchMy()
  fetchUnions()
})
</script>

<style scoped>
.match-me { display: flex; flex-direction: column; gap: 16px; }
.me-header { display: flex; justify-content: space-between; align-items: flex-start; }
.me-header h2 { margin: 0 0 4px; }
.head-btns { display: flex; gap: 8px; flex-shrink: 0; }
.text-secondary { color: #909399; font-size: 13px; }
.small { font-size: 12px; }
.card { border-radius: 12px; }
.card-title { display: flex; align-items: center; justify-content: space-between; font-weight: 600; }
.empty-profile .el-alert { margin-top: 8px; }
.profile-actions { display: flex; gap: 10px; }
.mt-16 { margin-top: 16px; }
.panel-title { display: flex; justify-content: space-between; align-items: center; font-weight: 600; margin-bottom: 8px; }
.my-reviews { background: #fafafa; border: 1px solid #f0e4e6; border-radius: 10px; padding: 12px; }
.rev-muted { color: #c0c4cc; font-size: 13px; padding: 4px 0; }
.rev-summary { color: #606266; font-size: 13px; margin-bottom: 8px; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.ml-tag { margin-left: 4px; }
.my-rev-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; background: #fff; border-radius: 8px; padding: 8px 10px; margin-bottom: 6px; }
.rev-from { font-weight: 600; }
.rev-rating { color: #f90; }
.rev-text { color: #606266; font-size: 13px; flex: 1; min-width: 160px; }

/* 媒体与深度字段 */
.photo-list { display: flex; flex-wrap: wrap; gap: 8px; }
.photo-cell { position: relative; width: 88px; height: 88px; border-radius: 8px; overflow: hidden; border: 1px solid #ebeef5; }
.photo-img { width: 100%; height: 100%; }
.photo-del { position: absolute; top: 2px; right: 2px; width: 16px; height: 16px; line-height: 16px; text-align: center; border-radius: 50%; background: rgba(0,0,0,.55); color: #fff; font-size: 11px; cursor: pointer; }
.photo-cell.add { display: flex; align-items: center; justify-content: center; background: #f5f7fa; cursor: pointer; border-style: dashed; }
.add-txt { color: #909399; font-size: 12px; }
.hint { color: #c0c4cc; font-size: 12px; margin-top: 4px; }
.media-block .pic-grid { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.pic-thumb { width: 96px; height: 96px; border-radius: 10px; }
.media-row { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; flex-wrap: wrap; }
.m-label { font-size: 13px; color: #606266; flex-shrink: 0; }
.deep-block { background: #fdf6f6; border: 1px solid #f3e2e2; border-radius: 10px; padding: 10px 14px; }
.deep-row { display: flex; gap: 10px; padding: 5px 0; font-size: 13px; line-height: 1.7; }
.d-label { flex-shrink: 0; font-weight: 600; color: #a04a4a; min-width: 84px; }
.deep-row .pre { white-space: pre-wrap; color: #606266; }

.stat-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
.stat-box {
  background: #fff; border-radius: 12px; text-align: center; padding: 14px 8px; cursor: pointer;
  border: 1px solid #f0e4e6; transition: all .2s;
}
.stat-box:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(233, 84, 107, .12); }
.stat-box.accent { background: linear-gradient(120deg, #fff5f5, #ffe9ec); border-color: #f3c1c7; }
.num { font-size: 24px; font-weight: 700; color: #e9546b; }
.label { color: #909399; font-size: 13px; margin-top: 2px; }

.list-tabs { background: #fff; border-radius: 12px; padding: 8px 16px 16px; }
.people-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px; }
.person {
  display: flex; gap: 12px; align-items: center; padding: 12px; border: 1px solid #f0e4e6;
  border-radius: 12px; background: #fff;
}
.person.matched { border-color: #e8f5e9; background: #f9fff9; }
.p-info { flex: 1; min-width: 0; }
.p-name { font-weight: 600; display: flex; align-items: center; gap: 6px; }
.p-sub { color: #909399; font-size: 12px; margin-top: 2px; }
.p-sub.parent { color: #e9546b; }
.mb-16 { margin-bottom: 16px; }
.p-intro {
  color: #606266; font-size: 12px; line-height: 1.5; margin-top: 4px;
  display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical; overflow: hidden;
}
.p-act { flex-shrink: 0; }
</style>
