// 《補習社帝國》100 學生圖鑑 v0.11.0
// Deterministic roster: 60 普通 / 25 優秀 / 10 稀有 / 4 傳說 / 1 神秘.
// Sprites are procedurally drawn cartoon busts (seeded look + expression),
// so every student looks different and nobody is "suffer looking".

function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const RARITIES = [
  { key: 'common', label: '普通', color: '#8a97ad', count: 60 },
  { key: 'good', label: '優秀', color: '#2b9d5c', count: 25 },
  { key: 'rare', label: '稀有', color: '#2b7de0', count: 10 },
  { key: 'legend', label: '傳說', color: '#f2a007', count: 4 },
  { key: 'mystery', label: '神秘', color: '#8b3fd9', count: 1 },
];
const RARITY_BY_KEY = Object.fromEntries(RARITIES.map(r => [r.key, r]));

// ~24 hand-written specials; the rest are combinatorial.
const SPECIALS = [
  { name: '??? 神秘轉校生', rarity: 'mystery', trait: '冇人知佢邊度嚟', desc: '學籍資料全部空白，連老師都唔敢問。', mult: 3.0, speed: 1.1, subject: '???', event: 'mystery_offer', expr: 'cool', hair: 'hood', accessory: 'mask' },
  { name: '校長個仔 阿朗', rarity: 'legend', trait: '校長親生仔', desc: '佢老豆係校長，佢喺度讀書即係活廣告。', mult: 2.5, speed: 1.0, subject: '綜合', event: 'principal_son', expr: 'confident', hair: 'spiky', accessory: 'glasses' },
  { name: '未來老師 阿晴', rarity: 'legend', trait: '大個想做老師', desc: '成日幫同學補課，教得仲好過老師。', mult: 1.8, speed: 1.35, subject: '中文', event: 'future_teacher', expr: 'happy', hair: 'ponytail', accessory: 'hairpin' },
  { name: '天才學霸 子謙', rarity: 'legend', trait: 'IQ 160', desc: '未教已經識，嚟補習係為咗挑戰老師。', mult: 2.0, speed: 1.6, subject: '數學', event: 'genius_quiz', expr: 'cool', hair: 'fringe', accessory: 'glasses' },
  { name: '富二代 凱琳', rarity: 'legend', trait: '屋企有三層樓', desc: '學費唔係問題，設施唔夠靚先係問題。', mult: 5.0, speed: 0.95, subject: '英文', event: 'rich_demand', expr: 'confident', hair: 'long', accessory: 'earring' },
  { name: '家長係老師嘅 阿軒', rarity: 'rare', trait: '媽媽係名校老師', desc: '佢媽媽識好多老師，隨時介紹到人俾你。', mult: 1.6, speed: 1.15, subject: '科學', event: 'teacher_lead', expr: 'focused', hair: 'short', accessory: 'none' },
  { name: '夜貓子 小夜', rarity: 'rare', trait: '半夜先精神', desc: '朝早瞓到豬咁，夜晚溫書效率爆棚。', mult: 1.5, speed: 1.25, subject: '英文', event: 'night_owl', expr: 'sleepy', hair: 'bob', accessory: 'headphones' },
  { name: '運動健將 阿飛', rarity: 'rare', trait: '校隊短跑冠軍', desc: '跑得快，計數都快，成班同學都跟佢嚟。', mult: 1.4, speed: 1.3, subject: '數學', event: 'athlete_recruit', expr: 'happy', hair: 'spiky', accessory: 'headband' },
  { name: '小畫家 梵仔', rarity: 'rare', trait: '畫畫天才', desc: '佢畫嘅海報貼出街，招生效果一流。', mult: 1.4, speed: 1.05, subject: '中文', event: 'artist_poster', expr: 'curious', hair: 'messy', accessory: 'beret' },
  { name: '問題學生 阿Dee', rarity: 'rare', trait: '成日搞事', desc: '唔係打爛嘢就係帶頭起鬨，但其實好聰明。', mult: 1.3, speed: 1.2, subject: '綜合', event: 'problem_student', expr: 'funny', hair: 'mohawk', accessory: 'earring' },
  { name: '棋王 阿棋', rarity: 'rare', trait: '象棋校際冠軍', desc: '諗嘢深過海，數學證明難唔到佢。', mult: 1.6, speed: 1.2, subject: '數學', expr: 'focused', hair: 'short', accessory: 'glasses' },
  { name: '小廚神 美味', rarity: 'rare', trait: '煮嘢食一流', desc: '佢整嘅小食，成班同學搶住買。', mult: 1.5, speed: 1.0, subject: '科學', event: 'chef_snack', expr: 'happy', hair: 'bun', accessory: 'hairpin' },
  { name: '機械人迷 阿機', rarity: 'rare', trait: '自己砌機械人', desc: '科學堂永遠第一個舉手。', mult: 1.6, speed: 1.25, subject: '科學', expr: 'curious', hair: 'fringe', accessory: 'headphones' },
  { name: '留學生 Emma', rarity: 'rare', trait: '英文母語', desc: '英文流利到可以教返老師。', mult: 1.8, speed: 1.15, subject: '英文', expr: 'happy', hair: 'long', accessory: 'hairpin' },
  { name: '雙胞胎姐姐 心心', rarity: 'rare', trait: '同妹妹心靈感應', desc: '妹妹喺隔籬班，兩個一齊進步。', mult: 1.4, speed: 1.1, subject: '中文', expr: 'happy', hair: 'twintail', accessory: 'hairpin' },
  { name: '專心班長 嘉嘉', rarity: 'good', trait: '全班最專心', desc: '佢喺度，全班都唔敢嘈。', mult: 1.25, speed: 1.2, subject: '綜合', expr: 'focused', hair: 'ponytail', accessory: 'glasses' },
  { name: '搞笑大王 阿笑', rarity: 'good', trait: '笑話王', desc: '課室氣氛靠佢，笑住溫書記得耐啲。', mult: 1.15, speed: 1.05, subject: '中文', expr: 'funny', hair: 'messy', accessory: 'none' },
  { name: '家長加學費嘅 阿朗媽個仔', rarity: 'good', trait: '媽媽好欣賞你', desc: '佢媽媽成日話要加學費多謝老師。', mult: 1.8, speed: 1.0, subject: '數學', event: 'parent_bonus', expr: 'happy', hair: 'short', accessory: 'none' },
  { name: '背書高手 阿背', rarity: 'good', trait: '過目不忘', desc: '成課書背一次就記得晒。', mult: 1.2, speed: 1.3, subject: '中文', expr: 'confident', hair: 'bob', accessory: 'glasses' },
  { name: '計數機 阿算', rarity: 'good', trait: '心算快過計數機', desc: '三位數乘法心算三秒搞掂。', mult: 1.2, speed: 1.35, subject: '數學', expr: 'focused', hair: 'fringe', accessory: 'none' },
  { name: '英文歌王 阿Jay', rarity: 'good', trait: '唱英文歌學英文', desc: '全班跟佢唱歌記生字。', mult: 1.15, speed: 1.1, subject: '英文', expr: 'cool', hair: 'spiky', accessory: 'headphones' },
  { name: '實驗狂人 阿爆', rarity: 'good', trait: '鍾意做實驗', desc: '差啲炸咗學校實驗室兩次。', mult: 1.15, speed: 1.1, subject: '科學', expr: 'curious', hair: 'messy', accessory: 'glasses' },
  { name: '書法家 阿墨', rarity: 'good', trait: '字靚到可以印出嚟', desc: '佢啲筆記全班爭住影印。', mult: 1.2, speed: 1.05, subject: '中文', expr: 'focused', hair: 'bun', accessory: 'hairpin' },
  { name: '考試型選手 阿試', rarity: 'good', trait: '一考試就超常發揮', desc: '平時懶懶閒，考試即刻變另一個人。', mult: 1.3, speed: 1.15, subject: '綜合', expr: 'confident', hair: 'short', accessory: 'headband' },
];

const SURNAMES = '陳李張劉黃吳鄭王何周林徐孫胡朱高羅梁宋謝唐韓曹許鄧蕭馮曾程蔡潘袁董余蘇葉呂魏蔣田杜丁沈姜范江傅鍾盧汪戴崔任陸廖姚方金邱夏譚韋賈鄒石熊孟秦薛侯雷白龍段郝孔邵史毛常萬顧賴武康賀嚴尹錢施牛洪龔'.split('');
const GIVEN = ['子軒','浩然','欣怡','梓晴','嘉欣','俊傑','子豪','雨桐','思穎','浩宇','子睿','欣妍','宇軒','子涵','浩軒','雨澤','思遠','嘉琪','子墨','欣悅','浩天','子瑜','雨欣','思琪','嘉豪','子健','浩銘','雨霏','思翰','嘉穎','子朗','浩霖','欣桐','梓軒','嘉琳','俊熙','子晴','雨涵','思睿','浩誠','子謙','欣妤','宇航','子諾','浩文','雨薇','思成','嘉樂','子維','欣澄'];
const TRAITS = ['專心聽書','做功課快','喜歡發問','記憶力好','計數快','英文流利','愛閱讀','坐唔定但聰明','完美主義','樂於助人','好奇心重','筆記整齊','反應快','穩定進步','創意爆棚','邏輯強','背書高手','專注力強','唔怕錯','溫書有計劃','鍾意挑戰難題','上堂好投入','寫字好靚','理解力強'];
const SUBJECTS = ['數學','英文','中文','科學','綜合'];
const EXPRESSIONS = ['happy','focused','confident','curious','funny','cool','sleepy','happy','focused','confident'];
const HAIRS = ['short','fringe','long','ponytail','bob','spiky','bun','messy','twintail'];
const ACCESSORIES = ['none','none','glasses','hairpin','headphones','headband','none','glasses'];

function buildRoster() {
  const roster = [];
  const usedNames = new Set();
  let id = 0;
  for (const sp of SPECIALS) {
    roster.push({ id: id++, ...sp, special: true });
    usedNames.add(sp.name);
  }
  const counts = {};
  roster.forEach(s => { counts[s.rarity] = (counts[s.rarity] || 0) + 1; });
  const rng = mulberry(20261230);
  for (const rar of RARITIES) {
    while ((counts[rar.key] || 0) < rar.count) {
      let name = '';
      for (let tries = 0; tries < 60; tries++) {
        name = SURNAMES[Math.floor(rng() * SURNAMES.length)] +
               GIVEN[Math.floor(rng() * GIVEN.length)];
        if (!usedNames.has(name)) break;
        name = name + '·' + ['大','小','二','三'][Math.floor(rng() * 4)];
      }
      usedNames.add(name);
      const trait = TRAITS[Math.floor(rng() * TRAITS.length)];
      const subject = SUBJECTS[Math.floor(rng() * SUBJECTS.length)];
      const baseMult = { common: 1, good: 1.18, rare: 1.45, legend: 2, mystery: 3 }[rar.key];
      roster.push({
        id: id++, name, rarity: rar.key, trait,
        desc: '鍾意' + subject + '，' + trait + '，係補習社嘅常客。',
        mult: Math.round((baseMult + rng() * 0.25) * 100) / 100,
        speed: Math.round((0.88 + rng() * 0.42) * 100) / 100,
        subject,
        expr: EXPRESSIONS[Math.floor(rng() * EXPRESSIONS.length)],
        hair: HAIRS[Math.floor(rng() * HAIRS.length)],
        accessory: ACCESSORIES[Math.floor(rng() * ACCESSORIES.length)],
        special: false,
      });
      counts[rar.key] = (counts[rar.key] || 0) + 1;
    }
  }
  // Stable order: rarity then id, so the book reads common -> mystery.
  const order = { common: 0, good: 1, rare: 2, legend: 3, mystery: 4 };
  roster.sort((a, b) => order[a.rarity] - order[b.rarity] || a.id - b.id);
  roster.forEach((s, i) => {
    s.slot = i;
    s.rarityLabel = RARITY_BY_KEY[s.rarity].label;
    s.rarityColor = RARITY_BY_KEY[s.rarity].color;
    s.hint = s.rarity === 'mystery' ? '??? 冇人知佢幾時出現…'
      : s.rarity === 'legend' ? '大廈起得越高，越容易遇到傳說學生'
      : s.rarity === 'rare' ? '聲譽同大廈等級高啲，稀有學生會嚟'
      : '經營課室，教多啲學生就會遇到';
  });
  return roster;
}

export const ROSTER = buildRoster();
export function studentById(id) { return ROSTER.find(s => s.id === id) || ROSTER[0]; }

// ---------- procedural cartoon bust ----------
const SKINS = ['#ffd9b3', '#ffcf9e', '#f7bd8a', '#eaa873', '#ffe3c2'];
const HAIR_COLS = ['#2b2118', '#3d2b1a', '#54371f', '#1c1c22', '#6b4423', '#8a5a2b', '#39415e', '#7a2e4d'];
const UNIFORMS = ['#2b5cc4', '#1f9d6d', '#d64550', '#7a4fd0', '#f28c28', '#1288a8', '#33415c', '#c2187a'];

export function drawBust(ctx, student, W = 220, H = 300) {
  const rng = mulberry(9000 + student.id * 137);
  const skin = SKINS[Math.floor(rng() * SKINS.length)];
  const hairCol = student.rarity === 'mystery' ? '#241b3a'
    : HAIR_COLS[Math.floor(rng() * HAIR_COLS.length)];
  const uniform = student.rarity === 'legend' ? '#b8860b'
    : student.rarity === 'mystery' ? '#3a2b5e'
    : UNIFORMS[Math.floor(rng() * UNIFORMS.length)];
  const expr = student.expr || 'happy';
  const hair = student.hair || 'short';
  const acc = student.accessory || 'none';
  const cx = W / 2, outline = '#26304d';
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';

  // body: uniform with collar + tie, sleeves at sides (no hands)
  ctx.fillStyle = uniform; ctx.strokeStyle = outline; ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 62, H - 6); ctx.quadraticCurveTo(cx - 66, 196, cx - 40, 178);
  ctx.lineTo(cx + 40, 178); ctx.quadraticCurveTo(cx + 66, 196, cx + 62, H - 6);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(cx - 26, 176); ctx.lineTo(cx, 208); ctx.lineTo(cx + 26, 176);
  ctx.lineTo(cx + 14, 170); ctx.lineTo(cx - 14, 170); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#d62839';
  ctx.beginPath();
  ctx.moveTo(cx - 7, 196); ctx.lineTo(cx + 7, 196); ctx.lineTo(cx + 5, 238);
  ctx.lineTo(cx, 250); ctx.lineTo(cx - 5, 238); ctx.closePath(); ctx.fill(); ctx.stroke();
  // badge
  ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(cx + 38, 216, 9, 0, 7); ctx.fill(); ctx.stroke();

  // neck + face
  ctx.fillStyle = skin; ctx.strokeStyle = outline;
  ctx.fillRect(cx - 13, 152, 26, 30); ctx.strokeRect(cx - 13, 152, 26, 30);
  ctx.beginPath(); ctx.ellipse(cx - 52, 108, 11, 15, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx + 52, 108, 11, 15, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(cx, 104, 54, 60, 0, 0, 7); ctx.fill(); ctx.stroke();
  // blush
  ctx.fillStyle = 'rgba(255,130,150,.55)';
  ctx.beginPath(); ctx.ellipse(cx - 34, 128, 11, 6, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.ellipse(cx + 34, 128, 11, 6, 0, 0, 7); ctx.fill();

  // hair back layer for long styles
  ctx.fillStyle = hairCol; ctx.strokeStyle = outline; ctx.lineWidth = 5;
  if (hair === 'long' || hair === 'twintail') {
    ctx.beginPath();
    ctx.ellipse(cx - 56, 132, 17, 62, 0.12, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx + 56, 132, 17, 62, -0.12, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (hair === 'ponytail') {
    ctx.beginPath(); ctx.ellipse(cx + 58, 96, 16, 54, -0.35, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff5d8f'; ctx.beginPath(); ctx.arc(cx + 46, 52, 10, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = hairCol;
  }
  if (hair === 'bun') {
    ctx.beginPath(); ctx.arc(cx, 34, 22, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (hair === 'hood') {
    ctx.beginPath(); ctx.ellipse(cx, 96, 68, 76, 0, Math.PI * 0.95, Math.PI * 2.05);
    ctx.quadraticCurveTo(cx + 62, 168, cx + 44, 176); ctx.lineTo(cx - 44, 176);
    ctx.quadraticCurveTo(cx - 62, 168, cx - 68, 96); ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    // top hair cap with style variations
    ctx.beginPath();
    ctx.ellipse(cx, 78, 57, 46, 0, Math.PI, Math.PI * 2);
    if (hair === 'spiky' || hair === 'mohawk' || hair === 'messy') {
      const spikes = hair === 'mohawk' ? 5 : 7;
      for (let i = 0; i < spikes; i++) {
        const x = cx - 48 + i * (96 / (spikes - 1));
        ctx.lineTo(x + 6, 30 - (i % 2) * 14); ctx.lineTo(x + 13, 58);
      }
    }
    ctx.quadraticCurveTo(cx + 30, 88, cx, 80);
    ctx.quadraticCurveTo(cx - 30, 88, cx - 57, 78);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    if (hair === 'fringe') {
      ctx.beginPath();
      ctx.moveTo(cx - 54, 82);
      for (let i = 0; i < 5; i++) ctx.lineTo(cx - 54 + (i + 0.5) * 21.6, 104), ctx.lineTo(cx - 54 + (i + 1) * 21.6, 82);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    if (hair === 'bob') {
      ctx.beginPath(); ctx.ellipse(cx - 54, 116, 14, 44, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(cx + 54, 116, 14, 44, 0, 0, 7); ctx.fill(); ctx.stroke();
    }
  }

  // eyes by expression
  const ey = 112, ex = 21;
  ctx.strokeStyle = outline; ctx.fillStyle = outline; ctx.lineWidth = 5;
  const eyeDot = (x, r = 5.5) => { ctx.beginPath(); ctx.arc(x, ey, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + 2, ey - 2, 2, 0, 7); ctx.fill(); ctx.fillStyle = outline; };
  const eyeArc = (x, up) => { ctx.beginPath(); ctx.arc(x, ey + (up ? 4 : -2), 8, up ? Math.PI * 1.08 : Math.PI * 0.08, up ? Math.PI * 1.92 : Math.PI * 0.92); ctx.stroke(); };
  if (expr === 'happy' || expr === 'funny') { eyeArc(cx - ex, true); eyeArc(cx + ex, true); }
  else if (expr === 'sleepy') { eyeArc(cx - ex, false); eyeArc(cx + ex, false); }
  else if (expr === 'cool') { /* sunglasses below */ }
  else { eyeDot(cx - ex); eyeDot(cx + ex); }
  // brows
  ctx.lineWidth = 4;
  const browY = ey - 17, tilt = expr === 'focused' ? 4 : expr === 'confident' ? -2 : 0;
  ctx.beginPath(); ctx.moveTo(cx - ex - 9, browY + tilt); ctx.lineTo(cx - ex + 9, browY - tilt); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(cx + ex - 9, browY - tilt); ctx.lineTo(cx + ex + 9, browY + tilt); ctx.stroke();
  // nose + mouth
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(cx + 2, 122); ctx.quadraticCurveTo(cx + 6, 130, cx, 133); ctx.stroke();
  ctx.lineWidth = 5;
  if (expr === 'funny') {
    ctx.fillStyle = '#8a3b2e'; ctx.beginPath();
    ctx.ellipse(cx, 146, 15, 11, 0, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillRect(cx - 13, 141, 26, 6);
  } else if (expr === 'sleepy') {
    ctx.beginPath(); ctx.ellipse(cx, 147, 6, 8, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#5a7de0'; ctx.font = 'bold 26px sans-serif'; ctx.fillText('Z', cx + 52, 66);
    ctx.font = 'bold 19px sans-serif'; ctx.fillText('z', cx + 68, 48);
  } else if (expr === 'cool') {
    ctx.beginPath(); ctx.arc(cx + 4, 138, 13, Math.PI * 0.15, Math.PI * 0.75); ctx.stroke();
  } else if (expr === 'curious') {
    ctx.beginPath(); ctx.ellipse(cx, 146, 7, 9, 0, 0, 7); ctx.stroke();
  } else {
    ctx.beginPath(); ctx.arc(cx, 136, 15, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
  }

  // accessories
  if (acc === 'glasses' || expr === 'cool') {
    ctx.lineWidth = 5; ctx.strokeStyle = outline;
    if (expr === 'cool') {
      ctx.fillStyle = '#1c2340';
      ctx.beginPath(); ctx.roundRect(cx - 42, ey - 13, 36, 24, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(cx + 6, ey - 13, 36, 24, 8); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 6, ey - 4); ctx.lineTo(cx + 6, ey - 4); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(cx - ex, ey, 16, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + ex, ey, 16, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 5, ey); ctx.lineTo(cx + 5, ey); ctx.stroke();
    }
  }
  if (acc === 'hairpin') {
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = outline; ctx.lineWidth = 3.5;
    ctx.beginPath();
    const px = cx + 40, py = 62;
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * (Math.PI * 4 / 5);
      const x = px + Math.cos(a) * 13, y = py + Math.sin(a) * 13;
      i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
    }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  if (acc === 'headphones') {
    ctx.strokeStyle = '#d62839'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(cx, 104, 60, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.fillStyle = '#d62839'; ctx.strokeStyle = outline; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(cx - 68, 96, 18, 34, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.roundRect(cx + 50, 96, 18, 34, 8); ctx.fill(); ctx.stroke();
  }
  if (acc === 'headband') {
    ctx.strokeStyle = '#35c759'; ctx.lineWidth = 11;
    ctx.beginPath(); ctx.arc(cx, 92, 56, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
  }
  if (acc === 'beret') {
    ctx.fillStyle = '#7a2e4d'; ctx.strokeStyle = outline; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(cx - 8, 44, 46, 17, -0.16, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx - 8, 26, 6, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (acc === 'earring') {
    ctx.fillStyle = '#ffd34d'; ctx.strokeStyle = outline; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx - 53, 128, 6, 0, 7); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(cx + 53, 128, 6, 0, 7); ctx.fill(); ctx.stroke();
  }
  if (acc === 'mask') {
    ctx.fillStyle = '#e8ecf4'; ctx.strokeStyle = outline; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.roundRect(cx - 34, 126, 68, 38, 14); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx - 34, 134); ctx.lineTo(cx - 52, 118); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 34, 134); ctx.lineTo(cx + 52, 118); ctx.stroke();
  }
}

const dataUrlCache = new Map();
export function spriteDataURL(student) {
  if (dataUrlCache.has(student.id)) return dataUrlCache.get(student.id);
  const c = document.createElement('canvas');
  c.width = 220; c.height = 300;
  drawBust(c.getContext('2d'), student, 220, 300);
  const url = c.toDataURL('image/png');
  dataUrlCache.set(student.id, url);
  return url;
}
export function bustCanvas(student) {
  const c = document.createElement('canvas');
  c.width = 220; c.height = 300;
  drawBust(c.getContext('2d'), student, 220, 300);
  return c;
}

if (typeof window !== 'undefined') {
  window.AcmeStudents = { ROSTER, RARITIES, studentById, spriteDataURL, drawBust };
}
