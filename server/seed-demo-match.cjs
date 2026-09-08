// 相亲广场演示数据：5 份档案 + 互赞关系（可重复执行）
const API = 'http://localhost:3001/api';
const PWD = 'pass1234';
async function api(method, path, { token, body } = {}) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  const r = await fetch(API + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let d = null; try { d = JSON.parse(t); } catch {}
  if (!r.ok || (d && d.code !== 0)) throw new Error(`${method} ${path} -> HTTP ${r.status}: ${d?.message || t.slice(0, 120)}`);
  return d;
}
async function login(u) { const r = await api('POST', '/auth/login', { body: { username: u, password: PWD } }); return r.data.token; }
async function reg(u, n) { const r = await api('POST', '/auth/register', { body: { username: u, password: PWD, nickname: n } }); return r.data.token; }
async function me(token) { const r = await api('GET', '/auth/me', { token }); return r.data.user; }
async function pid(token) { return (await api('GET', '/match/my', { token })).data.profile.profile_id; }
async function like(token, pidTo) { try { const r = await api('POST', `/match/likes/${pidTo}`, { token }); return r.data?.data?.matched || false; } catch (e) { console.log('  跳过:', e.message); return false; } }

async function main() {
  const fams = (await api('GET', '/families?pageSize=100&keyword=', {})).data.list;
  const fidWang = fams.find(f => f.code === 'wang_jinan_2026').id;
  const fidZhang = fams.find(f => f.code === 'zhang_chengdu_2026').id;

  // demo_chen 入王氏（自由加入）；demo_fang 入张氏（申请→审批）
  let tChen = null, tFang = null;
  try { tChen = await login('demo_chen'); } catch { tChen = await reg('demo_chen', '王晓婷'); }
  try { tFang = await login('demo_fang'); } catch { tFang = await reg('demo_fang', '林芳华'); }
  const memCheck = async (token) => (await api('GET', '/families/my', { token })).data;
  if (!(await memCheck(tChen))) {
    const j = await api('POST', `/families/${fidWang}/applications`, { token: tChen, body: { name: '王晓婷' } });
    console.log('王晓婷入王氏:', j.message);
  }
  if (!(await memCheck(tFang))) {
    await api('POST', `/families/${fidZhang}/applications`, { token: tFang, body: { name: '林芳华' } });
    const owner = await login('demo_zhang');
    const apps = await api('GET', `/families/${fidZhang}/applications`, { token: owner });
    const u = await me(tFang);
    const app = apps.data.list.find(a => a.user_id === u.id);
    const ap = await api('PUT', `/families/${fidZhang}/applications/${app.id}`, { token: owner, body: { action: 'approved' } });
    console.log('林芳华入张氏:', ap.message);
  }

  const save = (token, data) => api('POST', '/match', { token, body: data });
  const tLi = await login('demo_li'), tWang = await login('demo_wang'), tZhang = await login('demo_zhang');
  await save(tLi, { name: '李广泽', gender: 'male', birth_date: '1989-04-20', height_cm: 175, education: '大专', occupation: '电子贸易经营', city: '深圳', hometown: '广东梅州', introduce: '梅州陇西堂李氏后人，现居深圳经营电子贸易。性格务实开朗，周末爱爬山和逛博物馆，希望找一位同乡同根、踏实的姑娘共度余生。', target_gender: 'female', target_min_age: 25, target_max_age: 40, status: 1 });
  await save(tWang, { name: '王守仁', gender: 'male', birth_date: '1990-11-03', height_cm: 178, education: '本科', occupation: '粮油生意（家族油坊）', city: '济南', hometown: '山东济南', introduce: '济南三槐王氏族人，经营家族粮油生意。为人忠厚、顾家，喜欢老济南的烟火气，愿与一位通情达理的她相伴。', target_gender: 'female', target_min_age: 22, target_max_age: 35, status: 1 });
  await save(tZhang, { name: '张景和', gender: 'male', birth_date: '1992-08-09', height_cm: 176, education: '本科', occupation: '家具厂负责人', city: '成都', hometown: '四川成都', introduce: '成都清河堂张氏后人，经营家具厂。热爱传统木艺，闲暇研究族谱与乡史。希望遇见一位温柔知礼的女孩子。', target_gender: 'female', target_min_age: 23, target_max_age: 34, status: 1 });
  await save(tChen, { name: '王晓婷', gender: 'female', birth_date: '1993-06-18', height_cm: 163, education: '本科', occupation: '小学教师', city: '济南', hometown: '山东济南', introduce: '王氏宗族一员，济南小学教师。性格温和，喜欢读书、养花，认同"忠厚传家"的家风，想结识本分上进的男士。', target_gender: 'male', target_min_age: 26, target_max_age: 38, status: 1 });
  await save(tFang, { name: '林芳华', gender: 'female', birth_date: '1995-12-25', height_cm: 160, education: '硕士', occupation: '高校行政', city: '成都', hometown: '四川成都', introduce: '张氏宗族成员（随母族），成都高校行政。爱好书法与茶艺，家训"耕读传家"，希望遇到三观正、有担当的另一半。', target_gender: 'male', target_min_age: 27, target_max_age: 40, status: 1 });

  const pLi = await pid(tLi), pWang = await pid(tWang), pZhang = await pid(tZhang), pChen = await pid(tChen), pFang = await pid(tFang);
  await like(tLi, pChen); await like(tChen, pLi);    // li ↔ chen 匹配
  await like(tZhang, pChen);                          // zhang → chen（待回赞）
  await like(tFang, pLi); await like(tFang, pWang);   // fang → li/wang
  await like(tWang, pFang);                           // wang → fang
  console.log('互赞关系已建立 ✅');

  for (const [u, label] of [['demo_li', '李广泽'], ['demo_wang', '王守仁'], ['demo_zhang', '张景和'], ['demo_chen', '王晓婷'], ['demo_fang', '林芳华']]) {
    const t = u === 'demo_chen' ? tChen : u === 'demo_fang' ? tFang : await login(u);
    const my = await api('GET', '/match/my', { token: t });
    const fmt = (a) => a.map(x => x.name).join(',') || '无';
    console.log(`[${label}] 关注我的=${fmt(my.data.liked_me)} ｜ 我关注的=${fmt(my.data.i_liked)} ｜ 匹配=${fmt(my.data.matches)}`);
  }
  console.log('\nDONE');
}
main().catch(e => { console.error('FATAL', e); process.exit(1); });
