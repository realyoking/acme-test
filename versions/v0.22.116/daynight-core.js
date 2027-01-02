/* Acme Empire v0.20.0 全服遊戲時間 + 日夜 + 離線成長 core.
   Pure logic, no DOM — window.AcmeClock, also evaluated by tests.

   GLOBAL clock: identical for every player worldwide.
   10 real minutes = 1 game hour (6x); a full game day = 4 real hours.
   Epoch: real 2026-12-30T20:00:00+08:00 == game 2026-12-30 20:00.
   Game time is carried in a "wall-clock frame" (UTC fields of the game
   timestamp ARE the game date/time), so timezone never affects it. */
(function (root) {
  'use strict';
  var SPEED = 6; /* game ms per real ms */
  var EPOCH_REAL_MS = Date.UTC(2026, 11, 30, 12, 0, 0); /* 20:00 HKT */
  var EPOCH_GAME_MS = Date.UTC(2026, 11, 30, 20, 0, 0); /* game wall 20:00 */

  function gameNowMs(realMs) {
    var r = Number(realMs);
    if (!Number.isFinite(r)) r = Date.now();
    return EPOCH_GAME_MS + (r - EPOCH_REAL_MS) * SPEED;
  }
  var WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  function parts(gameMs) {
    var d = new Date(gameMs);
    var hour = d.getUTCHours(), minute = d.getUTCMinutes();
    return {
      year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(),
      weekday: d.getUTCDay(), weekdayName: WEEKDAYS[d.getUTCDay()],
      hour: hour, minute: minute, second: d.getUTCSeconds(),
      hourFloat: hour + minute / 60 + d.getUTCSeconds() / 3600,
      weekend: d.getUTCDay() === 0 || d.getUTCDay() === 6
    };
  }
  function periodOf(hourFloat) {
    var h = ((hourFloat % 24) + 24) % 24;
    if (h < 5) return { id: 'latenight', name: '深夜', icon: '🌙' };
    if (h < 7) return { id: 'dawn', name: '清晨', icon: '🌅' };
    if (h < 11) return { id: 'morning', name: '上午', icon: '☀️' };
    if (h < 14) return { id: 'noon', name: '中午', icon: '☀️' };
    if (h < 17.5) return { id: 'afternoon', name: '下午', icon: '🌤️' };
    if (h < 19.5) return { id: 'dusk', name: '黃昏', icon: '🌇' };
    return { id: 'night', name: '夜晚', icon: '🌙' };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* 「🌙 星期三 12月30日 20:18 · 夜晚」(+ 週末 tag) */
  function formatClock(p) {
    var per = periodOf(p.hourFloat);
    return per.icon + ' ' + p.weekdayName + ' ' + p.month + '月' + p.day + '日 ' +
      pad(p.hour) + ':' + pad(p.minute) + ' · ' + per.name + (p.weekend ? ' · 週末' : '');
  }

  /* Sky/tint stops by game hour: [hour, skyRGB, overlayRGB, overlayAlpha,
     hemiIntensity, sunIntensity, sunRGB, starsOpacity].
     Interpolated smoothly by minute-of-day (no jumps). */
  var STOPS = [
    [0,    [11, 26, 64],   [6, 14, 44],   0.34, 0.42, 0.25, [150, 175, 255], 1],
    [4.5,  [13, 30, 72],   [6, 14, 44],   0.34, 0.42, 0.25, [150, 175, 255], 1],
    [6,    [247, 183, 130],[255, 150, 80],0.16, 0.75, 1.1,  [255, 190, 130], 0.15],
    [7.5,  [143, 195, 232],[255, 220, 170],0.05,1.05, 2.0,  [255, 240, 214], 0],
    [12,   [135, 206, 250],[255, 255, 255],0,   1.15, 2.3,  [255, 246, 220], 0],
    [16.5, [143, 195, 232],[255, 225, 175],0.05,1.05, 2.0,  [255, 238, 200], 0],
    [18.5, [250, 160, 105],[255, 120, 60],0.18, 0.8,  1.15, [255, 170, 110], 0.1],
    [19.75,[58, 58, 118],  [30, 30, 90],  0.26, 0.55, 0.5,  [190, 180, 255], 0.6],
    [21,   [11, 26, 64],   [6, 14, 44],   0.34, 0.42, 0.25, [150, 175, 255], 1],
    [24,   [11, 26, 64],   [6, 14, 44],   0.34, 0.42, 0.25, [150, 175, 255], 1]
  ];
  function lerp(a, b, t) { return a + (b - a) * t; }
  function lerpRgb(a, b, t) {
    return [Math.round(lerp(a[0], b[0], t)), Math.round(lerp(a[1], b[1], t)),
            Math.round(lerp(a[2], b[2], t))];
  }
  function tintAt(hourFloat) {
    var h = ((hourFloat % 24) + 24) % 24;
    var i = 0;
    while (i < STOPS.length - 2 && h >= STOPS[i + 1][0]) i++;
    var a = STOPS[i], b = STOPS[i + 1];
    var t = b[0] === a[0] ? 0 : (h - a[0]) / (b[0] - a[0]);
    t = Math.min(1, Math.max(0, t));
    return {
      sky: lerpRgb(a[1], b[1], t),
      overlay: lerpRgb(a[2], b[2], t),
      overlayAlpha: lerp(a[3], b[3], t),
      hemi: lerp(a[4], b[4], t),
      sun: lerp(a[5], b[5], t),
      sunColor: lerpRgb(a[6], b[6], t),
      stars: lerp(a[7], b[7], t)
    };
  }
  function rgbCss(c) { return 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')'; }
  function rgbaCss(c, a) { return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a.toFixed(3) + ')'; }

  /* Small positive-only flavour effects, hard-capped.
     Day: students come a bit faster. Evening/night: fee a bit up
     (synergy with 夜間班）. Weekend: spawn bonus. */
  function effects(p) {
    var h = p.hourFloat, fee = 1, spawn = 1, notes = [];
    if (h >= 7 && h < 17.5) { spawn *= 0.92; notes.push('日間招生快 8%'); }
    if (h >= 17.5 || h < 5) { fee *= 1.10; notes.push('夜晚學費 +10%'); }
    if (p.weekend) { spawn *= 0.90; notes.push('週末招生快 10%'); }
    return {
      fee: Math.min(1.15, fee),
      spawn: Math.max(0.80, spawn),
      notes: notes
    };
  }

  /* ---------- 離線成長 offline growth ----------
     throughput/min = min(spawn rate, seats / (study+walk cycle), 90)
     gross/min      = throughput * fee + school tuckshop income/min
     raw            = gross * countedMin * 50% efficiency
                      - payroll/min * countedMin   (staff still paid)
     countedMin     = min(elapsed, 8 real hours); negative -> 0
     coinsDelta     = clamp(raw, -coins, 4000 * buildingLv^1.5)
     Never below $0 coins, never game-breaking, active play always wins. */
  var OFFLINE = { efficiency: 0.5, capMinutes: 480, minMinutes: 5 };
  function offlineCap(buildingLv) {
    var lv = Math.min(15, Math.max(1, Math.floor(Number(buildingLv)) || 1));
    return Math.round(4000 * Math.pow(lv, 1.5));
  }
  function offlineGrowth(o) {
    o = o || {};
    var elapsedMin = Number(o.elapsedRealMs) / 60000;
    if (!Number.isFinite(elapsedMin) || elapsedMin < 0) elapsedMin = 0;
    var countedMin = Math.min(elapsedMin, OFFLINE.capMinutes);
    var spawnMs = Math.max(400, Number(o.spawnMs) || 3600);
    var seats = Math.max(0, Math.floor(Number(o.seats)) || 0);
    var studySecs = Math.max(2, Number(o.studySecs) || 8);
    var fee = Math.max(0, Number(o.fee) || 0);
    var incomePerMin = Math.max(0, Number(o.incomePerMin) || 0);
    var payrollPerMin = Math.max(0, Number(o.payrollPerMin) || 0);
    var coins = Math.max(0, Number(o.coins) || 0);
    var throughput = Math.min(60000 / spawnMs, seats * 60 / (studySecs + 5), 90);
    if (seats === 0) throughput = 0;
    var grossPerMin = throughput * fee + incomePerMin;
    var gross = grossPerMin * countedMin * OFFLINE.efficiency;
    var payroll = payrollPerMin * countedMin;
    var raw = gross - payroll;
    var cap = offlineCap(o.buildingLv);
    var coinsDelta = Math.round(Math.min(cap, Math.max(-coins, raw)));
    var servedGain = Math.min(500, Math.floor(throughput * countedMin * OFFLINE.efficiency));
    return {
      elapsedMin: elapsedMin, countedMin: countedMin,
      gameHours: elapsedMin * SPEED / 60,
      throughputPerMin: throughput, grossPerMin: grossPerMin,
      gross: Math.round(gross), payroll: Math.round(payroll),
      cap: cap, coinsDelta: coinsDelta,
      earnedGain: Math.max(0, coinsDelta),
      servedGain: servedGain,
      capped: elapsedMin > OFFLINE.capMinutes || raw > cap
    };
  }

  root.AcmeClock = {
    SPEED: SPEED, EPOCH_REAL_MS: EPOCH_REAL_MS, EPOCH_GAME_MS: EPOCH_GAME_MS,
    gameNowMs: gameNowMs, parts: parts, periodOf: periodOf,
    formatClock: formatClock, tintAt: tintAt, rgbCss: rgbCss, rgbaCss: rgbaCss,
    effects: effects, OFFLINE: OFFLINE, offlineCap: offlineCap,
    offlineGrowth: offlineGrowth, WEEKDAYS: WEEKDAYS
  };
})(typeof window !== 'undefined' ? window : globalThis);
