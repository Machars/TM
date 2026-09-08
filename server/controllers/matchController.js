const db = require('../db');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const ALLOWED_MIME = {
  'image/jpeg': '.jpg', 'image/png': '.png', 'image/gif': '.gif', 'image/webp': '.webp', 'image/bmp': '.bmp',
  'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/ogg': '.ogg',
  'audio/mp4': '.m4a', 'audio/x-m4a': '.m4a',
  'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov'
};
const SIZE_CAP = { image: 10 * 1024 * 1024, audio: 30 * 1024 * 1024, video: 120 * 1024 * 1024 };

// 简易 multipart/form-data 解析（仅单请求单文件，服务于相亲媒体上传）
function parseMultipart(buf, boundary) {
  const sep = Buffer.from('--' + boundary);
  const parts = [];
  let pos = 0;
  while (true) {
    const idx = buf.indexOf(sep, pos);
    if (idx < 0) break;
    const headerStart = idx + sep.length;
    if (buf.slice(headerStart, headerStart + 2).toString() === '--') break; // 结尾
    // 跳过开头 CRLF
    let bodyStart = headerStart;
    if (buf[bodyStart] === 13 && buf[bodyStart + 1] === 10) bodyStart += 2;
    const headerEnd = buf.indexOf(Buffer.from('\r\n\r\n'), bodyStart);
    if (headerEnd < 0) break;
    const headerText = buf.slice(bodyStart, headerEnd).toString('utf8');
    const contentStart = headerEnd + 4;
    const nextIdx = buf.indexOf(sep, contentStart);
    if (nextIdx < 0) break;
    // 内容结尾为 "CRLF--"
    let contentEnd = nextIdx - 2;
    if (buf[contentEnd - 1] === 10 && buf[contentEnd - 2] === 13) contentEnd -= 2;
    const data = buf.slice(contentStart, Math.max(contentStart, contentEnd));
    const nameM = /name="([^"]*)"/.exec(headerText);
    const fileM = /filename="([^"]*)"/.exec(headerText);
    const typeM = /Content-Type:\s*([^\r\n]+)/i.exec(headerText);
    parts.push({
      name: nameM ? nameM[1] : '',
      filename: fileM ? fileM[1] : '',
      contentType: typeM ? typeM[1].trim().toLowerCase() : '',
      data
    });
    pos = nextIdx;
  }
  return parts;
}

// 相亲媒体上传（生活照/音频/视频）→ 返回 /uploads/xxx 相对地址
exports.uploadFile = (req, res) => {
  try {
    const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.from(req.body || '');
    const ctype = req.headers['content-type'] || '';
    const bm = /boundary=([^;]+)/i.exec(ctype);
    if (!bm || raw.length === 0) {
      return res.status(400).json({ code: 400, message: '请求需为 multipart/form-data 且包含文件' });
    }
    const parts = parseMultipart(raw, bm[1].trim());
    const file = parts.find(p => p.filename && p.data.length > 0);
    if (!file) return res.status(400).json({ code: 400, message: '未收到文件内容' });

    const ext = ALLOWED_MIME[file.contentType];
    if (!ext) return res.status(400).json({ code: 400, message: '不支持的文件类型（图片 jpg/png/gif/webp，音频 mp3/wav/ogg/m4a，视频 mp4/webm/mov）' });
    const kind = file.contentType.startsWith('image') ? 'image' : file.contentType.startsWith('audio') ? 'audio' : 'video';
    if (file.data.length > SIZE_CAP[kind]) {
      return res.status(400).json({ code: 400, message: `文件过大（${kind === 'image' ? '图片≤10MB' : kind === 'audio' ? '音频≤30MB' : '视频≤120MB'}）` });
    }

    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const name = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(UPLOAD_DIR, name), file.data);
    res.json({ code: 0, message: '上传成功', data: { url: `/uploads/${name}`, name: file.filename, contentType: file.contentType } });
  } catch (err) {
    console.error('上传文件失败:', err);
    res.status(500).json({ code: 500, message: '上传失败' });
  }
};

// ==================== 相亲广场（Phase 0/1） ====================

// 工具：由出生日期/年份计算年龄
function calcAge(birth) {
  if (!birth) return null;
  const s = String(birth).trim();
  let year = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) year = Number(s.slice(0, 4));
  else if (/^\d{4}$/.test(s)) year = Number(s);
  else {
    const m = s.match(/(\d{4})/);
    if (m) year = Number(m[1]);
  }
  if (!year) return null;
  const now = new Date();
  let age = now.getFullYear() - year;
  // 有完整日期时精确到月日
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const b = new Date(s);
    if (now < new Date(now.getFullYear(), b.getMonth(), b.getDate())) age -= 1;
  }
  return age;
}

// 我的家庭（用于同族屏蔽与身份锚点）
function myFamily(userId) {
  return db.prepare('SELECT * FROM family_members WHERE user_id = ?').get(userId) || null;
}

// 目标用户是否被「某人」拉黑 / 是否拉黑过某人
function blockedBetween(aId, bId) {
  return !!db.prepare(
    'SELECT id FROM match_blocks WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)'
  ).get(aId, bId, bId, aId);
}

function likeStatus(fromUserId, toUserId) {
  const iLiked = !!db.prepare('SELECT id FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').get(fromUserId, toUserId);
  const likedMe = !!db.prepare('SELECT id FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').get(toUserId, fromUserId);
  if (iLiked && likedMe) return 'matched';
  if (iLiked) return 'liked';
  if (likedMe) return 'liked_me';
  return 'none';
}

function userRow(userId) {
  const p = db.prepare(`SELECT p.*, u.nickname, u.avatar,
      f.name AS family_name, f.region AS family_region, f.hall_name, f.surname
    FROM match_profiles p
    LEFT JOIN users u ON u.id = p.user_id
    LEFT JOIN families f ON f.id = p.family_id
    WHERE p.user_id = ?`).get(userId);
  if (!p) return null;
  return p;
}

// 组装对外可见的个人卡片
function cardOf(row, viewerId) {
  const me = Number(viewerId);
  let photos = [];
  try { photos = JSON.parse(row.photos || '[]'); } catch {}
  return {
    profile_id: row.id,
    user_id: row.user_id,
    family_id: row.family_id,
    name: row.name || row.nickname || '未署名',
    avatar: row.avatar || '',
    gender: row.gender,
    age: calcAge(row.birth_date),
    birth_date: row.birth_date,
    height_cm: row.height_cm,
    education: row.education,
    occupation: row.occupation,
    city: row.city,
    hometown: row.hometown,
    introduce: row.introduce,
    target_gender: row.target_gender,
    family_name: row.family_name,
    family_region: row.family_region,
    hall_name: row.hall_name,
    surname: row.surname,
    status: row.status,
    is_parent: !!row.is_parent,
    child_user_id: row.child_user_id || null,
    child_name: row.child_name || '',
    child_birth_date: row.child_birth_date || '',
    child_relation: row.child_relation || '',
    // 家长代发时展示实际操作用户（如：王冬梅）
    account_name: row.is_parent ? (row.nickname || row.username || '') : '',
    // 媒体与深度资料
    photos,
    photo_count: photos.length,
    audio_url: row.audio_url || '',
    video_url: row.video_url || '',
    hobbies: row.hobbies || '',
    showcase: row.showcase || '',
    worldview: row.worldview || '',
    partner_reqs: row.partner_reqs || '',
    is_self: row.user_id === me,
    like: likeStatus(me, row.user_id),
    created_at: row.created_at
  };
}

// ---------- 广场列表 ----------
exports.list = (req, res) => {
  try {
    const { page = 1, pageSize = 20, gender, minAge, maxAge, city, sort = 'new' } = req.query;
    const userId = req.user.id;
    const fam = myFamily(userId);
    const myFamId = fam ? fam.family_id : -1;

    const rows = db.prepare(`
      SELECT p.*, u.nickname, u.avatar,
        f.name AS family_name, f.region AS family_region, f.hall_name, f.surname
      FROM match_profiles p
      LEFT JOIN users u ON u.id = p.user_id
      LEFT JOIN families f ON f.id = p.family_id
      WHERE p.status = 1 AND p.user_id <> ?
    `).all(userId);

    let list = rows
      .filter(r => r.family_id !== myFamId)                      // 同族屏蔽
      .filter(r => !blockedBetween(userId, r.user_id));          // 拉黑双向不可见

    if (gender && ['male', 'female'].includes(gender)) {
      list = list.filter(r => r.gender === gender);
    }
    if (city) {
      const kw = String(city).trim();
      list = list.filter(r => (r.city || '').includes(kw) || (r.family_region || '').includes(kw) || (r.hometown || '').includes(kw));
    }
    if (minAge !== undefined && minAge !== '') list = list.filter(r => (calcAge(r.birth_date) ?? 200) >= Number(minAge));
    if (maxAge !== undefined && maxAge !== '') list = list.filter(r => (calcAge(r.birth_date) ?? 0) <= Number(maxAge));

    if (sort === 'age') list.sort((a, b) => (calcAge(a.birth_date) ?? 200) - (calcAge(b.birth_date) ?? 200));
    else if (sort === 'city') list.sort((a, b) => String(a.city || a.family_region).localeCompare(String(b.city || b.family_region), 'zh'));
    else list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    const pNum = Math.max(1, parseInt(page, 10) || 1);
    const pSize = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
    const start = (pNum - 1) * pSize;
    const cards = enrichCards(list.slice(start, start + pSize).map(r => cardOf(r, userId)));

    res.json({
      code: 0,
      data: { list: cards, total: list.length, page: pNum, pageSize: pSize,
        my_family_id: myFamId, has_profile: !!db.prepare('SELECT id FROM match_profiles WHERE user_id = ?').get(userId) }
    });
  } catch (err) {
    console.error('获取相亲广场失败:', err);
    res.status(500).json({ code: 500, message: '获取相亲广场失败' });
  }
};

// ---------- 我的相亲中心 ----------
exports.my = (req, res) => {
  try {
    const userId = req.user.id;
    const myRow = userRow(userId);

    const likedMeRows = db.prepare(`
      SELECT p.*, u.nickname, u.avatar, f.name AS family_name, f.region AS family_region, f.hall_name, f.surname
      FROM match_likes l
      JOIN match_profiles p ON p.user_id = l.from_user_id
      LEFT JOIN users u ON u.id = p.user_id
      LEFT JOIN families f ON f.id = p.family_id
      WHERE l.to_user_id = ? AND p.status = 1
      ORDER BY l.created_at DESC
    `).all(userId).map(r => cardOf(r, userId));

    const iLikedRows = db.prepare(`
      SELECT p.*, u.nickname, u.avatar, f.name AS family_name, f.region AS family_region, f.hall_name, f.surname
      FROM match_likes l
      JOIN match_profiles p ON p.user_id = l.to_user_id
      LEFT JOIN users u ON u.id = p.user_id
      LEFT JOIN families f ON f.id = p.family_id
      WHERE l.from_user_id = ? AND p.status = 1
      ORDER BY l.created_at DESC
    `).all(userId).map(r => cardOf(r, userId));

    const matches = likedMeRows.filter(me => iLikedRows.some(il => il.user_id === me.user_id));

    enrichCards(likedMeRows);
    enrichCards(iLikedRows);
    const profileCard = myRow ? enrichCards([cardOf(myRow, userId)])[0] : null;

    res.json({
      code: 0,
      data: {
        profile: profileCard,
        liked_me: likedMeRows,
        i_liked: iLikedRows,
        matches
      }
    });
  } catch (err) {
    console.error('获取我的相亲中心失败:', err);
    res.status(500).json({ code: 500, message: '获取我的相亲中心失败' });
  }
};

// ---------- 开通 / 更新档案（支持家长严选模式） ----------
exports.upsertProfile = (req, res) => {
  try {
    const userId = req.user.id;
    const fam = myFamily(userId);
    if (!fam) {
      return res.status(400).json({ code: 400, message: '请先加入一个家族（实名族谱成员）再开通相亲档案' });
    }
    const {
      name, gender, birth_date, height_cm, education, occupation,
      city, hometown, introduce, target_gender, target_min_age, target_max_age, status,
      is_parent, child_user_id, child_name, child_birth_date, child_relation, child_consent
    } = req.body;

    const clean = (v, max) => (v === undefined || v === null ? '' : String(v).trim().slice(0, max));
    const parentMode = Number(is_parent) === 1;
    let effName = clean(name, 20) || null;
    let effBirth = birth_date ? String(birth_date).slice(0, 10) : '';
    let effChildUserId = null;
    let effChildName = '';
    let effChildBirth = '';
    let effChildRelation = '';
    let effConsent = 0;

    if (parentMode) {
      effChildUserId = parseInt(child_user_id, 10) || null;
      if (!effChildUserId) return res.status(400).json({ code: 400, message: '请选择对应子女（本家族成年族谱成员）' });
      if (effChildUserId === userId) return res.status(400).json({ code: 400, message: '不能为自己代发，请用本人档案' });
      const childMember = db.prepare('SELECT * FROM family_members WHERE family_id = ? AND user_id = ?').get(fam.family_id, effChildUserId);
      if (!childMember) return res.status(400).json({ code: 400, message: '子女须为本家族族谱成员' });
      const childOwn = db.prepare('SELECT id FROM match_profiles WHERE user_id = ?').get(effChildUserId);
      if (childOwn) return res.status(400).json({ code: 400, message: '该子女已开通自己的相亲档案' });
      const childAge = calcAge(child_birth_date);
      if (!childAge || childAge < 18) return res.status(400).json({ code: 400, message: '需子女年满 18 周岁' });
      if (Number(child_consent) !== 1) return res.status(400).json({ code: 400, message: '需子女本人（成年）同意后家长才能代发' });
      effName = clean(child_name, 20) || effName;
      effBirth = child_birth_date ? String(child_birth_date).slice(0, 10) : '';
      effChildName = effName;
      effChildBirth = effBirth;
      effChildRelation = clean(child_relation, 10) || '子女';
      effConsent = 1;
    }

    if (!gender || !['male', 'female'].includes(gender)) {
      return res.status(400).json({ code: 400, message: '请选择性别（家长模式填写子女性别）' });
    }
    const age = calcAge(effBirth);
    if (effBirth && age !== null && age < 18) {
      return res.status(400).json({ code: 400, message: '未满 18 岁暂不支持开通相亲档案' });
    }
    let effHeight = null;
    if (height_cm !== undefined && height_cm !== null && height_cm !== '') {
      const h = Number(height_cm);
      if (!Number.isFinite(h) || h < 100 || h > 250) {
        return res.status(400).json({ code: 400, message: '身高需在 100-250cm 之间' });
      }
      effHeight = h;
    }
    const tg = ['male', 'female', 'any'].includes(target_gender) ? target_gender : 'any';
    const tMin = Math.max(0, parseInt(target_min_age, 10) || 0);
    const tMax = Math.min(120, Math.max(tMin, parseInt(target_max_age, 10) || 100));

    const now = new Date().toISOString();
    const exist = db.prepare('SELECT * FROM match_profiles WHERE user_id = ?').get(userId);
    const openStatus = Number(status) ? 1 : 1;
    const prevRow = exist || null;

    // 媒体与深度资料字段（未提交时更新保留原值）
    const MEDIA_OK = /^(https?:\/\/|\/uploads\/)/i;
    const cleanStr = (v, max) => (v === undefined || v === null ? '' : String(v).trim().slice(0, max));
    let photosArr = [];
    if (Array.isArray(req.body.photos)) {
      photosArr = req.body.photos.map(s => String(s).trim()).filter(s => MEDIA_OK.test(s) && s.length < 300).slice(0, 9);
    } else if (prevRow && prevRow.photos) {
      try { photosArr = JSON.parse(prevRow.photos || '[]'); } catch { photosArr = []; }
    }
    const audioUrl = cleanStr(req.body.audio_url ?? (prevRow ? prevRow.audio_url : ''), 300);
    const videoUrl = cleanStr(req.body.video_url ?? (prevRow ? prevRow.video_url : ''), 300);
    const hobbiesT = cleanStr(req.body.hobbies ?? (prevRow ? prevRow.hobbies : ''), 500);
    const showcaseT = cleanStr(req.body.showcase ?? (prevRow ? prevRow.showcase : ''), 2000);
    const worldviewT = cleanStr(req.body.worldview ?? (prevRow ? prevRow.worldview : ''), 2000);
    const partnerReqsT = cleanStr(req.body.partner_reqs ?? (prevRow ? prevRow.partner_reqs : ''), 2000);

    const params = [
      effName, gender, effBirth, effHeight,
      clean(education, 30), clean(occupation, 30), clean(city, 30), clean(hometown, 30),
      clean(introduce, 1500), tg, tMin, tMax, openStatus,
      parentMode ? 1 : 0, effChildUserId, effChildName, effChildBirth, effChildRelation, effConsent,
      JSON.stringify(photosArr), audioUrl, videoUrl, hobbiesT, showcaseT, worldviewT, partnerReqsT
    ];

    if (exist) {
      db.prepare(`
        UPDATE match_profiles SET
          name = ?, gender = ?, birth_date = ?, height_cm = ?, education = ?, occupation = ?,
          city = ?, hometown = ?, introduce = ?, target_gender = ?, target_min_age = ?, target_max_age = ?,
          status = ?, is_parent = ?, child_user_id = ?, child_name = ?, child_birth_date = ?, child_relation = ?, child_consent = ?,
          photos = ?, audio_url = ?, video_url = ?, hobbies = ?, showcase = ?, worldview = ?, partner_reqs = ?,
          opened_at = COALESCE(opened_at, ?), updated_at = CURRENT_TIMESTAMP
        WHERE user_id = ?
      `).run(...params, openStatus === 1 ? now : null, userId);
    } else {
      db.prepare(`
        INSERT INTO match_profiles (user_id, family_id, name, gender, birth_date, height_cm,
          education, occupation, city, hometown, introduce, target_gender,
          target_min_age, target_max_age, status, is_parent, child_user_id, child_name,
          child_birth_date, child_relation, child_consent, photos, audio_url, video_url,
          hobbies, showcase, worldview, partner_reqs, opened_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(userId, fam.family_id, ...params, openStatus === 1 ? now : null);
    }

    res.json({ code: 0, message: openStatus === 1 ? '档案已开通（开放中）' : '档案已保存（已下架）', data: { status: openStatus, is_parent: parentMode ? 1 : 0 } });
  } catch (err) {
    console.error('保存相亲档案失败:', err);
    res.status(500).json({ code: 500, message: '保存相亲档案失败' });
  }
};

// ---------- 档案详情 ----------
exports.detail = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const row = db.prepare(`
      SELECT p.*, u.nickname, u.avatar, u.username,
        f.name AS family_name, f.region AS family_region, f.hall_name, f.surname, f.code AS family_code
      FROM match_profiles p
      LEFT JOIN users u ON u.id = p.user_id
      LEFT JOIN families f ON f.id = p.family_id
      WHERE p.id = ?
    `).get(profileId);
    if (!row || (row.status !== 1 && row.user_id !== userId)) {
      return res.status(404).json({ code: 404, message: '档案不存在或已下架' });
    }
    const fam = myFamily(userId);
    const sameFamily = fam && fam.family_id === row.family_id;
    const card = cardOf(row, userId);
    enrichCards([card]);
    const sys = computeSystem(row.user_id, row);
    res.json({
      code: 0,
      data: {
        ...card,
        is_same_family: sameFamily,
        is_blocked_by_target: !!db.prepare('SELECT id FROM match_blocks WHERE from_user_id = ? AND to_user_id = ?').get(row.user_id, userId),
        system_score: sys,
        // 同族评价（任何浏览者可见，仅同族成员可写）
        reviews: reviewsOf(row.user_id),
        review_ctx: reviewCtx(row, userId)
      }
    });
  } catch (err) {
    console.error('获取相亲档案详情失败:', err);
    res.status(500).json({ code: 500, message: '获取相亲档案详情失败' });
  }
};

// ---------- 感兴趣（赞） ----------
exports.like = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const target = db.prepare('SELECT * FROM match_profiles WHERE id = ? AND status = 1').get(profileId);
    if (!target) {
      return res.status(404).json({ code: 404, message: '档案不存在或已下架' });
    }
    if (target.user_id === userId) {
      return res.status(400).json({ code: 400, message: '不能对自己感兴趣' });
    }
    const fam = myFamily(userId);
    if (fam && fam.family_id === target.family_id) {
      return res.status(400).json({ code: 400, message: '同家族成员不能互相相亲（避免近亲）' });
    }
    if (blockedBetween(userId, target.user_id)) {
      return res.status(400).json({ code: 400, message: '你与对方存在拉黑关系，无法操作' });
    }
    const existing = db.prepare('SELECT id FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').get(userId, target.user_id);
    if (existing) {
      return res.json({ code: 0, message: '已表达过感兴趣', data: { matched: false } });
    }
    db.prepare('INSERT INTO match_likes (from_user_id, to_user_id) VALUES (?, ?)').run(userId, target.user_id);
    const back = db.prepare('SELECT id FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').get(target.user_id, userId);
    res.json({ code: 0, message: back ? '你们互有好感，匹配成功！' : '已表达感兴趣', data: { matched: !!back } });
  } catch (err) {
    console.error('点赞失败:', err);
    res.status(500).json({ code: 500, message: '操作失败' });
  }
};

// ---------- 取消感兴趣 ----------
exports.unlike = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const target = db.prepare('SELECT user_id FROM match_profiles WHERE id = ?').get(profileId);
    if (!target) return res.status(404).json({ code: 404, message: '档案不存在' });
    db.prepare('DELETE FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').run(userId, target.user_id);
    res.json({ code: 0, message: '已取消感兴趣' });
  } catch (err) {
    console.error('取消点赞失败:', err);
    res.status(500).json({ code: 500, message: '操作失败' });
  }
};

// ---------- 拉黑 ----------
exports.block = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const target = db.prepare('SELECT user_id FROM match_profiles WHERE id = ?').get(profileId);
    if (!target) return res.status(404).json({ code: 404, message: '档案不存在' });
    if (target.user_id === userId) return res.status(400).json({ code: 400, message: '不能拉黑自己' });
    const { reason = '' } = req.body || {};
    const result = db.transaction(() => {
      db.prepare('INSERT OR IGNORE INTO match_blocks (from_user_id, to_user_id, reason) VALUES (?, ?, ?)')
        .run(userId, target.user_id, String(reason).slice(0, 100));
      // 拉黑同时清除双方互赞
      db.prepare('DELETE FROM match_likes WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)')
        .run(userId, target.user_id, target.user_id, userId);
      // 拉黑即断联：删除两人间的私聊会话（消息随之级联删除）
      const pair = findPairConversation(userId, target.user_id);
      if (pair) db.prepare('DELETE FROM chat_conversations WHERE id = ?').run(pair.id);
    });
    result();
    res.json({ code: 0, message: '已拉黑该用户' });
  } catch (err) {
    console.error('拉黑失败:', err);
    res.status(500).json({ code: 500, message: '操作失败' });
  }
};

exports.unblock = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const target = db.prepare('SELECT user_id FROM match_profiles WHERE id = ?').get(profileId);
    if (!target) return res.status(404).json({ code: 404, message: '档案不存在' });
    db.prepare('DELETE FROM match_blocks WHERE from_user_id = ? AND to_user_id = ?').run(userId, target.user_id);
    res.json({ code: 0, message: '已解除拉黑' });
  } catch (err) {
    console.error('解除拉黑失败:', err);
    res.status(500).json({ code: 500, message: '操作失败' });
  }
};

// ---------- 举报（记录 + 提示） ----------
exports.report = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const target = db.prepare('SELECT user_id FROM match_profiles WHERE id = ?').get(profileId);
    if (!target) return res.status(404).json({ code: 404, message: '档案不存在' });
    const { reason = '', detail = '' } = req.body || {};
    if (!reason) return res.status(400).json({ code: 400, message: '请选择举报原因' });
    db.prepare('INSERT INTO match_reports (reporter_id, target_user_id, reason, detail) VALUES (?, ?, ?, ?)')
      .run(userId, target.user_id, String(reason).slice(0, 50), String(detail).slice(0, 500));
    res.json({ code: 0, message: '举报已提交，我们会尽快处理' });
  } catch (err) {
    console.error('举报失败:', err);
    res.status(500).json({ code: 500, message: '操作失败' });
  }
};

// ==================== Phase 1：互赞解锁聊天 / 防骚扰 ====================

// 查找两人之间恰好 2 人的私聊会话
function findPairConversation(u1, u2) {
  return db.prepare(`
    SELECT c.id FROM chat_conversations c
    WHERE c.type = 'private'
      AND (SELECT COUNT(*) FROM chat_participants WHERE conversation_id = c.id) = 2
      AND EXISTS (SELECT 1 FROM chat_participants WHERE conversation_id = c.id AND user_id = ?)
      AND EXISTS (SELECT 1 FROM chat_participants WHERE conversation_id = c.id AND user_id = ?)
    ORDER BY c.id DESC LIMIT 1
  `).get(u1, u2) || null;
}

// 互有好感（互相感兴趣）后才可开启相亲私聊
exports.startChat = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const target = db.prepare('SELECT * FROM match_profiles WHERE id = ?').get(profileId);
    if (!target || target.status !== 1) {
      return res.status(404).json({ code: 404, message: '档案不存在或已下架' });
    }
    if (target.user_id === userId) {
      return res.status(400).json({ code: 400, message: '不能与自己聊天' });
    }
    if (blockedBetween(userId, target.user_id)) {
      return res.status(400).json({ code: 400, message: '你与对方存在拉黑关系，无法聊天' });
    }
    // 互赞校验：必须双向感兴趣
    const iLiked = !!db.prepare('SELECT id FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').get(userId, target.user_id);
    const likedMe = !!db.prepare('SELECT id FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').get(target.user_id, userId);
    if (!iLiked || !likedMe) {
      return res.status(403).json({ code: 403, message: '只有互有好感（互相感兴趣）后才能私聊' });
    }

    const existing = findPairConversation(userId, target.user_id);
    if (existing) {
      const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(existing.id);
      return res.json({ code: 0, data: conv, message: '已有会话' });
    }

    const result = db.transaction(() => {
      const self = db.prepare('SELECT nickname, username FROM users WHERE id = ?').get(userId);
      const other = db.prepare('SELECT nickname, username FROM users WHERE id = ?').get(target.user_id);
      const fam = myFamily(userId);
      const familyId = fam ? fam.family_id : target.family_id;
      const name = `💘 ${self.nickname || self.username} & ${other.nickname || other.username}`;
      const r = db.prepare(`
        INSERT INTO chat_conversations (type, family_id, name, created_by)
        VALUES ('private', ?, ?, ?)
      `).run(familyId, name, userId);
      const convId = r.lastInsertRowid;
      db.prepare('INSERT INTO chat_participants (conversation_id, user_id) VALUES (?, ?)').run(convId, userId);
      db.prepare('INSERT INTO chat_participants (conversation_id, user_id) VALUES (?, ?)').run(convId, target.user_id);
      return convId;
    });
    const convId = result();
    const conv = db.prepare('SELECT * FROM chat_conversations WHERE id = ?').get(convId);
    res.json({ code: 0, message: '聊天已开启', data: conv });
  } catch (err) {
    console.error('开启相亲聊天失败:', err);
    res.status(500).json({ code: 500, message: '开启相亲聊天失败' });
  }
};

// ==================== Phase 2：同族评价 + 系统评分 + 红娘榜 ====================

const REVIEW_TAGS = ['品性端正', '孝顺父母', '待人真诚', '踏实肯干', '口碑很好', '性格温和', '家教良好', '勤快顾家', '邻里和睦', '值得信赖'];

// 我的族内身份（owner/elder/member）
function myFamilyPos(userId) {
  const m = db.prepare('SELECT position, family_id FROM family_members WHERE user_id = ?').get(userId);
  return m || null;
}

// 系统评分：资料完整度 + 信用（举报扣分）+ 活跃度（近30天聊天）
function computeSystem(userId, profileRow) {
  const p = profileRow || db.prepare('SELECT * FROM match_profiles WHERE user_id = ?').get(userId);
  if (!p) return { total: 0, completeness: 0, credit: 100, activity: 0 };
  const fields = [
    ['birth_date', 10], ['height_cm', 8], ['education', 14], ['occupation', 14],
    ['city', 10], ['hometown', 6], ['introduce', 26], ['avatar', 6]
  ];
  let score = 0;
  for (const [f, w] of fields) {
    if (p[f] || (f === 'avatar' && (p.avatar || p.user_avatar))) score += w;
  }
  const completeness = Math.round(score); // 常驻 2 项必填
  const pendingReports = db.prepare("SELECT COUNT(*) c FROM match_reports WHERE target_user_id = ? AND status = 'pending'").get(userId).c;
  const credit = Math.max(0, 100 - pendingReports * 25);
  const msgs = db.prepare(`
    SELECT COUNT(*) c FROM chat_messages
    WHERE sender_id = ? AND created_at >= datetime('now', '-30 days')
  `).get(userId).c;
  const activity = Math.min(100, 20 + Math.min(8, msgs) * 10);
  return {
    total: Math.round(0.6 * completeness + 0.2 * credit + 0.2 * activity),
    completeness, credit, activity
  };
}

// 某族人的有效评价（含背书标记、标签云）
function reviewsOf(targetUserId) {
  const rows = db.prepare(`
    SELECT r.*, u.nickname, u.username,
      fm.position AS reviewer_position
    FROM match_reviews r
    LEFT JOIN users u ON u.id = r.reviewer_id
    LEFT JOIN family_members fm ON fm.user_id = r.reviewer_id AND fm.family_id = r.family_id
    WHERE r.target_user_id = ? AND r.status = 1
    ORDER BY (r.endorsed_by IS NOT NULL) DESC, r.created_at DESC
  `).all(targetUserId);
  const tagCloud = {};
  let sum = 0;
  const list = rows.map(r => {
    let tags = [];
    try { tags = JSON.parse(r.tags || '[]'); } catch {}
    tags.forEach(t => { tagCloud[t] = (tagCloud[t] || 0) + 1; });
    sum += r.rating;
    return {
      id: r.id,
      rating: r.rating,
      tags,
      comment: r.comment,
      reviewer_name: r.nickname || r.username,
      reviewer_position: r.reviewer_position || 'member',
      endorsed: !!r.endorsed_by,
      appealed: !!r.appealed,
      created_at: r.created_at
    };
  });
  return {
    count: rows.length,
    avg: rows.length ? Math.round((sum / rows.length) * 10) / 10 : 0,
    endorsed: rows.filter(r => r.endorsed_by).length,
    tag_cloud: tagCloud,
    list
  };
}

// 给卡片数组附加评价统计与系统分（轻量）
function enrichCards(cards) {
  for (const c of cards) {
    try {
      const agg = db.prepare(`
        SELECT COUNT(*) c, COALESCE(AVG(rating), 0) avg,
          COALESCE(SUM(CASE WHEN endorsed_by IS NOT NULL THEN 1 ELSE 0 END), 0) e
        FROM match_reviews WHERE target_user_id = ? AND status = 1
      `).get(c.user_id);
      c.review_count = agg.c;
      c.review_avg = Math.round(agg.avg * 10) / 10;
      c.review_endorsed = agg.e;
      const p = db.prepare('SELECT * FROM match_profiles WHERE user_id = ?').get(c.user_id);
      c.system_score = computeSystem(c.user_id, p).total;
    } catch { /* 单卡异常不影响列表 */ }
  }
  return cards;
}

// 评价目标信息（是否同族可评 / 我的评价 / 是否管理者）
function reviewCtx(targetProfile, viewerId) {
  const fam = myFamily(viewerId);
  const sameFamily = fam && fam.family_id === targetProfile.family_id;
  const my = db.prepare('SELECT * FROM match_reviews WHERE target_user_id = ? AND reviewer_id = ? AND status = 1')
    .get(targetProfile.user_id, viewerId);
  return {
    can_review: sameFamily && targetProfile.user_id !== viewerId,
    is_manager: !!(fam && ['owner', 'elder'].includes(fam.position)),
    same_family: sameFamily,
    my_review: my ? { id: my.id, rating: my.rating, tags: safeTags(my.tags), comment: my.comment } : null
  };
}
function safeTags(tags) { try { return JSON.parse(tags || '[]'); } catch { return []; } }

// 提交/更新评价（仅同族成员可评）
exports.addReview = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const target = db.prepare('SELECT * FROM match_profiles WHERE id = ?').get(profileId);
    if (!target) return res.status(404).json({ code: 404, message: '档案不存在' });
    if (target.user_id === userId) return res.status(400).json({ code: 400, message: '不能评价自己' });
    const fam = myFamily(userId);
    if (!fam || fam.family_id !== target.family_id) {
      return res.status(403).json({ code: 403, message: '只有同族成员才能评价族人（亲友背书）' });
    }
    const rating = Math.min(5, Math.max(1, parseInt(req.body.rating, 10) || 5));
    let tags = Array.isArray(req.body.tags) ? req.body.tags : [];
    tags = [...new Set(tags.map(t => String(t).trim()).filter(t => REVIEW_TAGS.includes(t)))].slice(0, 3);
    const comment = String(req.body.comment || '').trim().slice(0, 300);

    const existing = db.prepare('SELECT id FROM match_reviews WHERE target_user_id = ? AND reviewer_id = ?').get(target.user_id, userId);
    if (existing) {
      db.prepare(`
        UPDATE match_reviews SET rating = ?, tags = ?, comment = ?, status = 1,
          appealed = 0, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(rating, JSON.stringify(tags), comment, existing.id);
    } else {
      db.prepare(`
        INSERT INTO match_reviews (target_user_id, reviewer_id, family_id, rating, tags, comment)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(target.user_id, userId, target.family_id, rating, JSON.stringify(tags), comment);
    }
    res.json({ code: 0, message: existing ? '评价已更新' : '评价已提交（感谢家人的背书）' });
  } catch (err) {
    console.error('提交评价失败:', err);
    res.status(500).json({ code: 500, message: '提交评价失败' });
  }
};

// 评价列表（供页面拉取）
exports.getReviews = (req, res) => {
  try {
    const { profileId } = req.params;
    const target = db.prepare('SELECT * FROM match_profiles WHERE id = ?').get(profileId);
    if (!target) return res.status(404).json({ code: 404, message: '档案不存在' });
    const ctx = reviewCtx(target, req.user.id);
    res.json({ code: 0, data: { ...reviewsOf(target.user_id), ...ctx } });
  } catch (err) {
    console.error('获取评价失败:', err);
    res.status(500).json({ code: 500, message: '获取评价失败' });
  }
};

// 删除评价（本人 / 同族族长、长老 / 管理员）
exports.deleteReview = (req, res) => {
  try {
    const { reviewId } = req.params;
    const userId = req.user.id;
    const rv = db.prepare('SELECT * FROM match_reviews WHERE id = ?').get(reviewId);
    if (!rv) return res.status(404).json({ code: 404, message: '评价不存在' });
    const fam = myFamily(userId);
    const isManager = fam && fam.family_id === rv.family_id && ['owner', 'elder'].includes(fam.position);
    if (rv.reviewer_id !== userId && !isManager && req.user.role_code !== 'admin') {
      return res.status(403).json({ code: 403, message: '仅本人或同族族长/长老可删除该评价' });
    }
    db.prepare('UPDATE match_reviews SET status = 0 WHERE id = ?').run(reviewId);
    res.json({ code: 0, message: '评价已删除' });
  } catch (err) {
    console.error('删除评价失败:', err);
    res.status(500).json({ code: 500, message: '删除评价失败' });
  }
};

// 族长/长老核实背书（提高评价可信度，防偏颇）
exports.endorseReview = (req, res) => {
  try {
    const { reviewId } = req.params;
    const userId = req.user.id;
    const rv = db.prepare('SELECT * FROM match_reviews WHERE id = ? AND status = 1').get(reviewId);
    if (!rv) return res.status(404).json({ code: 404, message: '评价不存在' });
    const fam = myFamily(userId);
    if (!fam || fam.family_id !== rv.family_id || !['owner', 'elder'].includes(fam.position)) {
      return res.status(403).json({ code: 403, message: '仅同族族长/长老可核实背书' });
    }
    if (rv.reviewer_id === userId) return res.status(400).json({ code: 400, message: '不能为自己的评价背书' });
    if (rv.endorsed_by) return res.status(400).json({ code: 400, message: '该评价已被核实过' });
    db.prepare('UPDATE match_reviews SET endorsed_by = ?, endorsed_at = CURRENT_TIMESTAMP WHERE id = ?').run(userId, reviewId);
    res.json({ code: 0, message: '已核实背书（该评价将优先展示）' });
  } catch (err) {
    console.error('背书失败:', err);
    res.status(500).json({ code: 500, message: '背书失败' });
  }
};

// 被评价人申诉（标记后对方看到"已申诉"提示；可再次点击撤销申诉）
exports.appealReview = (req, res) => {
  try {
    const { reviewId } = req.params;
    const userId = req.user.id;
    const rv = db.prepare('SELECT * FROM match_reviews WHERE id = ? AND status = 1').get(reviewId);
    if (!rv) return res.status(404).json({ code: 404, message: '评价不存在' });
    if (rv.target_user_id !== userId) return res.status(403).json({ code: 403, message: '仅被评价人可申诉' });
    const next = rv.appealed ? 0 : 1;
    db.prepare('UPDATE match_reviews SET appealed = ? WHERE id = ?').run(next, reviewId);
    res.json({ code: 0, message: next ? '已申诉，我们会关注该评价' : '已撤回申诉', data: { appealed: next } });
  } catch (err) {
    console.error('申诉失败:', err);
    res.status(500).json({ code: 500, message: '申诉失败' });
  }
};

// 族内可评价的相亲档案列表（本家族开通了相亲档案的族人）
exports.familyReviewTargets = (req, res) => {
  try {
    const userId = req.user.id;
    const fam = myFamily(userId);
    if (!fam) return res.status(403).json({ code: 403, message: '请先加入家族' });
    const targets = db.prepare(`
      SELECT p.id AS profile_id, p.user_id, p.name, p.gender, p.birth_date, p.education, p.occupation, p.city,
        u.nickname, u.avatar
      FROM match_profiles p
      LEFT JOIN users u ON u.id = p.user_id
      WHERE p.family_id = ? AND p.user_id <> ?
      ORDER BY p.updated_at DESC
    `).all(fam.family_id, userId);
    const cards = enrichCards(targets.map(t => ({ ...t, status: 1, family_name: '', family_region: '', hall_name: '', surname: '' })));
    // 计算年龄
    cards.forEach(c => { c.age = calcAge(c.birth_date); });
    res.json({
      code: 0,
      data: {
        list: cards,
        is_manager: ['owner', 'elder'].includes(fam.position),
        tags: REVIEW_TAGS,
        total: cards.length
      }
    });
  } catch (err) {
    console.error('获取族内评价列表失败:', err);
    res.status(500).json({ code: 500, message: '获取族内评价列表失败' });
  }
};

// 红娘榜：被族长/长老核实的介绍人（评价背书最多、口碑最好的族亲）
exports.redBrides = (req, res) => {
  try {
    const list = db.prepare(`
      SELECT u.id AS user_id, u.nickname, u.avatar,
        p.name AS profile_name, f.name AS family_name,
        COUNT(r.id) AS review_count,
        SUM(CASE WHEN r.endorsed_by IS NOT NULL THEN 1 ELSE 0 END) AS endorsed_count,
        ROUND(AVG(r.rating), 1) AS avg_rating
      FROM match_reviews r
      JOIN users u ON u.id = r.reviewer_id
      LEFT JOIN match_profiles p ON p.user_id = r.reviewer_id
      LEFT JOIN families f ON f.id = r.family_id
      WHERE r.status = 1
      GROUP BY r.reviewer_id
      ORDER BY endorsed_count DESC, avg_rating DESC, review_count DESC
      LIMIT 8
    `).all();
    res.json({ code: 0, data: list.map(x => ({ ...x, endorsed_count: Number(x.endorsed_count || 0), review_count: Number(x.review_count) })) });
  } catch (err) {
    console.error('获取红娘榜失败:', err);
    res.status(500).json({ code: 500, message: '获取红娘榜失败' });
  }
};

// ==================== Phase 3：跨族联谊活动 ====================

// 活动列表（默认只看未结束/开放；all=1 含历史）
exports.listEvents = (req, res) => {
  try {
    const userId = req.user.id;
    const { all, city } = req.query;
    const rows = db.prepare(`
      SELECT e.*, u.nickname AS creator_nickname,
        (SELECT COUNT(*) FROM match_event_participants p WHERE p.event_id = e.id) AS signed,
        (SELECT COUNT(*) FROM match_event_participants p WHERE p.event_id = e.id AND p.user_id = ?) AS mine
      FROM match_events e
      LEFT JOIN users u ON u.id = e.creator_id
      ORDER BY (e.starts_at >= datetime('now')) DESC, e.starts_at ASC
    `).all(userId);
    let list = rows;
    if (!all) {
      const oneHourAgo = Date.now() - 60 * 60 * 1000;
      list = list.filter(e => e.status === 'open' && (!e.starts_at || new Date(String(e.starts_at).replace(' ', 'T')) >= new Date(oneHourAgo)));
    }
    if (city) list = list.filter(e => (e.city || '').includes(city));
    res.json({ code: 0, data: { list } });
  } catch (err) {
    console.error('获取活动列表失败:', err);
    res.status(500).json({ code: 500, message: '获取活动列表失败' });
  }
};

// 创建活动（族谱成员可发起）
exports.createEvent = (req, res) => {
  try {
    const userId = req.user.id;
    const fam = myFamily(userId);
    if (!fam) return res.status(403).json({ code: 403, message: '仅族谱成员可发起联谊活动' });
    const { title, city, address, starts_at, duration_min, capacity, description } = req.body;
    if (!title || !String(title).trim()) return res.status(400).json({ code: 400, message: '请填写活动名称' });
    const cap = Math.min(500, Math.max(2, parseInt(capacity, 10) || 40));
    const dur = Math.min(600, Math.max(30, parseInt(duration_min, 10) || 120));
    const fname = db.prepare('SELECT name FROM families WHERE id = ?').get(fam.family_id);
    const r = db.prepare(`
      INSERT INTO match_events (creator_id, family_id, creator_family_name, title, city, address, starts_at, duration_min, capacity, description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(userId, fam.family_id, fname?.name || '', String(title).trim().slice(0, 60),
      String(city || '').slice(0, 30), String(address || '').slice(0, 120),
      starts_at ? String(starts_at).slice(0, 19) : '', dur, cap, String(description || '').slice(0, 800));
    res.json({ code: 0, message: '活动已发布', data: { id: r.lastInsertRowid } });
  } catch (err) {
    console.error('创建活动失败:', err);
    res.status(500).json({ code: 500, message: '创建活动失败' });
  }
};

// 删除活动（发起人或族内管理员/admin）
exports.deleteEvent = (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user.id;
    const ev = db.prepare('SELECT * FROM match_events WHERE id = ?').get(eventId);
    if (!ev) return res.status(404).json({ code: 404, message: '活动不存在' });
    const fam = myFamily(userId);
    const isOwnerAdmin = fam && fam.family_id === ev.family_id && ['owner', 'elder'].includes(fam.position);
    if (ev.creator_id !== userId && !isOwnerAdmin && req.user.role_code !== 'admin') {
      return res.status(403).json({ code: 403, message: '仅活动发起人或族内管理员可删除' });
    }
    db.prepare('DELETE FROM match_events WHERE id = ?').run(eventId);
    res.json({ code: 0, message: '活动已删除' });
  } catch (err) {
    console.error('删除活动失败:', err);
    res.status(500).json({ code: 500, message: '删除活动失败' });
  }
};

// 报名 / 取消报名
exports.signupEvent = (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user.id;
    const ev = db.prepare('SELECT * FROM match_events WHERE id = ? AND status = ?').get(eventId, 'open');
    if (!ev) return res.status(404).json({ code: 404, message: '活动不存在或已关闭' });
    const signed = db.prepare('SELECT COUNT(*) c FROM match_event_participants WHERE event_id = ?').get(eventId).c;
    if (signed >= ev.capacity) return res.status(400).json({ code: 400, message: '活动名额已满' });
    const mine = db.prepare('SELECT id FROM match_event_participants WHERE event_id = ? AND user_id = ?').get(eventId, userId);
    if (mine) return res.json({ code: 0, message: '你已报名该活动' });
    db.prepare('INSERT INTO match_event_participants (event_id, user_id) VALUES (?, ?)').run(eventId, userId);
    res.json({ code: 0, message: '报名成功' });
  } catch (err) {
    console.error('报名失败:', err);
    res.status(500).json({ code: 500, message: '报名失败' });
  }
};
exports.cancelSignup = (req, res) => {
  try {
    const { eventId } = req.params;
    const userId = req.user.id;
    db.prepare('DELETE FROM match_event_participants WHERE event_id = ? AND user_id = ?').run(eventId, userId);
    res.json({ code: 0, message: '已取消报名' });
  } catch (err) {
    console.error('取消报名失败:', err);
    res.status(500).json({ code: 500, message: '取消报名失败' });
  }
};

// ==================== Phase 3：喜事闭环 ====================

function normalizePair(a, b) {
  return a < b ? [a, b] : [b, a];
}
function insertFamilyAnnouncement(familyId, publisherId, title, content) {
  db.prepare('INSERT INTO family_announcements (family_id, title, content, publisher_id, is_pinned) VALUES (?, ?, ?, ?, 1)')
    .run(familyId, title, content, publisherId);
}
function unionInfo(row, viewerId) {
  const otherId = Number(row.user_a) === Number(viewerId) ? row.user_b : row.user_a;
  const meId = Number(row.user_a) === Number(viewerId) ? row.user_a : row.user_b;
  const other = db.prepare('SELECT nickname, avatar FROM users WHERE id = ?').get(otherId);
  const otherProfile = db.prepare('SELECT name, is_parent, child_name FROM match_profiles WHERE user_id = ?').get(otherId);
  return {
    id: row.id,
    status: row.status,
    requested_by_me: Number(row.requested_by) === Number(viewerId),
    confirmed: !!row.confirmed_by,
    announced: !!row.announced_at,
    other_user_id: otherId,
    other_name: otherProfile?.is_parent ? `${otherProfile.child_name || otherProfile.name}(家长代发)` : (otherProfile?.name || other?.nickname || '对方'),
    other_avatar: other?.avatar || '',
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

// 发起订婚登记（须互赞匹配，且双方均非家长代发档案）
exports.createUnion = (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user.id;
    const target = db.prepare('SELECT * FROM match_profiles WHERE id = ? AND status = 1').get(profileId);
    if (!target) return res.status(404).json({ code: 404, message: '档案不存在或已下架' });
    if (target.user_id === userId) return res.status(400).json({ code: 400, message: '不能与自己订婚' });
    const myProfile = db.prepare('SELECT * FROM match_profiles WHERE user_id = ?').get(userId);
    if (!myProfile) return res.status(403).json({ code: 403, message: '请先开通自己的相亲档案' });
    if (myProfile.is_parent || target.is_parent) {
      return res.status(400).json({ code: 400, message: '家长代发档案暂不支持直接订婚，请由子女本人账号操作' });
    }
    const iLiked = !!db.prepare('SELECT id FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').get(userId, target.user_id);
    const likedMe = !!db.prepare('SELECT id FROM match_likes WHERE from_user_id = ? AND to_user_id = ?').get(target.user_id, userId);
    if (!iLiked || !likedMe) return res.status(403).json({ code: 403, message: '需双方互有好感后才能登记' });
    const [a, b] = normalizePair(userId, target.user_id);
    const exist = db.prepare("SELECT * FROM match_unions WHERE user_a = ? AND user_b = ?").get(a, b);
    if (exist && exist.status !== 'cancelled') {
      return res.json({ code: 0, message: '双方已有订婚登记', data: { id: exist.id } });
    }
    if (exist && exist.status === 'cancelled') {
      db.prepare("UPDATE match_unions SET status = 'pending', requested_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(userId, exist.id);
      return res.json({ code: 0, message: '已重新发起订婚登记', data: { id: exist.id } });
    }
    const r = db.prepare("INSERT INTO match_unions (user_a, user_b, status, requested_by) VALUES (?, ?, 'pending', ?)").run(a, b, userId);
    res.json({ code: 0, message: '订婚登记已发起，等待对方确认', data: { id: r.lastInsertRowid } });
  } catch (err) {
    console.error('发起订婚登记失败:', err);
    res.status(500).json({ code: 500, message: '操作失败' });
  }
};

// 我的喜事记录
exports.myUnions = (req, res) => {
  try {
    const userId = req.user.id;
    const rows = db.prepare(`
      SELECT * FROM match_unions WHERE user_a = ? OR user_b = ?
      ORDER BY updated_at DESC
    `).all(userId, userId);
    res.json({ code: 0, data: rows.map(r => unionInfo(r, userId)) });
  } catch (err) {
    console.error('获取喜事记录失败:', err);
    res.status(500).json({ code: 500, message: '获取喜事记录失败' });
  }
};

// 确认订婚（另一方）→ 自动向两家发布联姻喜讯公告
exports.confirmUnion = (req, res) => {
  try {
    const { unionId } = req.params;
    const userId = req.user.id;
    const u = db.prepare("SELECT * FROM match_unions WHERE id = ? AND status = 'pending'").get(unionId);
    if (!u) return res.status(404).json({ code: 404, message: '待确认的订婚登记不存在' });
    if (Number(u.user_a) !== Number(userId) && Number(u.user_b) !== Number(userId)) {
      return res.status(403).json({ code: 403, message: '仅订婚双方可确认' });
    }
    if (Number(u.requested_by) === Number(userId)) {
      return res.status(400).json({ code: 400, message: '请等待对方确认（对方点击确认后即可成婚）' });
    }
    const profileA = db.prepare('SELECT name, is_parent, child_name FROM match_profiles WHERE user_id = ?').get(u.user_a);
    const profileB = db.prepare('SELECT name, is_parent, child_name FROM match_profiles WHERE user_id = ?').get(u.user_b);
    const nameOf = (p) => (p && p.is_parent ? `${p.child_name || p.name}(家长代发)` : (p && p.name) || '族人');
    const famA = db.prepare('SELECT family_id FROM match_profiles WHERE user_id = ?').get(u.user_a);
    const famB = db.prepare('SELECT family_id FROM match_profiles WHERE user_id = ?').get(u.user_b);
    const title = `🎉 喜讯：${nameOf(profileA)} × ${nameOf(profileB)} 缔结良缘`;
    const content = `<p>两家在<b>家族相亲广场</b>相识相知，现已订婚，特此向族亲报喜！</p><p>愿两姓联姻、秦晋之好，百年好合。</p>`;
    db.transaction(() => {
      db.prepare("UPDATE match_unions SET status = 'confirmed', confirmed_by = ?, announced_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(userId, u.id);
      if (famA) insertFamilyAnnouncement(famA.family_id, userId, title, content);
      if (famB) insertFamilyAnnouncement(famB.family_id, userId, title, content);
      db.prepare("INSERT INTO family_logs (family_id, user_id, action, target_user_id) VALUES (?, ?, ?, ?)").run(famA ? famA.family_id : 1, userId, 'union_confirm', u.user_b);
    })();
    res.json({ code: 0, message: '订婚确认成功，两家喜讯公告已发布 🎉' });
  } catch (err) {
    console.error('确认订婚失败:', err);
    res.status(500).json({ code: 500, message: '确认订婚失败' });
  }
};

// 取消订婚登记
exports.cancelUnion = (req, res) => {
  try {
    const { unionId } = req.params;
    const userId = req.user.id;
    const u = db.prepare("SELECT * FROM match_unions WHERE id = ? AND status != 'cancelled'").get(unionId);
    if (!u) return res.status(404).json({ code: 404, message: '登记不存在' });
    if (Number(u.user_a) !== Number(userId) && Number(u.user_b) !== Number(userId)) {
      return res.status(403).json({ code: 403, message: '仅订婚双方可操作' });
    }
    if (u.status === 'confirmed') {
      return res.status(400).json({ code: 400, message: '已确认的婚约如需解除，请联系族长/管理员处理' });
    }
    db.prepare("UPDATE match_unions SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(unionId);
    res.json({ code: 0, message: '已取消订婚登记' });
  } catch (err) {
    console.error('取消订婚登记失败:', err);
    res.status(500).json({ code: 500, message: '操作失败' });
  }
};
