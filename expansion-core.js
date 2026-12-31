/* Acme Empire v0.17.0 expansion core: modes / pricing / daily / caps.
   Pure logic, no DOM — window.AcmeModes, also evaluated by tests. */
(function (root) {
  'use strict';
  var BOARD_MAX = 10, FLYER_MAX = 10;
  function clampInt(v, lo, hi, dflt) {
    var n = Math.floor(Number(v));
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
  }
  function clampBoard(v) { return clampInt(v, 1, BOARD_MAX, 1); }
  function clampFlyer(v) { return clampInt(v, 0, FLYER_MAX, 0); }
  /* board/flyer shop cost: null at cap (shop shows MAX), else old formula */
  function boardCost(board) { var b = clampBoard(board); return b >= BOARD_MAX ? null : 400 * b; }
  function flyerCost(flyer) { var f = clampFlyer(flyer); return f >= FLYER_MAX ? null : 250 * (f + 1); }

  /* 學費定價: fee multiplier vs spawn-interval multiplier (trade-off) */
  var PRICING = {
    cheap:   { id: 'cheap',   name: '平價招生', fee: 0.8,  spawn: 0.65, desc: '學費 −20% · 學生嚟快 35%' },
    normal:  { id: 'normal',  name: '正常定價', fee: 1,    spawn: 1,    desc: '學費正常 · 招生正常' },
    premium: { id: 'premium', name: '高價精英', fee: 1.35, spawn: 1.45, desc: '學費 +35% · 學生嚟慢 45%' }
  };
  function pricing(id) { return PRICING[id] || PRICING.normal; }

  /* 夜間班: fee up, spawn down, staff mood drains faster (payroll) */
  var NIGHT = { fee: 1.25, spawn: 1.35, moodDrain: 3 };
  /* 考試日: 90s, fee +50%, answer reward +50%, hands ~2x, 10-min cooldown */
  var EXAM = { seconds: 90, cooldownMs: 600000, fee: 1.5, answer: 1.5, hand: 0.55 };
  /* v0.22.6: settlement scales with current tuition fee, so it stays
     worth it late-game. per student = max(old flat rate, fee/2);
     cap = max($3,000, fee x 60). No fee passed = old behaviour. */
  function examPerStudent(buildingLv, scholarshipLv, fee) {
    var flat = 8 + clampInt(buildingLv, 1, 15, 1) * 2 + clampInt(scholarshipLv, 0, 10, 0) * 3;
    var f = Math.max(0, Number(fee) || 0);
    return Math.max(flat, Math.round(f * 0.5) + clampInt(scholarshipLv, 0, 10, 0) * 3);
  }
  function examBonus(servedDuring, buildingLv, scholarshipLv, fee) {
    var per = examPerStudent(buildingLv, scholarshipLv, fee);
    var cap = Math.max(3000, Math.round((Math.max(0, Number(fee) || 0)) * 60));
    return Math.min(cap, Math.max(0, Math.floor(servedDuring) || 0) * per);
  }
  /* combined multipliers, hard-capped so modes+buffs can't snowball */
  function modeMults(state, now) {
    state = state || {}; now = now || Date.now();
    var p = pricing(state.pricing);
    var fee = p.fee, spawn = p.spawn;
    if (state.nightClass) { fee *= NIGHT.fee; spawn *= NIGHT.spawn; }
    var examOn = !!(state.examUntil && now < state.examUntil);
    if (examOn) fee *= EXAM.fee;
    return {
      fee: Math.min(2.6, fee),
      spawn: Math.min(2.2, Math.max(0.45, spawn)),
      answer: examOn ? EXAM.answer : 1,
      hand: examOn ? EXAM.hand : 1,
      examOn: examOn
    };
  }

  /* 每日任務 pool: stat = counter key, progress = counter - day baseline */
  var DAILY_POOL = [
    { id: 'd_serve30', icon: '🎓', name: '今日教滿 30 個學生', stat: 'served', goal: 30, reward: 220 },
    { id: 'd_serve60', icon: '🏫', name: '今日教滿 60 個學生', stat: 'served', goal: 60, reward: 420 },
    { id: 'd_earn1500', icon: '💰', name: '今日賺 $1,500', stat: 'earned', goal: 1500, reward: 260 },
    { id: 'd_earn4000', icon: '💎', name: '今日賺 $4,000', stat: 'earned', goal: 4000, reward: 550 },
    { id: 'd_answer5', icon: '🙋', name: '答啱 5 條舉手問題', stat: 'answerCount', goal: 5, reward: 220 },
    { id: 'd_answer12', icon: '🔥', name: '答啱 12 條舉手問題', stat: 'answerCount', goal: 12, reward: 480 },
    { id: 'd_mark10', icon: '📝', name: '改功課批啱 10 份', stat: 'markCorrect', goal: 10, reward: 200 },
    { id: 'd_exam1', icon: '📚', name: '開一次考試日', stat: 'examCount', goal: 1, reward: 320 },
    { id: 'd_up3', icon: '⬆️', name: '升級任何嘢 3 次', stat: 'upgrades', goal: 3, reward: 240 },
    { id: 'd_quiz3', icon: '✏️', name: '小測答啱 3 次', stat: 'quizWins', goal: 3, reward: 200 }
  ];
  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  /* 3 rotating missions, deterministic per date string (YYYY-MM-DD) */
  function dailyMissions(dateStr) {
    var seed = hashStr(String(dateStr || ''));
    var pool = DAILY_POOL.slice(), out = [];
    for (var k = 0; k < 3 && pool.length; k++) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      out.push(pool.splice(seed % pool.length, 1)[0]);
    }
    return out;
  }
  function dateKey(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  root.AcmeModes = {
    BOARD_MAX: BOARD_MAX, FLYER_MAX: FLYER_MAX,
    clampBoard: clampBoard, clampFlyer: clampFlyer,
    boardCost: boardCost, flyerCost: flyerCost,
    PRICING: PRICING, pricing: pricing, NIGHT: NIGHT, EXAM: EXAM,
    examBonus: examBonus, examPerStudent: examPerStudent, modeMults: modeMults,
    DAILY_POOL: DAILY_POOL, dailyMissions: dailyMissions, dateKey: dateKey
  };
})(typeof window !== 'undefined' ? window : globalThis);
