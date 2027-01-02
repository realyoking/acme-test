/* 《補習社帝國 Acme Empire》— 唐子深紀念書院真 3D 七層大樓 + 真 3D 校園外面地面
   Campus outside ground is true 3D too (campus3d.js, kign 2027-01-02):
   grass/path/3D school exterior/6 plot structures/classmate billboards,
   orbit+pinch, raycast taps into the same build UI below. The flat 2D
   campus stays as WebGL-failure fallback.
   Building view (school3d.js): 7 floors x 4 named rooms, lift selector,
   tap a room for a small activity/reward (per-room cooldown). Campus view
   keeps the v0.18 SimCity-like-but-easy 6 plots （圖書館/操場/小食部 Lv1-5,
   move/swap freely, demolish = full refund, no upkeep, no penalties) and
   the walking classmates incl. 唐子森 (also billboards inside the 3D).
   Pure logic (bonuses/prices/ops) is DOM-free and unit-tested in
   tests/school.test.mjs. UI is injected by init(bridge) from index.html;
   bridge = {getTy, save, render, toast, dialogue, armSpawner}. */
(function () {
  'use strict';

  var SCHOOL_NAME = '唐子深紀念書院';
  var PLOTS = 6;
  var MAX_LV = 5;
  var BUILDINGS = {
    library: {
      id: 'library', name: '圖書館', icon: '📚', base: 800,
      fx: '學費 +4%／級', desc: '同學溫書有地方去，成績好咗，家長肯俾多啲學費。'
    },
    playground: {
      id: 'playground', name: '操場', icon: '⚽', base: 600,
      fx: '招生快 5% · 溫書快 3%／級', desc: '放學有波踢，同學心情好，嚟補習都積極啲。'
    },
    tuckshop: {
      id: 'tuckshop', name: '小食部', icon: '🍪', base: 500,
      fx: '收入 +$25／分鐘／級', desc: '魚蛋燒賣珍珠奶茶，賣俾同學賺零用錢。'
    }
  };
  var CLASSMATES = [
    { id: 'tangzisen', name: '唐子森', img: 'assets/char-tangzisen.webp',
      lines: ['喂！今日放學去唔去 Acme 溫書呀？',
              '圖書館起好未呀？我等住去借書㗎。',
              '小食部啲魚蛋好正，你試咗未？',
              '操場踢波差一個人，你嚟唔嚟？'] },
    { id: 'girl1', name: '小晴', img: 'assets/student-girl1.webp',
      lines: ['我介紹咗個同學去你間補習社呀！',
              '今日啲功課好多呀……一齊溫啦。'] },
    { id: 'boy2', name: '阿軒', img: 'assets/student-boy2.webp',
      lines: ['放學踢波定溫書？我揀溫書先，踢波後。',
              '你間 Acme 越嚟越多人喇！'] },
    { id: 'girl2', name: 'Mia', img: 'assets/student-girl2.webp',
      lines: ['學校起得靚啲，我哋返學都開心啲！',
              '我同朋友講咗去 Acme 補習喇。'] }
  ];
  var RECRUIT_CD_MS = 90000;

  /* v0.22.0 七層大樓：每層 4 間房，間間有嘢做。act = 活動（cd 分鐘冷卻，
     min-max 金幣獎勵，student = 介紹新同學嚟 Acme 嘅機會）。 */
  function R(id, name, icon, kind, color, desc, label, cd, min, max, student, lines) {
    return { id: id, name: name, icon: icon, kind: kind, color: color, desc: desc,
      act: { label: label, cd: cd, min: min, max: max, student: student || 0, lines: lines } };
  }
  var FLOORS = [
    { label: '1樓', name: '禮堂 · 小食部', trim: 0xe8452c, rooms: [
      R('hall','禮堂','🎤','hall',0xf6d9c8,'全校集會同表演嘅地方，音響好正。','搞午間表演',10,40,90,0.35,['表演完，全場拍爛手掌！','有家長睇完，即刻問 Acme 點報名。']),
      R('canteen','小食部','🍪','canteen',0xfff0c9,'魚蛋燒賣珍珠奶茶，排隊排到出門口。','幫手賣小食',4,20,45,0,['魚蛋賣晒！老闆俾咗封利是你。','珍珠奶茶大賣，賺到零用錢。']),
      R('office','校務處','🗂️','office',0xdce8f7,'交表、攞通告、問嘢都嚟呢度。','幫手派通告',5,15,35,0.15,['通告派晒，校務處姐姐請你飲嘢。','順手幫 Acme 宣傳咗兩句。']),
      R('medical','醫療室','🩺','medical',0xe2f4e4,'唔舒服就嚟瞓陣，護士姐姐好溫柔。','幫手整理藥櫃',6,15,30,0,['藥櫃整齊晒，護士姐姐讚你細心。','順便學識咗點包紮傷口。'])
    ]},
    { label: '2樓', name: '課室層', trim: 0xffc400, rooms: [
      R('class3a','3A課室','📐','class',0xfdf3d8,'你自己班房，黑板寫滿數學公式。','幫同學溫數學',5,20,50,0.3,['同學明晒先除後乘，話放學去 Acme！','全班小測平均分升咗！']),
      R('class3b','3B課室','📖','class',0xe4f0ff,'隔籬班，成日同你哋鬥高分。','同3B鬥背書',5,20,50,0.2,['背書贏咗3B，威晒！','3B同學問你點溫書咁叻。']),
      R('staffroom','教員室','☕','staff',0xf3e2d3,'老師改簿飲咖啡嘅地方，入去要敲門。','幫老師搬簿',6,25,55,0,['Mrs Lee 讚你乖，唔使罰抄。','Billy 話：「如是者，你好幫得手。」']),
      R('lockers','儲物櫃廊','🎒','locker',0xe8e2f7,'成排儲物櫃，成日有人唔記得密碼。','幫同學開櫃',4,12,30,0.1,['開到櫃喇！同學請你食糖。','搵返本唔見咗嘅練習簿。'])
    ]},
    { label: '3樓', name: '圖書館層', trim: 0x2b5cc4, rooms: [
      R('library3','圖書館','📚','library',0xf4e3c2,'成層都係書，溫書一流。','溫書一小時',6,30,65,0.15,['溫到入晒腦，考試有信心！','借咗本好書，介紹俾同學。']),
      R('studyroom','自修室','✏️','study',0xeef3e2,'靜到聽到自己心跳，專心溫書。','做練習卷',5,25,55,0,['做完一份卷，對答案啱晒！','專注力升咗，返 Acme 教人都有火。']),
      R('computer','電腦室','💻','computer',0xd9ecff,'學打字、寫程式、做簡報。','學寫程式',7,30,70,0.1,['寫咗個小遊戲出嚟，同學圍住睇！','打字快咗，功課快手好多。']),
      R('reading','閱讀角','🛋️','reading',0xffe6ee,'豆袋梳化加漫畫，放鬆一陣。','睇漫畫放鬆',4,12,28,0.1,['睇完一本漫畫，心情大好。','同同學交換漫畫，傾到 Acme。'])
    ]},
    { label: '4樓', name: '科學層', trim: 0x3f9e4d, rooms: [
      R('phylab','物理實驗室','🧲','lab',0xe2f0e8,'電路、力學、光學，樣樣都好玩。','做電路實驗',7,35,75,0.1,['燈泡著咗！全組歡呼。','WindSon 話你有科學家潛質。']),
      R('chemlab','化學實驗室','🧪','lab',0xe6e2f7,'試管燒杯，唔好亂溝嘢。','做化學實驗',7,35,75,0.1,['變色實驗成功，靚到爆！','冇爆炸，安全完成，叻！']),
      R('biolab','生物實驗室','🔬','lab',0xe2f4dc,'顯微鏡睇細胞，放大幾百倍。','用顯微鏡觀察',6,30,65,0.1,['睇到細胞喺度郁，好神奇！','畫咗幅生物圖，老師貼堂。']),
      R('stem','STEM室','🤖','stem',0xd9e6ff,'機械人、3D打印、無人機。','砌機械人',8,40,85,0.2,['機械人識行識轉彎，同學嘩嘩聲！','有人問可唔可以去 Acme 學砌。'])
    ]},
    { label: '5樓', name: '藝術層', trim: 0xff8fab, rooms: [
      R('music','音樂室','🎹','music',0xf3e2f7,'鋼琴、鼓、結他，夾band好地方。','練琴同夾band',6,30,65,0.2,['彈完一首歌，全班拍手！','夾band夾到新朋友。']),
      R('art','美術室','🎨','art',0xfff0d9,'顏料畫紙，牆上貼滿同學作品。','畫一幅畫',6,28,60,0.1,['畫作貼咗上牆，威威！','有人想買你幅畫，賺到少少。']),
      R('dance','舞蹈室','💃','dance',0xffe2ec,'大鏡牆，練舞一流。','練舞',5,25,55,0.15,['跳到成身汗，動作齊晒！','同學話想跟你學跳舞。']),
      R('drama','戲劇室','🎭','drama',0xf6d9d9,'小舞台加紅幕，演戲好有feel。','排戲劇',7,35,75,0.25,['排到喊位全場靜晒，演技爆發！','觀眾話要嚟 Acme 睇你表演。'])
    ]},
    { label: '6樓', name: '體育層', trim: 0xf28c28, rooms: [
      R('gym','室內體育館','🏀','gym',0xf7ead0,'落雨都打到波，籃框好新。','打籃球',5,25,55,0.2,['三分波入咗！全場起哄。','打完波，同學約放學去 Acme 溫書。']),
      R('fitness','健身室','🏋️','fitness',0xe2e8f0,'跑步機加啞鈴，操fit自己。','做gym',5,22,48,0,['操到手瓜起𦟌，型晒！','體能升咗，返工都有精神。']),
      R('tt','乒乓球室','🏓','tt',0xd9ecff,'快打旋球，反應要快。','打乒乓球',4,20,45,0.1,['殺波成功，贏咗一局！','同唐子森打到難分難解。']),
      R('climb','攀石牆','🧗','climb',0xf3e8d3,'爬到頂㩒鐘，挑戰自己。','挑戰攀石',6,30,65,0.1,['爬到頂喇！㩒鐘嗰下超有成功感。','手震震但好開心。'])
    ]},
    { label: '7樓', name: '天台', trim: 0x5aa7d6, rooms: [
      R('garden','天台花園','🌻','garden',0xe4f4dc,'種花種菜，望到成個市區。','淋花種菜',5,22,50,0.1,['向日葵開花喇，靚到爆！','收成咗一籃菜，賣俾小食部。']),
      R('astro','觀星台','🔭','astro',0xdde2f7,'天文望遠鏡，夜晚睇星一流。','睇星星',8,35,80,0.15,['睇到土星個環，好震撼！','同學圍住問天文嘢。']),
      R('court','天台球場','⚽','court',0xe2f4dc,'天台踢波，風景無敵。','天台踢波',5,25,55,0.2,['入咗一球世界波！','踢完波成班人去 Acme。']),
      R('greenhouse','溫室','🌱','greenhouse',0xe8f7e2,'玻璃屋種植物，暖笠笠。','照顧植物',5,22,48,0.1,['番茄紅晒，收成豐富！','植物生得好，生物老師讚你。'])
    ]}
  ];
  var ROOM_BY_ID = {};
  FLOORS.forEach(function (f, fi) {
    f.rooms.forEach(function (r) { r.floor = fi; ROOM_BY_ID[r.id] = r; });
  });
  function roomById(id) { return ROOM_BY_ID[id] || null; }
  function roomCdLeftMs(ty, id, now) {
    var room = roomById(id);
    if (!room || !ty.school || !ty.school.rooms) return 0;
    var last = ty.school.rooms[id] || 0;
    if (!last) return 0;
    return Math.max(0, last + room.act.cd * 60000 - (now || Date.now()));
  }
  /* Do a room activity: cooldown-gated coin reward, sometimes a new
     student is recruited to Acme (pendingStudents, capped by seats). */
  function doActivity(ty, id, now, rand) {
    normalize(ty);
    var room = roomById(id);
    if (!room) return { ok: false, reason: 'noroom' };
    now = now || Date.now();
    rand = rand || Math.random;
    var left = roomCdLeftMs(ty, id, now);
    if (left > 0) return { ok: false, reason: 'cooldown', cdLeftMs: left };
    ty.school.rooms[id] = now;
    var a = room.act;
    var reward = Math.round(a.min + rand() * (a.max - a.min));
    var student = false;
    if (a.student > 0 && rand() < a.student) {
      var cap = ty.seatsOwned || 4;
      if ((ty.pendingStudents || 0) < cap) { ty.pendingStudents = (ty.pendingStudents || 0) + 1; student = true; }
      else reward += 20;
    }
    ty.coins += reward;
    ty.earned = (ty.earned || 0) + reward;
    var line = a.lines[Math.floor(rand() * a.lines.length) % a.lines.length];
    return { ok: true, reward: reward, student: student, line: line, room: room };
  }

  /* ---------- pure logic ---------- */
  function emptySchool() {
    return { plots: [null, null, null, null, null, null], visited: false, recruitAt: 0, rooms: {} };
  }
  function normalize(ty) {
    if (!ty.school || typeof ty.school !== 'object') ty.school = emptySchool();
    var s = ty.school;
    if (!Array.isArray(s.plots)) s.plots = [];
    s.plots = s.plots.slice(0, PLOTS);
    while (s.plots.length < PLOTS) s.plots.push(null);
    s.plots = s.plots.map(function (p) {
      if (!p || !BUILDINGS[p.type]) return null;
      var lv = Math.max(1, Math.min(MAX_LV, Math.floor(p.lv) || 1));
      var spent = (typeof p.spent === 'number' && p.spent > 0) ? Math.floor(p.spent)
        : totalCostTo(p.type, lv);
      return { type: p.type, lv: lv, spent: spent };
    });
    s.visited = !!s.visited;
    s.recruitAt = (typeof s.recruitAt === 'number') ? s.recruitAt : 0;
    if (!s.rooms || typeof s.rooms !== 'object' || Array.isArray(s.rooms)) s.rooms = {};
    Object.keys(s.rooms).forEach(function (id) {
      if (!ROOM_BY_ID[id] || typeof s.rooms[id] !== 'number' || !(s.rooms[id] > 0)) delete s.rooms[id];
    });
    return s;
  }
  /* cost to build at Lv1, or upgrade from lv to lv+1 (lv>=1). null at MAX. */
  function costFor(type, lv) {
    var b = BUILDINGS[type];
    if (!b || lv >= MAX_LV) return null;
    if (lv <= 0) return b.base;
    return Math.round(b.base * Math.pow(1.5, lv) / 10) * 10;
  }
  function totalCostTo(type, lv) {
    var total = 0;
    for (var l = 0; l < lv; l++) total += costFor(type, l) || 0;
    return total;
  }
  function levelsOf(ty, type) {
    if (!ty || !ty.school || !Array.isArray(ty.school.plots)) return 0;
    var n = 0;
    ty.school.plots.forEach(function (p) { if (p && p.type === type) n += p.lv; });
    return n;
  }
  function bonuses(ty) {
    var lib = levelsOf(ty, 'library');
    var play = levelsOf(ty, 'playground');
    var tuck = levelsOf(ty, 'tuckshop');
    return {
      libraryLv: lib, playgroundLv: play, tuckshopLv: tuck,
      feeMult: 1 + 0.04 * lib,
      spawnMult: Math.max(0.55, 1 - 0.05 * play),
      studyMult: Math.max(0.7, 1 - 0.03 * play - 0.01 * tuck),
      incomePerMin: 25 * tuck
    };
  }
  function buildOn(ty, idx, type) {
    normalize(ty);
    var cost = costFor(type, 0);
    if (cost === null || ty.school.plots[idx]) return { ok: false, reason: 'occupied' };
    if (ty.coins < cost) return { ok: false, reason: 'coins', cost: cost };
    ty.coins -= cost;
    ty.school.plots[idx] = { type: type, lv: 1, spent: cost };
    return { ok: true, cost: cost };
  }
  function upgrade(ty, idx) {
    normalize(ty);
    var p = ty.school.plots[idx];
    if (!p) return { ok: false, reason: 'empty' };
    var cost = costFor(p.type, p.lv);
    if (cost === null) return { ok: false, reason: 'max' };
    if (ty.coins < cost) return { ok: false, reason: 'coins', cost: cost };
    ty.coins -= cost;
    p.lv += 1;
    p.spent += cost;
    return { ok: true, cost: cost, lv: p.lv };
  }
  function demolish(ty, idx) {
    normalize(ty);
    var p = ty.school.plots[idx];
    if (!p) return { ok: false, reason: 'empty' };
    var refund = p.spent;
    ty.coins += refund;
    ty.school.plots[idx] = null;
    return { ok: true, refund: refund };
  }
  function move(ty, from, to) {
    normalize(ty);
    if (from === to || !ty.school.plots[from]) return { ok: false };
    var tmp = ty.school.plots[to];
    ty.school.plots[to] = ty.school.plots[from];
    ty.school.plots[from] = tmp;
    return { ok: true, swapped: !!tmp };
  }

  /* ---------- UI ---------- */
  var bridge = null;
  var root = null, sheet = null, toastEl = null, moveFrom = -1, selected = -1;
  var dnState = null; /* v0.20 day/night */
  var walkers = [], rafId = null, lastTick = 0, incomeTimer = null;
  var view = 'building', curFloor = -1, threeOk = false; /* v0.22.0 */
  var campus3dOk = false; /* v0.22.95 3D campus ground */
  var lineIdx = {};

  function ty() { return bridge.getTy(); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  function schoolToast(msg, ms, reward) {
    if (!toastEl) { if (bridge && bridge.toast) bridge.toast(msg); return; }
    toastEl.textContent = msg;
    toastEl.classList.toggle('reward', !!reward);
    toastEl.classList.add('show');
    clearTimeout(schoolToast._t);
    schoolToast._t = setTimeout(function () {
      toastEl.classList.remove('show'); toastEl.classList.remove('reward');
    }, ms || 2600);
  }
  /* v0.22.4 (dih retest): activity reward was easy to miss and the coins HUD
     looked stale. Big centre pop + coins pill pulse, HUD updated first. */
  function rewardPop(text) {
    if (!root) return;
    var pop = root.querySelector('#scRewardPop');
    if (pop) {
      pop.textContent = text;
      pop.classList.remove('show'); void pop.offsetWidth; pop.classList.add('show');
      clearTimeout(rewardPop._t);
      rewardPop._t = setTimeout(function () { pop.classList.remove('show'); }, 1700);
    }
    var pill = root.querySelector('#scCoinsPill');
    if (pill) {
      pill.classList.remove('pulse'); void pill.offsetWidth; pill.classList.add('pulse');
      clearTimeout(rewardPop._p);
      rewardPop._p = setTimeout(function () { pill.classList.remove('pulse'); }, 900);
    }
  }
  function commit() {
    normalize(ty());
    bridge.save();
    if (bridge.render) bridge.render();
    if (bridge.armSpawner) bridge.armSpawner();
    renderMap();
  }

  function buildingSvg(type, lv) {
    var stars = '';
    for (var i = 0; i < lv; i++) stars += '★';
    if (type === 'playground') {
      return '<svg viewBox="0 0 200 130" class="sc-bsvg">' +
        '<ellipse cx="100" cy="78" rx="92" ry="44" fill="#3f9e4d"/>' +
        '<ellipse cx="100" cy="78" rx="92" ry="44" fill="none" stroke="#c65b39" stroke-width="10"/>' +
        '<ellipse cx="100" cy="78" rx="58" ry="25" fill="#57b368" stroke="#fff" stroke-width="3"/>' +
        '<line x1="100" y1="53" x2="100" y2="103" stroke="#fff" stroke-width="3"/>' +
        '<circle cx="100" cy="78" r="11" fill="none" stroke="#fff" stroke-width="3"/>' +
        '<path d="M28 92 v-26 h20 v26" fill="none" stroke="#fff" stroke-width="4"/>' +
        '<path d="M172 92 v-26 h-20 v26" fill="none" stroke="#fff" stroke-width="4"/>' +
        (lv >= 3 ? '<circle cx="100" cy="34" r="13" fill="#fff" stroke="#222" stroke-width="2.5"/><path d="M87 34 h26 M100 21 v26 M91 25 q9 9 18 0 M91 43 q9-9 18 0" stroke="#222" stroke-width="2" fill="none"/>' : '') +
        (lv >= 5 ? '<path d="M100 8 l26 7 -26 7 z" fill="#ffd34d" stroke="#b57a00" stroke-width="2"/><line x1="100" y1="8" x2="100" y2="42" stroke="#7a4a21" stroke-width="4"/>' : '') +
        '</svg><div class="sc-blabel">⚽ 操場 Lv' + lv + ' <span>' + stars + '</span></div>';
    }
    if (type === 'tuckshop') {
      var awning = lv >= 3 ? '#e8452c' : '#f28c28';
      return '<svg viewBox="0 0 200 140" class="sc-bsvg">' +
        '<rect x="42" y="62" width="116" height="62" rx="6" fill="#fff3d6" stroke="#8a5a2b" stroke-width="3"/>' +
        '<path d="M30 66 L100 30 L170 66 Z" fill="' + awning + '" stroke="#8a3b12" stroke-width="3"/>' +
        '<path d="M52 55 L66 66 M84 42 L92 66 M116 42 L108 66 M148 55 L134 66" stroke="#fff" stroke-width="7"/>' +
        '<rect x="52" y="88" width="96" height="12" rx="3" fill="#8a5a2b"/>' +
        '<circle cx="70" cy="82" r="7" fill="#ffd34d"/><circle cx="92" cy="82" r="7" fill="#ff8fab"/>' +
        '<circle cx="114" cy="82" r="7" fill="#7ec850"/><circle cx="134" cy="82" r="7" fill="#5aa7d6"/>' +
        '<rect x="66" y="104" width="68" height="20" rx="4" fill="#173a85"/>' +
        '<text x="100" y="119" text-anchor="middle" font-size="14" font-weight="900" fill="#fff">小食部</text>' +
        (lv >= 4 ? '<circle cx="160" cy="44" r="12" fill="#ffd34d" stroke="#b57a00" stroke-width="3"/><text x="160" y="50" text-anchor="middle" font-size="14" font-weight="900" fill="#7a4a00">$</text>' : '') +
        '</svg><div class="sc-blabel">🍪 小食部 Lv' + lv + ' <span>' + stars + '</span></div>';
    }
    /* library */
    var floors = 1 + Math.min(3, lv - 1);
    var wins = '';
    for (var f = 0; f < floors; f++) {
      for (var wI = 0; wI < 3; wI++) {
        wins += '<rect x="' + (62 + wI * 30) + '" y="' + (96 - f * 24) + '" width="18" height="16" rx="2" fill="#bfe6ff" stroke="#5b7a99" stroke-width="2"/>';
      }
    }
    var topY = 96 - (floors - 1) * 24;
    return '<svg viewBox="0 0 200 150" class="sc-bsvg">' +
      '<rect x="48" y="' + (topY - 14) + '" width="104" height="' + (126 - topY + 14) + '" rx="5" fill="#f4e3c2" stroke="#8a5a2b" stroke-width="3"/>' +
      '<path d="M38 ' + (topY - 12) + ' L100 ' + (topY - 42) + ' L162 ' + (topY - 12) + ' Z" fill="#2b5cc4" stroke="#173a85" stroke-width="3"/>' +
      wins +
      '<rect x="88" y="112" width="24" height="28" rx="3" fill="#7a4a21"/>' +
      '<rect x="62" y="' + (topY - 10) + '" width="76" height="18" rx="4" fill="#173a85"/>' +
      '<text x="100" y="' + (topY + 4) + '" text-anchor="middle" font-size="13" font-weight="900" fill="#fff">圖書館</text>' +
      (lv >= 5 ? '<path d="M100 ' + (topY - 42) + ' l24 6 -24 6 z" fill="#ffd34d" stroke="#b57a00" stroke-width="2"/><line x1="100" y1="' + (topY - 42) + '" x2="100" y2="' + (topY - 18) + '" stroke="#7a4a21" stroke-width="3.5"/>' : '') +
      '</svg><div class="sc-blabel">📚 圖書館 Lv' + lv + ' <span>' + stars + '</span></div>';
  }

  var CSS = [
    '#school{position:fixed;inset:0;z-index:33;overflow:hidden;opacity:0;visibility:hidden;transition:opacity .3s;',
    'background:linear-gradient(180deg,#6db9e8 0%,#a8dcf5 34%,#cdeffd 46%,#8fd07a 47%,#5da84e 100%);',
    (function(){ try { return localStorage.getItem('acmeGfx') !== 'off'; } catch (e) { return true; } })()
      ? '#school::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:1;' +
        'background:radial-gradient(120% 70% at 50% 108%,transparent 55%,rgba(18,52,20,.28) 100%),' +
        'radial-gradient(3px 2px at 18% 62%,rgba(30,90,35,.35) 50%,transparent 51%),' +
        'radial-gradient(3px 2px at 42% 78%,rgba(190,230,130,.4) 50%,transparent 51%),' +
        'radial-gradient(3px 2px at 66% 66%,rgba(30,90,35,.3) 50%,transparent 51%),' +
        'radial-gradient(3px 2px at 84% 84%,rgba(190,230,130,.35) 50%,transparent 51%),' +
        'radial-gradient(4px 3px at 30% 90%,rgba(30,90,35,.3) 50%,transparent 51%),' +
        'radial-gradient(4px 3px at 74% 94%,rgba(30,90,35,.35) 50%,transparent 51%)}' +
        '.sc-plot.built .sc-ground{background:linear-gradient(180deg,#84cc66,#4e9440);' +
        'box-shadow:inset 0 -18px 24px rgba(18,52,20,.35),inset 0 10px 14px rgba(255,255,220,.25)}'
      : '',
    'font-family:inherit;-webkit-tap-highlight-color:transparent}',
    '#school.show{opacity:1;visibility:visible}',
    '.sc-hud{position:absolute;z-index:8;top:calc(10px + env(safe-area-inset-top));left:10px;right:10px;',
    'display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
    /* v0.22.1: .sc-title img used to sit INSIDE the unclosed .sc-title rule,
       so the crest size never applied and the 256px shield covered the top
       half of the screen (real.yoking IMG_7665). Keep img rule after }. */
    '.sc-title{display:inline-flex;align-items:center;gap:7px;white-space:nowrap;flex:0 0 auto;background:linear-gradient(180deg,#2b5cc4,#173a85);color:#fff;border:3px solid #10234d;',
    'border-radius:999px;padding:5px 11px 5px 7px;font-weight:900;font-size:14px;letter-spacing:.05em;',
    'box-shadow:0 4px 0 #0b1e47,0 10px 24px rgba(0,0,0,.3)}',
    '.sc-title img{height:26px;width:26px;max-height:26px;max-width:26px;object-fit:contain;display:block;flex:0 0 auto}',
    '.sc-pill{background:rgba(255,255,255,.94);border:2.5px solid #10234d;border-radius:999px;',
    'padding:4px 10px;font-weight:900;font-size:13px;color:#173a85;display:flex;align-items:center;gap:5px;white-space:nowrap;flex:0 0 auto}',
    '.sc-pill img{width:20px;height:20px}',
    '.sc-back{margin-left:auto;white-space:nowrap;flex:0 0 auto;border:3px solid #10234d;border-radius:999px;cursor:pointer;',
    'background:linear-gradient(180deg,#ffd34d,#ff9500);color:#3a2400;font-weight:900;font-size:13px;',
    'padding:7px 12px;box-shadow:0 4px 0 #8a5a00}',
    '.sc-back:active{transform:translateY(3px);box-shadow:0 1px 0 #8a5a00}',
    '.sc-bonus{position:absolute;z-index:6;top:calc(104px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);',
    'background:rgba(10,28,64,.82);color:#ffe9a8;border-radius:999px;',
    'padding:5px 12px;font-weight:800;font-size:12px;white-space:nowrap;max-width:calc(100vw - 20px);overflow:hidden;text-overflow:ellipsis}',
    '#school.sc-building .sc-bonus{top:auto;bottom:calc(76px + env(safe-area-inset-bottom));left:10px;transform:none;max-width:calc(100vw - 84px)}',
    '.sc-campus{position:absolute;inset:0}',
    '.sc-main{position:absolute;left:50%;top:11%;transform:translateX(-50%);width:min(62vw,430px);z-index:2;',
    'filter:drop-shadow(0 14px 18px rgba(20,60,20,.35))}',
    '.sc-tree{position:absolute;z-index:2;font-size:44px;filter:drop-shadow(0 6px 6px rgba(20,60,20,.4));pointer-events:none}',
    '.sc-path{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(46vw,340px);height:52%;z-index:1;',
    'background:linear-gradient(180deg,#e8d9b0,#d9c48d);clip-path:polygon(38% 0,62% 0,100% 100%,0 100%);opacity:.9}',
    '.sc-plot{position:absolute;z-index:3;width:min(30vw,190px);aspect-ratio:1.25;cursor:pointer;border:0;background:transparent;padding:0}',
    '.sc-plot .sc-ground{position:absolute;inset:16% 2% 4%;',
    'clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);transition:filter .15s}',
    '.sc-plot.empty .sc-ground{background:rgba(255,255,255,.28);box-shadow:inset 0 0 0 3px rgba(255,255,255,.8)}',
    '.sc-plot.built .sc-ground{background:linear-gradient(180deg,#79c25f,#4e9440)}',
    '.sc-plot:active .sc-ground{filter:brightness(1.18)}',
    '.sc-plot .sc-empty-label{position:absolute;inset:0;display:grid;place-items:center;color:#fff;',
    'font-weight:900;font-size:15px;text-shadow:0 2px 6px rgba(0,0,0,.55);pointer-events:none}',
    '.sc-plot .sc-bwrap{position:absolute;left:50%;bottom:14%;transform:translateX(-50%);width:96%;pointer-events:none;',
    'filter:drop-shadow(0 10px 10px rgba(20,60,20,.35))}',
    '.sc-bsvg{width:100%;display:block}',
    '.sc-blabel{text-align:center;font-weight:900;font-size:14px;color:#fff;',
    'text-shadow:0 2px 5px rgba(0,0,0,.6)}',
    '.sc-blabel span{color:#ffd34d;letter-spacing:2px}',
    '.sc-plot.move-target .sc-ground{animation:scPulse .7s ease-in-out infinite alternate}',
    '@keyframes scPulse{from{filter:brightness(1)}to{filter:brightness(1.45)}}',
    '.sc-gate{position:absolute;left:50%;bottom:calc(6px + env(safe-area-inset-bottom));transform:translateX(-50%);',
    'z-index:4;text-align:center;pointer-events:none}',
    '.sc-gate-logo{display:block;width:min(30vw,128px);height:auto;margin:0 auto -4px;',
    'filter:drop-shadow(0 8px 10px rgba(0,0,0,.4))}',
    '.sc-main-logo{position:absolute;left:50%;top:31%;transform:translateX(-50%);width:17%;height:auto;',
    'pointer-events:none;filter:drop-shadow(0 4px 6px rgba(0,0,0,.35))}',
    '.sc-gate-sign{display:inline-block;background:linear-gradient(180deg,#8a3b12,#6e2c0c);color:#ffe9a8;',
    'border:3px solid #4a1e06;border-radius:10px;padding:6px 22px;font-weight:900;font-size:clamp(17px,4.6vw,26px);',
    'letter-spacing:.28em;text-indent:.28em;box-shadow:0 6px 0 #3c1804,0 14px 28px rgba(0,0,0,.35)}',
    '.sc-walker{position:absolute;z-index:5;width:52px;margin-left:-26px;cursor:pointer;background:transparent;border:0;padding:0;',
    'filter:drop-shadow(0 6px 5px rgba(20,60,20,.45))}',
    '.sc-walker img{width:100%;display:block;animation:scBob .45s ease-in-out infinite alternate}',
    '@keyframes scBob{from{transform:translateY(0)}to{transform:translateY(-4px)}}',
    '.sc-walker .sc-name{position:absolute;left:50%;top:-20px;transform:translateX(-50%);white-space:nowrap;',
    'background:rgba(10,28,64,.85);color:#fff;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:900}',
    '.sc-sheet{position:absolute;z-index:110;left:50%;bottom:0;transform:translate(-50%,110%);width:min(96vw,560px);',
    'background:url(assets/paper.webp) center/cover #fff8e6;border:3px solid #b57a00;border-bottom:0;',
    'border-radius:24px 24px 0 0;padding:16px 16px calc(18px + env(safe-area-inset-bottom));',
    'box-shadow:0 -18px 50px rgba(0,0,0,.45);transition:transform .28s}',
    '.sc-sheet.show{transform:translate(-50%,0)}',
    '.sc-sheet h2{margin:0 0 4px;font-size:21px;font-weight:900;color:#5a3b00}',
    '.sc-sheet .sc-sub{margin:0 0 12px;color:#8a6a2b;font-weight:700;font-size:14px}',
    '.sc-cards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}',
    '.sc-card{border:3px solid #10234d;border-radius:18px;padding:12px 6px;cursor:pointer;color:#fff;text-align:center;',
    'background:linear-gradient(180deg,#2b5cc4,#173a85);box-shadow:0 5px 0 #0b1e47;font-family:inherit}',
    '.sc-card:active{transform:translateY(3px);box-shadow:0 2px 0 #0b1e47}',
    '.sc-card .ic{font-size:34px;display:block}',
    '.sc-card b{display:block;font-size:16px;font-weight:900;margin:2px 0}',
    '.sc-card small{display:block;color:#ffe9a8;font-weight:900;font-size:14px}',
    '.sc-card .fx{display:block;color:#bcd2ff;font-weight:700;font-size:11px;margin-top:3px;line-height:1.35}',
    '.sc-card.cant{filter:saturate(.35) brightness(.75)}',
    '.sc-actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}',
    '.sc-act{border:3px solid #10234d;border-radius:16px;padding:13px 8px;cursor:pointer;color:#fff;',
    'background:linear-gradient(180deg,#2b5cc4,#173a85);box-shadow:0 5px 0 #0b1e47;font-weight:900;font-size:15px;font-family:inherit}',
    '.sc-act small{display:block;color:#ffe9a8;font-size:12px;margin-top:2px}',
    '.sc-act:active{transform:translateY(3px);box-shadow:0 2px 0 #0b1e47}',
    '.sc-act.cant{filter:saturate(.35) brightness(.75)}',
    '.sc-act.warn{background:linear-gradient(180deg,#e8452c,#b02a14);box-shadow:0 5px 0 #6e1808}',
    '.sc-act.ghost{background:#fff;color:#33415c;box-shadow:0 5px 0 #b9c6dd}',
    '.sc-close{position:absolute;top:10px;right:12px;width:38px;height:38px;border-radius:50%;cursor:pointer;',
    'border:3px solid #10234d;background:#fff;color:#173a85;font-weight:900;font-size:16px}',
    '.sc-toast{position:absolute;z-index:120;left:50%;bottom:calc(118px + env(safe-area-inset-bottom));',
    'transform:translate(-50%,16px);background:rgba(10,28,64,.94);color:#fff;border-radius:20px;line-height:1.35;',
    'padding:11px 18px;font-weight:800;font-size:14.5px;opacity:0;visibility:hidden;transition:.25s;',
    'width:max-content;max-width:min(88vw,330px);text-align:center;pointer-events:none}',
    '.sc-toast.show{opacity:1;visibility:visible;transform:translate(-50%,0)}',
    '.sc-toast.reward{background:linear-gradient(180deg,#2b5cc4,#173a85);border:3px solid #ffd34d;font-size:15px;padding:12px 20px;box-shadow:0 10px 30px rgba(0,0,0,.45)}',
    '.sc-rewardpop{position:absolute;z-index:121;left:50%;top:42%;transform:translate(-50%,-50%) scale(.6);opacity:0;visibility:hidden;pointer-events:none;',
    'background:linear-gradient(180deg,#ffd34d,#ff9500);color:#3a2400;border:4px solid #8a5a00;border-radius:22px;padding:12px 24px;',
    'font-weight:900;font-size:28px;box-shadow:0 8px 0 #8a5a00,0 22px 44px rgba(0,0,0,.4);transition:opacity .18s,transform .18s;white-space:nowrap}',
    '.sc-rewardpop.show{opacity:1;visibility:visible;transform:translate(-50%,-50%) scale(1)}',
    '.sc-pill.pulse{animation:scPulseCoins .45s ease-in-out 2}',
    '@keyframes scPulseCoins{0%{transform:scale(1)}50%{transform:scale(1.22);background:#ffe9a8}100%{transform:scale(1)}}',
    '#school .sc-hud img{max-height:26px}',
    '.sc-stars{position:absolute;inset:0;z-index:1;pointer-events:none;opacity:0;transition:opacity 1s;',
    'background-image:radial-gradient(2px 2px at 12% 18%,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 32% 8%,#fff 50%,transparent 51%),radial-gradient(2px 2px at 55% 22%,#ffe9a8 50%,transparent 51%),radial-gradient(1.5px 1.5px at 74% 12%,#fff 50%,transparent 51%),radial-gradient(2px 2px at 88% 28%,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 45% 34%,#fff 50%,transparent 51%),radial-gradient(1.5px 1.5px at 22% 40%,#ffe9a8 50%,transparent 51%),radial-gradient(2px 2px at 66% 40%,#fff 50%,transparent 51%)}',
    '.sc-move-banner{position:absolute;z-index:7;top:calc(104px + env(safe-area-inset-top));left:50%;',
    'transform:translateX(-50%);background:linear-gradient(180deg,#ffd34d,#ff9500);color:#3a2400;',
    'border:3px solid #8a5a00;border-radius:999px;padding:9px 18px;font-weight:900;font-size:15px;cursor:pointer}',

    '.sc-viewtabs{position:absolute;z-index:6;top:calc(58px + env(safe-area-inset-top));left:10px;display:flex;gap:7px;flex-wrap:wrap;max-width:calc(100vw - 20px)}',
    '.sc-liang{display:inline-flex;align-items:center;gap:6px;border:3px solid #7a1f1f;border-radius:12px;cursor:pointer;font-family:inherit;font-weight:900;font-size:14px;padding:3px 10px 3px 4px;color:#fff;background:linear-gradient(180deg,#e8452c,#b02a14);box-shadow:0 4px 0 rgba(90,10,10,.6);text-align:left;line-height:1.15}',
    '.sc-liang img{height:34px;width:auto;display:block;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}',
    '.sc-liang small{display:block;font-size:10.5px;color:#ffe9a8;font-weight:800}',
    '.sc-liang:active{transform:translateY(2px)}',
    '.sc-tab{border:3px solid #10234d;border-radius:12px;cursor:pointer;font-family:inherit;font-weight:900;font-size:14px;',
    'padding:7px 11px;color:#10234d;background:url(assets/label-cream.webp) center/100% 100% no-repeat #fff8e6;box-shadow:0 4px 0 rgba(16,35,77,.55)}',
    '.sc-tab.on{background-image:url(assets/label-gold.webp);transform:translateY(2px);box-shadow:0 2px 0 rgba(16,35,77,.55)}',
    '.sc-3dwrap{position:absolute;inset:0;z-index:2}',
    '.sc-campushint{position:absolute;z-index:6;left:50%;transform:translateX(-50%);bottom:calc(12px + env(safe-area-inset-bottom));background:rgba(10,28,64,.82);color:#fff;border-radius:999px;padding:7px 14px;font-weight:800;font-size:12.5px;white-space:nowrap;pointer-events:none}',
    /* v0.22.1: lift is a compact horizontal row under the tabs, not a huge
       right-hand column covering the outer rooms. */
    '.sc-lift{position:absolute;z-index:6;left:10px;top:calc(104px + env(safe-area-inset-top));display:flex;flex-direction:row;gap:4px;max-width:calc(100vw - 20px);overflow-x:auto;scrollbar-width:none;',
    'background:url(assets/paper.webp) center/cover #fff8e6;border:2.5px solid #10234d;border-radius:14px;padding:5px;box-shadow:0 5px 0 rgba(16,35,77,.45)}',
    '.sc-lift::-webkit-scrollbar{display:none}',
    '.sc-lift b{display:none}',
    '.sc-lift button{flex:0 0 auto;border:2px solid #10234d;border-radius:9px;cursor:pointer;font-family:inherit;font-weight:900;font-size:12.5px;',
    'width:39px;padding:6px 0;color:#10234d;background:url(assets/label-cream.webp) center/100% 100% no-repeat #fff}',
    '.sc-lift button.on{background-image:url(assets/label-green.webp);color:#0c3d1e}',
    /* v0.22.12: floorname below lift row + pointer-events none — it covered the wrapped 返補習社 button (handteacher6 screenshot) */
    '.sc-floorname{position:absolute;z-index:6;top:calc(158px + env(safe-area-inset-top));right:10px;pointer-events:none;background:rgba(10,28,64,.85);',
    'color:#ffe9a8;border-radius:999px;padding:6px 11px;font-weight:900;font-size:12.5px;white-space:nowrap;max-width:38vw;overflow:hidden;text-overflow:ellipsis}',
    '.sc-chips{position:absolute;z-index:6;left:8px;right:8px;bottom:calc(10px + env(safe-area-inset-bottom));display:flex;gap:8px;',
    'overflow-x:auto;padding:4px 2px 6px;scrollbar-width:none}',
    '.sc-chips::-webkit-scrollbar{display:none}',
    '.sc-chip{flex:0 0 auto;border:3px solid #10234d;border-radius:14px;cursor:pointer;font-family:inherit;font-weight:900;font-size:15px;',
    'padding:8px 12px;color:#10234d;background:url(assets/label-cream.webp) center/100% 100% no-repeat #fff8e6;box-shadow:0 4px 0 rgba(16,35,77,.55)}',
    '.sc-chip small{display:block;font-size:11px;color:#8a6a2b;font-weight:800}',
    '.sc-chip:active{transform:translateY(2px)}',
    '.sc-hint{flex:0 0 auto;align-self:center;background:rgba(10,28,64,.85);color:#fff;border-radius:999px;padding:9px 16px;font-weight:800;font-size:14px}',
    '@media (max-width:700px){.sc-plot{width:31vw}.sc-walker{width:44px;margin-left:-22px}',
    '.sc-main{top:15%}.sc-pill{font-size:12.5px;padding:4px 9px}',
    '.sc-back{font-size:12.5px;padding:6px 10px}.sc-tab{font-size:13px}}'
  ].join('\n');

  var PLOT_POS = [
    { left: '3%', top: '40%' }, { left: '36%', top: '36%' }, { left: '67%', top: '40%' },
    { left: '3%', top: '63%' }, { left: '36%', top: '60%' }, { left: '67%', top: '63%' }
  ];

  function mainBuildingSvg() {
    var wins = '';
    for (var f = 0; f < 3; f++) {
      for (var i = 0; i < 6; i++) {
        wins += '<rect x="' + (36 + i * 34) + '" y="' + (58 + f * 34) + '" width="24" height="24" rx="3" fill="#bfe6ff" stroke="#5b7a99" stroke-width="2"/>';
      }
    }
    return '<svg viewBox="0 0 280 190" style="width:100%;display:block">' +
      '<path d="M140 4 l34 8 -34 8 z" fill="#e8452c"/><line x1="140" y1="4" x2="140" y2="34" stroke="#7a4a21" stroke-width="4"/>' +
      '<path d="M14 44 L140 20 L266 44 L252 58 L28 58 Z" fill="#2b5cc4" stroke="#173a85" stroke-width="3"/>' +
      '<rect x="26" y="56" width="228" height="112" rx="6" fill="#f7ead0" stroke="#8a5a2b" stroke-width="3"/>' +
      wins +
      '<rect x="122" y="128" width="36" height="40" rx="4" fill="#7a4a21"/>' +
      '<rect x="66" y="30" width="148" height="24" rx="5" fill="#173a85" stroke="#ffd34d" stroke-width="2"/>' +
      '<text x="140" y="47" text-anchor="middle" font-size="16" font-weight="900" fill="#fff" letter-spacing="3">' + SCHOOL_NAME + '</text>' +
      '</svg>';
  }

  function buildDom() {
    var style = el('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    root = el('section');
    root.id = 'school';
    root.setAttribute('aria-label', SCHOOL_NAME);
    root.setAttribute('aria-hidden', 'true');
    root.innerHTML =
      '<div class="sc-stars" aria-hidden="true"></div>' +
      '<div class="sc-3dwrap" id="sc3dWrap" style="display:none"><div id="sc3d" style="position:absolute;inset:0"></div></div>' +
      '<div class="sc-3dwrap" id="scCampus3dWrap" style="display:none"><div id="scCampus3d" style="position:absolute;inset:0"></div></div>' +
      '<div class="sc-campushint" id="scCampusHint" style="display:none">🌳 拖動旋轉 · 雙指縮放 · 撳空地起建築</div>' +
      '<div class="sc-campus" id="scCampus">' +
      '<div class="sc-path"></div>' +
      '<div class="sc-main">' + mainBuildingSvg() + '<img class="sc-main-logo" src="assets/school-logo-shield.webp?v=0.22.12" alt="" data-fb="🏫"></div>' +
      '<div class="sc-tree" style="left:2%;top:30%">🌳</div>' +
      '<div class="sc-tree" style="right:2%;top:30%">🌳</div>' +
      '<div class="sc-tree" style="left:6%;top:82%">🌲</div>' +
      '<div class="sc-tree" style="right:6%;top:82%">🌲</div>' +
      '<div id="scPlots"></div>' +
      '<div id="scWalkers"></div>' +
      '<div class="sc-gate"><img class="sc-gate-logo" src="assets/school-logo.webp?v=0.22.12" data-fb="🏫" alt="' + SCHOOL_NAME + '校徽"><span class="sc-gate-sign">' + SCHOOL_NAME + '</span></div>' +
      '</div>' +
      '<div class="sc-hud">' +
      '<span class="sc-title"><img src="assets/school-logo-shield.webp?v=0.22.12" alt="" data-fb="🏫">' + SCHOOL_NAME + '</span>' +
      '<span class="sc-pill" id="scCoinsPill"><img src="assets/coins.webp?v=0.22.12" alt="" data-fb="🪙">$<span id="scCoins">0</span></span>' +
      '<button class="sc-back" id="scBack">返補習社</button>' +
      '</div>' +
      '<div class="sc-bonus" id="scBonus"></div>' +
      '<div class="sc-viewtabs"><button class="sc-tab" id="scTabBuilding">🏫 七層大樓</button>' +
      '<button class="sc-tab" id="scTabCampus">🌳 校園空地</button>' +
      '<button class="sc-liang" id="scLiang" aria-label="挑戰梁建0 學校物理老師"><img src="assets/char-liangjian0.webp?v=0.22.93" alt=""><span>挑戰梁建0<small id="scLiangSub">學校物理老師</small></span></button></div>' +
      '<div class="sc-floorname" id="scFloorName" style="display:none"></div>' +
      '<div class="sc-lift" id="scLift" style="display:none"><b>升降機</b></div>' +
      '<div class="sc-chips" id="scChips" style="display:none"></div>' +
      '<button class="sc-move-banner" id="scMoveBanner" style="display:none"></button>' +
      '<div class="sc-sheet" id="scSheet"></div>' +
      '<div class="sc-rewardpop" id="scRewardPop"></div>' +
      '<div class="sc-toast" id="scToast"></div>';
    document.body.appendChild(root);
    sheet = root.querySelector('#scSheet');
    toastEl = root.querySelector('#scToast');
    root.querySelector('#scBack').addEventListener('click', close);
    root.querySelector('#scMoveBanner').addEventListener('click', function () {
      moveFrom = -1;
      renderMap();
    });
    root.querySelector('#scTabBuilding').addEventListener('click', function () { setView('building'); });
    root.querySelector('#scTabCampus').addEventListener('click', function () { setView('campus'); });
    root.querySelector('#scLiang').addEventListener('click', function () {
      // v0.22.98 (dih retest FAIL: click silently returned to classroom):
      // any failure must be VISIBLE and keep the school open for retry,
      // never a silent bounce back to the classroom.
      try {
        if (!bridge.challengeLiang) throw new Error('challengeLiang 未接駁');
        bridge.challengeLiang();
      } catch (e) {
        schoolToast('⚠️ 挑戰梁建0 開唔到：' + ((e && e.message) || e) +
          '（截圖俾 Reze 睇，再撳多次試下）', 6000);
      }
    });
    var lift = root.querySelector('#scLift');
    var allBtn = el('button', '', '全部');
    allBtn.setAttribute('data-floor', '-1');
    allBtn.addEventListener('click', function () { selectFloor(-1); });
    lift.appendChild(allBtn);
    for (var fi = FLOORS.length - 1; fi >= 0; fi--) {
      (function (f) {
        var b = el('button', '', FLOORS[f].label);
        b.setAttribute('data-floor', String(f));
        b.addEventListener('click', function () { selectFloor(f); });
        lift.appendChild(b);
      })(fi);
    }
    makeWalkers();
    if (dnState) setDayNight(dnState);
  }

  function makeWalkers() {
    var wrap = root.querySelector('#scWalkers');
    CLASSMATES.forEach(function (c, i) {
      var b = el('button', 'sc-walker',
        '<span class="sc-name">' + c.name + '</span><img src="' + c.img + '" alt="' + c.name + '">');
      b.setAttribute('aria-label', c.name);
      var w = {
        data: c, el: b,
        x: 18 + i * 20, y: 56 + (i % 2) * 16,
        tx: 20 + i * 18, ty: 60 + (i % 2) * 14,
        speed: 3.2 + i * 0.5, wait: Math.random() * 2
      };
      b.addEventListener('click', function () { tapClassmate(c); });
      wrap.appendChild(b);
      walkers.push(w);
      placeWalker(w);
    });
  }
  function placeWalker(w) {
    w.el.style.left = w.x + '%';
    w.el.style.top = w.y + '%';
    w.el.style.zIndex = 5 + Math.round(w.y / 10);
    var img = w.el.querySelector('img');
    img.style.transform = (w.tx < w.x) ? 'scaleX(-1)' : '';
  }
  function stepWalkers(ts) {
    if (!root || !root.classList.contains('show')) { rafId = null; return; }
    var dt = Math.min(0.05, (ts - lastTick) / 1000 || 0.016);
    lastTick = ts;
    walkers.forEach(function (w) {
      if (w.wait > 0) { w.wait -= dt; return; }
      var dx = w.tx - w.x, dy = w.ty - w.y;
      var dist = Math.hypot(dx, dy);
      if (dist < 0.6) {
        w.tx = 8 + Math.random() * 84;
        w.ty = 50 + Math.random() * 34;
        w.wait = 0.6 + Math.random() * 2.4;
      } else {
        w.x += dx / dist * w.speed * dt;
        w.y += dy / dist * w.speed * dt * 0.55;
      }
      placeWalker(w);
    });
    rafId = requestAnimationFrame(stepWalkers);
  }

  function tapClassmate(c) {
    var t = ty();
    normalize(t);
    var i = lineIdx[c.id] || 0;
    lineIdx[c.id] = i + 1;
    var line = c.lines[i % c.lines.length];
    var now = Date.now();
    if (now >= (t.school.recruitAt || 0)) {
      t.school.recruitAt = now + RECRUIT_CD_MS;
      var cap = t.seatsOwned || 4;
      var gotStudent = (t.pendingStudents || 0) < cap;
      if (gotStudent) t.pendingStudents = (t.pendingStudents || 0) + 1;
      else { t.coins += 40; t.earned += 40; }
      bridge.save();
      renderMap(); /* coins HUD updates instantly, before the toast */
      if (bridge.render) bridge.render();
      rewardPop(gotStudent ? '🎓 +1 同學' : '💰 +$40');
      schoolToast('💬 ' + c.name + '：「' + line + '」' +
        (gotStudent ? '佢介紹咗個同學嚟 Acme！🎓' : '招生獎勵 +$40！'), 3400, true);
    } else {
      schoolToast('💬 ' + c.name + '：「' + line + '」', 3400);
    }
  }

  function bonusText() {
    var b = bonuses(ty());
    var parts = [];
    if (b.libraryLv) parts.push('📚 學費 +' + Math.round((b.feeMult - 1) * 100) + '%');
    if (b.playgroundLv) parts.push('⚽ 招生快 ' + Math.round((1 - b.spawnMult) * 100) + '%');
    if (b.tuckshopLv) parts.push('🍪 小食部 +$' + b.incomePerMin + '／分鐘');
    return parts.length ? '學校加成：' + parts.join(' · ')
      : '撳空地起圖書館／操場／小食部，幫補習社加成！';
  }


  /* ---------- v0.22.0 building view ---------- */
  function setView(v) {
    view = v;
    if (!root) return;
    var building = v === 'building';
    root.classList.toggle('sc-building', building);
    root.querySelector('#sc3dWrap').style.display = building ? '' : 'none';
    root.querySelector('#scLift').style.display = building ? '' : 'none';
    root.querySelector('#scChips').style.display = building ? '' : 'none';
    root.querySelector('#scFloorName').style.display = building ? '' : 'none';
    root.querySelector('#scTabBuilding').classList.toggle('on', building);
    root.querySelector('#scTabCampus').classList.toggle('on', !building);
    hideSheet();
    if (building) {
      // v0.22.111: release (not just stop) the other view's context
      if (window.AcmeCampus3D) (window.AcmeCampus3D.release || window.AcmeCampus3D.stop).call(window.AcmeCampus3D);
      root.querySelector('#scCampus').style.display = 'none';
      root.querySelector('#scCampus3dWrap').style.display = 'none';
      root.querySelector('#scCampusHint').style.display = 'none';
      start3d();
    } else {
      if (window.AcmeSchool3D) (window.AcmeSchool3D.release || window.AcmeSchool3D.stop).call(window.AcmeSchool3D);
      startCampus3d();
    }
    renderMap();
  }
  /* v0.22.95: campus outside ground in true 3D (campus3d.js). Falls back
     to the flat 2D campus if WebGL/module unavailable — never blank. */
  function startCampus3d() {
    campus3dOk = false;
    /* show the wrap BEFORE mount so the canvas gets a real size */
    root.querySelector('#scCampus').style.display = 'none';
    root.querySelector('#scCampus3dWrap').style.display = '';
    if (window.AcmeCampus3D) {
      campus3dOk = window.AcmeCampus3D.mount(root.querySelector('#scCampus3d'), {
        classmates: CLASSMATES,
        onPlot: function (idx) { tapPlot(idx); },
        onClassmate: function (id) {
          var c = CLASSMATES.filter(function (x) { return x.id === id; })[0];
          if (c) tapClassmate(c);
        }
      });
      if (campus3dOk) {
        var t = ty(); normalize(t);
        window.AcmeCampus3D.update(t.school.plots, moveFrom);
        if (dnState) window.AcmeCampus3D.setDayNight(dnState);
      }
    }
    root.querySelector('#scCampus').style.display = campus3dOk ? 'none' : '';
    root.querySelector('#scCampus3dWrap').style.display = campus3dOk ? '' : 'none';
    root.querySelector('#scCampusHint').style.display = campus3dOk ? '' : 'none';
    if (!campus3dOk && window.AcmeCampus3D) (window.AcmeCampus3D.release || window.AcmeCampus3D.stop).call(window.AcmeCampus3D);
  }
  function start3d() {
    if (!window.AcmeSchool3D) { threeOk = false; }
    else {
      threeOk = window.AcmeSchool3D.mount(root.querySelector('#sc3d'), {
        floors: FLOORS, classmates: CLASSMATES,
        onRoom: function (id, f) { if (curFloor !== f) selectFloor(f); tapRoom(id); },
        onClassmate: function (id) {
          var c = CLASSMATES.filter(function (x) { return x.id === id; })[0];
          if (c) tapClassmate(c);
        }
      });
      if (threeOk) {
        window.AcmeSchool3D.setFloor(curFloor);
        if (dnState) window.AcmeSchool3D.setDayNight(dnState);
      }
    }
    if (!threeOk) {
      schoolToast('3D 大樓載入唔到，先睇住校園空地啦 🌳');
      view = 'campus';
      root.classList.remove('sc-building');
      root.querySelector('#sc3dWrap').style.display = 'none';
      startCampus3d();
      root.querySelector('#scLift').style.display = 'none';
      root.querySelector('#scChips').style.display = 'none';
      root.querySelector('#scFloorName').style.display = 'none';
      root.querySelector('#scTabBuilding').classList.remove('on');
      root.querySelector('#scTabCampus').classList.add('on');
    }
  }
  function selectFloor(f) {
    curFloor = f;
    if (window.AcmeSchool3D && view === 'building') window.AcmeSchool3D.setFloor(f);
    renderBuildingUi();
  }
  function cdText(ms) {
    var s = Math.ceil(ms / 1000);
    return s >= 60 ? Math.ceil(s / 60) + ' 分鐘後再嚟' : s + ' 秒後再嚟';
  }
  function renderBuildingUi() {
    if (!root) return;
    root.querySelectorAll('#scLift button').forEach(function (b) {
      b.classList.toggle('on', Number(b.getAttribute('data-floor')) === curFloor);
    });
    var nameEl = root.querySelector('#scFloorName');
    nameEl.textContent = curFloor < 0 ? '🏫 全棟七層'
      : FLOORS[curFloor].label + ' ' + FLOORS[curFloor].name;
    var chips = root.querySelector('#scChips');
    chips.innerHTML = '';
    if (curFloor < 0) {
      chips.appendChild(el('span', 'sc-hint', '🛗 撳上面升降機去每一層，或者直接撳間房'));
      FLOORS.forEach(function (f, fi) {
        var b = el('button', 'sc-chip', f.label + ' ' + f.name + '<small>' +
          f.rooms.map(function (r) { return r.icon; }).join(' ') + '</small>');
        b.addEventListener('click', function () { selectFloor(fi); });
        chips.appendChild(b);
      });
    } else {
      var all = el('button', 'sc-chip', '🏫 睇全棟<small>七層一齊睇</small>');
      all.addEventListener('click', function () { selectFloor(-1); });
      chips.appendChild(all);
      FLOORS[curFloor].rooms.forEach(function (r) {
        var left = roomCdLeftMs(ty(), r.id);
        var b = el('button', 'sc-chip', r.icon + ' ' + r.name + '<small>' +
          (left > 0 ? '⏳ ' + cdText(left) : r.act.label + ' · $' + r.act.min + '-' + r.act.max) + '</small>');
        b.addEventListener('click', function () { tapRoom(r.id); });
        chips.appendChild(b);
      });
    }
  }
  function tapRoom(id) {
    var room = roomById(id);
    if (!room) return;
    if (curFloor !== room.floor) selectFloor(room.floor);
    var left = roomCdLeftMs(ty(), id);
    sheet.innerHTML = '<button class="sc-close" data-close aria-label="閂">✕</button>' +
      '<h2>' + room.icon + ' ' + room.name + ' <small style="font-size:14px;color:#8a6a2b">' +
      FLOORS[room.floor].label + ' · ' + FLOORS[room.floor].name + '</small></h2>' +
      '<p class="sc-sub">' + room.desc + '</p>' +
      '<div class="sc-actions">' +
      (left > 0
        ? '<button class="sc-act cant" disabled>⏳ 休息緊<small>' + cdText(left) + '</small></button>'
        : '<button class="sc-act" data-act>' + room.act.label +
          '<small>獎勵 $' + room.act.min + '-' + room.act.max +
          (room.act.student ? ' · 有機會介紹同學嚟 Acme' : '') + '</small></button>') +
      '<button class="sc-act ghost" data-close2>閂埋佢</button></div>';
    sheet.classList.add('show');
    sheet.querySelector('[data-close]').addEventListener('click', hideSheet);
    sheet.querySelector('[data-close2]').addEventListener('click', hideSheet);
    var act = sheet.querySelector('[data-act]');
    if (act) act.addEventListener('click', function () {
      var r = doActivity(ty(), id);
      if (!r.ok) { schoolToast('⏳ ' + cdText(r.cdLeftMs || 0)); tapRoom(id); return; }
      bridge.save();
      hideSheet(); /* v0.22.4: sheet staying open hid the reward (dih retest) */
      renderMap(); /* coins HUD updates instantly */
      if (bridge.render) bridge.render();
      rewardPop('💰 +$' + r.reward);
      schoolToast(room.icon + ' ' + r.line + ' +$' + r.reward +
        (r.student ? ' 仲介紹咗個同學嚟 Acme！🎓' : ''), 3400, true);
    });
  }

  function renderMap() {
    if (!root) return;
    var t = ty();
    normalize(t);
    root.querySelector('#scCoins').textContent = t.coins;
    root.querySelector('#scBonus').textContent = bonusText();
    var liangSub = root.querySelector('#scLiangSub');
    if (liangSub && bridge.liangState) {
      var ls = bridge.liangState();
      liangSub.textContent = ls.beaten ? '學校物理老師 · 已打贏，可再戰／聘請'
        : ls.gate ? '學校物理老師 · 可以挑戰喇！'
        : '學校物理老師 · 🔒 ' + ls.gateText + '（' + ls.gateProgress + '）';
    }
    var banner = root.querySelector('#scMoveBanner');
    if (moveFrom >= 0) {
      var p = t.school.plots[moveFrom];
      banner.style.display = 'block';
      banner.textContent = '搬緊「' + BUILDINGS[p.type].name + '」— 撳個位放低（撳呢度取消）';
    } else banner.style.display = 'none';

    renderBuildingUi();
    var wrap = root.querySelector('#scPlots');
    wrap.innerHTML = '';
    t.school.plots.forEach(function (p, idx) {
      var pos = PLOT_POS[idx];
      var b = el('button', 'sc-plot ' + (p ? 'built' : 'empty') +
        (moveFrom >= 0 && idx !== moveFrom ? ' move-target' : ''));
      b.style.left = pos.left;
      b.style.top = pos.top;
      b.setAttribute('aria-label', p ? BUILDINGS[p.type].name + ' Lv' + p.lv : '空地，起建築');
      b.innerHTML = '<div class="sc-ground"></div>' + (p
        ? '<div class="sc-bwrap">' + buildingSvg(p.type, p.lv) + '</div>'
        : '<div class="sc-empty-label">＋ 起建築</div>');
      b.addEventListener('click', function () { tapPlot(idx); });
      wrap.appendChild(b);
    });
    if (window.AcmeCampus3D) window.AcmeCampus3D.update(t.school.plots, moveFrom);
  }

  function tapPlot(idx) {
    var t = ty();
    normalize(t);
    if (moveFrom >= 0) {
      if (idx !== moveFrom) {
        var r = move(t, moveFrom, idx);
        if (r.ok) schoolToast(r.swapped ? '兩棟建築換咗位！🔀' : '搬好喇！🚚');
      }
      moveFrom = -1;
      hideSheet();
      commit();
      return;
    }
    selected = idx;
    var p = t.school.plots[idx];
    if (p) showBuildingSheet(idx, p);
    else showBuildSheet(idx);
  }

  function hideSheet() { sheet.classList.remove('show'); selected = -1; }

  function showBuildSheet(idx) {
    var t = ty();
    var cards = Object.keys(BUILDINGS).map(function (id) {
      var b = BUILDINGS[id];
      return '<button class="sc-card' + (t.coins < b.base ? ' cant' : '') + '" data-build="' + id + '">' +
        '<span class="ic">' + b.icon + '</span><b>' + b.name + '</b>' +
        '<small>$' + b.base + '</small><span class="fx">' + b.fx + '</span></button>';
    }).join('');
    sheet.innerHTML = '<button class="sc-close" data-close aria-label="閂">✕</button>' +
      '<h2>🏗️ 呢塊空地起咩好？</h2>' +
      '<p class="sc-sub">起錯唔使驚：隨時搬、隨時拆，拆咗全數退款，冇管理費。</p>' +
      '<div class="sc-cards">' + cards + '</div>';
    sheet.classList.add('show');
    sheet.querySelector('[data-close]').addEventListener('click', hideSheet);
    sheet.querySelectorAll('[data-build]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var type = btn.getAttribute('data-build');
        var r = buildOn(ty(), idx, type);
        if (!r.ok) {
          schoolToast('金幣唔夠起' + BUILDINGS[type].name + '，仲差 $' + (r.cost - ty().coins));
          return;
        }
        hideSheet();
        schoolToast(BUILDINGS[type].icon + ' ' + BUILDINGS[type].name + '起好喇！' + BUILDINGS[type].fx);
        commit();
      });
    });
  }

  function showBuildingSheet(idx, p) {
    var b = BUILDINGS[p.type];
    var upCost = costFor(p.type, p.lv);
    var t = ty();
    sheet.innerHTML = '<button class="sc-close" data-close aria-label="閂">✕</button>' +
      '<h2>' + b.icon + ' ' + b.name + ' Lv' + p.lv + (upCost === null ? ' MAX' : '') + '</h2>' +
      '<p class="sc-sub">' + b.desc + '<br>而家效果：' + b.fx.replace('／級', ' × Lv' + p.lv) + '</p>' +
      '<div class="sc-actions">' +
      (upCost === null
        ? '<button class="sc-act cant" disabled>⬆️ 已 MAX<small>Lv' + MAX_LV + ' 封頂</small></button>'
        : '<button class="sc-act' + (t.coins < upCost ? ' cant' : '') + '" data-up>⬆️ 升級 Lv' + (p.lv + 1) +
          '<small>$' + upCost + '</small></button>') +
      '<button class="sc-act" data-move>🚚 搬去第二格<small>免費，撳個位放低</small></button>' +
      '<button class="sc-act warn" data-demo>🧨 拆咗佢<small>全數退返 $' + p.spent + '</small></button>' +
      '<button class="sc-act ghost" data-close2>閂埋佢</button>' +
      '</div>';
    sheet.classList.add('show');
    sheet.querySelector('[data-close]').addEventListener('click', hideSheet);
    sheet.querySelector('[data-close2]').addEventListener('click', hideSheet);
    var up = sheet.querySelector('[data-up]');
    if (up) up.addEventListener('click', function () {
      var r = upgrade(ty(), idx);
      if (!r.ok) {
        schoolToast(r.reason === 'coins'
          ? '金幣唔夠升級，仲差 $' + (r.cost - ty().coins) : '已經 MAX 喇');
        return;
      }
      schoolToast(b.icon + ' ' + b.name + ' 升到 Lv' + r.lv + '！✨');
      commit();
      showBuildingSheet(idx, ty().school.plots[idx]);
    });
    sheet.querySelector('[data-move]').addEventListener('click', function () {
      moveFrom = idx;
      hideSheet();
      renderMap();
    });
    var demo = sheet.querySelector('[data-demo]');
    var armed = false;
    demo.addEventListener('click', function () {
      if (!armed) {
        armed = true;
        demo.innerHTML = '真係拆？<small>撳多次確認，退返 $' + p.spent + '</small>';
        return;
      }
      var r = demolish(ty(), idx);
      hideSheet();
      if (r.ok) schoolToast('拆咗喇，全數退返 $' + r.refund + ' 💰');
      commit();
    });
  }

  function firstVisitScript() {
    return [
      { who: 'narrator', bg: 'assets/bg-street.webp', text: '放學喇。呢度係你間學校——' + SCHOOL_NAME + '。' },
      { who: 'tangzisen', enter: 'left', text: '喂！你嚟喇。聽講你喺 Acme 開咗間補習社，仲越做越大？' },
      { who: 'student', text: '係呀！不過學校呢邊都想搞搞佢，起啲嘢俾同學用。', choices: [
        { label: '起圖書館先！', reply: [{ who: 'tangzisen', text: '正呀，我成日冇位溫書。起好叫我！' }] },
        { label: '起操場先！', reply: [{ who: 'tangzisen', text: '踢波！放學終於有地方玩喇。' }] },
        { label: '起小食部先！', reply: [{ who: 'tangzisen', text: '魚蛋燒賣我全包，唔該！' }] }
      ] },
      { who: 'tangzisen', text: '學校大樓有七層㗎，禮堂圖書館實驗室天台樣樣有，撳升降機逐層去玩啦！起得好仲會介紹朋友去你間 Acme 補習添。' },
      { who: 'student', text: '好！' + SCHOOL_NAME + '，由今日起慢慢起大佢！', end: true }
    ];
  }

  function open() {
    if (!root) buildDom();
    var t = ty();
    normalize(t);
    if (!t.school.visited && bridge.dialogue) {
      t.school.visited = true;
      bridge.save();
      bridge.dialogue(firstVisitScript(), '入學校！', function () { open(); });
      return;
    }
    root.classList.add('show');
    setView(view);
    renderMap();
    root.setAttribute('aria-hidden', 'false');
    lastTick = performance.now();
    if (!rafId) rafId = requestAnimationFrame(stepWalkers);
  }
  function close() {
    if (!root) return;
    hideSheet();
    moveFrom = -1;
    // v0.22.111: release both school contexts before returning to the
    // classroom so its fresh context is the only live one
    if (window.AcmeSchool3D) (window.AcmeSchool3D.release || window.AcmeSchool3D.stop).call(window.AcmeSchool3D);
    if (window.AcmeCampus3D) (window.AcmeCampus3D.release || window.AcmeCampus3D.stop).call(window.AcmeCampus3D);
    root.classList.remove('show');
    root.setAttribute('aria-hidden', 'true');
    if (bridge.render) bridge.render();
    /* v0.22.102: returning to the classroom must re-run its entry
       hook (loading overlay + paint watchdog). School overlays the
       classroom without stopping it, and the school/campus contexts
       can get the classroom context killed while hidden. */
    if (bridge.onClose) { try { bridge.onClose(); } catch (e) {} }
  }
  function isOpen() { return !!(root && root.classList.contains('show')); }

  function init(b) {
    bridge = b;
    normalize(ty());
    if (!root) buildDom();
    if (incomeTimer) clearInterval(incomeTimer);
    incomeTimer = setInterval(function () {
      var t = ty();
      var inc = bonuses(t).incomePerMin;
      if (inc > 0) {
        t.coins += inc;
        t.earned += inc;
        bridge.save();
        if (isOpen()) {
          schoolToast('🍪 小食部收入 +$' + inc);
          renderMap();
        } else if (bridge.render) bridge.render();
      }
    }, 60000);
  }


  /* v0.20 全服日夜: sky gradient + stars follow game time */
  function setDayNight(t) {
    dnState = t;
    if (window.AcmeSchool3D && t) window.AcmeSchool3D.setDayNight(t);
    if (window.AcmeCampus3D && t) window.AcmeCampus3D.setDayNight(t);
    if (!root || !t) return;
    function css(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
    var sky = css(t.sky);
    var ground = t.stars > 0.5 ? '#2c5a34' : (t.stars > 0.05 ? '#6a9a52' : '#8fd07a');
    var ground2 = t.stars > 0.5 ? '#1e4025' : (t.stars > 0.05 ? '#4e7a3c' : '#5da84e');
    root.style.background = 'linear-gradient(180deg,' + sky + ' 0%,' + sky +
      ' 34%,' + css(t.overlay) + ' 46%,' + ground + ' 47%,' + ground2 + ' 100%)';
    var stars = root.querySelector('.sc-stars');
    if (stars) stars.style.opacity = String(t.stars);
    if (window.AcmeSchool3D) window.AcmeSchool3D.setDayNight(t);
  }

  var api = {
    SCHOOL_NAME: SCHOOL_NAME, BUILDINGS: BUILDINGS, CLASSMATES: CLASSMATES,
    FLOORS: FLOORS, roomById: roomById, doActivity: doActivity,
    roomCdLeftMs: roomCdLeftMs,
    MAX_LV: MAX_LV, PLOTS: PLOTS,
    normalize: normalize, costFor: costFor, totalCostTo: totalCostTo,
    bonuses: bonuses, buildOn: buildOn, upgrade: upgrade,
    demolish: demolish, move: move,
    init: init, open: open, close: close, isOpen: isOpen, setDayNight: setDayNight
  };
  if (typeof window !== 'undefined') window.AcmeSchool = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
