(function () {
  'use strict';

  // ==================== CONFIG ====================
  var CONFIG = {
    storageKey: 'mdg_glass_habit',
    heatWeeks: 20,   // ヒートマップの週数
  };

  // 追加できる習慣のプリセット（テキスト入力ができないため選択式）
  var PRESETS = [
    { id: 'water',    emoji: '💧', name: '水を飲む' },
    { id: 'stretch',  emoji: '🤸', name: 'ストレッチ' },
    { id: 'read',     emoji: '📖', name: '読書' },
    { id: 'walk',     emoji: '🚶', name: 'さんぽ' },
    { id: 'workout',  emoji: '💪', name: '筋トレ' },
    { id: 'earlyup',  emoji: '🌅', name: '早起き' },
    { id: 'study',    emoji: '✏️', name: '勉強' },
    { id: 'meditate', emoji: '🧘', name: '瞑想' },
    { id: 'journal',  emoji: '📓', name: '日記' },
    { id: 'veggie',   emoji: '🥗', name: '野菜を食べる' },
    { id: 'nosnack',  emoji: '🍬', name: '間食しない' },
    { id: 'earlybed', emoji: '😴', name: '早寝' },
    { id: 'clean',    emoji: '🧹', name: 'かたづけ' },
    { id: 'plants',   emoji: '🪴', name: '植物の水やり' },
  ];
  var DEFAULT_IDS = ['water', 'stretch', 'read'];

  // ==================== STATE ====================
  var state = {
    screen: 'home',
    habitIds: [],     // 有効な習慣のid（PRESETS順ではなく追加順）
    log: {},          // "YYYY-MM-DD" -> [habitId, ...]
    demo: false,
  };

  var toastHandles = {};

  function $(id) { return document.getElementById(id); }
  function preset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  // ==================== UTIL ====================
  function toZen(str) {
    return String(str).replace(/\d/g, function (d) {
      return String.fromCharCode(d.charCodeAt(0) + 0xFEE0);
    });
  }
  function dkey(d) {
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function addDays(d, n) {
    var x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() + n);
    return x;
  }
  var WDAYS = ['日', '月', '火', '水', '木', '金', '土'];

  function checksOn(key) { return state.log[key] || []; }
  function isDone(key, id) { return checksOn(key).indexOf(id) !== -1; }
  function ratioOn(key) {
    if (!state.habitIds.length) return 0;
    var c = 0;
    for (var i = 0; i < state.habitIds.length; i++) if (isDone(key, state.habitIds[i])) c++;
    return c / state.habitIds.length;
  }

  // 習慣ごとの連続日数（きょう未チェックなら昨日までを数える）
  function streakOf(id) {
    var today = new Date();
    var d = isDone(dkey(today), id) ? today : addDays(today, -1);
    var n = 0;
    while (isDone(dkey(d), id)) { n++; d = addDays(d, -1); }
    return n;
  }
  // 全習慣達成のパーフェクト連続日数
  function perfectStreak() {
    var today = new Date();
    var d = ratioOn(dkey(today)) >= 1 ? today : addDays(today, -1);
    var n = 0;
    while (state.habitIds.length && ratioOn(dkey(d)) >= 1) { n++; d = addDays(d, -1); }
    return n;
  }

  // ==================== STORAGE ====================
  function load() {
    try {
      var raw = localStorage.getItem(CONFIG.storageKey);
      if (raw) {
        var data = JSON.parse(raw);
        state.habitIds = data.habitIds || [];
        state.log = data.log || {};
        return;
      }
    } catch (e) {}
    state.habitIds = DEFAULT_IDS.slice();
    state.log = {};
  }
  function save() {
    if (state.demo) return;  // デモモードでは本物のデータを汚さない
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify({ habitIds: state.habitIds, log: state.log }));
    } catch (e) {}
  }

  // ==================== デモモード（?demo=1 録画用） ====================
  function seedDemo() {
    var m = /[?&]seed=(\d+)/.exec(location.search);
    var s = m ? (parseInt(m[1], 10) >>> 0) : 7;
    var rng = function () {
      s |= 0; s = (s + 0x6D2B79F5) | 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    state.habitIds = ['water', 'stretch', 'read', 'walk'];
    state.log = {};
    var today = new Date();
    for (var back = CONFIG.heatWeeks * 7; back >= 1; back--) {
      var key = dkey(addDays(today, -back));
      var checks = [];
      var mood = rng();  // 日ごとの調子で波を作る
      state.habitIds.forEach(function (id) {
        var p = 0.35 + mood * 0.55;
        if (back <= 12) p = 0.97;           // 直近はストリーク継続中に見せる
        if (rng() < p) checks.push(id);
      });
      if (back <= 12) checks = state.habitIds.slice();  // 直近12日はパーフェクト
      if (checks.length) state.log[key] = checks;
    }
    // きょうは「あと1つ」——録画でチェック→パーフェクト演出を見せる
    state.log[dkey(today)] = ['water', 'stretch', 'read'];
  }

  // ==================== 画面遷移 ====================
  function showScreen(id) {
    ['home', 'stats', 'edit'].forEach(function (s) {
      $(s).classList.toggle('hidden', s !== id);
    });
    state.screen = id;
    if (id === 'home') renderHome();
    if (id === 'stats') renderStats();
    if (id === 'edit') renderEdit();
    var first = $(id).querySelector('.focusable');
    if (first) first.focus();
  }

  function toast(elId, msg, ms) {
    var el = $(elId);
    el.textContent = msg;
    el.classList.remove('hidden');
    if (toastHandles[elId]) clearTimeout(toastHandles[elId]);
    toastHandles[elId] = setTimeout(function () { el.classList.add('hidden'); }, ms || 2200);
  }

  // ==================== ホーム ====================
  function renderHome(keepFocusIdx) {
    var today = new Date();
    $('home-date').textContent = (today.getMonth() + 1) + '/' + today.getDate() + '（' + WDAYS[today.getDay()] + '）';

    var key = dkey(today);
    var listEl = $('habit-list');
    listEl.innerHTML = '';
    state.habitIds.forEach(function (id) {
      var p = preset(id);
      if (!p) return;
      var done = isDone(key, id);
      var st = streakOf(id);
      var btn = document.createElement('button');
      btn.className = 'habit-item focusable' + (done ? ' done' : '');
      btn.dataset.habit = id;
      btn.innerHTML =
        '<span class="h-emoji">' + p.emoji + '</span>' +
        '<span class="h-name">' + p.name + '</span>' +
        (st > 0 ? '<span class="h-streak">🔥' + toZen(st) + '日</span>' : '') +
        '<span class="h-check">' + (done ? '✅' : '⬜') + '</span>';
      btn.addEventListener('click', function () { toggleHabit(id); });
      listEl.appendChild(btn);
    });

    var total = state.habitIds.length;
    var doneN = checksOn(key).filter(function (id) { return state.habitIds.indexOf(id) !== -1; }).length;
    $('progress-fill').style.width = (total ? Math.round(doneN / total * 100) : 0) + '%';
    $('progress-label').textContent = toZen(doneN) + '/' + toZen(total);

    if (typeof keepFocusIdx === 'number') {
      var els = $('home').querySelectorAll('.focusable');
      if (els.length) els[Math.min(keepFocusIdx, els.length - 1)].focus();
    }
  }

  function toggleHabit(id) {
    var key = dkey(new Date());
    var checks = (state.log[key] || []).slice();
    var wasAll = state.habitIds.length > 0 &&
      state.habitIds.every(function (h) { return checks.indexOf(h) !== -1; });
    var i = checks.indexOf(id);
    if (i === -1) checks.push(id); else checks.splice(i, 1);
    state.log[key] = checks;
    save();

    var els = Array.prototype.slice.call($('home').querySelectorAll('.focusable'));
    var idx = els.indexOf(document.activeElement);
    renderHome(idx === -1 ? 0 : idx);

    var isAll = state.habitIds.length > 0 &&
      state.habitIds.every(function (h) { return checks.indexOf(h) !== -1; });
    if (isAll && !wasAll) {
      burst();
      toast('toast', '🎉 きょうはパーフェクト！ ' + toZen(perfectStreak()) + '日連続');
    }
  }

  function burst() {
    var box = $('confetti');
    box.classList.remove('hidden');
    box.innerHTML = '';
    var emo = ['🎉', '✨', '⭐', '💚', '🔥'];
    for (var i = 0; i < 26; i++) {
      var sp = document.createElement('span');
      sp.textContent = emo[i % emo.length];
      sp.style.left = (280 + (Math.random() - 0.5) * 80) + 'px';
      sp.style.top = (300 + (Math.random() - 0.5) * 60) + 'px';
      sp.style.setProperty('--dx', ((Math.random() - 0.5) * 480) + 'px');
      sp.style.setProperty('--dy', ((Math.random() - 0.7) * 460) + 'px');
      box.appendChild(sp);
    }
    setTimeout(function () { box.classList.add('hidden'); box.innerHTML = ''; }, 1400);
  }

  // ==================== きろく ====================
  function renderStats() {
    var today = new Date();
    var key = dkey(today);
    var total = state.habitIds.length;
    var doneN = checksOn(key).filter(function (id) { return state.habitIds.indexOf(id) !== -1; }).length;
    $('stat-today').textContent = 'きょう ' + toZen(doneN) + '/' + toZen(total);
    $('stat-perfect').textContent = '🏆 パーフェクト連続' + toZen(perfectStreak()) + '日';
    var sum = 0;
    Object.keys(state.log).forEach(function (k) { sum += state.log[k].length; });
    $('stat-total').textContent = '✔ 通算' + toZen(sum);

    var weeks = CONFIG.heatWeeks;
    var start = addDays(today, -((weeks - 1) * 7) - today.getDay());  // (weeks-1)週前の日曜はじまり（今週を含む）
    $('stats-range').textContent = 'この' + toZen(weeks) + '週間';

    var cv = $('heatmap'), ctx = cv.getContext('2d');
    // roundRect 非対応のWebView向けフォールバック
    var cellPath = function (x, y, w2, h2, r2) {
      if (ctx.roundRect) { ctx.beginPath(); ctx.roundRect(x, y, w2, h2, r2); }
      else { ctx.beginPath(); ctx.rect(x, y, w2, h2); }
    };
    ctx.clearRect(0, 0, cv.width, cv.height);
    var cell = 24, gap = 3;
    var ox = Math.floor((cv.width - weeks * (cell + gap)) / 2);
    var oy = Math.floor((cv.height - 7 * (cell + gap)) / 2);
    for (var w = 0; w < weeks; w++) {
      for (var d = 0; d < 7; d++) {
        var day = addDays(start, w * 7 + d);
        if (day > today) continue;
        var r = ratioOn(dkey(day));
        if (r <= 0) {
          ctx.fillStyle = '#171a22';
        } else {
          ctx.fillStyle = 'rgba(125,255,160,' + (0.18 + r * 0.78).toFixed(2) + ')';
        }
        cellPath(ox + w * (cell + gap), oy + d * (cell + gap), cell, cell, 5);
        ctx.fill();
      }
    }
    // きょうのマスに白枠
    var tw = Math.floor((today - start) / 86400000 / 7);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    cellPath(ox + tw * (cell + gap), oy + today.getDay() * (cell + gap), cell, cell, 5);
    ctx.stroke();

    var sl = $('streak-list');
    sl.innerHTML = '';
    state.habitIds.forEach(function (id) {
      var p = preset(id);
      if (!p) return;
      var pill = document.createElement('span');
      pill.className = 'streak-pill';
      pill.innerHTML = p.emoji + ' ' + p.name + ' <span class="s-fire">🔥' + toZen(streakOf(id)) + '日</span>';
      sl.appendChild(pill);
    });
  }

  // ==================== へんしゅう ====================
  function renderEdit(keepFocusIdx) {
    $('edit-count').textContent = toZen(state.habitIds.length) + 'こ 選択中';
    var listEl = $('edit-list');
    listEl.innerHTML = '';

    var secA = document.createElement('p');
    secA.className = 'edit-section';
    secA.textContent = '― いまの習慣（タップではずす）―';
    listEl.appendChild(secA);
    state.habitIds.forEach(function (id) { listEl.appendChild(editRow(preset(id), true)); });

    var secB = document.createElement('p');
    secB.className = 'edit-section';
    secB.textContent = '― ついかする ―';
    listEl.appendChild(secB);
    PRESETS.forEach(function (p) {
      if (state.habitIds.indexOf(p.id) === -1) listEl.appendChild(editRow(p, false));
    });

    if (typeof keepFocusIdx === 'number') {
      var els = $('edit').querySelectorAll('.focusable');
      if (els.length) els[Math.min(keepFocusIdx, els.length - 1)].focus();
    }
  }

  function editRow(p, active) {
    var btn = document.createElement('button');
    btn.className = 'edit-item focusable' + (active ? ' active' : '');
    btn.innerHTML =
      '<span class="e-emoji">' + p.emoji + '</span>' +
      '<span class="e-name">' + p.name + '</span>' +
      '<span class="e-mark">' + (active ? '✓ 選択中' : '＋') + '</span>';
    btn.addEventListener('click', function () {
      var els = Array.prototype.slice.call($('edit').querySelectorAll('.focusable'));
      var idx = els.indexOf(btn);
      var i = state.habitIds.indexOf(p.id);
      if (i === -1) {
        state.habitIds.push(p.id);
        toast('toast-edit', p.emoji + '「' + p.name + '」を ついかした');
      } else {
        if (state.habitIds.length <= 1) {
          toast('toast-edit', '⚠ さいごの1つは はずせません');
          return;
        }
        state.habitIds.splice(i, 1);
        toast('toast-edit', p.emoji + '「' + p.name + '」を はずした（記録は残る）');
      }
      save();
      renderEdit(idx === -1 ? 0 : idx);
    });
    return btn;
  }

  // ==================== 入力 ====================
  function moveFocus(delta) {
    var scr = $(state.screen);
    var els = Array.prototype.slice.call(scr.querySelectorAll('.focusable:not([disabled])'))
      .filter(function (el) { return el.offsetParent !== null; });
    if (!els.length) return;
    var idx = els.indexOf(document.activeElement);
    if (idx === -1) { els[0].focus(); return; }
    var next = els[(idx + delta + els.length) % els.length];
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
  }

  function onKeyDown(e) {
    var key = e.key;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', ' '].indexOf(key) === -1) return;
    e.preventDefault();
    if (key === 'ArrowUp' || key === 'ArrowLeft') moveFocus(-1);
    else if (key === 'ArrowDown' || key === 'ArrowRight') moveFocus(1);
    else if (key === 'Enter' || key === ' ') {
      var el = document.activeElement;
      if (el && el.classList && el.classList.contains('focusable')) el.click();
    } else if (key === 'Escape') {
      // PC確認用の補助（グラスの戻るジェスチャーは使えない）
      if (state.screen !== 'home') showScreen('home');
    }
  }

  // ==================== 初期化 ====================
  function init() {
    state.demo = /[?&]demo=1/.test(location.search);
    if (state.demo) seedDemo(); else load();

    document.addEventListener('keydown', onKeyDown);
    document.querySelectorAll('[data-action]').forEach(function (el) {
      el.addEventListener('click', function () {
        var a = el.dataset.action;
        if (a === 'go-stats') showScreen('stats');
        else if (a === 'go-edit') showScreen('edit');
        else if (a === 'back') showScreen('home');
      });
    });

    showScreen('home');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
