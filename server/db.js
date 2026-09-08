const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'tm.db'));

// 启用 WAL 模式提升并发性能
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// ===================== 建表 =====================

db.exec(`
  CREATE TABLE IF NOT EXISTS permissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,           -- 权限标识，如 'user:read'
    name TEXT NOT NULL,                   -- 权限名称，如 '查看用户'
    description TEXT DEFAULT '',
    group_name TEXT DEFAULT '',           -- 分组：用户管理 / 角色管理
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS roles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,            -- 角色标识，如 'admin'
    name TEXT NOT NULL,                    -- 角色名称，如 '管理员'
    description TEXT DEFAULT '',
    home_path TEXT DEFAULT '',             -- 该角色登录后默认跳转路径
    status INTEGER DEFAULT 1,             -- 1=启用 0=禁用
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS role_permissions (
    role_id INTEGER NOT NULL,
    permission_id INTEGER NOT NULL,
    PRIMARY KEY (role_id, permission_id),
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,               -- bcrypt hash
    nickname TEXT DEFAULT '',
    email TEXT DEFAULT '',
    avatar TEXT DEFAULT '',
    status INTEGER DEFAULT 1,             -- 1=启用 0=禁用
    role_id INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE SET NULL
  );

  -- 登录日志
  CREATE TABLE IF NOT EXISTS login_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    ip TEXT DEFAULT '',
    login_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  -- 家族主表
  CREATE TABLE IF NOT EXISTS families (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    surname TEXT DEFAULT '',                -- 姓氏（如：李、王、张）
    region TEXT DEFAULT '',                  -- 地区（如：山东济南、广东梅州）
    hall_name TEXT DEFAULT '',               -- 堂号（如：陇西堂、太原堂）
    ancestral_home TEXT DEFAULT '',          -- 郡望（如：陇西郡、颍川郡）
    generation_poem TEXT DEFAULT '',         -- 字辈谱（辈分排行诗）
    founding_ancestor TEXT DEFAULT '',       -- 始迁祖姓名
    migrated_from TEXT DEFAULT '',           -- 迁出地（如：福建莆田）
    migration_time TEXT DEFAULT '',          -- 迁入时间（如：南宋绍兴年间）
    branch_name TEXT DEFAULT '',             -- 房系分支（如：长房、二房）
    description TEXT DEFAULT '',
    introduction TEXT DEFAULT '',
    history TEXT DEFAULT '',
    development TEXT DEFAULT '',
    family_rules TEXT DEFAULT '',
    owner_id INTEGER NOT NULL,
    avatar TEXT DEFAULT '',
    max_members INTEGER DEFAULT 100,
    join_mode TEXT DEFAULT 'approval',
    balance REAL DEFAULT 0.0,
    include_daughters INTEGER DEFAULT 0,     -- 族谱树是否展示女儿支系
    include_spouses INTEGER DEFAULT 0,       -- 族谱树是否展示配偶节点
    status INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (owner_id) REFERENCES users(id)
  );

  -- 家族成员表（user_id 可为 NULL，支持无账号族谱成员）
  CREATE TABLE IF NOT EXISTS family_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL,
    user_id INTEGER DEFAULT NULL,
    parent_id INTEGER DEFAULT NULL,          -- 父节点成员ID，构建族谱树
    generation TEXT DEFAULT '',               -- 世代（如：始祖、二世、三世...）
    gender TEXT DEFAULT '',                    -- 性别：male / female
    real_name TEXT DEFAULT '',                 -- 真实姓名（族名）
    style_name TEXT DEFAULT '',                -- 字
    alias TEXT DEFAULT '',                      -- 号
    sibling_rank INTEGER DEFAULT 0,            -- 兄弟排行
    birth_date TEXT DEFAULT '',                -- 生辰
    death_date TEXT DEFAULT '',                -- 忌日
    burial_location TEXT DEFAULT '',           -- 墓地地址
    burial_lat REAL DEFAULT NULL,              -- 墓地纬度
    burial_lng REAL DEFAULT NULL,              -- 墓地经度
    phone TEXT DEFAULT '',                     -- 电话
    wechat TEXT DEFAULT '',                    -- 微信号
    qq TEXT DEFAULT '',                        -- QQ号
    address TEXT DEFAULT '',                   -- 现住址
    education TEXT DEFAULT '',                 -- 学历/功名
    occupation TEXT DEFAULT '',                -- 职业
    biography TEXT DEFAULT '',                 -- 个人传记
    spouse_name TEXT DEFAULT '',               -- 配偶姓名
    spouse_info TEXT DEFAULT '',               -- 配偶详情（JSON）
    lineage_status TEXT DEFAULT 'main',        -- 世系状态：main/married_out/uxorilocal/adopted
    marriage_info TEXT DEFAULT '',             -- 婚姻信息 JSON
    position TEXT DEFAULT 'member',
    contribution INTEGER DEFAULT 0,
    joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (parent_id) REFERENCES family_members(id) ON DELETE SET NULL
  );

  -- 家族申请表（加入申请 + 创建申请）
  CREATE TABLE IF NOT EXISTS family_applications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER,
    user_id INTEGER NOT NULL,
    message TEXT DEFAULT '',
    detail TEXT DEFAULT '',
    type TEXT DEFAULT 'join',
    status TEXT DEFAULT 'pending',
    reviewed_by INTEGER,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    reviewed_at DATETIME,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (reviewed_by) REFERENCES users(id)
  );

  -- 家族财务表
  CREATE TABLE IF NOT EXISTS family_finance (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    amount REAL NOT NULL,
    category TEXT DEFAULT '',
    description TEXT DEFAULT '',
    operator_id INTEGER NOT NULL,
    balance_before REAL DEFAULT 0.0,
    balance_after REAL DEFAULT 0.0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (operator_id) REFERENCES users(id)
  );

  -- 家族公告表
  CREATE TABLE IF NOT EXISTS family_announcements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    content TEXT DEFAULT '',
    publisher_id INTEGER NOT NULL,
    is_pinned INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (publisher_id) REFERENCES users(id)
  );

  -- 家族邀请表
  CREATE TABLE IF NOT EXISTS family_invites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL,
    code TEXT NOT NULL UNIQUE,
    created_by INTEGER NOT NULL,
    max_uses INTEGER DEFAULT 0,
    use_count INTEGER DEFAULT 0,
    expires_at DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  -- 家族操作日志
  CREATE TABLE IF NOT EXISTS family_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    family_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    action TEXT NOT NULL,
    target_user_id INTEGER,
    detail TEXT DEFAULT '',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (target_user_id) REFERENCES users(id)
  );
`);

// ===================== 数据库迁移（兼容已有数据库） =====================

// families 表：补充 surname, region 列
try { db.exec(`ALTER TABLE families ADD COLUMN surname TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE families ADD COLUMN region TEXT DEFAULT ''`); } catch {}

// families 表：补充广东宗族字段（堂号/郡望/字辈谱/始迁祖/迁出地/迁入时间/房系）
try { db.exec(`ALTER TABLE families ADD COLUMN hall_name TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE families ADD COLUMN ancestral_home TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE families ADD COLUMN generation_poem TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE families ADD COLUMN founding_ancestor TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE families ADD COLUMN migrated_from TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE families ADD COLUMN migration_time TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE families ADD COLUMN branch_name TEXT DEFAULT ''`); } catch {}

// family_members 表：补充 parent_id, generation, gender 列
try { db.exec(`ALTER TABLE family_members ADD COLUMN parent_id INTEGER DEFAULT NULL`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN generation TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN gender TEXT DEFAULT ''`); } catch {}

// families 表：补充 include_daughters, include_spouses 列
try { db.exec(`ALTER TABLE families ADD COLUMN include_daughters INTEGER DEFAULT 0`); } catch {}
try { db.exec(`ALTER TABLE families ADD COLUMN include_spouses INTEGER DEFAULT 0`); } catch {}

// family_members 表：补充 lineage_status, marriage_info 列
try { db.exec(`ALTER TABLE family_members ADD COLUMN lineage_status TEXT DEFAULT 'main'`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN marriage_info TEXT DEFAULT ''`); } catch {}

// family_members 表：补充个人档案字段（族名/字/号/排行/生辰/忌日/墓地/学历/职业/传记/配偶）
try { db.exec(`ALTER TABLE family_members ADD COLUMN real_name TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN style_name TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN alias TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN sibling_rank INTEGER DEFAULT 0`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN birth_date TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN death_date TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN burial_location TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN education TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN occupation TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN biography TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN spouse_name TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN spouse_info TEXT DEFAULT ''`); } catch {}

// family_members 表：联系方式 + 墓地定位 + 住址
try { db.exec(`ALTER TABLE family_members ADD COLUMN phone TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN wechat TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN qq TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN address TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN burial_lat REAL DEFAULT NULL`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN burial_lng REAL DEFAULT NULL`); } catch {}

// family_members 表：字辈字符 + 世代序号（基于家族 generation_poem 推算）
try { db.exec(`ALTER TABLE family_members ADD COLUMN generation_char TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE family_members ADD COLUMN generation_order INTEGER DEFAULT 0`); } catch {}

// family_members 表：user_id 约束从 NOT NULL UNIQUE 变更为可空（支持无账号族谱成员）
const needMigrateUserFK = db.prepare("PRAGMA table_info('family_members')").all()
  .some(col => col.name === 'user_id' && col.notnull === 1);
if (needMigrateUserFK) {
  db.pragma('foreign_keys = OFF');
  db.exec(`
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
      burial_lat REAL DEFAULT NULL,
      burial_lng REAL DEFAULT NULL,
      phone TEXT DEFAULT '',
      wechat TEXT DEFAULT '',
      qq TEXT DEFAULT '',
      address TEXT DEFAULT '',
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
      FOREIGN KEY (parent_id) REFERENCES family_members_new(id) ON DELETE SET NULL
    );
    INSERT INTO family_members_new SELECT * FROM family_members;
    DROP TABLE family_members;
    ALTER TABLE family_members_new RENAME TO family_members;
    CREATE INDEX IF NOT EXISTS idx_fm_family ON family_members(family_id);
    CREATE INDEX IF NOT EXISTS idx_fm_user ON family_members(user_id);
    CREATE INDEX IF NOT EXISTS idx_fm_parent ON family_members(parent_id);
  `);
  db.pragma('foreign_keys = ON');
  console.log('[DB] 已迁移 family_members.user_id → 可空');
}

// family_members 表：修复空 position（兼容旧数据）
try { db.exec(`ALTER TABLE family_members ADD COLUMN position TEXT DEFAULT 'member'`); } catch {}
// 将空的 position 统一设为 'member'
const fixedPositions = db.prepare(
  "UPDATE family_members SET position = 'member' WHERE position IS NULL OR position = ''"
).run();
if (fixedPositions.changes > 0) {
  console.log(`[DB] 已修复 ${fixedPositions.changes} 条成员的空白 position → member`);
}
// 将族长（family.owner_id 对应成员）的 position 设为 'owner'
const fixedOwners = db.prepare(`
  UPDATE family_members SET position = 'owner'
  WHERE id IN (
    SELECT fm.id FROM family_members fm
    JOIN families f ON f.id = fm.family_id AND f.owner_id = fm.user_id
  )
  AND (position IS NULL OR position = '' OR position = 'member')
`).run();
if (fixedOwners.changes > 0) {
  console.log(`[DB] 已修复 ${fixedOwners.changes} 条族长的 position → owner`);
}

// family_invites 表：若不存在则创建（幂等，兼容已有数据库）
db.exec(`CREATE TABLE IF NOT EXISTS family_invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  family_id INTEGER NOT NULL,
  code TEXT NOT NULL UNIQUE,
  created_by INTEGER NOT NULL,
  max_uses INTEGER DEFAULT 0,
  use_count INTEGER DEFAULT 0,
  expires_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id)
)`);
console.log('[DB] family_invites 表已就绪');

// ===================== 仓储模块建表 =====================

db.exec(`CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  description TEXT DEFAULT '',
  location TEXT DEFAULT '',
  owner_id INTEGER NOT NULL,
  status INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (owner_id) REFERENCES users(id)
)`);
console.log('[DB] warehouses 表已就绪');

db.exec(`CREATE TABLE IF NOT EXISTS warehouse_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE
)`);
console.log('[DB] warehouse_categories 表已就绪');

// ---------- 四表分离：品牌表（全局） ----------
db.exec(`CREATE TABLE IF NOT EXISTS warehouse_brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  logo_url TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);
console.log('[DB] warehouse_brands 表已就绪');

// ---------- 产品目录表（全局，不绑定仓库） ----------
db.exec(`CREATE TABLE IF NOT EXISTS warehouse_products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER,
  category_id INTEGER,
  name TEXT NOT NULL,
  model TEXT DEFAULT '',
  spec TEXT DEFAULT '',
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  unit TEXT DEFAULT '件',
  measure_type TEXT DEFAULT 'count',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (brand_id) REFERENCES warehouse_brands(id) ON DELETE SET NULL,
  FOREIGN KEY (category_id) REFERENCES warehouse_categories(id) ON DELETE SET NULL
)`);
console.log('[DB] warehouse_products 表已就绪');

// 迁移：移除 warehouse_products 的 warehouse_id（产品改为全局）
try {
  const hasCol = db.prepare("PRAGMA table_info(warehouse_products)").all().find(c => c.name === 'warehouse_id');
  if (hasCol) {
    console.log('[DB] 检测到 warehouse_products.warehouse_id 列，开始迁移...');
    db.exec(`
      CREATE TABLE warehouse_products_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        brand_id INTEGER,
        category_id INTEGER,
        name TEXT NOT NULL,
        model TEXT DEFAULT '',
        spec TEXT DEFAULT '',
        description TEXT DEFAULT '',
        image_url TEXT DEFAULT '',
        unit TEXT DEFAULT '件',
        measure_type TEXT DEFAULT 'count',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (brand_id) REFERENCES warehouse_brands(id) ON DELETE SET NULL,
        FOREIGN KEY (category_id) REFERENCES warehouse_categories(id) ON DELETE SET NULL
      );
      INSERT INTO warehouse_products_new (id, brand_id, category_id, name, model, spec, description, image_url, unit, measure_type, created_at)
        SELECT id, brand_id, category_id, name, model, spec, description, image_url, unit, measure_type, created_at FROM warehouse_products;
      DROP TABLE warehouse_products;
      ALTER TABLE warehouse_products_new RENAME TO warehouse_products;
    `);
    console.log('[DB] warehouse_products 已迁移为全局表（移除 warehouse_id）');
  }
} catch (e) {
  console.error('[DB] warehouse_products 迁移失败:', e.message);
}

// ---------- 产品参数表（动态键值对，支持不同品类有不同参数） ----------
db.exec(`CREATE TABLE IF NOT EXISTS warehouse_product_params (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  param_key TEXT NOT NULL,
  param_value TEXT DEFAULT '',
  sort_order INTEGER DEFAULT 0,
  FOREIGN KEY (product_id) REFERENCES warehouse_products(id) ON DELETE CASCADE
)`);
console.log('[DB] warehouse_product_params 表已就绪');

db.exec(`CREATE TABLE IF NOT EXISTS warehouse_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  category_id INTEGER,
  name TEXT NOT NULL,
  code TEXT DEFAULT '',
  description TEXT DEFAULT '',
  quantity REAL DEFAULT 1,
  unit TEXT DEFAULT '件',
  location TEXT DEFAULT '',
  status TEXT DEFAULT 'normal',
  value REAL DEFAULT 0,
  acquired_date TEXT DEFAULT '',
  keeper_name TEXT DEFAULT '',
  remarks TEXT DEFAULT '',
  created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES warehouse_categories(id) ON DELETE SET NULL,
  FOREIGN KEY (created_by) REFERENCES users(id)
)`);
console.log('[DB] warehouse_items 表已就绪');

// ---------- 仓储升级：为 warehouse_items 添加新字段 ----------
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN barcode TEXT DEFAULT ''`); console.log('[DB] warehouse_items.barcode 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN min_stock REAL DEFAULT 0`); console.log('[DB] warehouse_items.min_stock 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN sub_unit TEXT DEFAULT ''`); console.log('[DB] warehouse_items.sub_unit 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN sub_unit_ratio REAL DEFAULT 1`); console.log('[DB] warehouse_items.sub_unit_ratio 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN shelf_no TEXT DEFAULT ''`); console.log('[DB] warehouse_items.shelf_no 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN tracking_mode TEXT DEFAULT 'quantity'`); console.log('[DB] warehouse_items.tracking_mode 已添加'); } catch (e) { /* 已存在 */ }

// ---------- 仓储升级：产品信息字段 ----------
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN brand TEXT DEFAULT ''`); console.log('[DB] warehouse_items.brand 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN model TEXT DEFAULT ''`); console.log('[DB] warehouse_items.model 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN spec TEXT DEFAULT ''`); console.log('[DB] warehouse_items.spec 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN image_url TEXT DEFAULT ''`); console.log('[DB] warehouse_items.image_url 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN measure_type TEXT DEFAULT 'count'`); console.log('[DB] warehouse_items.measure_type 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_items ADD COLUMN product_id INTEGER`); console.log('[DB] warehouse_items.product_id 已添加'); } catch (e) { /* 已存在 */ }

// ---------- 仓储升级：逐件资产表（每件物品唯一条码） ----------
db.exec(`CREATE TABLE IF NOT EXISTS warehouse_asset_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  asset_barcode TEXT NOT NULL,
  status TEXT DEFAULT 'in' CHECK(status IN ('in','out','damaged','lost','reserved')),
  shelf_no TEXT DEFAULT '',
  remark TEXT DEFAULT '',
  last_record_id INTEGER,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE CASCADE,
  UNIQUE(warehouse_id, asset_barcode)
)`);
console.log('[DB] warehouse_asset_items 表已就绪');

// ---------- 仓储升级：warehouse_asset_items 添加新字段 ----------
try { db.exec(`ALTER TABLE warehouse_asset_items ADD COLUMN last_record_id INTEGER`); console.log('[DB] warehouse_asset_items.last_record_id 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_asset_items ADD COLUMN install_location TEXT DEFAULT ''`); console.log('[DB] warehouse_asset_items.install_location 已添加'); } catch (e) { /* 已存在 */ }

db.exec(`CREATE TABLE IF NOT EXISTS warehouse_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  type TEXT NOT NULL,
  quantity REAL NOT NULL,
  before_quantity REAL DEFAULT 0,
  after_quantity REAL DEFAULT 0,
  description TEXT DEFAULT '',
  operator_id INTEGER NOT NULL,
  target_person TEXT DEFAULT '',
  barcode TEXT DEFAULT '',
  remark TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id)
)`);
console.log('[DB] warehouse_records 表已就绪');

// ---------- 仓储升级：为 warehouse_records 添加新字段 ----------
try { db.exec(`ALTER TABLE warehouse_records ADD COLUMN barcode TEXT DEFAULT ''`); console.log('[DB] warehouse_records.barcode 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_records ADD COLUMN remark TEXT DEFAULT ''`); console.log('[DB] warehouse_records.remark 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_records ADD COLUMN source_type TEXT DEFAULT ''`); console.log('[DB] warehouse_records.source_type 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_records ADD COLUMN batch_no TEXT DEFAULT ''`); console.log('[DB] warehouse_records.batch_no 已添加'); } catch (e) { /* 已存在 */ }

// ---------- 仓储升级：批次管理表 ----------
db.exec(`CREATE TABLE IF NOT EXISTS warehouse_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  batch_no TEXT NOT NULL,
  quantity REAL DEFAULT 0,
  unit TEXT DEFAULT '件',
  production_date TEXT DEFAULT '',
  expiry_date TEXT DEFAULT '',
  remark TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE CASCADE
)`);
console.log('[DB] warehouse_batches 表已就绪');

// ---------- 仓储升级：warehouse_batches 添加 unit_price ----------
try { db.exec(`ALTER TABLE warehouse_batches ADD COLUMN unit_price REAL DEFAULT 0`); console.log('[DB] warehouse_batches.unit_price 已添加'); } catch (e) { /* 已存在 */ }

// ---------- 登录路由架构：roles 表添加 home_path ----------
try { db.exec(`ALTER TABLE roles ADD COLUMN home_path TEXT DEFAULT ''`); console.log('[DB] roles.home_path 已添加'); } catch (e) { /* 已存在 */ }

// ---------- 仓储升级：出入库单据架构 ----------
// 单据头
db.exec(`CREATE TABLE IF NOT EXISTS warehouse_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  order_no TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL CHECK(type IN ('in','out')),
  source_type TEXT DEFAULT '',
  source_ref TEXT DEFAULT '',
  target_person TEXT DEFAULT '',
  operator_id INTEGER NOT NULL,
  status TEXT DEFAULT 'confirmed' CHECK(status IN ('draft','confirmed','cancelled')),
  remark TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id)
)`);
console.log('[DB] warehouse_orders 表已就绪');

// 单据明细行
db.exec(`CREATE TABLE IF NOT EXISTS warehouse_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  item_id INTEGER NOT NULL,
  asset_barcode TEXT DEFAULT '',
  quantity REAL NOT NULL DEFAULT 0,
  unit_price REAL DEFAULT 0,
  remark TEXT DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES warehouse_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE CASCADE
)`);
console.log('[DB] warehouse_order_items 表已就绪');

// ---------- 采购管理模块建表 ----------

// 供应商表
db.exec(`CREATE TABLE IF NOT EXISTS purchase_suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_person TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  email TEXT DEFAULT '',
  address TEXT DEFAULT '',
  remark TEXT DEFAULT '',
  status INTEGER DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
)`);
console.log('[DB] purchase_suppliers 表已就绪');

// 采购订单表
db.exec(`CREATE TABLE IF NOT EXISTS purchase_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  order_no TEXT NOT NULL UNIQUE,
  supplier_id INTEGER,
  status TEXT DEFAULT 'draft' CHECK(status IN ('draft','pending','partial_received','received','cancelled')),
  expected_date TEXT DEFAULT '',
  operator_id INTEGER NOT NULL,
  total_amount REAL DEFAULT 0,
  remark TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (supplier_id) REFERENCES purchase_suppliers(id) ON DELETE SET NULL,
  FOREIGN KEY (operator_id) REFERENCES users(id)
)`);
console.log('[DB] purchase_orders 表已就绪');

// 采购订单明细行
db.exec(`CREATE TABLE IF NOT EXISTS purchase_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  product_id INTEGER,
  item_id INTEGER,
  quantity REAL NOT NULL DEFAULT 0,
  received_quantity REAL DEFAULT 0,
  unit_price REAL DEFAULT 0,
  unit TEXT DEFAULT '件',
  remark TEXT DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES warehouse_products(id) ON DELETE SET NULL,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE SET NULL
)`);
console.log('[DB] purchase_order_items 表已就绪');

// ---------- 采购升级：明细行增加 tracking_mode ----------
try { db.exec(`ALTER TABLE purchase_order_items ADD COLUMN tracking_mode TEXT DEFAULT ''`); console.log('[DB] purchase_order_items.tracking_mode 已添加'); } catch (e) { /* 已存在 */ }

// ---------- 仓库入库联动采购单：warehouse_order_items 增加 po_item_id ----------
try { db.exec(`ALTER TABLE warehouse_order_items ADD COLUMN po_item_id INTEGER`); console.log('[DB] warehouse_order_items.po_item_id 已添加'); } catch (e) { /* 已存在 */ }

// ---------- 仓库入库联动出库单（借调入/迁移）：warehouse_order_items 增加 out_order_item_id + linked_in_quantity ----------
try { db.exec(`ALTER TABLE warehouse_order_items ADD COLUMN out_order_item_id INTEGER`); console.log('[DB] warehouse_order_items.out_order_item_id 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_order_items ADD COLUMN linked_in_quantity REAL DEFAULT 0`); console.log('[DB] warehouse_order_items.linked_in_quantity 已添加'); } catch (e) { /* 已存在 */ }

// ---------- 仓储升级：四表分离 — 旧数据自动迁移 ----------
(function migrateToFourTable() {
  try {
    // 检查是否需要迁移（有 product_id 为 NULL 的旧数据）
    const needMigrate = db.prepare(
      `SELECT COUNT(*) as cnt FROM warehouse_items WHERE product_id IS NULL`
    ).get()?.cnt || 0;
    if (needMigrate === 0) {
      console.log('[DB] 无需迁移，所有物品已关联 product_id');
      return;
    }
    console.log(`[DB] 检测到 ${needMigrate} 条旧数据需迁移到四表结构...`);

    // 步骤1：提取并插入品牌
    const brands = db.prepare(
      `SELECT DISTINCT brand FROM warehouse_items WHERE brand IS NOT NULL AND brand != '' AND product_id IS NULL`
    ).all();
    const insertBrand = db.prepare(`INSERT OR IGNORE INTO warehouse_brands (name) VALUES (?)`);
    for (const b of brands) {
      insertBrand.run(b.brand);
    }
    console.log(`[DB] 已迁移 ${brands.length} 个品牌`);

    // 步骤2：为每个未关联的物品创建对应的 product（barcode 属于个体 item，不属于产品型号）
    const items = db.prepare(`
      SELECT id, warehouse_id, category_id, name, brand, model, spec, description, image_url, unit, measure_type
      FROM warehouse_items WHERE product_id IS NULL
    `).all();

    const insertProduct = db.prepare(`
      INSERT INTO warehouse_products (brand_id, category_id, name, model, spec, description, image_url, unit, measure_type)
      VALUES ((SELECT id FROM warehouse_brands WHERE name = ?), ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const updateItem = db.prepare(`UPDATE warehouse_items SET product_id = ? WHERE id = ?`);

    let migrated = 0;
    for (const item of items) {
      const result = insertProduct.run(
        item.brand || '', item.category_id, item.name, item.model || '',
        item.spec || '', item.description || '', item.image_url || '',
        item.unit || '件', item.measure_type || 'count'
      );
      updateItem.run(result.lastInsertRowid, item.id);
      migrated++;
    }
    console.log(`[DB] 四表分离迁移完成：${migrated} 条物品 → ${migrated} 条产品`);
  } catch (e) {
    console.error('[DB] 四表分离迁移失败:', e.message);
  }
})();

// ===================== 聊天模块建表 =====================

// 会话表（群聊 / 私聊）
db.exec(`CREATE TABLE IF NOT EXISTS chat_conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL DEFAULT 'group',
  family_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  avatar TEXT DEFAULT '',
  description TEXT DEFAULT '',
  last_message TEXT DEFAULT '',
  last_message_at DATETIME,
  created_by INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (created_by) REFERENCES users(id)
)`);
console.log('[DB] chat_conversations 表已就绪');

// 会话成员表
db.exec(`CREATE TABLE IF NOT EXISTS chat_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  role TEXT DEFAULT 'member',
  nickname_override TEXT DEFAULT '',
  joined_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(conversation_id, user_id),
  FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)`);
console.log('[DB] chat_participants 表已就绪');

// 消息表
db.exec(`CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  sender_id INTEGER NOT NULL,
  content TEXT DEFAULT '',
  msg_type TEXT DEFAULT 'text',
  reply_to INTEGER DEFAULT NULL,
  extra TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reply_to) REFERENCES chat_messages(id) ON DELETE SET NULL
)`);
try { db.exec('CREATE INDEX IF NOT EXISTS idx_cmsg_conv ON chat_messages(conversation_id, created_at)'); } catch {}
try { db.exec('CREATE INDEX IF NOT EXISTS idx_cmsg_sender ON chat_messages(sender_id)'); } catch {}
console.log('[DB] chat_messages 表已就绪');

// 已读回执表
db.exec(`CREATE TABLE IF NOT EXISTS chat_read_receipts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  conversation_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  last_read_message_id INTEGER DEFAULT 0,
  read_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(conversation_id, user_id),
  FOREIGN KEY (conversation_id) REFERENCES chat_conversations(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (last_read_message_id) REFERENCES chat_messages(id) ON DELETE SET NULL
)`);
console.log('[DB] chat_read_receipts 表已就绪');

// ==================== 销售模块 ====================
db.exec(`CREATE TABLE IF NOT EXISTS sales_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,
  order_no TEXT NOT NULL UNIQUE,
  customer_name TEXT DEFAULT '',
  status TEXT DEFAULT 'draft',
  total_amount REAL DEFAULT 0,
  expected_date TEXT DEFAULT '',
  operator_id INTEGER,
  remark TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  FOREIGN KEY (operator_id) REFERENCES users(id)
)`);
console.log('[DB] sales_orders 表已就绪');

db.exec(`CREATE TABLE IF NOT EXISTS sales_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  product_id INTEGER,
  item_id INTEGER,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL DEFAULT 0,
  unit TEXT DEFAULT '',
  shipped_quantity REAL DEFAULT 0,
  remark TEXT DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES sales_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES warehouse_products(id) ON DELETE SET NULL,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE SET NULL
)`);
console.log('[DB] sales_order_items 表已就绪');

// ---------- warehouse_order_items 增加 so_item_id（销售单联动） ----------
try { db.exec(`ALTER TABLE warehouse_order_items ADD COLUMN so_item_id INTEGER`); console.log('[DB] warehouse_order_items.so_item_id 已添加'); } catch (e) { /* 已存在 */ }

// ==================== 商城模块建表 ====================

// warehouse_products 扩展商城字段
try { db.exec(`ALTER TABLE warehouse_products ADD COLUMN sale_price REAL DEFAULT 0`); console.log('[DB] warehouse_products.sale_price 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_products ADD COLUMN on_shelf INTEGER DEFAULT 0`); console.log('[DB] warehouse_products.on_shelf 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_products ADD COLUMN shop_sort_order INTEGER DEFAULT 0`); console.log('[DB] warehouse_products.shop_sort_order 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE warehouse_products ADD COLUMN shop_description TEXT DEFAULT ''`); console.log('[DB] warehouse_products.shop_description 已添加'); } catch (e) { /* 已存在 */ }

// 购物车
db.exec(`CREATE TABLE IF NOT EXISTS shop_cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  quantity REAL NOT NULL DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES warehouse_products(id) ON DELETE CASCADE,
  UNIQUE(user_id, product_id)
)`);
console.log('[DB] shop_cart_items 表已就绪');

// 商城订单
db.exec(`CREATE TABLE IF NOT EXISTS shop_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_no TEXT NOT NULL UNIQUE,
  user_id INTEGER NOT NULL,
  sales_order_id INTEGER,
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending','confirmed','shipped','completed','cancelled')),
  receiver_name TEXT DEFAULT '',
  receiver_phone TEXT DEFAULT '',
  receiver_address TEXT DEFAULT '',
  total_amount REAL DEFAULT 0,
  remark TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (sales_order_id) REFERENCES sales_orders(id) ON DELETE SET NULL
)`);
console.log('[DB] shop_orders 表已就绪');

// 商城订单明细
db.exec(`CREATE TABLE IF NOT EXISTS shop_order_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  product_id INTEGER,
  item_id INTEGER,
  quantity REAL NOT NULL DEFAULT 1,
  unit_price REAL DEFAULT 0,
  unit TEXT DEFAULT '件',
  remark TEXT DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES shop_orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES warehouse_products(id) ON DELETE SET NULL,
  FOREIGN KEY (item_id) REFERENCES warehouse_items(id) ON DELETE SET NULL
)`);
console.log('[DB] shop_order_items 表已就绪');

// ---------- 商城升级：支付字段 ----------
try { db.exec(`ALTER TABLE shop_orders ADD COLUMN payment_status TEXT DEFAULT 'unpaid'`); console.log('[DB] shop_orders.payment_status 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE shop_orders ADD COLUMN payment_method TEXT DEFAULT ''`); console.log('[DB] shop_orders.payment_method 已添加'); } catch (e) { /* 已存在 */ }
try { db.exec(`ALTER TABLE shop_orders ADD COLUMN payment_time DATETIME`); console.log('[DB] shop_orders.payment_time 已添加'); } catch (e) { /* 已存在 */ }

// ==================== 商城客服模块建表 ====================

// 客服会话表
db.exec(`CREATE TABLE IF NOT EXISTS shop_cs_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  agent_id INTEGER,
  status TEXT DEFAULT 'waiting' CHECK(status IN ('waiting','active','closed','cancelled')),
  subject TEXT DEFAULT '',
  source TEXT DEFAULT 'shop_home' CHECK(source IN ('shop_home','order_detail')),
  order_id INTEGER,
  last_message TEXT DEFAULT '',
  last_message_at DATETIME,
  customer_unread INTEGER DEFAULT 0,
  agent_unread INTEGER DEFAULT 0,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  closed_at DATETIME,
  FOREIGN KEY (customer_id) REFERENCES users(id),
  FOREIGN KEY (agent_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (order_id) REFERENCES shop_orders(id) ON DELETE SET NULL
)`);
console.log('[DB] shop_cs_sessions 表已就绪');

// 客服消息表
db.exec(`CREATE TABLE IF NOT EXISTS shop_cs_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL,
  sender_id INTEGER NOT NULL,
  sender_role TEXT DEFAULT 'customer' CHECK(sender_role IN ('customer','agent')),
  content TEXT NOT NULL,
  msg_type TEXT DEFAULT 'text' CHECK(msg_type IN ('text','system')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (session_id) REFERENCES shop_cs_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (sender_id) REFERENCES users(id)
)`);
try { db.exec('CREATE INDEX IF NOT EXISTS idx_scs_msg_session ON shop_cs_messages(session_id, created_at)'); } catch {}
console.log('[DB] shop_cs_messages 表已就绪');

// ==================== 相亲广场模块建表 ====================

// 相亲档案：用户主动开通，展示用于相亲的信息（族谱隐私字段不在此处暴露）
db.exec(`CREATE TABLE IF NOT EXISTS match_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  family_id INTEGER NOT NULL,
  name TEXT DEFAULT '',                 -- 展示名（族名或化名）
  gender TEXT DEFAULT '',               -- 本人性别 male/female
  birth_date TEXT DEFAULT '',           -- 出生日期（YYYY-MM-DD 或 YYYY），用于计算年龄
  height_cm INTEGER,
  education TEXT DEFAULT '',            -- 学历
  occupation TEXT DEFAULT '',           -- 职业
  city TEXT DEFAULT '',                 -- 现居城市
  hometown TEXT DEFAULT '',             -- 家乡（与家族地区对应）
  introduce TEXT DEFAULT '',            -- 自我介绍
  target_gender TEXT DEFAULT 'any',     -- 想找：male/female/any
  target_min_age INTEGER DEFAULT 0,
  target_max_age INTEGER DEFAULT 100,
  status INTEGER DEFAULT 1,             -- 1=开放 0=下架
  opened_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE
)`);
console.log('[DB] match_profiles 表已就绪');

// 相亲互赞（一方点"感兴趣"；双方都有记录即视为匹配）
db.exec(`CREATE TABLE IF NOT EXISTS match_likes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user_id INTEGER NOT NULL,
  to_user_id INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (from_user_id, to_user_id),
  FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
)`);
try { db.exec('CREATE INDEX IF NOT EXISTS idx_match_likes_to ON match_likes(to_user_id)'); } catch {}
console.log('[DB] match_likes 表已就绪');

// 拉黑（互相不可见/不可赞）
db.exec(`CREATE TABLE IF NOT EXISTS match_blocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_user_id INTEGER NOT NULL,
  to_user_id INTEGER NOT NULL,
  reason TEXT DEFAULT '',
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (from_user_id, to_user_id),
  FOREIGN KEY (from_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (to_user_id) REFERENCES users(id) ON DELETE CASCADE
)`);
console.log('[DB] match_blocks 表已就绪');

// 举报记录（防骚扰，由管理员/族长处理，先做记录）
db.exec(`CREATE TABLE IF NOT EXISTS match_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_id INTEGER NOT NULL,
  target_user_id INTEGER NOT NULL,
  reason TEXT DEFAULT '',
  detail TEXT DEFAULT '',
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending','processed','dismissed')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE
)`);
console.log('[DB] match_reports 表已就绪');

// ==================== 相亲评价（Phase 2） ====================

// 同族评价：同族成员对本族相亲档案的品行评价（一人一评；可被族长/长老核实背书）
db.exec(`CREATE TABLE IF NOT EXISTS match_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  target_user_id INTEGER NOT NULL,          -- 被评价的族人（同族相亲档案主人）
  reviewer_id INTEGER NOT NULL,             -- 评价者（须与被评价者同族）
  family_id INTEGER NOT NULL,
  rating INTEGER DEFAULT 5,                 -- 1-5 分
  tags TEXT DEFAULT '[]',                   -- JSON 标签数组（白名单）
  comment TEXT DEFAULT '',
  endorsed_by INTEGER,                      -- 族长/长老核实背书人
  endorsed_at DATETIME,
  appealed INTEGER DEFAULT 0,               -- 被评价人是否已申诉
  status INTEGER DEFAULT 1,                 -- 1=有效 0=已删除
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (target_user_id, reviewer_id),
  FOREIGN KEY (target_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE CASCADE,
  FOREIGN KEY (endorsed_by) REFERENCES users(id)
)`);
try { db.exec('CREATE INDEX IF NOT EXISTS idx_match_rev_target ON match_reviews(target_user_id, status)'); } catch {}
console.log('[DB] match_reviews 表已就绪');

// ==================== 相亲模块增强（Phase 3） ====================

// match_profiles 增加"家长严选"字段（家长为成年子女代发档案）
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN is_parent INTEGER DEFAULT 0`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN child_user_id INTEGER`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN child_name TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN child_birth_date TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN child_relation TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN child_consent INTEGER DEFAULT 0`); } catch {}

// 相亲档案：媒体与深度资料（个人展示/三观/相亲要求等）
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN photos TEXT DEFAULT '[]'`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN audio_url TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN video_url TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN hobbies TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN showcase TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN worldview TEXT DEFAULT ''`); } catch {}
try { db.exec(`ALTER TABLE match_profiles ADD COLUMN partner_reqs TEXT DEFAULT ''`); } catch {}

// 跨族联谊活动
db.exec(`CREATE TABLE IF NOT EXISTS match_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id INTEGER NOT NULL,
  family_id INTEGER,
  creator_family_name TEXT DEFAULT '',
  title TEXT NOT NULL,
  city TEXT DEFAULT '',
  address TEXT DEFAULT '',
  starts_at TEXT DEFAULT '',
  duration_min INTEGER DEFAULT 120,
  capacity INTEGER DEFAULT 40,
  description TEXT DEFAULT '',
  status TEXT DEFAULT 'open' CHECK(status IN ('open','closed')),
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (family_id) REFERENCES families(id) ON DELETE SET NULL
)`);
console.log('[DB] match_events 表已就绪');

// 活动报名
db.exec(`CREATE TABLE IF NOT EXISTS match_event_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (event_id, user_id),
  FOREIGN KEY (event_id) REFERENCES match_events(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
)`);
try { db.exec('CREATE INDEX IF NOT EXISTS idx_mep_user ON match_event_participants(user_id)'); } catch {}
console.log('[DB] match_event_participants 表已就绪');

// 喜事闭环：互赞匹配 → 订婚登记 → 双方确认 → 发布联姻喜讯
db.exec(`CREATE TABLE IF NOT EXISTS match_unions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_a INTEGER NOT NULL,
  user_b INTEGER NOT NULL,
  status TEXT DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled')),
  requested_by INTEGER NOT NULL,
  confirmed_by INTEGER,
  announced_at DATETIME,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_a, user_b),
  FOREIGN KEY (user_a) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (user_b) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (requested_by) REFERENCES users(id),
  FOREIGN KEY (confirmed_by) REFERENCES users(id)
)`);
try { db.exec('CREATE INDEX IF NOT EXISTS idx_match_union_b ON match_unions(user_b)'); } catch {}
console.log('[DB] match_unions 表已就绪');

module.exports = db;
