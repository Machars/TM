# 族谱添丁 + 邀请链接 — 技术方案

## 一、数据库变更

### 1.1 `family_members.user_id` 改为可空

当前约束：`user_id INTEGER NOT NULL UNIQUE` — 每条记录必须有用户账号，且全局唯一。

变更后：
```sql
-- SQLite 不支持直接 ALTER COLUMN，需要重建
-- 步骤：创建新表 → 迁移数据 → 删除旧表 → 重命名
```

实际上 SQLite 的 ALTER TABLE 受限，但我们之前的迁移模式用的是 `try { ALTER TABLE ADD COLUMN } catch {}`。改约束需要更复杂的迁移。建议使用重建方式：

```sql
-- 1. 关闭外键检查
PRAGMA foreign_keys = OFF;

-- 2. 创建新表（user_id 可为 NULL，移除 UNIQUE）
CREATE TABLE IF NOT EXISTS family_members_new (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  family_id INTEGER NOT NULL,
  user_id INTEGER DEFAULT NULL,
  parent_id INTEGER DEFAULT NULL,
  generation TEXT DEFAULT '',
  gender TEXT DEFAULT '',
  real_name TEXT DEFAULT '',
  style_name TEXT DEFAULT '',
  alias TEXT DEFAULT '',
  sibling_rank INTEGER DEFAULT 0,
  birth_date TEXT DEFAULT '',
  death_date TEXT DEFAULT '',
  burial_location TEXT DEFAULT '',
  education TEXT DEFAULT '',
  occupation TEXT DEFAULT '',
  biography TEXT DEFAULT '',
  spouse_name TEXT DEFAULT '',
  spouse_info TEXT DEFAULT '',
  lineage_status TEXT DEFAULT 'main',
  marriage_info TEXT DEFAULT '',
  position TEXT DEFAULT 'member',
  contribution INTEGER DEFAULT 0,
  joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (parent_id) REFERENCES family_members(id) ON DELETE SET NULL
);

-- 3. 迁移数据
INSERT INTO family_members_new SELECT * FROM family_members;

-- 4. 删除旧表并重命名
DROP TABLE family_members;
ALTER TABLE family_members_new RENAME TO family_members;

-- 5. 重建索引
CREATE INDEX IF NOT EXISTS idx_fm_family ON family_members(family_id);
CREATE INDEX IF NOT EXISTS idx_fm_user ON family_members(user_id);
CREATE INDEX IF NOT EXISTS idx_fm_parent ON family_members(parent_id);

-- 6. 恢复外键
PRAGMA foreign_keys = ON;
```

> **风险提示**：外键重建是破坏性操作。需要在应用启动时（请求到达前）执行。使用 `IF NOT EXISTS` 做幂等保护（迁移只跑一次）。

### 1.2 新建邀请表 `family_invites`

```sql
CREATE TABLE IF NOT EXISTS family_invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  family_id INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,          -- 邀请码（UUID 短码）
  created_by INTEGER NOT NULL,       -- 邀请人 user_id
  max_uses INTEGER DEFAULT 0,        -- 最大使用次数，0=无限
  use_count INTEGER DEFAULT 0,       -- 已使用次数
  expires_at DATETIME,               -- 过期时间，NULL=永不过期
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id)
);
```

---

## 二、后端 API

### 2.1 添丁：`POST /families/:id/add-member`

**权限**：`familyRole('owner', 'elder')`

**请求体**：
```json
{
  "mode": "link" | "create",
  // mode=link：关联已有账号
  "userId": 5,
  // mode=create：纯族谱记录（无账号）
  "real_name": "张三",
  "gender": "male",
  "generation": "三世",
  "parent_id": 2,
  "birth_date": "庚子年三月",
  "style_name": "德明",
  "sibling_rank": 1,
  "spouse_name": "李氏",
  "lineage_status": "main"
}
```

**逻辑**：
1. 校验操作者是 owner/elder
2. `mode=link`：查找 `users` 表确认用户存在 → 检查是否已在其他家族 → INSERT 含 user_id
3. `mode=create`：INSERT 时 user_id = NULL，real_name 必填
4. 记录日志 `action='add_member'`
5. 返回新成员的 `id`

### 2.2 邀请：`POST /families/:id/invites`

**权限**：`familyRole('owner', 'elder')`

**请求体**（可选）：
```json
{ "maxUses": 10, "expiresInDays": 7 }
```

**逻辑**：
1. 生成 8 位随机邀请码（字母+数字）
2. INSERT 到 `family_invites`
3. 返回 `{ code, url: '/invite/ABC12345' }`

### 2.3 查看邀请：`GET /families/invite/:code`

**权限**：公开（需登录）

**返回**：家族名称、surname、邀请人昵称、剩余次数、是否过期

### 2.4 接受邀请：`POST /families/invite/:code/accept`

**权限**：登录用户

**逻辑**：
1. 校验邀请码有效（存在、未过期、未超过 max_uses）
2. 检查用户是否已在其他家族
3. INSERT family_members（position='member'）
4. `use_count += 1`
5. 记录日志

---

## 三、前端改动

### 3.1 `FamilyMembers.vue` — 添加入口

在操作栏（`toolbar`）添加按钮：
```
[+ 添丁]  [+ 邀请成员]
```

- `+ 添丁` → 打开 `AddMemberDialog.vue`
- `+ 邀请成员` → 打开 `InviteDialog.vue`

### 3.2 新建 `AddMemberDialog.vue`

**两种模式切换**（Tab 或 Radio）：
- **关联已有账号**：搜索用户名 → 选择用户 → 自动回填昵称 → 补充族谱信息（字辈、父节点、排行等）
- **纯族谱记录**：直接填姓名、性别、字辈、父节点、生辰等

**表单字段**（纯族谱记录模式）：
| 字段 | 组件 | 必填 |
|------|------|------|
| 姓名 | el-input | ✅ |
| 性别 | el-select | ✅ |
| 辈分 | el-input | |
| 父节点 | el-select（搜索已有成员） | |
| 排行 | el-input-number | |
| 生辰 | el-input | |
| 字 | el-input | |
| 配偶姓名 | el-input | |
| 世系状态 | el-select | |

### 3.3 新建 `InviteDialog.vue`

- 邀请码生成区：点击生成 → 显示邀请链接 + 复制按钮
- 可选设置：最大使用次数（默认10）、有效期（默认7天）
- 已生成邀请列表（当前页面不需要，后续可扩展）

### 3.4 邀请接受页（可选）

路由：`/invite/:code`
- 展示家族信息 + 邀请人
- 点击「加入」→ 调用 accept API → 跳转家族页面

---

## 四、影响范围分析

### 4.1 现有代码需要适配的点

| 文件 | 影响 | 处理方式 |
|------|------|----------|
| `familyRole.js` 中间件 | `WHERE user_id = ?` | **无需改动** — 添丁/邀请的操作者是已登录的家族成员，user_id 始终有值 |
| `getMembers` | LEFT JOIN users | **无需改动** — LEFT JOIN 在 user_id=NULL 时返回 NULL，前端已用 `|| ''` 兜底 |
| `publicDetail` 的 members 查询 | LEFT JOIN users | **同上** |
| `updateMemberProfile` | URL 使用 `/:userId` | 非账号成员无 userId，需要新增 `/members/:memberId/profile-by-id` 路由 |
| `kickMember` | URL 使用 `/:userId` | 同上，需要 `/members/:memberId/remove-by-id` |

**策略**：对非账号成员的操作新增 `memberId` 参数路由，避免破坏现有接口兼容性。

### 4.2 `TreeNode.vue` 头像显示

当前 `TreeNode` 用 `m.user_avatar` 显示头像。非账号成员无 avatar。需要改为：有 user_avatar 用头像，否则用姓氏首字生成纯色头像（类似 `FamilyMembers.vue` 的 `avatarColor` 逻辑）。

### 4.3 `FamilyTreePage.vue` 成员数据刷新

添丁成功后需要刷新成员列表。通过 `emit` 或 `provide/inject` 传递 `refreshMembers` 回调。

---

## 五、执行步骤

| # | 步骤 | 文件 |
|---|------|------|
| ① | db.js：family_members.user_id 改为可空 + 新建 family_invites 表 | `server/db.js` |
| ② | 后端：addMember 接口 | `server/controllers/familyController.js` + `server/routes/families.js` |
| ③ | 后端：invite 三件套（create/info/accept） | 同上 |
| ④ | 后端：新增 memberId 版本的 updateProfile / remove 路由 | 同上 |
| ⑤ | 前端 API 层：新增 addMember / invite 系列方法 | `client/src/api/index.js` |
| ⑥ | 前端：FamilyMembers.vue 添加入口按钮 | `client/src/views/family/FamilyMembers.vue` |
| ⑦ | 前端：新建 AddMemberDialog.vue（双模式表单） | `client/src/views/family/AddMemberDialog.vue` |
| ⑧ | 前端：新建 InviteDialog.vue（邀请码生成 + 复制） | `client/src/views/family/InviteDialog.vue` |
| ⑨ | 前端：邀请接受页 + 路由 | `client/src/views/InviteAccept.vue` + `client/src/router/index.js` |
| ⑩ | TreeNode.vue 兜底头像 + FamilyTreePage 刷新机制 | `TreeNode.vue` + `FamilyTreePage.vue` |
| ⑪ | 构建验证 | `npm run build` |

---

## 六、数据流图

```mermaid
flowchart TD
  subgraph 添丁流程
    A[族长/长老点击+添丁] --> B{选择模式}
    B -->|关联账号| C[搜索用户名]
    B -->|纯族谱记录| D[填写姓名等档案]
    C --> E[选择用户]
    E --> F[补充族谱信息]
    D --> F
    F --> G[POST /families/:id/add-member]
    G --> H[刷新成员列表 + 族谱树]
  end

  subgraph 邀请流程
    I[族长/长老点击+邀请] --> J[POST /families/:id/invites]
    J --> K[生成邀请码 + 链接]
    K --> L[复制链接发给目标用户]
    L --> M[目标用户打开 /invite/:code]
    M --> N[查看邀请信息]
    N --> O[点击加入]
    O --> P[POST /invite/:code/accept]
    P --> Q[自动加入家族并跳转]
  end
```

## 七、注意事项

1. **外键迁移风险**：`user_id` 约束变更使用重建表方式，必须在 `db.js` 初始化阶段执行，并做好幂等保护
2. **非账号成员的编辑/删除**：需要新增 memberId 路由，不能复用现有的 userId 路由
3. **头像兜底**：`TreeNode.vue` 和 `FamilyMembers.vue` 需要处理 `user_id = NULL` 的情况
4. **邀请码过期清理**：可选，暂不实现自动清理（数量不会很大）
