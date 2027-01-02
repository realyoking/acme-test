/* Acme Empire v0.16.0 active gameplay core: question bank + scoring.
   Pure logic, no DOM — loaded as classic script (window.AcmeActive),
   also evaluated by tests/active-v16.test.mjs. */
(function (root) {
  'use strict';
  /* [subject, difficulty 1-3, question, correct, wrong, wrong, wrong] */
  var BANK = [
    /* 數學 */
    ['數學',1,'7 × 8 = ?','56','54','63','48'],
    ['數學',1,'先除後乘：12 ÷ 3 × 2 = ?','8','2','18','6'],
    ['數學',1,'15 + 27 = ?','42','32','52','41'],
    ['數學',1,'三角形內角和係幾多度？','180°','90°','270°','360°'],
    ['數學',1,'20 嘅 3/4 係幾多？','15','12','16','10'],
    ['數學',1,'9² = ?','81','18','72','99'],
    ['數學',1,'邊個係質數？','7','9','15','21'],
    ['數學',1,'一打有幾多隻？','12','10','20','6'],
    ['數學',2,'畢氏定理：3² + 4² = ?','25','7','49','14'],
    ['數學',2,'解方程：2x + 6 = 20，x = ?','7','5','13','8'],
    ['數學',2,'邊個係全等三角形條件？','SSS','AAA','SSA','AA'],
    ['數學',2,'(-3) × (-4) = ?','12','-12','-7','7'],
    ['數學',2,'圓周率 π 約等於？','3.14','3.41','2.14','4.13'],
    ['數學',2,'平行線嘅內錯角有咩關係？','相等','互補','相加 90°','冇關係'],
    ['數學',3,'解方程：3(x − 2) = 15，x = ?','7','5','9','3'],
    ['數學',3,'2³ × 2² = ?','32','16','64','12'],
    ['數學',3,'一元二次方程 x² = 49，x 可以係？','7 或 −7','只有 7','只有 −7','49'],
    ['數學',3,'斜率公式入面，水平線嘅斜率係？','0','1','無限大','−1'],
    /* 中文 */
    ['中文',1,'「一__書」應該填邊個量詞？','本','隻','條','張'],
    ['中文',1,'「開心」嘅反義詞係？','傷心','快樂','興奮','愉快'],
    ['中文',1,'邊個係成語？','畫蛇添足','我去學校','今日好熱','食飯飲水'],
    ['中文',1,'「老師」嘅「師」係邊個部首？','巾','帀','口','人'],
    ['中文',1,'邊句係比喻句？','月亮像一隻碟','我今日好攰','佢跑得好快','天氣好熱'],
    ['中文',1,'「勤力」嘅近義詞係？','努力','懶惰','聰明','安靜'],
    ['中文',2,'「守株待兔」比喻咩？','唔努力等運到','好有耐性','好鍾意兔仔','守住棵樹'],
    ['中文',2,'邊個係擬人法？','花兒向我微笑','花好靚','我鍾意花','花開咗'],
    ['中文',2,'「亡羊補牢」下一句係？','未為晚也','為時已晚','羊走咗','補唔返'],
    ['中文',2,'「一絲不苟」形容人點？','做事認真仔細','好隨便','好小氣','好心急'],
    ['中文',2,'邊個字讀「ngaa5」（牙）？','牙','芽','雅','瓦'],
    ['中文',3,'「不恥下問」嘅意思係？','唔怕向地位低嘅人請教','唔好意思問問題','問問題好羞恥','向下望住問'],
    ['中文',3,'邊句用咗排比？','春風吹，夏雨落，秋葉飄','我食飯','佢好高好瘦','天好藍'],
    ['中文',3,'「螳螂捕蟬」下一句係？','黃雀在後','蟬飛走咗','螳螂好勁','捕唔到'],
    ['中文',3,'「畫龍點睛」比喻咩？','關鍵一筆令成件事生動','畫畫好靚','龍有眼睛','點住條龍'],
    ['中文',3,'邊個係借代？','紅領巾走過嚟（指少先隊員）','紅色嘅領巾','佢戴領巾','領巾好紅'],
    /* 英文 */
    ['英文',1,'"Apple" 係咩意思？','蘋果','香蕉','橙','提子'],
    ['英文',1,'I ___ a student.','am','is','are','be'],
    ['英文',1,'"Fast" 嘅反義詞係？','slow','quick','rapid','speedy'],
    ['英文',1,'邊個係顏色？','blue','table','run','happy'],
    ['英文',1,'She ___ to school every day.','goes','go','going','gone'],
    ['英文',1,'"Thank you" 嘅回應係？','You are welcome','Goodbye','Sorry','Please'],
    ['英文',2,'Past tense of "teach" is?','taught','teached','teaching','teaches'],
    ['英文',2,'"Library" 係咩地方？','圖書館','醫院','機場','市場'],
    ['英文',2,'He is taller ___ me.','than','then','that','to'],
    ['英文',2,'邊個係形容詞？','beautiful','quickly','run','she'],
    ['英文',2,'"Borrow" 同 "lend" 嘅分別係？','borrow 係借入，lend 係借出','一樣意思','borrow 係借出','lend 係買'],
    ['英文',3,'If I ___ rich, I would travel.','were','am','is','be'],
    ['英文',3,'"Inevitable" 嘅意思係？','不可避免','不可能','唔重要','好奇怪'],
    ['英文',3,'The homework ___ yesterday.','was done','is do','do','does'],
    ['英文',3,'邊句係被動語態？','The cake was eaten.','I eat cake.','She runs fast.','We play games.'],
    ['英文',3,'"Generous" 形容人點？','慷慨','小氣','自私','孤獨'],
    /* 科學 */
    ['科學',1,'水嘅化學式係？','H₂O','CO₂','O₂','H₂'],
    ['科學',1,'植物光合作用需要咩？','陽光','月光','電燈膽碎片','音樂'],
    ['科學',1,'邊個係哺乳動物？','鯨魚','鯊魚','企鵝','青蛙'],
    ['科學',1,'地球圍繞邊個轉？','太陽','月亮','火星','北極星'],
    ['科學',1,'冰融化變成水，係咩變化？','物理變化','化學變化','核變化','冇變化'],
    ['科學',1,'人體最大嘅器官係？','皮膚','心臟','肝','肺'],
    ['科學',2,'F = ma 入面，F 代表咩？','力','質量','速度','能量'],
    ['科學',2,'邊種氣體令石灰水變混濁？','二氧化碳','氧氣','氮氣','氫氣'],
    ['科學',2,'電流嘅單位係？','安培 (A)','伏特 (V)','歐姆 (Ω)','瓦特 (W)'],
    ['科學',2,'DNA 係咩嘅簡稱？','脫氧核糖核酸','蛋白質','維他命','荷爾蒙'],
    ['科學',2,'聲音喺邊度傳播最快？','固體','液體','氣體','真空'],
    ['科學',3,'酸性溶液嘅 pH 值係？','小於 7','等於 7','大於 7','等於 14'],
    ['科學',3,'牛頓第一定律講咩？','慣性','作用力反作用力','F=ma','萬有引力'],
    ['科學',3,'邊個係細胞嘅能量工廠？','線粒體','細胞核','細胞膜','葉綠體'],
    ['科學',3,'光速約係每秒幾多公里？','300,000','30,000','3,000','1,000,000'],
    ['科學',3,'邊種血球負責運送氧氣？','紅血球','白血球','血小板','血漿']
  ];

  function comboMult(streak) {
    if (streak >= 10) return 3;
    if (streak >= 6) return 2;
    if (streak >= 3) return 1.5;
    return 1;
  }
  /* Reward for a correct hand-raise answer. Early game (Lv1, fee ~$25):
     base 28, diff1 x1.0 -> ~$28, streak 3+ -> $42+. Idle fee is ~$25
     per student per ~8s, so active answering clearly beats waiting. */
  function answerReward(buildingLv, fee, difficulty, streak) {
    var base = 18 + buildingLv * 4 + fee * 0.25;
    var diffMult = 0.8 + difficulty * 0.2;
    return Math.max(5, Math.round(base * diffMult * comboMult(streak)));
  }
  function maxDifficulty(buildingLv) {
    if (buildingLv >= 6) return 3;
    if (buildingLv >= 3) return 2;
    return 1;
  }
  /* Pick a question: difficulty capped by building level, avoid last index. */
  function pickQuestion(buildingLv, lastIndex, rand) {
    rand = rand || Math.random;
    var maxD = maxDifficulty(buildingLv);
    var pool = [];
    BANK.forEach(function (q, i) { if (q[1] <= maxD && i !== lastIndex) pool.push(i); });
    var idx = pool[Math.floor(rand() * pool.length)];
    var q = BANK[idx];
    var opts = [q[3], q[4], q[5], q[6]];
    for (var i = opts.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = opts[i]; opts[i] = opts[j]; opts[j] = t;
    }
    return { index: idx, subject: q[0], difficulty: q[1], question: q[2],
             answer: q[3], options: opts };
  }
  /* Marking mini-game paper: simple arithmetic statement, right or wrong. */
  function makePaper(rand) {
    rand = rand || Math.random;
    var kind = Math.floor(rand() * 4), a, b, correct, text;
    if (kind === 0) { a = 3 + Math.floor(rand() * 10); b = 3 + Math.floor(rand() * 10);
      correct = a * b; text = a + ' × ' + b + ' = '; }
    else if (kind === 1) { a = 12 + Math.floor(rand() * 80); b = 5 + Math.floor(rand() * 60);
      correct = a + b; text = a + ' + ' + b + ' = '; }
    else if (kind === 2) { b = 4 + Math.floor(rand() * 50); a = b + 5 + Math.floor(rand() * 60);
      correct = a - b; text = a + ' − ' + b + ' = '; }
    else { b = 2 + Math.floor(rand() * 11); correct = 2 + Math.floor(rand() * 11);
      a = b * correct; text = a + ' ÷ ' + b + ' = '; }
    var isRight = rand() < 0.5;
    var shown = correct;
    if (!isRight) {
      var delta = [1, -1, 2, -2, 10, -10][Math.floor(rand() * 6)];
      shown = correct + delta;
      if (shown === correct || shown < 0) shown = correct + 3;
    }
    return { text: text + shown, isRight: isRight, correctAnswer: correct };
  }
  function markingCoinPerCorrect(buildingLv) {
    return Math.round(6 + buildingLv * 1.5);
  }
  /* End-of-round bonus: judged count + accuracy. Rep bump only for a
     solid round (>=8 judged, >=85% accurate). */
  function markingBonus(judged, correctCount) {
    var acc = judged ? correctCount / judged : 0;
    return {
      accuracy: acc,
      bonus: correctCount * 2 + (acc >= 0.9 && judged >= 5 ? 20 : 0),
      repBump: (judged >= 8 && acc >= 0.85) ? 0.03 : 0
    };
  }
  function goldenReward(buildingLv, fee) {
    return Math.round(120 + buildingLv * 45 + fee * 1.2);
  }
  /* Hand-raise spawn interval: more seated students -> more questions. */
  function handIntervalMs(seated) {
    return Math.max(6000, Math.min(12000, 12000 - seated * 600));
  }

  root.AcmeActive = {
    BANK: BANK, comboMult: comboMult, answerReward: answerReward,
    maxDifficulty: maxDifficulty, pickQuestion: pickQuestion,
    makePaper: makePaper, markingCoinPerCorrect: markingCoinPerCorrect,
    markingBonus: markingBonus, goldenReward: goldenReward,
    handIntervalMs: handIntervalMs
  };
})(typeof window !== 'undefined' ? window : globalThis);
