# 方案 B：族谱世系完整方案 — 女儿/配偶记录与可视化

## 数据模型变更

### `families` 表新增字段
| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `include_daughters` | INTEGER | 0 | 族谱树是否展示女儿支系（0=不展示, 1=展示） |
| `include_spouses` | INTEGER | 0 | 族谱树是否展示配偶节点（0=不展示, 1=展示） |

### `family_members` 表新增字段
| 字段 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `lineage_status` | TEXT | 'main' | 世系状态：`main`(本支)、`married_out`(外嫁)、`uxorilocal`(招赘)、`adopted`(过继) |
| `marriage_info` | TEXT | '' | 婚姻信息 JSON：`{location, spouse_family, spouse_father, notes}` |

---

## 实施步骤（共 14 步）

### 阶段一：数据库 (2 步)

- [ ] ① **db.js** — families 表新增 `include_daughters`、`include_spouses` 字段（ALTER TABLE 迁移 + 建表语句更新）
- [ ] ② **db.js** — family_members 表新增 `lineage_status`（默认'main'）、`marriage_info` 字段（ALTER TABLE 迁移 + 建表语句更新）

### 阶段二：后端控制器 (5 步)

- [ ] ③ **familyController.js** — `update` 方法的 fields 数组增加 `include_daughters`、`include_spouses`
- [ ] ④ **familyController.js** — `createFamily` 方法 INSERT 和 VALUES 增加 `include_daughters`、`include_spouses` 参数解构和写入
- [ ] ⑤ **familyController.js** — `updateMemberProfile` 方法的 strFields 数组增加 `lineage_status`、`marriage_info`
- [ ] ⑥ **familyController.js** — `approveJoin` 方法 INSERT 语句增加 `lineage_status` 字段（默认 'main'）
- [ ] ⑦ **familyController.js** — `publicDetail` 方法的 members 查询增加 `lineage_status`, `marriage_info`, `spouse_name` 字段

### 阶段三：前端设置页 (2 步)

- [ ] ⑧ **FamilySettings.vue** — 基本信息表单增加「族谱树设置」区块：`include_daughters`（女儿支系开关）、`include_spouses`（配偶节点开关）
- [ ] ⑨ **FamilySettings.vue** — `basicForm` reactive + `initForms` + `saveBasic` 适配新字段

### 阶段四：族谱树逻辑 (4 步)

- [ ] ⑩ **FamilyTree.vue** — 获取 `family.include_daughters`、`family.include_spouses` 配置，通过 provide 传给子组件；传递 `family` prop
- [ ] ⑪ **TreeNode.vue** — 子节点过滤逻辑：根据 `lineage_status` 和 `include_daughters` 配置过滤；外嫁女儿虚线边框样式（`married_out` 类）
- [ ] ⑫ **TreeNode.vue** — 配偶节点展示：当 `include_spouses=true` 且成员有配偶时，在主节点旁显示半尺寸配偶附属节点
- [ ] ⑬ **TreeNode.vue** — hover 浮层增加婚姻信息展示（嫁出地/配偶家族等）

### 阶段五：成员档案增强 (1 步)

- [ ] ⑭ **MemberProfile.vue** — 编辑表单增加「世系状态」下拉选择（本支/外嫁/招赘/过继）+ 「婚姻信息」录入区（嫁入/嫁出地、对方家族、备注）；档案详情增加世系状态标签和完整婚姻区块

---

## 数据流图

```mermaid
graph TD
    A["FamilySettings.vue: 族长设置 include_daughters / include_spouses"] --> B["familyController.update: 存入 families 表"]
    B --> C["FamilyDetail.vue: 获取 family 详情含配置"]
    C --> D["FamilyTree.vue: 读取配置，provide 给子组件"]
    D --> E["TreeNode.vue: computed children 过滤逻辑"]
    E --> F1["lineage_status=main: 正常展开子节点"]
    E --> F2["lineage_status=married_out + include_daughters=0: 显示但不展开"]
    E --> F3["lineage_status=uxorilocal: 视同 main"]
    D --> G["TreeNode.vue: include_spouses=1 时渲染配偶附属节点"]
    G --> H["配偶节点: 半尺寸、灰色边框、不可展开"]
```

## 女儿/配偶在族谱树中的视觉规则

| lineage_status | include_daughters=0 (传统) | include_daughters=1 (现代) |
|:---|:---|:---|
| `main` | 正常显示，可展开子节点 | 同左 |
| `married_out` (女) | 灰色虚线边框，**不可展开子节点** | 粉色虚线边框，可展开子节点 |
| `uxorilocal` (女招赘) | 正常显示，可展开子节点 | 同左 |
| `adopted` (过继) | 正常显示，可展开子节点 | 同左 |
| `married_out` (男) | 正常显示（男性不会嫁出） | 同左 |

配偶节点（`include_spouses=1` 时）：半尺寸、浅灰边框、斜体姓名，不参与树扩展。
