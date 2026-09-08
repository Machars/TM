/**
 * 演示数据：生成三个家族（族谱世系 + 财务 + 公告 + 邀请）
 * 运行：cd server && node seed-demo-families.cjs （需后端运行于 localhost:3001）
 * 幂等：家族 code 已存在则跳过。
 * 登录账号（密码均为 pass1234）：
 *   demo_li   —— 梅州李氏（陇西堂）· owner 始祖 李广泽
 *   demo_wang —— 济南三槐王氏（三槐堂，自由加入）· owner 始祖 王守仁
 *   demo_zhang—— 成都清河张氏（清河堂）· owner 始祖 张景和
 */
const BASE = 'http://localhost:3001/api';
const PWD = 'pass1234';

async function api(method, path, { token, body } = {}) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  const r = await fetch(BASE + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text();
  let d = null; try { d = JSON.parse(t); } catch {}
  if (!r.ok || (d && d.code !== 0)) {
    throw new Error(`${method} ${path} -> HTTP ${r.status}: ${d?.message || t.slice(0, 160)}`);
  }
  return d;
}
async function register(username, nickname) {
  const r = await api('POST', '/auth/register', { body: { username, password: PWD, nickname } });
  return r.data.token;
}
async function login(username) {
  const r = await api('POST', '/auth/login', { body: { username, password: PWD } });
  return r.data.token;
}
async function findFamily(code) {
  const l = await api('GET', `/families?keyword=${encodeURIComponent(code)}`, {});
  return (l.data?.list || []).find(f => f.code === code) || null;
}

// 一个家族的全部生成逻辑
async function seedFamily(spec) {
  if (await findFamily(spec.code)) {
    console.log(`- 跳过：${spec.name}（${spec.code}）已存在`);
    return;
  }
  console.log(`\n== 生成：${spec.name} ${spec.hall || ''}（${spec.code}）==`);

  const token = await register(spec.username, spec.nickname);
  await api('POST', '/families', { token, body: {
    name: spec.name, code: spec.code, surname: spec.surname, region: spec.region,
    hall_name: spec.hall, ancestral_home: spec.homeland, generation_poem: spec.poem,
    founding_ancestor: spec.founder, migrated_from: spec.migratedFrom,
    migration_time: spec.migrationTime, branch_name: spec.branch,
    description: spec.description, include_daughters: spec.includeDaughters ? 1 : 0, join_mode: spec.joinMode
  } });
  const fam = await findFamily(spec.code);
  const fid = fam.id;

  // 补全家族文化栏 + 加入方式（createFamily 不接收 join_mode，需单独更新）
  await api('PUT', `/families/${fid}`, { token, body: {
    introduction: spec.introduction, history: spec.history,
    development: spec.development, family_rules: spec.familyRules,
    join_mode: spec.joinMode || 'approval'
  } });

  // 族长 = 始祖档案
  const my = await api('GET', '/families/my', { token });
  const ownerId = my.data.id; // family_members.id
  await api('PUT', `/families/${fid}/members/${my.data.user_id}/profile`, { token, body: {
    real_name: spec.ancestor.name, gender: spec.ancestor.gender,
    generation: spec.ancestor.generation || '始祖', generation_order: spec.ancestor.order || 1,
    generation_char: spec.ancestor.char || spec.poem.replace(/\s+/g, '')[0] || '',
    birth_date: spec.ancestor.birth || '', death_date: spec.ancestor.death || '',
    biography: spec.ancestor.bio || ''
  } });

  // 世系成员（纯族谱记录），parent 支持前序 key 或 'founder'
  const idMap = { founder: ownerId };
  const poem = spec.poem.replace(/\s+/g, '');
  for (const m of spec.members) {
    const parentId = m.parent ? (typeof m.parent === 'string' ? idMap[m.parent] : m.parent) : undefined;
    const body = { mode: 'create', real_name: m.name, gender: m.gender };
    if (parentId) body.parent_id = parentId;
    if (m.birth) body.birth_date = m.birth;
    if (m.death) body.death_date = m.death;
    if (m.bio) body.biography = m.bio;
    if (m.lineage) body.lineage_status = m.lineage;
    const r = await api('POST', `/families/${fid}/add-member`, { token, body });
    idMap[m.key] = r.data.id;
    console.log(`  + 族人 ${m.name}（${m.gender === 'female' ? '女' : '男'}）${m.lineage ? `世系:${m.lineage}` : ''}`);
  }

  // 财务流水
  for (const f of spec.finance) {
    await api('POST', `/families/${fid}/finance`, { token, body: {
      type: f.type, amount: f.amount, category: f.category, description: f.description || ''
    } });
  }
  const fin = await api('GET', `/families/${fid}/finance?pageSize=20`, { token });
  console.log(`  财务流水 ${fin.data.list.length} 笔，当前余额 ${fin.data.balance}`);

  // 公告
  for (const a of spec.announcements) {
    await api('POST', `/families/${fid}/announcements`, { token, body: {
      title: a.title, content: a.content, is_pinned: a.pinned ? 1 : 0
    } });
  }
  console.log(`  公告 ${spec.announcements.length} 条`);

  // 邀请
  for (const iv of spec.invites || []) {
    await api('POST', `/families/${fid}/invites`, { token, body: { maxUses: iv.maxUses || 0, expiresInDays: iv.days || 0 } });
  }
  console.log(`  邀请 ${(spec.invites || []).length} 条，族长账号：${spec.username} / ${PWD}`);
}

const li = {
  username: 'demo_li', nickname: '李广泽', name: '梅州李氏宗族', code: 'li_meizhou_2026',
  surname: '李', region: '广东梅州', hall: '陇西堂', homeland: '陇西郡',
  poem: '文明昌盛诗礼传家', founder: '李广泽',
  migratedFrom: '福建莆田', migrationTime: '明成化年间', branch: '长房·陇西堂',
  description: '明朝成化年间由福建莆田迁居梅州，以诗礼传家，子孙繁衍至今。',
  joinMode: 'approval',
  introduction: '梅州李氏陇西堂一族，源于陇西郡望，明代由福建莆田入粤。',
  history: '明成化年间，始祖李广泽携家自闽入粤，定居梅州。初以农耕为业，后设私塾课子，代有读书人。清中期族中多人赴南洋经商，汇资建祠修谱。',
  development: '如今在族约三百余人，分居梅州、广州、深圳及海外。近年设立族学基金，资助子孙完成学业。',
  familyRules: '一、敦孝悌以重人伦；二、尚诗书以启智慧；三、勤耕织以足衣食；四、戒骄奢以守家业；五、睦乡邻以息争讼。',
  ancestor: { name: '李广泽', gender: 'male', birth: '1921-03-12', death: '1998-09-28', bio: '明成化年间由福建莆田迁居梅州之始祖。勤耕重教，广布德泽，立陇西堂以祀远祖。' },
  members: [
    { key: 'g2a', name: '李国安', gender: 'male', parent: 'founder', birth: '1941-06-08', death: '2015-02-14', bio: '次子，继父业农耕，兼营山货，供子女读书，乐善好施。' },
    { key: 'g2b', name: '李国泰', gender: 'male', parent: 'founder', birth: '1950-11-03', bio: '三子，曾任乡村小学教师，退休后整理族谱。' },
    { key: 'g3a', name: '李志强', gender: 'male', parent: 'g2a', birth: '1965-04-20', bio: '国安长子，深圳经营电子贸易。' },
    { key: 'g3b', name: '李志远', gender: 'male', parent: 'g2a', birth: '1968-09-11', bio: '国安次子，梅州中学教师。' },
    { key: 'g3c', name: '李志明', gender: 'male', parent: 'g2a', birth: '1972-01-26', bio: '国安三子，广州医生。' },
    { key: 'g3d', name: '李志刚', gender: 'male', parent: 'g2b', birth: '1975-07-30', bio: '国泰之子，广州从事律师工作。' },
    { key: 'g4a', name: '李俊辉', gender: 'male', parent: 'g3a', birth: '1990-05-18', bio: '志强长子，海外留学归来，上海金融行业。' },
    { key: 'g4b', name: '李俊豪', gender: 'male', parent: 'g3a', birth: '1993-10-07', bio: '志强次子，梅州电商创业者。' }
  ],
  finance: [
    { type: 'income', amount: 5000, category: '会费', description: '2026年度族人会费（50 户 × 100）' },
    { type: 'expense', amount: 1200, category: '修缮', description: '陇西堂祖屋屋面补漏' },
    { type: 'income', amount: 2000, category: '捐赠', description: '李志强宗亲捐赠族学基金' },
    { type: 'expense', amount: 600, category: '祭祀', description: '清明祭祖香烛供品与聚餐' },
    { type: 'expense', amount: 300, category: '助学', description: '族学奖学金（两名学子）' }
  ],
  announcements: [
    { title: '清明祭祖安排（置顶）', pinned: true, content: '<h3>清明祭祖安排</h3><p>今年清明定于<b>4月5日上午9时</b>在陇西堂举行祭祖大典，请各房准时参加。</p><ul><li>集合地点：祠堂前广场</li><li>请自备香烛，祭品由族务统一置办</li><li>午宴登记请于4月2日前在群里报名</li></ul>' },
    { title: '族学基金 2026 年度申报开始', content: '族学基金面向本族在校学生开放申报，本科以上每人每年奖励 <u>1000 元</u>，请到李国泰处提交成绩单。<br>截止时间：9 月 30 日。' },
    { title: '族谱资料征集', content: '近期重修族谱，请各位族人提供以下资料：<ol><li>家中先人照片（可扫描）</li><li>迁徙与生平轶事</li><li>海外分支联系地址</li></ol>联系人：李志远。' }
  ],
  invites: [{ maxUses: 20, days: 30 }]
};

const wang = {
  username: 'demo_wang', nickname: '王守仁', name: '济南三槐王氏', code: 'wang_jinan_2026',
  surname: '王', region: '山东济南', hall: '三槐堂', homeland: '太原郡',
  poem: '忠厚传家远诗书继世长', founder: '王守仁',
  migratedFrom: '河南开封', migrationTime: '清康熙年间', branch: '三槐堂·历城房',
  description: '相传祖上为三槐堂王氏一脉，清初迁至济南历城，务农经商，诗书传家。',
  joinMode: 'free',
  introduction: '济南历城三槐王氏，崇尚忠厚传家、诗书继世。',
  history: '清康熙年间，始祖王守仁由开封迁至济南历城。先人务农兼营油坊，家道渐丰后延师教子。光绪年间族中出举人一人。',
  development: '现族人百余口，历城老宅留存祖屋与油坊旧址。族内每年办子弟读书会与老人慰问。',
  familyRules: '忠厚为本；诗书为业；勤俭为习；礼让为先。',
  includeDaughters: true,
  ancestor: { name: '王守仁', gender: 'male', birth: '1905-02-10', death: '1987-06-23', bio: '清康熙年间迁居历城之始祖，白手起家经营油坊，晚年设义学教乡里子弟。' },
  members: [
    { key: 'g2a', name: '王维礼', gender: 'male', parent: 'founder', birth: '1928-03-15', death: '2010-01-09', bio: '长子，接掌油坊，供弟妹读书。' },
    { key: 'g2b', name: '王维义', gender: 'male', parent: 'founder', birth: '1933-08-22', bio: '次子，历城中学退休教师。' },
    { key: 'g2c', name: '王玉兰', gender: 'female', parent: 'founder', birth: '1940-05-06', lineage: 'married_out', bio: '长女，嫁与邻县陈家，仍常回娘家主持祭扫。' },
    { key: 'g3a', name: '王志文', gender: 'male', parent: 'g2a', birth: '1955-04-02', bio: '维礼长子，接手油坊并拓展粮油批发生意。' },
    { key: 'g3b', name: '王志武', gender: 'male', parent: 'g2a', birth: '1959-12-18', bio: '维礼次子，机关退休。' },
    { key: 'g3c', name: '王志刚', gender: 'male', parent: 'g2b', birth: '1962-06-30', bio: '维义之子，济南高校教授。' },
    { key: 'g3d', name: '王秀丽', gender: 'female', parent: 'g2b', birth: '1966-09-14', lineage: 'married_out', bio: '维义之女，嫁于青岛刘氏。' },
    { key: 'g4a', name: '王浩然', gender: 'male', parent: 'g3a', birth: '1982-07-11', bio: '志文长子，接掌家族生意，热心族务。' },
    { key: 'g4b', name: '王雅静', gender: 'female', parent: 'g3c', birth: '1988-03-05', bio: '志刚之女，北京从事出版工作。' }
  ],
  finance: [
    { type: 'income', amount: 3000, category: '会费', description: '族人会费' },
    { type: 'expense', amount: 800, category: '敬老', description: '春节慰问 80 岁以上老人' },
    { type: 'income', amount: 1500, category: '捐赠', description: '王浩然宗亲捐族务经费' },
    { type: 'expense', amount: 450, category: '祭祀', description: '清明扫墓与族宴' }
  ],
  announcements: [
    { title: '族人子弟读书会 3 月开班（置顶）', pinned: true, content: '<p>本年度<b>读书会</b>面向族中小学与初中子弟开班，每周六上午在祖屋东厢举行。</p><p>授课内容：<em>《千字文》</em>、<em>《声律启蒙》</em>、作文与算学。</p>' },
    { title: '油坊旧址修缮说明', content: '历城油坊旧址本月底动工修缮为族史陈列室，施工期间请绕行。欢迎大家捐赠旧物、老照片。' }
  ],
  invites: [{ maxUses: 10, days: 60 }]
};

const zhang = {
  username: 'demo_zhang', nickname: '张景和', name: '成都清河张氏', code: 'zhang_chengdu_2026',
  surname: '张', region: '四川成都', hall: '清河堂', homeland: '清河郡',
  poem: '天开文运光前绪德泽绵长启后昆', founder: '张景和',
  migratedFrom: '湖北麻城', migrationTime: '清乾隆年间', branch: '清河堂·锦官城房',
  description: '湖广填四川时期入蜀，定居成都，世代耕读，注重族学。',
  joinMode: 'approval',
  introduction: '成都清河张氏，入蜀以来耕读传家，代有文士。',
  history: '清乾隆年间，始祖张景和随湖广填川之潮自麻城入蜀，定居成都东郊。初垦荒为业，后设塾授徒，子孙渐众，遂建清河堂。',
  development: '族人今约二百人，多居成都及周边，另有在渝、京、沪者。族内设有祖祠理事会，主持清明祭祀与修谱。',
  familyRules: '耕读为本，勤俭持家；尊长爱幼，敦睦宗族；急公好义，扶持桑梓。',
  ancestor: { name: '张景和', gender: 'male', birth: '1912-04-18', death: '1990-12-05', bio: '湖广填四川时入蜀始祖，塾师出身，一生设馆课徒，桃李满乡。' },
  members: [
    { key: 'g2a', name: '张振川', gender: 'male', parent: 'founder', birth: '1932-05-20', death: '2018-11-30', bio: '长子，务农兼木匠，手艺精湛，乡里有名。' },
    { key: 'g2b', name: '张振海', gender: 'male', parent: 'founder', birth: '1938-10-08', bio: '次子，过继邻房为嗣以继香火（仍录本支世系），后任村会计。', lineage: 'adopted' },
    { key: 'g2c', name: '张振山', gender: 'male', parent: 'founder', birth: '1946-02-25', bio: '三子，参军转业后在成都工作，热心宗族事务。' },
    { key: 'g3a', name: '张启华', gender: 'male', parent: 'g2a', birth: '1960-03-08', bio: '振川长子，木工世家传人，现经营家具厂。' },
    { key: 'g3b', name: '张启明', gender: 'male', parent: 'g2a', birth: '1965-12-16', bio: '振川次子，成都三甲医院主任医师。' },
    { key: 'g3c', name: '张启文', gender: 'male', parent: 'g2c', birth: '1968-06-21', bio: '振山之子，大学毕业后留校任教。' },
    { key: 'g4a', name: '张子轩', gender: 'male', parent: 'g3a', birth: '1988-08-09', bio: '启华之子，子承父业管理家具厂，积极组织族务。' },
    { key: 'g4b', name: '张雨桐', gender: 'female', parent: 'g3c', birth: '1993-11-27', bio: '启文之女，成都从事设计工作。' }
  ],
  finance: [
    { type: 'income', amount: 8000, category: '会费', description: '祖祠理事会年度会费' },
    { type: 'expense', amount: 2000, category: '修缮', description: '清河堂正厅与神龛修缮' },
    { type: 'income', amount: 3000, category: '捐赠', description: '张子轩捐建族史馆' },
    { type: 'expense', amount: 900, category: '助学', description: '奖励两名考入重点大学子弟' },
    { type: 'expense', amount: 700, category: '祭祀', description: '冬至祭祖宴' }
  ],
  announcements: [
    { title: '清河堂冬至祭祖通知（置顶）', pinned: true, content: '<p>本族定于<b>冬至日上午十时</b>在清河堂举行祭祖大典。</p><ol><li>请各房提前到堂内布置香案</li><li>参祭着深色服装</li><li>宴席按房登记，请于三天前报名</li></ol>' },
    { title: '族史馆展品征集', content: '族史馆筹建于东厢，现向全族征集老物件：<ul><li>农具、木工工具</li><li>老照片、书信、账册</li><li>旧课本、家训抄本</li></ul>联系张子轩。' }
  ],
  invites: [{ maxUses: 0, days: 0 }]
};

(async () => {
  try {
    await seedFamily(li);
    await seedFamily(wang);
    await seedFamily(zhang);
    console.log('\n全部完成 ✅（重新运行会自动跳过已存在家族）');
  } catch (e) {
    console.error('\n生成失败:', e.message);
    process.exit(1);
  }
})();
