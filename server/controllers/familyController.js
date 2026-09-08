const db = require('../db');

// ==================== 通用工具 ====================

// 分页参数钳制：page>=1，pageSize 1..100，避免负数/超大值导致的 SQL 异常
function pageParams(req, defaultSize = 10) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, parseInt(req.query.pageSize, 10) || defaultSize));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

// 校验父节点必须存在于同一家族
function isValidParent(familyId, parentId) {
  if (!parentId) return true;
  return !!db.prepare('SELECT id FROM family_members WHERE id = ? AND family_id = ?').get(parentId, familyId);
}

// 指定成员是否还有子女节点
function memberHasChildren(familyId, memberRowId) {
  if (!memberRowId) return false;
  return db.prepare('SELECT COUNT(*) c FROM family_members WHERE parent_id = ? AND family_id = ?').get(memberRowId, familyId).c > 0;
}

// 事务内业务错误转 400（已知业务消息），其余走 500
function handleBizError(res, err, fallback = '操作失败') {
  const biz = ['余额不足，无法支出', '家族成员已满', '该用户已属于其他家族', '该用户已是本家族成员'];
  if (err && biz.includes(err.message)) {
    return res.status(400).json({ code: 400, message: err.message });
  }
  console.error(fallback, err);
  return res.status(500).json({ code: 500, message: fallback });
}

// ==================== 家族 CRUD ====================

// 获取家族列表（分页 + 搜索）
exports.list = (req, res) => {
  try {
    const { keyword = '', surname = '', region = '', status } = req.query;
    const { page, pageSize, offset } = pageParams(req, 10);

    let where = 'WHERE 1=1';
    const params = [];

    if (keyword) {
      where += ' AND (f.name LIKE ? OR f.code LIKE ? OR f.surname LIKE ? OR f.region LIKE ? OR f.hall_name LIKE ?)';
      params.push(`%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`, `%${keyword}%`);
    }
    if (surname) {
      where += ' AND f.surname = ?';
      params.push(surname);
    }
    if (region) {
      where += ' AND f.region LIKE ?';
      params.push(`%${region}%`);
    }
    if (status !== undefined && status !== '') {
      where += ' AND f.status = ?';
      params.push(Number(status));
    }

    const countSql = `SELECT COUNT(*) as total FROM families f ${where}`;
    const { total } = db.prepare(countSql).get(...params);

    const dataSql = `
      SELECT f.*, u.nickname as owner_nickname,
        (SELECT COUNT(*) FROM family_members fm WHERE fm.family_id = f.id) as member_count
      FROM families f
      LEFT JOIN users u ON f.owner_id = u.id
      ${where}
      ORDER BY f.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const list = db.prepare(dataSql).all(...params, pageSize, offset);

    res.json({ code: 0, data: { list, total, page, pageSize } });
  } catch (err) {
    console.error('获取家族列表失败:', err);
    res.status(500).json({ code: 500, message: '获取家族列表失败' });
  }
};

// 公开家族详情（游客可访问，仅返回文化信息）
exports.publicDetail = (req, res) => {
  try {
    const { id } = req.params;
    const family = db.prepare(`
      SELECT f.id, f.name, f.code, f.surname, f.region,
             f.hall_name, f.ancestral_home, f.generation_poem,
             f.founding_ancestor, f.migrated_from, f.migration_time, f.branch_name,
             f.description, f.introduction, f.history, f.development, f.family_rules, f.avatar,
             f.join_mode, f.created_at, u.nickname as owner_nickname,
             (SELECT COUNT(*) FROM family_members WHERE family_id = f.id) as member_count
      FROM families f
      LEFT JOIN users u ON f.owner_id = u.id
      WHERE f.id = ? AND f.status = 1
    `).get(id);

    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    // 获取最新3条公告
    const announcements = db.prepare(`
      SELECT id, title, content, is_pinned, created_at
      FROM family_announcements
      WHERE family_id = ?
      ORDER BY is_pinned DESC, created_at DESC
      LIMIT 3
    `).all(id);

    // 获取成员简表（供族谱树展示，隐藏敏感信息）
    const members = db.prepare(`
      SELECT fm.id, fm.parent_id, fm.generation, fm.gender, fm.position,
             fm.real_name, fm.style_name, fm.birth_date, fm.death_date,
             fm.joined_at, fm.lineage_status, fm.spouse_name,
             fm.marriage_info, u.nickname, u.avatar as user_avatar
      FROM family_members fm
      LEFT JOIN users u ON fm.user_id = u.id
      WHERE fm.family_id = ?
      ORDER BY fm.generation ASC, fm.joined_at ASC
    `).all(id);

    res.json({ code: 0, data: { ...family, announcements, members } });
  } catch (err) {
    console.error('获取公开家族详情失败:', err);
    res.status(500).json({ code: 500, message: '获取家族详情失败' });
  }
};

// 获取家族详情（需登录）
exports.detail = (req, res) => {
  try {
    const { id } = req.params;
    const family = db.prepare(`
      SELECT f.*, u.nickname as owner_nickname, u.username as owner_username,
        (SELECT COUNT(*) FROM family_members fm WHERE fm.family_id = f.id) as member_count
      FROM families f
      LEFT JOIN users u ON f.owner_id = u.id
      WHERE f.id = ?
    `).get(id);

    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    res.json({ code: 0, data: family });
  } catch (err) {
    console.error('获取家族详情失败:', err);
    res.status(500).json({ code: 500, message: '获取家族详情失败' });
  }
};

// 编辑家族信息（族长或管理员）
exports.update = (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const {
      name, surname, region,
      hall_name, ancestral_home, generation_poem,
      founding_ancestor, migrated_from, migration_time, branch_name,
      description, introduction, history, development, family_rules,
      avatar, max_members, join_mode
    } = req.body;

    const family = db.prepare('SELECT * FROM families WHERE id = ?').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    // 权限检查：族长或超级管理员（admin角色）
    const isOwner = family.owner_id === userId;
    const isAdmin = req.user.role_code === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ code: 403, message: '仅族长或管理员可编辑家族信息' });
    }

    const updates = [];
    const params = [];

    const fields = [
      'name', 'surname', 'region',
      'hall_name', 'ancestral_home', 'generation_poem',
      'founding_ancestor', 'migrated_from', 'migration_time', 'branch_name',
      'description', 'introduction', 'history', 'development', 'family_rules',
      'avatar', 'max_members', 'join_mode',
      'include_daughters', 'include_spouses'
    ];

    fields.forEach(f => {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = ?`);
        params.push(req.body[f]);
      }
    });

    if (updates.length === 0) {
      return res.status(400).json({ code: 400, message: '没有要更新的字段' });
    }

    updates.push("updated_at = CURRENT_TIMESTAMP");
    params.push(id);

    const runUpdate = db.transaction(() => {
      db.prepare(`UPDATE families SET ${updates.join(', ')} WHERE id = ?`).run(...params);

      // 如果 generation_poem 发生变更，重新计算所有成员的 generation_char
      if (req.body.generation_poem !== undefined && req.body.generation_poem !== family.generation_poem) {
        const newPoem = (req.body.generation_poem || '').replace(/\s+/g, '');
        const allMembers = db.prepare('SELECT id, generation_order FROM family_members WHERE family_id = ?').all(id);
        const stmt = db.prepare('UPDATE family_members SET generation_char = ? WHERE id = ?');
        for (const m of allMembers) {
          if (m.generation_order >= 1 && m.generation_order <= newPoem.length) {
            stmt.run(newPoem[m.generation_order - 1], m.id);
          } else {
            stmt.run('', m.id);
          }
        }
      }
    });
    runUpdate();

    // 记录日志
    db.prepare(`INSERT INTO family_logs (family_id, user_id, action, detail) VALUES (?, ?, 'update', ?)`)
      .run(id, userId, JSON.stringify(req.body));

    // 返回更新后的数据
    const updated = db.prepare(`
      SELECT f.*, u.nickname as owner_nickname FROM families f
      LEFT JOIN users u ON f.owner_id = u.id WHERE f.id = ?
    `).get(id);

    res.json({ code: 0, message: '更新成功', data: updated });
  } catch (err) {
    console.error('编辑家族失败:', err);
    res.status(500).json({ code: 500, message: '编辑家族失败' });
  }
};

// 解散家族
exports.disband = (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const family = db.prepare('SELECT * FROM families WHERE id = ?').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    const isOwner = family.owner_id === userId;
    const isAdmin = req.user.role_code === 'admin';
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ code: 403, message: '仅族长或管理员可解散家族' });
    }

    const disband = db.transaction(() => {
      db.prepare('DELETE FROM family_members WHERE family_id = ?').run(id);
      db.prepare('DELETE FROM family_applications WHERE family_id = ? OR (type = ? AND user_id IN (SELECT user_id FROM family_members WHERE family_id = ?))').run(id, 'create', id);
      db.prepare('DELETE FROM family_logs WHERE family_id = ?').run(id);
      db.prepare('DELETE FROM family_announcements WHERE family_id = ?').run(id);
      db.prepare('DELETE FROM family_finance WHERE family_id = ?').run(id);
      db.prepare('DELETE FROM families WHERE id = ?').run(id);
    });
    disband();

    res.json({ code: 0, message: '家族已解散' });
  } catch (err) {
    console.error('解散家族失败:', err);
    res.status(500).json({ code: 500, message: '解散家族失败' });
  }
};

// ==================== 家族创建（直接创建，即建即生效） ====================

exports.createFamily = (req, res) => {
  try {
    const userId = req.user.id;
    const {
      name, code, surname, region,
      hall_name, ancestral_home, generation_poem,
      founding_ancestor, migrated_from, migration_time, branch_name,
      description,
      include_daughters, include_spouses
    } = req.body;

    if (!name || !code) {
      return res.status(400).json({ code: 400, message: '家族名称和唯一标识不能为空' });
    }

    // 检查 code 是否被占用
    const existFamily = db.prepare('SELECT id FROM families WHERE code = ?').get(code);
    if (existFamily) {
      return res.status(400).json({ code: 400, message: '该家族标识已被使用' });
    }

    // 检查用户是否已在某个家族中
    const existingMember = db.prepare('SELECT id, family_id FROM family_members WHERE user_id = ?').get(userId);
    if (existingMember) {
      return res.status(400).json({ code: 400, message: '您已属于一个家族，无法创建新家族' });
    }

    const result = db.transaction(() => {
      // 直接创建家族（含广东宗族字段）
      const familyResult = db.prepare(`
        INSERT INTO families (name, code, surname, region,
          hall_name, ancestral_home, generation_poem,
          founding_ancestor, migrated_from, migration_time, branch_name,
          description, include_daughters, include_spouses, owner_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        name, code, surname || '', region || '',
        hall_name || '', ancestral_home || '', generation_poem || '',
        founding_ancestor || '', migrated_from || '', migration_time || '', branch_name || '',
        description || '', include_daughters ? 1 : 0, include_spouses ? 1 : 0, userId
      );

      const familyId = familyResult.lastInsertRowid;

      // 创建者自动成为族长，世代信息暂不预设（由创建者后续在族谱中自行设置）
      db.prepare("INSERT INTO family_members (family_id, user_id, position) VALUES (?, ?, 'owner')")
        .run(familyId, userId);

      // 记录日志
      db.prepare('INSERT INTO family_logs (family_id, user_id, action, detail) VALUES (?, ?, ?, ?)')
        .run(familyId, userId, 'create', '创建家族');
    });

    result();

    res.json({ code: 0, message: '家族创建成功！您已成为族长' });
  } catch (err) {
    console.error('创建家族失败:', err);
    res.status(500).json({ code: 500, message: '创建家族失败' });
  }
};

// ==================== 成员管理 ====================

// 获取家族成员列表
exports.getMembers = (req, res) => {
  try {
    const { id } = req.params;
    const family = db.prepare('SELECT id FROM families WHERE id = ?').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    const members = db.prepare(`
      SELECT fm.*, u.username, u.nickname, u.email, u.avatar as user_avatar, u.status as user_status
      FROM family_members fm
      LEFT JOIN users u ON fm.user_id = u.id
      WHERE fm.family_id = ?
      ORDER BY
        CASE fm.position WHEN 'owner' THEN 0 WHEN 'elder' THEN 1 ELSE 2 END,
        fm.joined_at ASC
    `).all(id);

    res.json({ code: 0, data: members });
  } catch (err) {
    console.error('获取成员列表失败:', err);
    res.status(500).json({ code: 500, message: '获取成员列表失败' });
  }
};

// 更新成员档案信息
exports.updateMemberProfile = (req, res) => {
  try {
    const { id, userId: targetUserId } = req.params;
    const operatorId = req.user.id;

    // 只能修改自己的档案，或族长/管理员修改他人
    const operator = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(id, operatorId);
    const isAdmin = req.user.role_code === 'admin';
    const isSelf = Number(targetUserId) === operatorId;

    if (!operator && !isAdmin) {
      return res.status(403).json({ code: 403, message: '您不是该家族成员' });
    }
    if (!isSelf && !isAdmin && operator.position !== 'owner') {
      return res.status(403).json({ code: 403, message: '仅族长或本人可修改档案' });
    }

    const target = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(id, targetUserId);
    if (!target) {
      return res.status(404).json({ code: 404, message: '目标成员不存在' });
    }

    const {
      real_name, style_name, alias, sibling_rank,
      birth_date, death_date, burial_location,
      education, occupation, biography,
      spouse_name, spouse_info,
      generation, gender,
      generation_char, generation_order,
      lineage_status, marriage_info, parent_id,
      phone, wechat, qq, address,
      burial_lat, burial_lng
    } = req.body;

    const updates = [];
    const params = [];

    const strFields = [
      'real_name', 'style_name', 'alias',
      'birth_date', 'death_date', 'burial_location',
      'education', 'occupation', 'biography',
      'spouse_name', 'spouse_info',
      'generation', 'gender',
      'generation_char',
      'lineage_status', 'marriage_info',
      'phone', 'wechat', 'qq', 'address'
    ];

    strFields.forEach(f => {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = ?`);
        params.push(req.body[f]);
      }
    });

    if (req.body.sibling_rank !== undefined) {
      updates.push('sibling_rank = ?');
      params.push(Number(req.body.sibling_rank));
    }

    if (req.body.generation_order !== undefined) {
      updates.push('generation_order = ?');
      params.push(Number(req.body.generation_order));
    }

    if (req.body.parent_id !== undefined) {
      const newParentId = req.body.parent_id || null;
      // 父节点必须属于同一家族
      if (newParentId && !isValidParent(id, newParentId)) {
        return res.status(400).json({ code: 400, message: '父节点不存在或不属于该家族' });
      }
      // 循环引用检测
      if (newParentId && wouldCreateCycle(id, target.id, newParentId)) {
        return res.status(400).json({ code: 400, message: '不能将成员挂到自己的后代节点下，这会导致族谱树循环引用' });
      }
      updates.push('parent_id = ?');
      params.push(newParentId);
    }

    if (req.body.burial_lat !== undefined) {
      updates.push('burial_lat = ?');
      params.push(req.body.burial_lat);
    }
    if (req.body.burial_lng !== undefined) {
      updates.push('burial_lng = ?');
      params.push(req.body.burial_lng);
    }

    if (updates.length === 0) {
      return res.status(400).json({ code: 400, message: '没有要更新的字段' });
    }

    params.push(id, targetUserId);
    db.prepare(`UPDATE family_members SET ${updates.join(', ')} WHERE family_id = ? AND user_id = ?`).run(...params);

    // 记录日志
    db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id, detail) VALUES (?, ?, ?, ?, ?)')
      .run(id, operatorId, 'update_profile', targetUserId, JSON.stringify(req.body));

    // 返回更新后的成员信息
    const updated = db.prepare(`
      SELECT fm.*, u.username, u.nickname, u.email, u.avatar as user_avatar
      FROM family_members fm
      LEFT JOIN users u ON fm.user_id = u.id
      WHERE fm.family_id = ? AND fm.user_id = ?
    `).get(id, targetUserId);

    res.json({ code: 0, message: '档案更新成功', data: updated });
  } catch (err) {
    console.error('更新成员档案失败:', err);
    res.status(500).json({ code: 500, message: '更新成员档案失败' });
  }
};

// 踢出成员
exports.kickMember = (req, res) => {
  try {
    const { id, userId: targetUserId } = req.params;
    const operatorId = req.user.id;

    const family = db.prepare('SELECT * FROM families WHERE id = ?').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    const operator = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(id, operatorId);
    const isAdmin = req.user.role_code === 'admin';

    if (!operator && !isAdmin) {
      return res.status(403).json({ code: 403, message: '您不是该家族成员' });
    }

    const target = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(id, targetUserId);
    if (!target) {
      return res.status(404).json({ code: 404, message: '目标成员不存在' });
    }

    // 族长不能被踢
    if (target.position === 'owner') {
      return res.status(403).json({ code: 403, message: '不能踢出族长' });
    }

    // 权限：族长或长老（且被踢者不是长老）或管理员
    if (!isAdmin && operator.position === 'member') {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }
    if (!isAdmin && operator.position === 'elder' && target.position === 'elder') {
      return res.status(403).json({ code: 403, message: '长老不能踢出其他长老' });
    }

    // 有子女节点的成员不能直接踢出，避免族谱树断裂成孤儿根
    if (memberHasChildren(id, target.id)) {
      return res.status(400).json({ code: 400, message: '该成员名下有子女/后代记录，无法直接踢出；请先调整其子女的父节点归属' });
    }

    db.prepare('DELETE FROM family_members WHERE family_id = ? AND user_id = ?').run(id, targetUserId);

    // 记录日志
    db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id) VALUES (?, ?, ?, ?)')
      .run(id, operatorId, 'kick', targetUserId);

    res.json({ code: 0, message: '已踢出成员' });
  } catch (err) {
    console.error('踢出成员失败:', err);
    res.status(500).json({ code: 500, message: '踢出成员失败' });
  }
};

// 任命/调整成员身份
exports.setPosition = (req, res) => {
  try {
    const { id, userId: targetUserId } = req.params;
    const { position } = req.body;
    const operatorId = req.user.id;

    if (!['elder', 'member'].includes(position)) {
      return res.status(400).json({ code: 400, message: '身份类型无效' });
    }

    const family = db.prepare('SELECT * FROM families WHERE id = ?').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    // 仅族长可任命
    if (family.owner_id !== operatorId && req.user.role_code !== 'admin') {
      return res.status(403).json({ code: 403, message: '仅族长可调整成员身份' });
    }

    const target = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(id, targetUserId);
    if (!target) {
      return res.status(404).json({ code: 404, message: '目标成员不存在' });
    }
    if (target.position === 'owner') {
      return res.status(403).json({ code: 403, message: '不能变更族长的身份' });
    }

    db.prepare('UPDATE family_members SET position = ? WHERE family_id = ? AND user_id = ?')
      .run(position, id, targetUserId);

    db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id, detail) VALUES (?, ?, ?, ?, ?)')
      .run(id, operatorId, position === 'elder' ? 'promote' : 'demote', targetUserId, `设置为${position}`);

    res.json({ code: 0, message: '身份调整成功' });
  } catch (err) {
    console.error('任命成员失败:', err);
    res.status(500).json({ code: 500, message: '任命成员失败' });
  }
};

// 转让族长
exports.transferOwner = (req, res) => {
  try {
    const { id, userId: targetUserId } = req.params;
    const operatorId = req.user.id;

    const family = db.prepare('SELECT * FROM families WHERE id = ?').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }
    if (family.owner_id !== operatorId && req.user.role_code !== 'admin') {
      return res.status(403).json({ code: 403, message: '仅族长可以转让' });
    }

    const target = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(id, targetUserId);
    if (!target) {
      return res.status(404).json({ code: 404, message: '目标成员不存在' });
    }

    const transfer = db.transaction(() => {
      db.prepare('UPDATE family_members SET position = ? WHERE family_id = ? AND user_id = ?')
        .run('member', id, operatorId);
      db.prepare('UPDATE family_members SET position = ? WHERE family_id = ? AND user_id = ?')
        .run('owner', id, targetUserId);
      db.prepare('UPDATE families SET owner_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(targetUserId, id);
      db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id) VALUES (?, ?, ?, ?)')
        .run(id, operatorId, 'transfer_owner', targetUserId);
    });
    transfer();

    res.json({ code: 0, message: '族长转让成功' });
  } catch (err) {
    console.error('转让族长失败:', err);
    res.status(500).json({ code: 500, message: '转让族长失败' });
  }
};

// 退出家族
exports.leave = (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    const member = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(id, userId);
    if (!member) {
      return res.status(404).json({ code: 404, message: '您不是该家族成员' });
    }
    if (member.position === 'owner') {
      return res.status(400).json({ code: 400, message: '族长不能直接退出，请先转让族长或解散家族' });
    }
    if (memberHasChildren(id, member.id)) {
      return res.status(400).json({ code: 400, message: '您名下有子女/后代记录，无法直接退出；请先调整子女的父节点归属' });
    }

    db.prepare('DELETE FROM family_members WHERE family_id = ? AND user_id = ?').run(id, userId);
    db.prepare('INSERT INTO family_logs (family_id, user_id, action) VALUES (?, ?, ?)')
      .run(id, userId, 'leave');

    res.json({ code: 0, message: '已退出家族' });
  } catch (err) {
    console.error('退出家族失败:', err);
    res.status(500).json({ code: 500, message: '退出家族失败' });
  }
};

// ==================== 加入申请 ====================

// 提交加入申请
exports.applyJoin = (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const {
      message, name, grandfather, father, generation_name,
      birth_date, education, occupation, spouse_name, spouse_info
    } = req.body;

    const family = db.prepare('SELECT * FROM families WHERE id = ? AND status = 1').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在或已解散' });
    }

    // 检查是否已是成员
    const existingMember = db.prepare('SELECT id FROM family_members WHERE user_id = ?').get(userId);
    if (existingMember) {
      return res.status(400).json({ code: 400, message: '您已属于一个家族，请先退出当前家族' });
    }

    // 检查是否已有待审批的申请
    const pending = db.prepare("SELECT id FROM family_applications WHERE user_id = ? AND family_id = ? AND type = 'join' AND status = 'pending'").get(userId, id);
    if (pending) {
      return res.status(400).json({ code: 400, message: '您已有待审批的加入申请' });
    }

    // 检查成员数量是否达到上限
    const memberCount = db.prepare('SELECT COUNT(*) as cnt FROM family_members WHERE family_id = ?').get(id);
    if (memberCount.cnt >= family.max_members) {
      return res.status(400).json({ code: 400, message: '该家族成员已满' });
    }

    // 自由加入（join_mode='free'）：直接成为成员，无需审批
    if (family.join_mode === 'free') {
      db.prepare(`
        INSERT INTO family_members (family_id, user_id, position, real_name, birth_date,
          education, occupation, spouse_name, spouse_info, lineage_status, joined_at)
        VALUES (?, ?, 'member', ?, ?, ?, ?, ?, ?, 'main', CURRENT_TIMESTAMP)
      `).run(
        id, userId,
        name || '', birth_date || '',
        education || '', occupation || '',
        spouse_name || '', spouse_info || ''
      );
      db.prepare("INSERT INTO family_logs (family_id, user_id, action) VALUES (?, ?, 'join')")
        .run(id, userId);
      return res.json({ code: 0, message: '已加入家族', data: { joined: true } });
    }

    // 审批加入：构建佐证信息 JSON（含个人档案）
    const detail = JSON.stringify({
      name: name || '',
      grandfather: grandfather || '',
      father: father || '',
      generation_name: generation_name || '',
      birth_date: birth_date || '',
      education: education || '',
      occupation: occupation || '',
      spouse_name: spouse_name || '',
      spouse_info: spouse_info || ''
    });

    const result = db.prepare(`
      INSERT INTO family_applications (family_id, user_id, message, detail, type, status)
      VALUES (?, ?, ?, ?, 'join', 'pending')
    `).run(id, userId, message || '', detail);

    res.json({ code: 0, message: '加入申请已提交', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('提交加入申请失败:', err);
    res.status(500).json({ code: 500, message: '提交加入申请失败' });
  }
};

// 获取加入申请列表
exports.getJoinApplications = (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.query;
    const { page, pageSize, offset } = pageParams(req, 10);

    let where = "WHERE fa.family_id = ? AND fa.type = 'join'";
    const params = [id];

    if (status) {
      where += ' AND fa.status = ?';
      params.push(status);
    }

    const countSql = `SELECT COUNT(*) as total FROM family_applications fa ${where}`;
    const { total } = db.prepare(countSql).get(...params);

    const dataSql = `
      SELECT fa.*, u.username, u.nickname, u.email
      FROM family_applications fa
      LEFT JOIN users u ON fa.user_id = u.id
      ${where}
      ORDER BY fa.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const list = db.prepare(dataSql).all(...params, pageSize, offset);

    res.json({ code: 0, data: { list, total, page, pageSize } });
  } catch (err) {
    console.error('获取加入申请列表失败:', err);
    res.status(500).json({ code: 500, message: '获取加入申请列表失败' });
  }
};

// 审批加入申请
exports.approveJoin = (req, res) => {
  try {
    const { id, appId } = req.params;
    const { action } = req.body; // 'approved' | 'rejected'
    const userId = req.user.id;

    if (!['approved', 'rejected'].includes(action)) {
      return res.status(400).json({ code: 400, message: '无效的审批操作' });
    }

    // 权限校验
    const operator = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(id, userId);
    const isAdmin = req.user.role_code === 'admin';
    if (!operator && !isAdmin) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }
    if (!isAdmin && operator.position === 'member') {
      return res.status(403).json({ code: 403, message: '普通成员无权审批' });
    }

    const app = db.prepare("SELECT * FROM family_applications WHERE id = ? AND family_id = ? AND type = 'join' AND status = 'pending'")
      .get(appId, id);
    if (!app) {
      return res.status(404).json({ code: 404, message: '申请不存在或已处理' });
    }

    const result = db.transaction(() => {
      if (action === 'approved') {
        // 检查成员上限
        const family = db.prepare('SELECT * FROM families WHERE id = ?').get(id);
        const memberCount = db.prepare('SELECT COUNT(*) as cnt FROM family_members WHERE family_id = ?').get(id);
        if (memberCount.cnt >= family.max_members) {
          throw new Error('家族成员已满');
        }

        // 检查用户是否已在其他家族
        const existing = db.prepare('SELECT id FROM family_members WHERE user_id = ?').get(app.user_id);
        if (existing) {
          throw new Error('该用户已属于其他家族');
        }

        // 解析申请中的佐证信息，写入成员档案
        let profileData = {};
        try {
          profileData = JSON.parse(app.detail || '{}');
        } catch {}

        db.prepare(`
          INSERT INTO family_members (family_id, user_id, position,
            real_name, birth_date, education, occupation, spouse_name, spouse_info,
            lineage_status, joined_at)
          VALUES (?, ?, 'member', ?, ?, ?, ?, ?, ?, 'main', CURRENT_TIMESTAMP)
        `).run(
          id, app.user_id,
          profileData.name || '',
          profileData.birth_date || '',
          profileData.education || '',
          profileData.occupation || '',
          profileData.spouse_name || '',
          profileData.spouse_info || ''
        );

        db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id) VALUES (?, ?, ?, ?)')
          .run(id, userId, 'join', app.user_id);
      }

      db.prepare('UPDATE family_applications SET status = ?, reviewed_by = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(action, userId, appId);
    });

    result();

    res.json({ code: 0, message: action === 'approved' ? '已批准加入' : '已拒绝申请' });
  } catch (err) {
    return handleBizError(res, err, '审批加入申请失败');
  }
};

// ==================== 财务管理 ====================

// 获取财务记录
exports.getFinance = (req, res) => {
  try {
    const { id } = req.params;
    const { type } = req.query;
    const { page, pageSize, offset } = pageParams(req, 20);

    let where = 'WHERE ff.family_id = ?';
    const params = [id];

    if (type) {
      where += ' AND ff.type = ?';
      params.push(type);
    }

    const countSql = `SELECT COUNT(*) as total FROM family_finance ff ${where}`;
    const { total } = db.prepare(countSql).get(...params);

    const dataSql = `
      SELECT ff.*, u.nickname as operator_nickname
      FROM family_finance ff
      LEFT JOIN users u ON ff.operator_id = u.id
      ${where}
      ORDER BY ff.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const list = db.prepare(dataSql).all(...params, pageSize, offset);

    // 获取当前余额
    const family = db.prepare('SELECT balance FROM families WHERE id = ?').get(id);

    res.json({
      code: 0,
      data: {
        list,
        total,
        page,
        pageSize,
        balance: family ? family.balance : 0
      }
    });
  } catch (err) {
    console.error('获取财务记录失败:', err);
    res.status(500).json({ code: 500, message: '获取财务记录失败' });
  }
};

// 添加财务记录
exports.addFinance = (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { type, amount, category, description } = req.body;

    if (!['income', 'expense'].includes(type)) {
      return res.status(400).json({ code: 400, message: '类型必须为 income 或 expense' });
    }

    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ code: 400, message: '金额必须为大于 0 的有效数字' });
    }
    // 最多两位小数，避免浮点脏账
    if (Math.round(amt * 100) !== amt * 100) {
      return res.status(400).json({ code: 400, message: '金额最多保留两位小数' });
    }

    // 权限校验
    const member = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(id, userId);
    const isAdmin = req.user.role_code === 'admin';
    if (!member && !isAdmin) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }
    if (!isAdmin && !['owner', 'elder'].includes(member.position)) {
      return res.status(403).json({ code: 403, message: '仅族长和长老可操作财务' });
    }

    const result = db.transaction(() => {
      const family = db.prepare('SELECT balance FROM families WHERE id = ?').get(id);
      const balanceBefore = family.balance;
      const change = type === 'income' ? amt : -amt;
      const balanceAfter = balanceBefore + change;

      if (type === 'expense' && balanceAfter < 0) {
        throw new Error('余额不足，无法支出');
      }

      db.prepare('UPDATE families SET balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
        .run(balanceAfter, id);

      db.prepare(`
        INSERT INTO family_finance (family_id, type, amount, category, description, operator_id, balance_before, balance_after)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, type, amt, category || '', description || '', userId, balanceBefore, balanceAfter);

      db.prepare('INSERT INTO family_logs (family_id, user_id, action, detail) VALUES (?, ?, ?, ?)')
        .run(id, userId, type === 'income' ? 'finance_income' : 'finance_expense',
          JSON.stringify({ amount: amt, category, description }));
    });

    result();

    const family = db.prepare('SELECT balance FROM families WHERE id = ?').get(id);
    res.json({ code: 0, message: '操作成功', data: { balance: family.balance } });
  } catch (err) {
    if (err && err.message === '余额不足，无法支出') {
      return res.status(400).json({ code: 400, message: '余额不足，无法支出' });
    }
    console.error('添加财务记录失败:', err);
    res.status(500).json({ code: 500, message: '添加财务记录失败' });
  }
};

// ---------- 财务记录：台账重算 / 编辑 / 删除 ----------

// 基础余额 = 目标余额 - 流水净额（目标余额已按编辑/删除差额调整）；随后按时间序重算每笔
// balance_before/after 并回写家族余额，使编辑/删除历史记录后整本账保持自洽。
// 任一步出现负数即抛错回滚。
function recomputeLedger(familyId, targetBalance) {
  const rows = db.prepare(`
    SELECT id, type, amount FROM family_finance
    WHERE family_id = ? ORDER BY created_at ASC, id ASC
  `).all(familyId);
  const totalChange = rows.reduce((s, r) => s + (r.type === 'income' ? Number(r.amount) : -Number(r.amount)), 0);
  let running = Number(targetBalance) - totalChange; // 基础余额（兼容历史非零起步）
  const upd = db.prepare('UPDATE family_finance SET balance_before = ?, balance_after = ? WHERE id = ?');
  for (const r of rows) {
    const change = r.type === 'income' ? Number(r.amount) : -Number(r.amount);
    running += change;
    if (running < -1e-6) throw new Error('历史余额不足以支持该操作');
    const after = Math.round(running * 100) / 100;
    upd.run(Math.round((running - change) * 100) / 100, after, r.id);
  }
  const finalBalance = Math.round(running * 100) / 100;
  db.prepare('UPDATE families SET balance = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
    .run(finalBalance, familyId);
  return finalBalance;
}

// 编辑财务记录（族长/长老/管理员）
exports.updateFinance = (req, res) => {
  try {
    const { id, financeId } = req.params;
    const userId = req.user.id;
    const { type, amount, category, description } = req.body;

    const member = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(id, userId);
    const isAdmin = req.user.role_code === 'admin';
    if (!member && !isAdmin) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }
    if (!isAdmin && !['owner', 'elder'].includes(member.position)) {
      return res.status(403).json({ code: 403, message: '仅族长和长老可操作财务' });
    }

    const rec = db.prepare('SELECT * FROM family_finance WHERE id = ? AND family_id = ?').get(financeId, id);
    if (!rec) {
      return res.status(404).json({ code: 404, message: '财务记录不存在' });
    }

    let newType = rec.type;
    let newAmount = Number(rec.amount);
    if (type !== undefined) {
      if (!['income', 'expense'].includes(type)) {
        return res.status(400).json({ code: 400, message: '类型必须为 income 或 expense' });
      }
      newType = type;
    }
    if (amount !== undefined) {
      const amt = Number(amount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return res.status(400).json({ code: 400, message: '金额必须为大于 0 的有效数字' });
      }
      if (Math.round(amt * 100) !== amt * 100) {
        return res.status(400).json({ code: 400, message: '金额最多保留两位小数' });
      }
      newAmount = amt;
    }
    const newCategory = category !== undefined ? String(category).slice(0, 30) : rec.category;
    const newDescription = description !== undefined ? String(description).slice(0, 200) : rec.description;

    // 目标余额 = 当前余额 + 收支方向差额（保证余额随流水联动）
    const oldChange = rec.type === 'income' ? Number(rec.amount) : -Number(rec.amount);
    const newChange = newType === 'income' ? newAmount : -newAmount;
    const famBal = db.prepare('SELECT balance FROM families WHERE id = ?').get(id);
    const targetBalance = Math.round((Number(famBal.balance) + newChange - oldChange) * 100) / 100;
    if (targetBalance < -1e-6) {
      return res.status(400).json({ code: 400, message: '该修改会使家族余额为负，无法执行' });
    }

    const result = db.transaction(() => {
      db.prepare('UPDATE family_finance SET type = ?, amount = ?, category = ?, description = ? WHERE id = ?')
        .run(newType, newAmount, newCategory, newDescription, financeId);
      recomputeLedger(id, targetBalance);
      db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id, detail) VALUES (?, ?, ?, ?, ?)')
        .run(id, userId, 'finance_update', null,
          JSON.stringify({ financeId, old: { type: rec.type, amount: rec.amount }, next: { type: newType, amount: newAmount } }));
    });
    result();

    const family = db.prepare('SELECT balance FROM families WHERE id = ?').get(id);
    res.json({ code: 0, message: '财务记录已更新', data: { balance: family.balance } });
  } catch (err) {
    if (err && err.message === '历史余额不足以支持该操作') {
      return res.status(400).json({ code: 400, message: '该修改会导致历史余额为负，请检查金额与收支方向' });
    }
    console.error('更新财务记录失败:', err);
    res.status(500).json({ code: 500, message: '更新财务记录失败' });
  }
};

// 删除财务记录（族长/长老/管理员），删除后整账重算
exports.deleteFinance = (req, res) => {
  try {
    const { id, financeId } = req.params;
    const userId = req.user.id;

    const member = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(id, userId);
    const isAdmin = req.user.role_code === 'admin';
    if (!member && !isAdmin) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }
    if (!isAdmin && !['owner', 'elder'].includes(member.position)) {
      return res.status(403).json({ code: 403, message: '仅族长和长老可操作财务' });
    }

    const rec = db.prepare('SELECT * FROM family_finance WHERE id = ? AND family_id = ?').get(financeId, id);
    if (!rec) {
      return res.status(404).json({ code: 404, message: '财务记录不存在' });
    }

    // 目标余额 = 当前余额 - 被删记录的收支影响（删除收入则余额减少，删除支出则余额增加）
    const change = rec.type === 'income' ? Number(rec.amount) : -Number(rec.amount);
    const famBal = db.prepare('SELECT balance FROM families WHERE id = ?').get(id);
    const targetBalance = Math.round((Number(famBal.balance) - change) * 100) / 100;
    if (targetBalance < -1e-6) {
      return res.status(400).json({ code: 400, message: '删除该记录会使家族余额为负，无法删除' });
    }

    const result = db.transaction(() => {
      db.prepare('DELETE FROM family_finance WHERE id = ?').run(financeId);
      recomputeLedger(id, targetBalance);
      db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id, detail) VALUES (?, ?, ?, ?, ?)')
        .run(id, userId, 'finance_delete', null,
          JSON.stringify({ financeId, type: rec.type, amount: rec.amount }));
    });
    result();

    const family = db.prepare('SELECT balance FROM families WHERE id = ?').get(id);
    res.json({ code: 0, message: '财务记录已删除', data: { balance: family.balance } });
  } catch (err) {
    if (err && err.message === '历史余额不足以支持该操作') {
      return res.status(400).json({ code: 400, message: '删除该记录会导致历史余额为负，无法删除' });
    }
    console.error('删除财务记录失败:', err);
    res.status(500).json({ code: 500, message: '删除财务记录失败' });
  }
};

// ==================== 公告管理 ====================

// 获取公告列表
exports.getAnnouncements = (req, res) => {
  try {
    const { id } = req.params;
    const { page, pageSize, offset } = pageParams(req, 10);

    const countSql = 'SELECT COUNT(*) as total FROM family_announcements WHERE family_id = ?';
    const { total } = db.prepare(countSql).get(id);

    const dataSql = `
      SELECT fa.*, u.nickname as publisher_nickname
      FROM family_announcements fa
      LEFT JOIN users u ON fa.publisher_id = u.id
      WHERE fa.family_id = ?
      ORDER BY fa.is_pinned DESC, fa.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const list = db.prepare(dataSql).all(id, pageSize, offset);

    res.json({ code: 0, data: { list, total, page, pageSize } });
  } catch (err) {
    console.error('获取公告列表失败:', err);
    res.status(500).json({ code: 500, message: '获取公告列表失败' });
  }
};

// 发布公告
exports.createAnnouncement = (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;
    const { title, content, is_pinned } = req.body;

    if (!title) {
      return res.status(400).json({ code: 400, message: '公告标题不能为空' });
    }

    const member = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(id, userId);
    const isAdmin = req.user.role_code === 'admin';
    if (!member && !isAdmin) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }
    if (!isAdmin && !['owner', 'elder'].includes(member.position)) {
      return res.status(403).json({ code: 403, message: '仅族长和长老可发布公告' });
    }

    const result = db.prepare(`
      INSERT INTO family_announcements (family_id, title, content, publisher_id, is_pinned)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, title, content || '', userId, is_pinned ? 1 : 0);

    res.json({ code: 0, message: '公告发布成功', data: { id: result.lastInsertRowid } });
  } catch (err) {
    console.error('发布公告失败:', err);
    res.status(500).json({ code: 500, message: '发布公告失败' });
  }
};

// 编辑公告
exports.updateAnnouncement = (req, res) => {
  try {
    const { id, annId } = req.params;
    const userId = req.user.id;
    const { title, content, is_pinned } = req.body;

    const ann = db.prepare('SELECT * FROM family_announcements WHERE id = ? AND family_id = ?').get(annId, id);
    if (!ann) {
      return res.status(404).json({ code: 404, message: '公告不存在' });
    }

    // 仅发布者本人、族长或管理员可编辑
    const member = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(id, userId);
    const isAdmin = req.user.role_code === 'admin';
    const isOwner = member && member.position === 'owner';
    if (ann.publisher_id !== userId && !isOwner && !isAdmin) {
      return res.status(403).json({ code: 403, message: '仅发布者、族长或管理员可编辑公告' });
    }

    db.prepare('UPDATE family_announcements SET title = ?, content = ?, is_pinned = ? WHERE id = ?')
      .run(title || ann.title, content !== undefined ? content : ann.content, is_pinned !== undefined ? (is_pinned ? 1 : 0) : ann.is_pinned, annId);

    res.json({ code: 0, message: '公告更新成功' });
  } catch (err) {
    console.error('编辑公告失败:', err);
    res.status(500).json({ code: 500, message: '编辑公告失败' });
  }
};

// 删除公告
exports.deleteAnnouncement = (req, res) => {
  try {
    const { id, annId } = req.params;
    const userId = req.user.id;

    const ann = db.prepare('SELECT * FROM family_announcements WHERE id = ? AND family_id = ?').get(annId, id);
    if (!ann) {
      return res.status(404).json({ code: 404, message: '公告不存在' });
    }

    const member = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(id, userId);
    const isAdmin = req.user.role_code === 'admin';
    const isOwner = member && member.position === 'owner';
    if (ann.publisher_id !== userId && !isOwner && !isAdmin) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }

    db.prepare('DELETE FROM family_announcements WHERE id = ?').run(annId);
    res.json({ code: 0, message: '公告已删除' });
  } catch (err) {
    console.error('删除公告失败:', err);
    res.status(500).json({ code: 500, message: '删除公告失败' });
  }
};

// ==================== 操作日志 ====================

// 获取家族操作日志
exports.getLogs = (req, res) => {
  try {
    const { id } = req.params;
    const { page, pageSize, offset } = pageParams(req, 20);

    const countSql = 'SELECT COUNT(*) as total FROM family_logs WHERE family_id = ?';
    const { total } = db.prepare(countSql).get(id);

    const dataSql = `
      SELECT fl.*, u.nickname as operator_nickname, tu.nickname as target_nickname
      FROM family_logs fl
      LEFT JOIN users u ON fl.user_id = u.id
      LEFT JOIN users tu ON fl.target_user_id = tu.id
      WHERE fl.family_id = ?
      ORDER BY fl.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const list = db.prepare(dataSql).all(id, pageSize, offset);

    res.json({ code: 0, data: { list, total, page, pageSize } });
  } catch (err) {
    console.error('获取操作日志失败:', err);
    res.status(500).json({ code: 500, message: '获取操作日志失败' });
  }
};

// 获取当前用户的家族信息
exports.myFamily = (req, res) => {
  try {
    const userId = req.user.id;

    const member = db.prepare(`
      SELECT fm.*, f.name, f.name AS family_name, f.code, f.description, f.avatar, f.status,
        f.balance, f.max_members, f.join_mode, f.owner_id,
        (SELECT COUNT(*) FROM family_members WHERE family_id = f.id) as member_count
      FROM family_members fm
      LEFT JOIN families f ON fm.family_id = f.id
      WHERE fm.user_id = ?
    `).get(userId);

    if (!member) {
      return res.json({ code: 0, data: null, message: '尚未加入任何家族' });
    }

    res.json({ code: 0, data: member });
  } catch (err) {
    console.error('获取我的家族失败:', err);
    res.status(500).json({ code: 500, message: '获取我的家族失败' });
  }
};

// ==================== 添丁（族长/长老直接添加成员） ====================

// 辅助函数：世代序号 → 中文标签
function generationOrderToLabel(order) {
  const map = ['', '一世', '二世', '三世', '四世', '五世', '六世', '七世', '八世', '九世', '十世',
    '十一世', '十二世', '十三世', '十四世', '十五世', '十六世', '十七世', '十八世', '十九世', '二十世'];
  if (order <= 20) return map[order] || `${order}世`;
  return `${order}世`;
}

// 辅助函数：检测 parent_id 是否存在循环引用
// 从 targetId 出发沿 parent_id 链向上追溯，看是否能到达 candidateParentId
// 如果能则说明设置 candidateParentId 为父节点会导致循环
function wouldCreateCycle(familyId, memberId, candidateParentId) {
  if (!candidateParentId) return false;
  let currentId = candidateParentId;
  const visited = new Set();
  while (currentId) {
    if (currentId === memberId) return true; // 发现循环
    if (visited.has(currentId)) return true; // 已有环（防御性）
    visited.add(currentId);
    const row = db.prepare(
      'SELECT parent_id FROM family_members WHERE id = ? AND family_id = ?'
    ).get(currentId, familyId);
    currentId = row ? row.parent_id : null;
  }
  return false;
}

exports.addMember = (req, res) => {
  try {
    const { id } = req.params;
    const operatorId = req.user.id;
    const {
      mode, userId, real_name, gender, generation, parent_id,
      birth_date, death_date, style_name, alias, sibling_rank,
      education, occupation, biography,
      spouse_name, spouse_info, lineage_status,
      phone, wechat, qq, address,
      burial_lat, burial_lng
    } = req.body;

    if (!mode || !['link', 'create'].includes(mode)) {
      return res.status(400).json({ code: 400, message: 'mode 必须为 link 或 create' });
    }

    const family = db.prepare('SELECT * FROM families WHERE id = ?').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    // 检查成员上限
    const memberCount = db.prepare('SELECT COUNT(*) as cnt FROM family_members WHERE family_id = ?').get(id);
    if (memberCount.cnt >= family.max_members) {
      return res.status(400).json({ code: 400, message: '家族成员已满' });
    }

    let insertUserId = null;

    if (mode === 'link') {
      if (!userId) {
        return res.status(400).json({ code: 400, message: '关联模式需要提供 userId' });
      }
      const targetUser = db.prepare('SELECT id FROM users WHERE id = ?').get(userId);
      if (!targetUser) {
        return res.status(400).json({ code: 400, message: '目标用户不存在' });
      }
      // 检查用户是否已在其他家族
      const existingMember = db.prepare('SELECT id, family_id FROM family_members WHERE user_id = ?').get(userId);
      if (existingMember && existingMember.family_id !== Number(id)) {
        return res.status(400).json({ code: 400, message: '该用户已属于其他家族' });
      }
      if (existingMember && existingMember.family_id === Number(id)) {
        return res.status(400).json({ code: 400, message: '该用户已是本家族成员' });
      }
      insertUserId = userId;
    } else {
      // mode=create：纯族谱记录
      if (!real_name || !gender) {
        return res.status(400).json({ code: 400, message: '纯族谱记录需要提供姓名和性别' });
      }
    }

    // 父节点必须属于同一家族
    if (parent_id && !isValidParent(id, parent_id)) {
      return res.status(400).json({ code: 400, message: '父节点不存在或不属于该家族' });
    }

    // ========== 字辈自动推算 ==========
    let computedGenerationOrder = 0;
    let computedGenerationChar = '';
    let computedGenerationLabel = '';

    if (parent_id) {
      const parent = db.prepare('SELECT generation_order, generation_char FROM family_members WHERE id = ? AND family_id = ?').get(parent_id, id);
      if (parent) {
        computedGenerationOrder = (parent.generation_order || 0) + 1;
        // 从字辈谱中取对应字符
        const poem = (family.generation_poem || '').replace(/\s+/g, '');
        if (poem && computedGenerationOrder >= 1 && computedGenerationOrder <= poem.length) {
          computedGenerationChar = poem[computedGenerationOrder - 1];
        }
        computedGenerationLabel = generationOrderToLabel(computedGenerationOrder);
      }
    } else {
      // 无父节点：默认为始祖（一世）
      computedGenerationOrder = 1;
      const poem = (family.generation_poem || '').replace(/\s+/g, '');
      if (poem && poem.length >= 1) {
        computedGenerationChar = poem[0];
      }
      computedGenerationLabel = '始祖';
    }

    // 最终使用的世代标签：优先用户显式传入，否则用推算值
    const finalGeneration = generation || computedGenerationLabel;
    const finalGenerationChar = computedGenerationChar;
    const finalGenerationOrder = computedGenerationOrder;

    const result = db.prepare(`
      INSERT INTO family_members (family_id, user_id, parent_id, generation, generation_char, generation_order, gender,
        real_name, style_name, alias, sibling_rank,
        birth_date, death_date, education, occupation, biography,
        spouse_name, spouse_info, lineage_status,
        phone, wechat, qq, address,
        burial_lat, burial_lng, position)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'member')
    `).run(
      id, insertUserId,
      parent_id || null, finalGeneration, finalGenerationChar, finalGenerationOrder, gender || '',
      (mode === 'create' ? real_name : '') || '',
      style_name || '', alias || '', sibling_rank || 0,
      birth_date || '', death_date || '', education || '', occupation || '', biography || '',
      spouse_name || '', spouse_info || '', lineage_status || 'main',
      phone || '', wechat || '', qq || '', address || '',
      burial_lat || null, burial_lng || null
    );

    // 记录日志
    db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id, detail) VALUES (?, ?, ?, ?, ?)')
      .run(id, operatorId, 'add_member', insertUserId, JSON.stringify(req.body));

    res.json({ code: 0, message: '添丁成功', data: { id: result.lastInsertRowid, generation_char: finalGenerationChar } });
  } catch (err) {
    console.error('添丁失败:', err);
    res.status(500).json({ code: 500, message: '添丁失败' });
  }
};

// ==================== 邀请管理 ====================

// 生成邀请链接
exports.createInvite = (req, res) => {
  try {
    const { id } = req.params;
    const operatorId = req.user.id;
    const { maxUses, expiresInDays } = req.body || {};

    const family = db.prepare('SELECT id, name FROM families WHERE id = ?').get(id);
    if (!family) {
      return res.status(404).json({ code: 404, message: '家族不存在' });
    }

    // 生成8位随机邀请码
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let code;
    let exists = true;
    while (exists) {
      code = '';
      for (let i = 0; i < 8; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      exists = db.prepare('SELECT id FROM family_invites WHERE code = ?').get(code);
    }

    // 计算过期时间
    let expiresAt = null;
    const days = parseInt(expiresInDays, 10);
    if (days > 0) {
      const d = new Date();
      d.setDate(d.getDate() + days);
      expiresAt = d.toISOString();
    }
    // 使用次数限制规范化（0 = 不限次）
    const maxUsesN = Math.max(0, parseInt(maxUses, 10) || 0);

    db.prepare(`
      INSERT INTO family_invites (family_id, code, created_by, max_uses, expires_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, code, operatorId, maxUsesN, expiresAt);

    db.prepare('INSERT INTO family_logs (family_id, user_id, action, detail) VALUES (?, ?, ?, ?)')
      .run(id, operatorId, 'create_invite', JSON.stringify({ code, maxUses: maxUsesN, expiresInDays: days }));

    res.json({
      code: 0,
      message: '邀请链接已生成',
      data: { code, url: `/invite/${code}` }
    });
  } catch (err) {
    console.error('生成邀请失败:', err);
    res.status(500).json({ code: 500, message: '生成邀请失败' });
  }
};

// 邀请列表（族长/长老查看，含状态与剩余次数）
exports.listInvites = (req, res) => {
  try {
    const { id } = req.params;
    const rows = db.prepare(`
      SELECT i.id, i.code, i.max_uses, i.use_count, i.expires_at, i.created_at,
             u.nickname AS creator_nickname
      FROM family_invites i
      LEFT JOIN users u ON i.created_by = u.id
      WHERE i.family_id = ?
      ORDER BY i.created_at DESC
      LIMIT 50
    `).all(id);
    const now = Date.now();
    const data = rows.map(r => {
      const expired = !!r.expires_at && now > new Date(r.expires_at).getTime();
      const used = r.max_uses > 0 && r.use_count >= r.max_uses;
      return {
        ...r,
        status: expired ? 'expired' : used ? 'used' : 'active',
        remaining: r.max_uses > 0 ? Math.max(0, r.max_uses - r.use_count) : -1,
        url: `/invite/${r.code}`
      };
    });
    res.json({ code: 0, data });
  } catch (err) {
    console.error('获取邀请列表失败:', err);
    res.status(500).json({ code: 500, message: '获取邀请列表失败' });
  }
};

// 撤销邀请（族长/长老可操作）
exports.revokeInvite = (req, res) => {
  try {
    const { id, inviteId } = req.params;
    const operatorId = req.user.id;
    const invite = db.prepare('SELECT * FROM family_invites WHERE id = ? AND family_id = ?').get(inviteId, id);
    if (!invite) {
      return res.status(404).json({ code: 404, message: '邀请不存在' });
    }
    db.prepare('DELETE FROM family_invites WHERE id = ?').run(inviteId);
    db.prepare('INSERT INTO family_logs (family_id, user_id, action, detail) VALUES (?, ?, ?, ?)')
      .run(id, operatorId, 'revoke_invite', JSON.stringify({ code: invite.code }));
    res.json({ code: 0, message: '邀请已撤销' });
  } catch (err) {
    console.error('撤销邀请失败:', err);
    res.status(500).json({ code: 500, message: '撤销邀请失败' });
  }
};

// 查看邀请信息（登录用户可访问）
exports.getInvite = (req, res) => {
  try {
    const { code } = req.params;

    const invite = db.prepare(`
      SELECT i.*, f.name as family_name, f.surname as family_surname, f.avatar as family_avatar,
             u.nickname as inviter_nickname
      FROM family_invites i
      LEFT JOIN families f ON i.family_id = f.id
      LEFT JOIN users u ON i.created_by = u.id
      WHERE i.code = ?
    `).get(code);

    if (!invite) {
      return res.status(404).json({ code: 404, message: '邀请链接无效或已失效' });
    }

    // 检查是否过期
    if (invite.expires_at) {
      const now = new Date();
      const expires = new Date(invite.expires_at);
      if (now > expires) {
        return res.status(410).json({ code: 410, message: '邀请链接已过期' });
      }
    }

    // 检查是否已达最大使用次数
    if (invite.max_uses > 0 && invite.use_count >= invite.max_uses) {
      return res.status(410).json({ code: 410, message: '邀请链接已达最大使用次数' });
    }

    res.json({
      code: 0,
      data: {
        code: invite.code,
        family_name: invite.family_name,
        family_surname: invite.family_surname,
        family_avatar: invite.family_avatar,
        inviter_nickname: invite.inviter_nickname,
        max_uses: invite.max_uses,
        use_count: invite.use_count,
        expires_at: invite.expires_at,
        remaining: invite.max_uses > 0 ? invite.max_uses - invite.use_count : -1
      }
    });
  } catch (err) {
    console.error('获取邀请信息失败:', err);
    res.status(500).json({ code: 500, message: '获取邀请信息失败' });
  }
};

// 接受邀请
exports.acceptInvite = (req, res) => {
  try {
    const { code } = req.params;
    const userId = req.user.id;

    const invite = db.prepare(`
      SELECT i.*, f.max_members,
        (SELECT COUNT(*) FROM family_members WHERE family_id = i.family_id) as member_count
      FROM family_invites i
      LEFT JOIN families f ON i.family_id = f.id
      WHERE i.code = ?
    `).get(code);

    if (!invite) {
      return res.status(404).json({ code: 404, message: '邀请链接无效' });
    }

    // 检查过期
    if (invite.expires_at) {
      if (new Date() > new Date(invite.expires_at)) {
        return res.status(410).json({ code: 410, message: '邀请链接已过期' });
      }
    }

    // 检查次数
    if (invite.max_uses > 0 && invite.use_count >= invite.max_uses) {
      return res.status(410).json({ code: 410, message: '邀请链接已达最大使用次数' });
    }

    // 检查成员上限
    if (invite.member_count >= invite.max_members) {
      return res.status(400).json({ code: 400, message: '该家族成员已满' });
    }

    // 检查用户是否已在其他家族
    const existingMember = db.prepare('SELECT id, family_id FROM family_members WHERE user_id = ?').get(userId);
    if (existingMember) {
      if (existingMember.family_id === invite.family_id) {
        return res.status(400).json({ code: 400, message: '您已是该家族成员' });
      }
      return res.status(400).json({ code: 400, message: '您已属于其他家族，请先退出' });
    }

    const result = db.transaction(() => {
      db.prepare(`INSERT INTO family_members (family_id, user_id, position) VALUES (?, ?, 'member')`)
        .run(invite.family_id, userId);

      db.prepare('UPDATE family_invites SET use_count = use_count + 1 WHERE id = ?')
        .run(invite.id);

      db.prepare('INSERT INTO family_logs (family_id, user_id, action, detail) VALUES (?, ?, ?, ?)')
        .run(invite.family_id, userId, 'accept_invite', JSON.stringify({ code }));
    });
    result();

    res.json({ code: 0, message: '成功加入家族', data: { family_id: invite.family_id } });
  } catch (err) {
    console.error('接受邀请失败:', err);
    res.status(500).json({ code: 500, message: '接受邀请失败' });
  }
};

// ==================== 非账号成员操作（基于 memberId） ====================

// 基于 memberId 更新成员档案
exports.updateMemberProfileById = (req, res) => {
  try {
    const { memberId } = req.params;
    const operatorId = req.user.id;
    const isAdmin = req.user.role_code === 'admin';

    const target = db.prepare('SELECT * FROM family_members WHERE id = ?').get(memberId);
    if (!target) {
      return res.status(404).json({ code: 404, message: '成员不存在' });
    }

    // 权限：族长/长老/管理员 或 本人
    const operator = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(target.family_id, operatorId);
    const isSelf = target.user_id === operatorId;

    if (!isSelf && !isAdmin && (!operator || operator.position === 'member')) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }

    const {
      real_name, style_name, alias, sibling_rank,
      birth_date, death_date, burial_location,
      education, occupation, biography,
      spouse_name, spouse_info,
      generation, gender,
      generation_char, generation_order,
      lineage_status, marriage_info, parent_id,
      phone, wechat, qq, address,
      burial_lat, burial_lng
    } = req.body;

    const updates = [];
    const params = [];

    const strFields = [
      'real_name', 'style_name', 'alias',
      'birth_date', 'death_date', 'burial_location',
      'education', 'occupation', 'biography',
      'spouse_name', 'spouse_info',
      'generation', 'gender',
      'generation_char',
      'lineage_status', 'marriage_info',
      'phone', 'wechat', 'qq', 'address'
    ];

    strFields.forEach(f => {
      if (req.body[f] !== undefined) {
        updates.push(`${f} = ?`);
        params.push(req.body[f]);
      }
    });

    if (req.body.sibling_rank !== undefined) {
      updates.push('sibling_rank = ?');
      params.push(Number(req.body.sibling_rank));
    }

    if (req.body.generation_order !== undefined) {
      updates.push('generation_order = ?');
      params.push(Number(req.body.generation_order));
    }

    if (req.body.parent_id !== undefined) {
      const newParentId = req.body.parent_id || null;
      // 父节点必须属于同一家族
      if (newParentId && !isValidParent(target.family_id, newParentId)) {
        return res.status(400).json({ code: 400, message: '父节点不存在或不属于该家族' });
      }
      // 循环引用检测
      if (newParentId && wouldCreateCycle(target.family_id, Number(memberId), newParentId)) {
        return res.status(400).json({ code: 400, message: '不能将成员挂到自己的后代节点下，这会导致族谱树循环引用' });
      }
      updates.push('parent_id = ?');
      params.push(newParentId);
    }

    if (req.body.burial_lat !== undefined) {
      updates.push('burial_lat = ?');
      params.push(req.body.burial_lat);
    }
    if (req.body.burial_lng !== undefined) {
      updates.push('burial_lng = ?');
      params.push(req.body.burial_lng);
    }

    if (updates.length === 0) {
      return res.status(400).json({ code: 400, message: '没有要更新的字段' });
    }

    params.push(memberId);
    db.prepare(`UPDATE family_members SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id, detail) VALUES (?, ?, ?, ?, ?)')
      .run(target.family_id, operatorId, 'update_profile', target.user_id, JSON.stringify(req.body));

    // 返回更新后的成员
    const updated = db.prepare(`
      SELECT fm.*, u.username, u.nickname, u.email, u.avatar as user_avatar
      FROM family_members fm
      LEFT JOIN users u ON fm.user_id = u.id
      WHERE fm.id = ?
    `).get(memberId);

    res.json({ code: 0, message: '档案更新成功', data: updated });
  } catch (err) {
    console.error('更新成员档案失败:', err);
    res.status(500).json({ code: 500, message: '更新成员档案失败' });
  }
};

// 基于 memberId 移除成员
exports.removeMemberById = (req, res) => {
  try {
    const { memberId } = req.params;
    const operatorId = req.user.id;
    const isAdmin = req.user.role_code === 'admin';

    const target = db.prepare('SELECT * FROM family_members WHERE id = ?').get(memberId);
    if (!target) {
      return res.status(404).json({ code: 404, message: '成员不存在' });
    }

    if (target.position === 'owner') {
      return res.status(403).json({ code: 403, message: '不能移除族长' });
    }

    // 权限
    const operator = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?')
      .get(target.family_id, operatorId);
    if (!isAdmin && (!operator || operator.position === 'member')) {
      return res.status(403).json({ code: 403, message: '权限不足' });
    }
    if (!isAdmin && operator.position === 'elder' && target.position === 'elder') {
      return res.status(403).json({ code: 403, message: '长老不能移除其他长老' });
    }
    // 有子女节点的成员不能直接移除，避免族谱树断裂成孤儿根
    if (memberHasChildren(target.family_id, memberId)) {
      return res.status(400).json({ code: 400, message: '该成员名下有子女/后代记录，无法直接移除；请先调整其子女的父节点归属' });
    }

    db.prepare('DELETE FROM family_members WHERE id = ?').run(memberId);

    db.prepare('INSERT INTO family_logs (family_id, user_id, action, target_user_id) VALUES (?, ?, ?, ?)')
      .run(target.family_id, operatorId, 'remove_member', target.user_id);

    res.json({ code: 0, message: '已移除成员' });
  } catch (err) {
    console.error('移除成员失败:', err);
    res.status(500).json({ code: 500, message: '移除成员失败' });
  }
};
