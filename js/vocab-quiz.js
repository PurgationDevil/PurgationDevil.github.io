/* ============================================================
 * vocab-quiz.js — 英语单词随机测试（看单词选汉语）v2
 * 三段式：入口 → 模块选择 → 答题
 * 仅在 front matter 含 vocab-quiz: true 的文章加载
 * ============================================================ */
(function () {
  'use strict';

  var container = document.querySelector('.post-container');
  if (!container) return;

  var QUIZ_PATH = '/vocab-quiz.json';
  var LS_KEY_WRONG = 'vq_wrong_v2';
  var LS_KEY_STATS = 'vq_stats_v2';

  var WORDS = null;
  var UNIT_MAP = {};
  var ALL_MEANINGS = null;

  // 运行时状态
  var currentUnit = null;
  var currentMode = 'unit';      // 'unit' 正常单元 / 'custom' 错词自选
  var lastCustomItems = null;    // 自定义练习的题目，用于“再练一次”
  var currentPool = [];
  var queue = [];
  var queueIdx = 0;
  var correctCount = 0;
  var wrongList = [];
  var autoNextTimer = null;

  // ---------- DOM ----------
  var root = document.createElement('div');
  root.className = 'vq-root';
  container.insertBefore(root, container.firstChild);

  root.innerHTML = `
    <div class="vq-page vq-entry" id="vq-entry">
      <h3>📚 四级词汇训练</h3>
      <button type="button" class="vq-btn" id="vq-go-select">🚀 开始训练单词</button>
    </div>

    <div class="vq-page vq-hidden" id="vq-select">
      <div class="vq-page-header">
        <button type="button" class="vq-back-btn" data-go="entry">← 返回</button>
        <h3>选择 Unit</h3>
        <button type="button" class="vq-wrongbook-btn" id="vq-go-wrongbook">
          📖 错题本 <span class="vq-badge" id="vq-wrongbook-count">0</span>
        </button>
      </div>
      <div class="vq-unit-grid" id="vq-unit-grid"></div>
    </div>

    <div class="vq-page vq-hidden" id="vq-quiz">
      <div class="vq-quiz-header">
        <button type="button" class="vq-back-btn" id="vq-quit-quiz">✕ 结束</button>
        <span id="vq-quiz-unit-label">—</span>
        <div class="vq-stats-inline">
          <span class="correct">✓ <b id="vq-correct">0</b></span>
          <span class="wrong">✗ <b id="vq-wrong">0</b></span>
        </div>
      </div>
      <div class="vq-progress-wrap">
        <div class="vq-progress"><div class="vq-progress-bar" id="vq-progress-bar" style="width:0%"></div></div>
        <span class="vq-progress-text" id="vq-progress-text">0/0</span>
      </div>
      <div class="vq-question">
        <div class="vq-word-row">
          <span class="vq-word" id="vq-word">—</span>
          <button type="button" class="vq-speak" id="vq-speak" title="朗读单词" aria-label="朗读单词">🔊</button>
        </div>
        <div class="vq-hint" id="vq-hint"></div>
      </div>
      <div class="vq-options" id="vq-options"></div>
      <div class="vq-quiz-footer">
        <button type="button" class="vq-btn secondary small" id="vq-prev-btn" disabled>← 上一题</button>
        <div class="vq-feedback info" id="vq-feedback">请选择正确的中文释义</div>
        <button type="button" class="vq-btn secondary vq-hidden" id="vq-next-btn">下一题 →</button>
      </div>
    </div>

    <div class="vq-page vq-hidden" id="vq-result">
      <div class="vq-result">
        <h3 id="vq-result-title">🎉 本轮结束</h3>
        <div class="vq-result-score" id="vq-score">0%</div>
        <div class="vq-result-label" id="vq-result-detail">—</div>
      </div>
      <div id="vq-wrong-detail"></div>
      <div class="vq-actions">
        <button type="button" class="vq-btn" id="vq-restart-btn">🔄 再测一轮</button>
        <button type="button" class="vq-btn secondary" id="vq-back-to-select">← 换个 Unit</button>
      </div>
    </div>

    <div class="vq-page vq-hidden" id="vq-wrongbook">
      <div class="vq-page-header">
        <button type="button" class="vq-back-btn" data-go="select">← 返回</button>
        <h3>📖 错题本</h3>
        <div class="vq-header-actions">
          <button type="button" class="vq-btn secondary small" id="vq-wb-add-toggle">＋ 添加</button>
          <button type="button" class="vq-btn danger small" id="vq-clear-wrong">清空</button>
        </div>
      </div>
      <div class="vq-add-panel vq-hidden" id="vq-add-panel">
        <input type="text" class="vq-add-input" id="vq-add-input" placeholder="输入英文单词搜索，如 abandon" autocomplete="off" spellcheck="false">
        <div class="vq-add-results" id="vq-add-results"></div>
      </div>
      <div class="vq-wrongbook-summary" id="vq-wrongbook-summary"></div>
      <div class="vq-wb-toolbar" id="vq-wb-toolbar">
        <label class="vq-wb-selectall">
          <input type="checkbox" class="vq-wb-check" id="vq-wb-checkall"> 全选
        </label>
        <span class="vq-wb-selected" id="vq-wb-selected">已选 0 个</span>
        <button type="button" class="vq-btn small" id="vq-wb-practice-selected" disabled>🎯 练习选中</button>
      </div>
      <div class="vq-wrongbook-units" id="vq-wrongbook-units"></div>
    </div>
  `;

  var $ = function (id) { return document.getElementById(id); };

  // ---------- 错题本（localStorage v2，带内存缓存） ----------
  var _wbCache = null;
  function loadWrongBook() {
    if (_wbCache) return _wbCache;
    try {
      var raw = localStorage.getItem(LS_KEY_WRONG);
      _wbCache = raw ? JSON.parse(raw) : {};
    } catch (e) { _wbCache = {}; }
    return _wbCache;
  }
  function saveWrongBook(book) {
    _wbCache = book;
    try { localStorage.setItem(LS_KEY_WRONG, JSON.stringify(book)); } catch (e) {}
  }
  function addToWrongBook(word, meaning, unit) {
    var book = loadWrongBook();
    var k = String(unit);
    if (!book[k]) book[k] = {};
    book[k][word] = { meaning: meaning };
    saveWrongBook(book);
  }
  function removeFromWrongBook(word, unit) {
    var book = loadWrongBook();
    var k = String(unit);
    if (book[k] && book[k][word]) {
      delete book[k][word];
      if (Object.keys(book[k]).length === 0) delete book[k];
      saveWrongBook(book);
    }
  }
  function clearWrongBook() { saveWrongBook({}); }

  // ---------- 累计统计（永久保留，带内存缓存） ----------
  var _statsCache = null;
  function loadStats() {
    if (_statsCache) return _statsCache;
    try {
      var raw = localStorage.getItem(LS_KEY_STATS);
      _statsCache = raw ? JSON.parse(raw) : null;
    } catch (e) { _statsCache = null; }
    if (!_statsCache) {
      // 首次迁移：把旧错题本里的累计错次并入统计
      _statsCache = {};
      var book = loadWrongBook();
      Object.keys(book).forEach(function (u) {
        Object.keys(book[u]).forEach(function (w) {
          var c = book[u][w].count;
          if (c > 0) _statsCache[w] = { r: 0, w: c };
        });
      });
      saveStats(_statsCache);
    }
    return _statsCache;
  }
  function saveStats(s) {
    _statsCache = s;
    try { localStorage.setItem(LS_KEY_STATS, JSON.stringify(s)); } catch (e) {}
  }
  function recordResult(word, isCorrect) {
    var s = loadStats();
    if (!s[word]) s[word] = { r: 0, w: 0 };
    if (isCorrect) s[word].r += 1; else s[word].w += 1;
    saveStats(s);
  }

  function wrongBookTotalWords() {
    var book = loadWrongBook();
    var set = {};
    Object.keys(book).forEach(function (u) {
      Object.keys(book[u]).forEach(function (w) { set[w] = true; });
    });
    return Object.keys(set).length;
  }
  function wrongCountOfUnit(unit) {
    var book = loadWrongBook();
    var k = String(unit);
    if (!book[k]) return 0;
    return Object.keys(book[k]).length;
  }
  function wrongTimesOfUnit(unit) {
    var book = loadWrongBook();
    var k = String(unit);
    if (!book[k]) return 0;
    var stats = loadStats();
    var sum = 0;
    Object.keys(book[k]).forEach(function (w) {
      if (stats[w]) sum += stats[w].w;
    });
    return sum;
  }

  // ---------- 数据加载 ----------
  function loadWords() {
    return fetch(QUIZ_PATH, { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (data) {
        WORDS = data;
        UNIT_MAP = {};
        data.forEach(function (w) {
          if (!UNIT_MAP[w.unit]) UNIT_MAP[w.unit] = [];
          UNIT_MAP[w.unit].push(w);
        });
        var ms = {};
        data.forEach(function (w) { ms[w.meaning] = true; });
        ALL_MEANINGS = Object.keys(ms);
      })
      .catch(function (err) {
        console.error('[vocab-quiz] 题库加载失败：', err);
        var btn = $('vq-go-select');
        btn.disabled = true;
        btn.textContent = '题库加载失败';
      });
  }

  // ---------- 工具 ----------
  var synth = ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined')
    ? window.speechSynthesis : null;

  function speakWord(text) {
    if (!synth || !text) return;
    try {
      synth.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      u.rate = 0.9;
      u.pitch = 1;
      synth.speak(u);
    } catch (e) {}
  }
  function stopSpeak() {
    if (!synth) return;
    try { synth.cancel(); } catch (e) {}
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function pickDistractors(correctMeaning, n) {
    var pool = ALL_MEANINGS.filter(function (m) { return m !== correctMeaning; });
    if (pool.length < n) {
      pool = WORDS.filter(function (w) { return w.meaning !== correctMeaning; })
                  .map(function (w) { return w.meaning; });
      pool = shuffle(pool);
    }
    return shuffle(pool).slice(0, n);
  }

  // ---------- 页面切换 ----------
  function go(page) {
    ['entry', 'select', 'quiz', 'result', 'wrongbook'].forEach(function (id) {
      var el = $('vq-' + id);
      if (!el) return;
      if (id === page) {
        el.classList.remove('vq-hidden');
        // 重排后再加 class，保证重复进入同一页时动画重新播放
        el.classList.remove('vq-enter');
        void el.offsetWidth;
        el.classList.add('vq-enter');
      } else {
        el.classList.add('vq-hidden');
        el.classList.remove('vq-enter');
      }
    });
  }

  // ---------- 模块选择 ----------
  function renderUnitGrid() {
    var grid = $('vq-unit-grid');
    var html = '';
    for (var u = 1; u <= 10; u++) {
      var words = UNIT_MAP[u] || [];
      var wc = wrongCountOfUnit(u);
      var wt = wrongTimesOfUnit(u);
      var badgeHtml = '';
      if (wc > 0) {
        badgeHtml = '<span class="vq-unit-wrong-badge" title="错题 ' + wc + ' 词，累计 ' + wt + ' 次">' +
                    wc + ' 词错题</span>';
      }
      html += '<button type="button" class="vq-unit-card" data-unit="' + u + '">' +
        '<div class="vq-unit-num">Unit ' + u + '</div>' +
        '<div class="vq-unit-count">' + words.length + ' 词</div>' +
        badgeHtml +
      '</button>';
    }
    grid.innerHTML = html;
    $('vq-wrongbook-count').textContent = wrongBookTotalWords();
  }

  // ---------- 答题 ----------
  function startQuiz(unit) {
    currentMode = 'unit';
    lastCustomItems = null;
    currentUnit = unit;
    currentPool = UNIT_MAP[unit] || [];
    startSession(currentPool, 'Unit ' + unit);
  }

  // 错词自选练习：items 为完整词条数组
  function startCustomQuiz(items, label) {
    currentMode = 'custom';
    lastCustomItems = items.slice();
    currentUnit = null;
    currentPool = items;
    startSession(items, label || '错词练习');
  }

  function startSession(pool, label) {
    queue = shuffle(pool).map(function (w) { return { w: w, chosen: null, options: null }; });
    queueIdx = 0;
    correctCount = 0;
    wrongList = [];
    if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
    stopSpeak();

    $('vq-quiz-unit-label').textContent = label + '（' + pool.length + ' 词）';
    go('quiz');
    renderQuestion();
  }

  function renderQuestion() {
    if (queueIdx >= queue.length) { showResult(); return; }
    if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }

    var q = queue[queueIdx];
    var item = q.w;
    var answered = q.chosen !== null;

    $('vq-progress-bar').style.width = Math.round((queueIdx / queue.length) * 100) + '%';
    $('vq-progress-text').textContent = (queueIdx + 1) + '/' + queue.length;
    syncStats();

    $('vq-word').textContent = item.word;
    $('vq-hint').textContent = item.mnemonic ? '💡 ' + item.mnemonic : '';
    $('vq-prev-btn').disabled = queueIdx === 0;

    // 选项顺序只在首次进入该题时生成，返回上一题时保持不变
    if (!q.options) {
      q.options = shuffle([item.meaning].concat(pickDistractors(item.meaning, 3)));
    }
    var letters = ['A', 'B', 'C', 'D'];

    var html = '';
    q.options.forEach(function (opt, i) {
      var isCorrect = opt === item.meaning;
      var cls = 'vq-option';
      var dis = '';
      if (answered) {
        dis = ' disabled';
        if (opt === q.chosen) cls += isCorrect ? ' selected-correct' : ' selected-wrong';
        else if (isCorrect) cls += ' show-correct';
      }
      html += '<button type="button" class="' + cls + '" data-correct="' + (isCorrect ? '1' : '0') +
        '" data-opt="' + esc(opt) + '"' + dis + '>' +
        '<span class="vq-letter">' + letters[i] + '</span>' + esc(opt) + '</button>';
    });
    $('vq-options').innerHTML = html;

    if (answered) {
      if (q.chosen === item.meaning) {
        $('vq-feedback').className = 'vq-feedback ok';
        $('vq-feedback').textContent = '✓ 回答正确！';
      } else {
        $('vq-feedback').className = 'vq-feedback no';
        $('vq-feedback').textContent = '✗ 正确答案：' + item.meaning;
      }
      $('vq-next-btn').classList.remove('vq-hidden');
      $('vq-next-btn').textContent = (queueIdx === queue.length - 1) ? '查看结果 →' : '下一题 →';
    } else {
      $('vq-feedback').className = 'vq-feedback info';
      $('vq-feedback').textContent = '请选择正确的中文释义';
      $('vq-next-btn').classList.add('vq-hidden');
    }
  }

  // 从 queue 派生统计，回退/前进时不会重复累加
  function syncStats() {
    var c = 0;
    var wl = [];
    queue.forEach(function (q) {
      if (q.chosen === null) return;
      if (q.chosen === q.w.meaning) c++;
      else wl.push({ word: q.w.word, meaning: q.w.meaning, unit: q.w.unit });
    });
    correctCount = c;
    wrongList = wl;
    $('vq-correct').textContent = correctCount;
    $('vq-wrong').textContent = wrongList.length;
  }

  function onOptionClick(e) {
    var btn = e.target.closest('.vq-option');
    if (!btn || btn.disabled) return;

    var q = queue[queueIdx];
    if (q.chosen !== null) return;

    var chosen = btn.getAttribute('data-opt');
    q.chosen = chosen;

    var item = q.w;
    if (chosen === item.meaning) {
      // 答对不再自动移出错题本，只能手动移除或清空
      recordResult(item.word, true);
    } else {
      addToWrongBook(item.word, item.meaning, item.unit);
      recordResult(item.word, false);
    }

    renderQuestion();
    if (chosen === item.meaning) {
      autoNextTimer = setTimeout(nextQuestion, 1200);
    }
  }

  function nextQuestion() {
    if (queueIdx < queue.length) { queueIdx++; renderQuestion(); }
  }

  function prevQuestion() {
    if (queueIdx > 0) { queueIdx--; renderQuestion(); }
  }

  function showResult() {
    if (autoNextTimer) { clearTimeout(autoNextTimer); autoNextTimer = null; }
    stopSpeak();
    go('result');
    syncStats();
    var answered = 0;
    queue.forEach(function (q) { if (q.chosen !== null) answered++; });
    var rate = answered === 0 ? 0 : Math.round((correctCount / answered) * 100);
    $('vq-score').textContent = rate + '%';
    var label = currentMode === 'custom' ? '错词练习' : 'Unit ' + currentUnit;
    $('vq-result-detail').textContent =
      label + '：正确 ' + correctCount + ' / ' + answered + ' 题' +
      (queue.length > answered ? '（未做完 ' + (queue.length - answered) + ' 题）' : '') +
      (wrongList.length > 0 ? ' · 错误 ' + wrongList.length : ' · 全部答对 🎉');
    $('vq-restart-btn').dataset.unit = currentUnit || '';

    var detail = $('vq-wrong-detail');
    if (wrongList.length > 0) {
      var html = '<div class="vq-wrong-list">';
      wrongList.forEach(function (w) {
        html += '<div class="vq-wrong-item">' +
          '<span class="w">' + esc(w.word) + '</span>' +
          '<span class="m">' + esc(w.meaning) + '</span>' +
          '</div>';
      });
      html += '</div>';
      detail.innerHTML = html;
    } else {
      detail.innerHTML = '<p style="color:var(--vq-success);font-size:14px;text-align:center;">🎉 全对！</p>';
    }
  }

  // ---------- 错题本 ----------
  function renderWrongBook() {
    $('vq-wrongbook-count').textContent = wrongBookTotalWords();
    var book = loadWrongBook();
    var stats = loadStats();

    var totalUnits = Object.keys(book).filter(function (k) { return Object.keys(book[k]).length > 0; }).length;
    var totalWords = wrongBookTotalWords();
    var totalTimes = 0;
    Object.keys(book).forEach(function (u) {
      Object.keys(book[u]).forEach(function (w) {
        if (stats[w]) totalTimes += stats[w].w;
      });
    });
    $('vq-wrongbook-summary').innerHTML =
      '<span>📚 <b>' + totalUnits + '</b> 个 Unit 有错题</span>' +
      '<span>📖 共 <b>' + totalWords + '</b> 个不同单词</span>' +
      '<span>🔁 累计错 <b>' + totalTimes + '</b> 次</span>';

    var html = '';
    var hasAny = false;
    for (var u = 1; u <= 10; u++) {
      var k = String(u);
      if (!book[k] || Object.keys(book[k]).length === 0) continue;
      hasAny = true;
      var words = Object.keys(book[k]);
      var wt = 0;
      words.forEach(function (w) { if (stats[w]) wt += stats[w].w; });

      html += '<div class="vq-wb-unit-block">' +
        '<div class="vq-wb-unit-header">' +
          '<input type="checkbox" class="vq-wb-check vq-wb-unit-check" data-unit="' + u + '" title="全选本单元">' +
          '<span class="vq-wb-unit-name">Unit ' + u + '</span>' +
          '<span class="vq-wb-unit-meta">' + words.length + ' 词 · 累计错 ' + wt + ' 次</span>' +
          '<button type="button" class="vq-btn secondary small" data-practice-unit="' + u + '">🎯 练这个</button>' +
        '</div>' +
        '<div class="vq-wb-word-list">';
      words.forEach(function (w) {
        var times = stats[w] ? stats[w].w : 0;
        html += '<div class="vq-wb-word-item">' +
          '<input type="checkbox" class="vq-wb-check" data-unit="' + u + '" data-word="' + esc(w) + '">' +
          '<span class="w">' + esc(w) + '</span>' +
          '<span class="count">' + (times > 0 ? '×' + times : '手动') + '</span>' +
          '<span class="m">' + esc(book[k][w].meaning) + '</span>' +
          '<button type="button" class="vq-remove-wrong" data-unit="' + u + '" data-word="' + esc(w) + '" title="从错题本移除">✕</button>' +
        '</div>';
      });
      html += '</div></div>';
    }
    if (!hasAny) {
      html = '<div style="text-align:center;color:var(--vq-muted);padding:40px 0;">📭 错题本是空的</div>';
    }
    $('vq-wrongbook-units').innerHTML = html;
    $('vq-wb-toolbar').style.display = hasAny ? '' : 'none';
    updatePracticeBtn();
  }

  // ---------- 手动添加错词 ----------
  function renderAddResults(kw) {
    var box = $('vq-add-results');
    if (!box) return;
    var key = (kw || '').trim().toLowerCase();
    if (!key) { box.innerHTML = ''; return; }
    if (!WORDS) { box.innerHTML = '<div class="vq-add-empty">题库还在加载…</div>'; return; }

    var hits = [];
    var i;
    // 前缀匹配优先
    for (i = 0; i < WORDS.length && hits.length < 12; i++) {
      if (WORDS[i].word.indexOf(key) === 0) hits.push(WORDS[i]);
    }
    // 再补充包含匹配
    for (i = 0; i < WORDS.length && hits.length < 12; i++) {
      if (WORDS[i].word.indexOf(key) > 0 && hits.indexOf(WORDS[i]) === -1) hits.push(WORDS[i]);
    }
    if (!hits.length) {
      box.innerHTML = '<div class="vq-add-empty">题库里没有匹配「' + esc(key) + '」的单词</div>';
      return;
    }

    var book = loadWrongBook();
    var html = '';
    hits.forEach(function (w) {
      var inBook = !!(book[w.unit] && book[w.unit][w.word]);
      html += '<button type="button" class="vq-add-item' + (inBook ? ' added' : '') + '"' +
        ' data-word="' + esc(w.word) + '" data-unit="' + w.unit + '"' + (inBook ? ' disabled' : '') + '>' +
        '<span class="w">' + esc(w.word) + '</span>' +
        '<span class="m">' + esc(w.meaning) + '</span>' +
        '<span class="u">Unit ' + w.unit + '</span>' +
        '<span class="act">' + (inBook ? '已加入' : '＋ 加入') + '</span>' +
        '</button>';
    });
    box.innerHTML = html;
  }

  // 读取当前勾选的错词，返回补全了 mnemonic 的完整词条
  function getSelectedWrongItems() {
    var book = loadWrongBook();
    var items = [];
    document.querySelectorAll('.vq-wb-check[data-word]:checked').forEach(function (box) {
      var w = box.getAttribute('data-word');
      var u = parseInt(box.getAttribute('data-unit'), 10);
      var full = findWord(w, u);
      if (full) { items.push(full); return; }
      var m = (book[u] && book[u][w]) ? book[u][w].meaning : '';
      items.push({ word: w, meaning: m, unit: u, mnemonic: '' });
    });
    return items;
  }

  function findWord(word, unit) {
    if (!WORDS) return null;
    var fallback = null;
    for (var i = 0; i < WORDS.length; i++) {
      if (WORDS[i].word !== word) continue;
      if (WORDS[i].unit === unit) return WORDS[i];
      if (!fallback) fallback = WORDS[i];
    }
    return fallback;
  }

  function updatePracticeBtn() {
    var boxes = document.querySelectorAll('.vq-wb-check[data-word]');
    var checked = document.querySelectorAll('.vq-wb-check[data-word]:checked');
    var n = checked.length;
    var btn = $('vq-wb-practice-selected');
    if (btn) {
      btn.disabled = n === 0;
      btn.textContent = n > 0 ? '🎯 练习选中 (' + n + ')' : '🎯 练习选中';
    }
    var sel = $('vq-wb-selected');
    if (sel) sel.textContent = n > 0 ? '已选 ' + n + ' 个' : '已选 0 个';
    var all = $('vq-wb-checkall');
    if (all) {
      all.checked = n > 0 && n === boxes.length;
      all.indeterminate = n > 0 && n < boxes.length;
    }
    // 同步每个 Unit 头部复选框的三态
    document.querySelectorAll('.vq-wb-unit-check').forEach(function (ub) {
      var uu = ub.getAttribute('data-unit');
      var unitAll = document.querySelectorAll('.vq-wb-check[data-word][data-unit="' + uu + '"]');
      var unitOn = document.querySelectorAll('.vq-wb-check[data-word][data-unit="' + uu + '"]:checked');
      ub.checked = unitOn.length > 0 && unitOn.length === unitAll.length;
      ub.indeterminate = unitOn.length > 0 && unitOn.length < unitAll.length;
    });
  }

  // ---------- 事件代理 ----------
  root.addEventListener('click', function (e) {
    var t = e.target;

    // 朗读当前单词（点 🔊 或单词本身）
    if (t.id === 'vq-speak' || t.id === 'vq-word') {
      if (queueIdx < queue.length) speakWord(queue[queueIdx].w.word);
      return;
    }

    // 返回按钮
    var backBtn = t.closest('[data-go]');
    if (backBtn) { go(backBtn.getAttribute('data-go')); return; }

    // 模块卡片
    var unitCard = t.closest('.vq-unit-card');
    if (unitCard) {
      startQuiz(parseInt(unitCard.getAttribute('data-unit'), 10));
      return;
    }

    // 选项
    var opt = t.closest('.vq-option');
    if (opt && !opt.disabled) { onOptionClick(e); return; }

    // 错题本内：练某个 Unit
    var practiceBtn = t.closest('[data-practice-unit]');
    if (practiceBtn) {
      startQuiz(parseInt(practiceBtn.getAttribute('data-practice-unit'), 10));
      return;
    }
    // 错题本内：移除某个
    var rmBtn = t.closest('.vq-remove-wrong');
    if (rmBtn) {
      removeFromWrongBook(rmBtn.getAttribute('data-word'), parseInt(rmBtn.getAttribute('data-unit'), 10));
      renderWrongBook();
      renderUnitGrid();
      return;
    }

    // 错题本内：展开/收起手动添加面板
    if (t.id === 'vq-wb-add-toggle') {
      var panel = $('vq-add-panel');
      var willOpen = panel.classList.contains('vq-hidden');
      panel.classList.toggle('vq-hidden', !willOpen);
      if (willOpen) {
        $('vq-add-input').value = '';
        renderAddResults('');
        $('vq-add-input').focus();
      }
      return;
    }
    // 错题本内：点击搜索结果加入
    var addItem = t.closest('.vq-add-item');
    if (addItem && !addItem.disabled) {
      var pickedWord = findWord(addItem.getAttribute('data-word'), parseInt(addItem.getAttribute('data-unit'), 10));
      if (pickedWord) {
        addToWrongBook(pickedWord.word, pickedWord.meaning, pickedWord.unit);
        renderWrongBook();
        renderAddResults($('vq-add-input').value);
      }
      return;
    }

    // 错题本内：全选
    if (t.id === 'vq-wb-checkall') {
      var on = t.checked;
      document.querySelectorAll('.vq-wb-check[data-word]').forEach(function (b) { b.checked = on; });
      updatePracticeBtn();
      return;
    }
    // 错题本内：Unit 级全选
    if (t.classList && t.classList.contains('vq-wb-unit-check')) {
      var unitKey = t.getAttribute('data-unit');
      document.querySelectorAll('.vq-wb-check[data-word][data-unit="' + unitKey + '"]').forEach(function (b) { b.checked = t.checked; });
      updatePracticeBtn();
      return;
    }
    // 错题本内：单个勾选
    if (t.classList && t.classList.contains('vq-wb-check') && t.hasAttribute('data-word')) {
      updatePracticeBtn();
      return;
    }
    // 错题本内：练习选中
    if (t.id === 'vq-wb-practice-selected') {
      var picked = getSelectedWrongItems();
      if (picked.length === 0) return;
      startCustomQuiz(picked, '错词练习');
      return;
    }

    var id = t.id;
    if (id === 'vq-go-select') { renderUnitGrid(); go('select'); }
    else if (id === 'vq-go-wrongbook') { renderWrongBook(); go('wrongbook'); }
    else if (id === 'vq-quit-quiz') { if (confirm('确定结束本轮测试？')) showResult(); }
    else if (id === 'vq-next-btn') nextQuestion();
    else if (id === 'vq-prev-btn') prevQuestion();
    else if (id === 'vq-restart-btn') {
      if (currentMode === 'custom' && lastCustomItems) startCustomQuiz(lastCustomItems, '错词练习');
      else startQuiz(parseInt(t.dataset.unit, 10));
    }
    else if (id === 'vq-back-to-select') { renderUnitGrid(); go('select'); }
    else if (id === 'vq-clear-wrong') {
      var clearCnt = wrongBookTotalWords();
      if (clearCnt === 0) return;
      if (confirm('确定清空错题本？\n共 ' + clearCnt + ' 个单词，清空后不可恢复。')) {
        clearWrongBook();
        renderWrongBook();
        renderUnitGrid();
      }
    }
  });

  // 手动添加：输入即时搜索
  root.addEventListener('input', function (e) {
    if (e.target.id === 'vq-add-input') renderAddResults(e.target.value);
  });

  // ---------- 启动 ----------
  loadWords();
})();
