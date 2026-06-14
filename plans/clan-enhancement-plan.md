# 广东宗族体系扩充实施计划

## 概述

基于广东客家/潮汕/广府三大民系宗族文化研究，按 P1（家族文化层）→ P2（个人档案层）顺序实施。配偶暂用 JSON 字段、房系用 `branch_name` 字段。

---

## P1 — 家族文化扩充（families 表新增 7 个字段）

### P1-1: 数据库迁移

在 [`server/db.js`](server/db.js) 的 `families` 表和迁移块中新增：

| 字段 | 类型 | 说明 | 示例 |
|------|------|------|------|
| `hall_name` | TEXT | 堂号 | 陇西堂、太原堂 |
| `ancestral_home` | TEXT | 郡望 | 陇西郡、颍川郡 |
| `generation_poem` | TEXT | 字辈谱 | 立显荣朝士，文方运际祥... |
| `founding_ancestor` | TEXT | 始迁祖姓名 | 李德明 |
| `migrated_from` | TEXT | 迁出地 | 福建莆田 |
| `migration_time` | TEXT | 迁入时间 | 南宋绍兴年间 |
| `branch_name` | TEXT | 房系分支 | 长房、二房 |

### P1-2: 后端适配

**[`server/controllers/familyController.js`](server/controllers/familyController.js)**

- `list`: 搜索扩展 `hall_name`，返回列表含 `hall_name` / `branch_name`
- `publicDetail`: 返回所有新字段
- `detail`: 返回所有新字段（已 `SELECT f.*`）
- `createFamily`: 接收 `hall_name`, `ancestral_home`, `generation_poem`, `founding_ancestor`, `migrated_from`, `migration_time`, `branch_name`
- `update`: 允许编辑以上字段

### P1-3: 前端 — 创建家族

**[`client/src/views/FamilyCreate.vue`](client/src/views/FamilyCreate.vue)**

表单新增分组：

```
📛 家族标识组：
  - 姓氏 (已有)  |  堂号 (新增)
  - 家族名称 (已有) | 唯一标识 @code (已有)

📍 渊源信息组：
  - 郡望       |  始迁祖
  - 迁出地     |  迁入时间
  - 房系分支   |  (同姓下区分长房/二房)

📜 字辈谱 (新增全宽 textarea)：
  - 输入完整的辈分排行诗

📝 简介信息 (已有)：
  - 地区 / 描述
```

### P1-4: 前端 — 家族广场卡片

**[`client/src/views/Families.vue`](client/src/views/Families.vue)**

卡片增强：
- 标题行：`堂号·家族名`（如"陇西堂·李氏宗族"）
- 姓氏徽章旁边显示堂号标签
- 如有 `branch_name`，显示房系标签

### P1-5: 前端 — 家族概览

**[`client/src/views/family/FamilyOverview.vue`](client/src/views/family/FamilyOverview.vue)**

`el-descriptions` 增加：
- 堂号 / 郡望 / 始迁祖 / 迁出地 / 迁入时间 / 房系分支
- 字辈谱用独立卡片展示（金色楷体，族谱风格）

### P1-6: 前端 — 家族文化页

**[`client/src/views/family/FamilyCulture.vue`](client/src/views/family/FamilyCulture.vue)**

标题卡片增强：显示「堂号」大字 + 郡望
新增加「始迁祖与渊源」板块（迁出地 → 迁入时间 → 始迁祖的故事线）
字辈谱独立展示区（仿古籍排版）

---

## P2 — 个人档案扩充（family_members 表新增 12 个字段）

### P2-1: 数据库迁移

在 [`server/db.js`](server/db.js) 的 `family_members` 表和迁移块中新增：

| 字段 | 类型 | 说明 |
|------|------|------|
| `real_name` | TEXT | 真实姓名（族名） |
| `style_name` | TEXT | 字 |
| `alias` | TEXT | 号 |
| `sibling_rank` | INTEGER | 兄弟排行 |
| `birth_date` | TEXT | 生辰 |
| `death_date` | TEXT | 忌日 |
| `burial_location` | TEXT | 墓地 |
| `education` | TEXT | 学历/功名 |
| `occupation` | TEXT | 职业 |
| `biography` | TEXT | 个人传记 |
| `spouse_name` | TEXT | 配偶姓名 |
| `spouse_info` | TEXT | 配偶详情 JSON |

### P2-2: 后端适配

**[`server/controllers/familyController.js`](server/controllers/familyController.js)**

- `publicDetail`: 成员列表增加 `real_name`, `style_name`, `generation`, `birth_date`, `death_date`（公开可见的档案字段）
- `getMembers`: 返回全部字段
- `applyJoin`: 接收申请中的 `real_name`, `birth_date`, `education`, `occupation` 等，存入 `detail` JSON
- **新增** `updateMemberProfile`: 成员编辑自己的档案信息（PUT `/families/:id/members/:userId/profile`）
- `approveJoin`: 批准加入时，将申请中的 `detail` 信息写入 `family_members`

### P2-3: 前端 — 加入申请表单增强

**[`client/src/views/FamilyHome.vue`](client/src/views/FamilyHome.vue)**

在已有佐证字段基础上增加：

```
👤 个人档案组：
  - 出生年份    |  学历
  - 职业        |  配偶姓名
  - 配偶信息    |  (出身何村何姓)
```

### P2-4: 前端 — 成员卡片增强

**[`client/src/views/family/FamilyMembers.vue`](client/src/views/family/FamilyMembers.vue)**

成员卡片从简单展示改为信息丰富的档案卡片：
- 显示 `real_name`（族名）替代昵称
- 字辈标签 + 世代标签
- 配偶信息行
- 学历/职业 icon 行
- 点击卡片打开详情弹窗 → **新建 MemberProfile.vue 组件**

### P2-5: 前端 — 族谱树节点增强

**[`client/src/views/family/TreeNode.vue`](client/src/views/family/TreeNode.vue)**

节点 hover 显示更多信息：
- 姓名 + 字辈号 + 生辰-忌日

**[`client/src/views/family/FamilyTree.vue`](client/src/views/family/FamilyTree.vue)**

- 点击节点弹出详情浮层（el-popover 或独立弹窗）

### P2-6: 新增 — 成员档案详情组件

**新建 [`client/src/views/family/MemberProfile.vue`](client/src/views/family/MemberProfile.vue)**

独立弹窗组件，展示成员完整档案：

```
┌─────────────────────────────────────┐
│  📜 族人档案                        │
│                                     │
│  姓名：李明德    字：子贤    号：云峰 │
│  世代：二十三世   排行：行二          │
│  生辰：1963-03-15   忌日：—          │
│  墓地：—                            │
│  配偶：张氏（张村张公之女）           │
│  学历：大学本科    职业：教师         │
│  ───────────────────────────────     │
│  传记：                               │
│  公自幼好学，勤勉持家...              │
│                                     │
│  父：李永昌（十九世）                 │
│  子女：李大明 / 李小芳                │
└─────────────────────────────────────┘
```

---

## 实施顺序总结

| 序号 | 任务 | 文件 |
|------|------|------|
| 1 | DB: families +7字段 + family_members +12字段 + 迁移 | [`server/db.js`](server/db.js) |
| 2 | 后端: list/detail/publicDetail/create/update 适配新字段 | [`server/controllers/familyController.js`](server/controllers/familyController.js) |
| 3 | 后端: applyJoin 扩展 + approveJoin 写入档案 | [`server/controllers/familyController.js`](server/controllers/familyController.js) |
| 4 | 后端: 新增 updateMemberProfile 接口 | [`server/controllers/familyController.js`](server/controllers/familyController.js) |
| 5 | 后端: 路由新增 PUT /:id/members/:userId/profile | [`server/routes/families.js`](server/routes/families.js) |
| 6 | 前端: FamilyCreate.vue 增加堂号/郡望/字辈谱等字段 | [`client/src/views/FamilyCreate.vue`](client/src/views/FamilyCreate.vue) |
| 7 | 前端: Families.vue 卡片展示堂号 | [`client/src/views/Families.vue`](client/src/views/Families.vue) |
| 8 | 前端: FamilyOverview.vue 展示新字段 + 字辈谱卡片 | [`client/src/views/family/FamilyOverview.vue`](client/src/views/family/FamilyOverview.vue) |
| 9 | 前端: FamilyCulture.vue 始迁祖渊源 + 字辈谱展示 | [`client/src/views/family/FamilyCulture.vue`](client/src/views/family/FamilyCulture.vue) |
| 10 | 前端: FamilyHome.vue 申请表单扩展 | [`client/src/views/FamilyHome.vue`](client/src/views/FamilyHome.vue) |
| 11 | 前端: FamilyMembers.vue 成员卡片增强 | [`client/src/views/family/FamilyMembers.vue`](client/src/views/family/FamilyMembers.vue) |
| 12 | 前端: 新建 MemberProfile.vue 档案详情组件 | [`client/src/views/family/MemberProfile.vue`](client/src/views/family/MemberProfile.vue) |
| 13 | 前端: TreeNode.vue + FamilyTree.vue 节点信息增强 | [`client/src/views/family/TreeNode.vue`](client/src/views/family/TreeNode.vue) |
| 14 | 前端: API index.js 新增 updateMemberProfile | [`client/src/api/index.js`](client/src/api/index.js) |
| 15 | 构建验证 | `npx vite build` |
