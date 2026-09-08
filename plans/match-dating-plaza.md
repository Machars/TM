# 家族相亲广场（Match Plaza）设计落地文档

> 目标：在 TM 家族系统内做"附近家族、族谱成员实名相亲"。核心差异化 = 族谱身份可溯源 + 同族近亲自动屏蔽 + 双轨评价 + 现有聊天能力复用。

## 模块信息
- 模块 key：`match`（modules.config.json 已启用）
- 入口：顶级导航「💘 相亲广场」(/match/plaza) +「💌 我的缘分」(/match/me)，登录后可见
- 页面：`client/src/views/match/MatchPlaza.vue`、`MatchMe.vue`；路由 `client/src/router/modules/match.js`；API `client/src/api/match.js`

## 数据表（server/db.js）
| 表 | 用途 | 要点 |
|---|---|---|
| match_profiles | 相亲档案 | user_id 唯一；family_id 锚定族谱身份；status 1=开放 0=下架；不含隐私字段（电话/住址/忌日等） |
| match_likes | 互赞 | UNIQUE(from,to)；双向存在即"匹配" |
| match_blocks | 拉黑 | 双向不可见/不可赞，拉黑自动清互赞 |
| match_reports | 举报 | 记录待处理，留待后台处理 |

## 后端接口（server/controllers/matchController.js + routes/match.js，均需登录）
- GET /api/match：广场列表（同族屏蔽、拉黑过滤、gender/city/年龄筛选、排序，like 状态）
- GET /api/match/my：档案 + 关注我的 + 我关注的 + 互赞匹配
- POST /api/match：开通/更新档案（upsert；需为族谱成员；成年校验；status 可下架/重开）
- GET /api/match/:profileId：详情（含 is_same_family、like、拉黑状态、birth_date 供回填）
- POST /DELETE /api/match/likes/:profileId、blocks/:profileId、POST reports/:profileId

## 关键规则（Phase 0 已实现并验证）
- 同家族成员互不可见、互相点赞被拒（防近亲）
- 拉黑双向隐藏 + 清互赞；举报留痕
- 档案仅展示相亲信息；未满 18 岁不可开通
- 只有族谱成员（已加入某家族）能开通档案，保证身份可溯源

## 路线图状态
- [x] Phase 0：档案 + 广场 + 筛选 + 同族屏蔽 + 互赞/匹配/拉黑/举报 —— 已上线
- [x] Phase 1（主体）：互赞解锁 1v1 聊天、拉黑即断联、未互赞禁聊 —— 已上线
  - POST /api/match/chat/:profileId：仅双方互赞可开聊（复用 chat 会话，family_id 挂发起方家族）；重复调用返回同一会话
  - 拉黑时自动：清除互赞 + 删除两人私聊会话（消息级联删除）；解黑后可重新互赞开聊
  - 前端：匹配卡/详情抽屉「💬 私聊/去聊天」→ /app/chat/:convId
  - 待办（可选增强）：交换真实联系方式需双方点击确认、消息频率限制
- [x] Phase 2：双轨评价 + 红娘榜 —— 已上线
  - 同族评价（match_reviews）：仅<b>同族成员</b>可评价（一家一评、白名单家风标签、1-5 星）；族长/长老可"核实背书"（防偏颇、他人评价优先展示）；被评价人可申诉；评价者/族长可删除
  - 系统评分（客观分）：资料完整度 + 信用（举报扣分）+ 活跃度（近30天聊天）加权总分，与家人评价分开展示
  - 红娘榜：按"被族长/长老核实的介绍评价"排名的热心族亲
  - 接口：GET /match/family-reviews、GET /match/redbrides、GET /:profileId/reviews、POST /:profileId/review、DELETE /reviews/:reviewId、POST /reviews/:reviewId/endorse、POST /reviews/:reviewId/appeal
  - 前端：新页「族内评价」(/match/family-reviews)；广场详情抽屉展示系统分与家人评价；我的缘分展示"族人眼中的我"+申诉
  - 演示：王晓婷有王守仁+王世昌(族长核实)2条评价，林芳华有张景和1条；红娘榜榜首王世昌
- [x] Phase 3：跨族联谊活动 + 喜事闭环 + 家长严选模式 —— 已上线
  - 跨族联谊活动（match_events / match_event_participants）：族谱成员可发起（标题/城市/时间/名额），跨族报名/取消，满员拦截；仅族内管理员或发起人可删
  - 喜事闭环（match_unions）：匹配双方可发起订婚登记 → 对方确认 → 自动向<b>两家族</b>发布喜讯公告（置顶）；已确认婚约不可随意取消；「喜事记录」页签管理
  - 家长严选（match_profiles 增加 is_parent/child_user_id 等）：家长为<b>同族成年且未开通档案</b>的子女代发（需子女同意标记），广场卡片标注「👨‍👩‍👧 家长严选」，互动对象为家长
  - 前端：新页「联谊活动」(/match/events)；「我的缘分」新增喜事记录 Tab 与匹配卡「订亲」按钮；编辑档案支持家长代发开关+子女选择
  - 演示：深圳茶话会活动（满员 2/2）；李广泽×王晓婷 已订婚并发两家喜讯公告；王冬梅(母)为王心怡代发档案
  - 增强待办（后续可选）：家长代发须子女账号登录二次确认、已确认婚约解除流程、面基安全助手、族谱避嫌引擎
- 全部 Phase（0-3）已完成 ✅
- [ ] 增强：族谱避嫌引擎（同姓/世代诗同源提示）、门第画像、面基安全助手、被拒冷静期

## 演示账号（密码 pass1234）
| 账号 | 角色 | 关系状态 |
|---|---|---|
| demo_li（李广泽，梅州李氏） | 男/深圳 | ↔ 王晓婷 匹配；林芳华关注了他 |
| demo_wang（王守仁，济南王氏） | 男/济南 | ↔ 林芳华 匹配 |
| demo_zhang（张景和，成都张氏） | 男/成都 | → 王晓婷（待回赞） |
| demo_chen（王晓婷，济南王氏成员） | 女/济南教师 | ↔ 李广泽；张景和关注她 |
| demo_fang（林芳华，成都张氏成员） | 女/成都 | ↔ 王守仁；也关注李广泽 |

- 同族示例：demo_wang 与 demo_chen 同属济南王氏 → 互相看不见、点赞被 400 拒绝（可在页面验证）
- 重新生成演示数据：`cd server && node seed-demo-match.cjs`（需先清理同名旧账号）

## 备注
- 家族演示数据生成脚本：`server/seed-demo-families.cjs`（李/王/张三族族谱）
- 前端构建通过；相亲模块表结构随 db.js 启动自建

## 档案增强（已上线）：媒体 + 深度资料
- 生活照（最多 9 张，jpg/png/gif/webp ≤10MB）、语音介绍（≤30MB）、视频展示（≤120MB）
- 上传：POST /api/match/upload（multipart，自研解析；白名单类型+大小+随机文件名），文件存 `server/uploads/`，由后端 `/uploads` 静态服务（Express 生产 / Vite dev 代理均可用）
- 深度资料字段：`hobbies 兴趣爱好 / showcase 个人展示 / worldview 我的三观 / partner_reqs 对TA的要求`；自我介绍上限提至 1500 字
- 展示：编辑档案可上传/预览/移除媒体；「我的缘分」与广场详情抽屉展示照片画廊、语音/视频播放器、深度资料区块；广场卡片带 📷/🎬 标记
- 演示：demo_li（李广泽）已附 1 张生活照 + 1 段可播放语音与完整深度资料，可作样例
