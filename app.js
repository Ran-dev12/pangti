/*
 * Pangti (ਪੰਗਤੀ) for iPad: find any line of Gurbani by the first letter of each word, and read it large.
 *
 * Gurbani, transliteration and translations: the Shabad OS Database (MIT). The data files in data/ are gzipped
 * JSON made by tools/make_web_data.py: core (granths, writers, sections, banis, shabads), index (every line's
 * first letters and Gurmukhi), banis (each bani's lines) and t/NNN (transliteration, English and Punjabi for
 * 4000 lines at a time, loaded when needed).
 */
(function () {
  'use strict';

  var app = document.getElementById('app');

  // ---------------------------------------------------------------------------------------------------------------
  // Saved on this iPad: settings, saved shabads, recent reading, where you left off
  var store = {
    get: function (k, d) {
      try { var v = localStorage.getItem('pangti.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem('pangti.' + k, JSON.stringify(v)); } catch (e) {} },
  };
  var S = Object.assign({ theme: 0, size: 1, sans: false, pa: true, en: true, tr: false, vish: true }, store.get('settings', {}));
  function saveSettings() { store.set('settings', S); }
  var SIZES = [0.85, 1, 1.2, 1.45], SIZE_NAMES = ['Small', 'Medium', 'Large', 'Extra large'];
  var THEMES = ['Auto: light by day, dark at night', 'Light', 'Dark'];

  function isDark() {
    var h = new Date().getHours();
    return S.theme === 2 || (S.theme === 0 && (h >= 19 || h < 6));
  }
  function applyTheme() {
    var root = document.documentElement;
    root.classList.toggle('dark', isDark());
    root.classList.toggle('sans', !!S.sans);
    root.style.setProperty('--scale', SIZES[S.size]);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', isDark() ? '#181613' : '#f6f1e7');
  }
  applyTheme();

  function list(k) { return store.get(k, []); }
  function isSaved(k) { return list('saved').indexOf(k) >= 0; }
  function toggleSaved(k) {
    var l = list('saved'), i = l.indexOf(k);
    if (i >= 0) l.splice(i, 1); else l.unshift(k);
    store.set('saved', l);
  }
  function addRecent(k) {
    var l = list('recent').filter(function (x) { return x !== k; });
    l.unshift(k);
    store.set('recent', l.slice(0, 30));
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Little helpers
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(html) {
    var t = document.createElement('div');
    t.innerHTML = html.trim();
    return t.firstChild;
  }
  function on(root, sel, fn) {
    root.addEventListener('click', function (e) {
      var t = e.target.closest(sel);
      if (t && root.contains(t)) fn(t, e);
    });
  }
  var toastTimer = null;
  function toast(msg) {
    var old = document.querySelector('.toast');
    if (old) old.remove();
    var t = el('<div class="toast">' + esc(msg) + '</div>');
    document.body.appendChild(t);
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.remove(); }, 2400);
  }
  var DIGITS = '੦੧੨੩੪੫੬੭੮੯';
  function paNum(n) { return String(n).split('').map(function (d) { return DIGITS[+d]; }).join(''); }

  // ---------------------------------------------------------------------------------------------------------------
  // Gurmukhi first letters, highlighting, and pause marks
  var KEYS_PA = 'ੳਅੲਸਹਕਖਗਘਙਚਛਜਝਞਟਠਡਢਣਤਥਦਧਨਪਫਬਭਮਯਰਲਵੜ';
  var KEYS_CODE = 'aAeshkKgG|cCjJ\\tTfFxqQdDnpPbBmXrlvV';
  var EXTRA = { 'ਉ': 'a', 'ਊ': 'a', 'ਓ': 'a', 'ਆ': 'A', 'ਐ': 'A', 'ਔ': 'A', 'ਇ': 'e', 'ਈ': 'e', 'ਏ': 'e',
    'ਸ਼': 's', 'ਖ਼': 'K', 'ਗ਼': 'g', 'ਜ਼': 'j', 'ਫ਼': 'P', 'ਲ਼': 'l' };
  function codeOf(w) {
    if (!w || w === 'ਰਹਾਉ') return '';
    var c = w.charAt(0), i = KEYS_PA.indexOf(c);
    return i >= 0 ? KEYS_CODE.charAt(i) : (EXTRA[c] || '');
  }
  function paOf(codes) {
    return codes.split('').map(function (c) { var i = KEYS_CODE.indexOf(c); return i < 0 ? c : KEYS_PA.charAt(i); }).join(' ');
  }
  /** Which words (counting real words) the typed letters match: [first, count] or null. */
  function match(g, codes, anywhere) {
    if (!codes) return null;
    var letters = '';
    g.split(' ').forEach(function (w) { letters += codeOf(w.replace(/[;,.]+$/, '')); });
    var at = letters.indexOf(codes);
    if (at < 0 || (!anywhere && at !== 0)) return null;
    return [at, codes.length];
  }
  /** A line of Gurbani as HTML: pause marks become colours (if on), matched words gold. */
  function gurHTML(g, vish, hl) {
    var out = [], n = 0;
    g.split(' ').forEach(function (w) {
      if (!w) return;
      var pause = 0;
      while (w && ';,.'.indexOf(w.charAt(w.length - 1)) >= 0) {
        pause = Math.max(pause, w.charAt(w.length - 1) === ';' ? 2 : 1);
        w = w.slice(0, -1);
      }
      if (!w) return;
      var real = !!codeOf(w), cls = '';
      if (hl && real && n >= hl[0] && n < hl[0] + hl[1]) cls = 'hl';
      else if (vish && pause === 2) cls = 'vh';
      else if (vish && pause === 1) cls = 'vl';
      out.push(cls ? '<span class="' + cls + '">' + esc(w) + '</span>' : esc(w));
      if (real) n++;
    });
    return out.join(' ');
  }
  function plain(g) { return g.replace(/[;,.]/g, ''); }

  // ---------------------------------------------------------------------------------------------------------------
  // Data
  var D = { chunks: {} };

  function gz(url) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(url + ': ' + r.status);
      return r.arrayBuffer();
    }).then(function (b) {
      var u = new Uint8Array(b);
      var txt = (u[0] === 0x1f && u[1] === 0x8b) ? pako.inflate(u, { to: 'string' }) : new TextDecoder().decode(u);
      return JSON.parse(txt);
    });
  }

  function loadData() {
    var note = document.getElementById('splash-note');
    note.textContent = 'Getting Gurbani ready… (the first time takes a little longer)';
    return Promise.all([gz('data/core.json.gz'), gz('data/index.json.gz'), gz('data/banis.json.gz')]).then(function (r) {
      var core = r[0], idx = r[1];
      D.core = core;
      D.banis = r[2];
      D.n = idx.n;
      D.chunk = idx.chunk;
      D.fl = idx.fl.split('\n');
      D.g = idx.g.split('\n');
      D.sh = idx.sh;
      D.pg = idx.pg;
      D.ty = idx.ty;
      D.src = {};
      core.sources.forEach(function (s) { D.src[s.id] = s; });
      D.sec = {};
      core.sections.forEach(function (s) { D.sec[s[0]] = { id: s[0], source: s[1], en: s[2], pa: s[3], start: s[4] }; });
      D.bani = {};
      core.banis.forEach(function (b, i) { D.bani[b[0]] = { id: b[0], en: b[1], pa: b[2], count: b[3], sort: i }; });
      // Where each page (Ang) of each granth starts and ends
      D.pages = {};
      for (var i = 0; i < D.n; i++) {
        var k = core.shabads.src[D.sh[i] - 1] + ':' + D.pg[i];
        if (!D.pages[k]) D.pages[k] = [i + 1, i + 1]; else D.pages[k][1] = i + 1;
      }
      var lo = 1e9, hi = 0;
      core.shabads.src.forEach(function (s, i) { if (s === 1) { lo = Math.min(lo, i + 1); hi = Math.max(hi, i + 1); } });
      D.sggs = [lo, hi];
    });
  }

  function chunk(k) {
    if (!D.chunks[k]) {
      D.chunks[k] = gz('data/t/' + ('00' + k).slice(-3) + '.json.gz').then(function (c) {
        return { tr: c.tr.split('\n'), en: c.en.split('\n'), pa: c.pa.split('\n') };
      }).catch(function (e) { delete D.chunks[k]; throw e; });
    }
    return D.chunks[k];
  }
  function nChunks() { return Math.ceil(D.n / D.chunk); }

  /** Full lines (with transliteration and translations) for these line ids. */
  function lines(ids) {
    var need = {};
    ids.forEach(function (id) { need[Math.floor((id - 1) / D.chunk)] = 1; });
    var keys = Object.keys(need).map(Number);
    return Promise.all(keys.map(chunk)).then(function (cs) {
      var by = {};
      keys.forEach(function (k, i) { by[k] = cs[i]; });
      return ids.map(function (id) {
        var k = Math.floor((id - 1) / D.chunk), j = (id - 1) % D.chunk, c = by[k];
        return { id: id, g: D.g[id - 1], ty: D.ty[id - 1], sh: D.sh[id - 1], pg: D.pg[id - 1],
          tr: c.tr[j], en: c.en[j], pa: c.pa[j] };
      });
    });
  }

  function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }
  function shabadIds(s) { return range(D.core.shabads.first[s - 1], D.core.shabads.last[s - 1]); }
  function pageIds(src, page) { var p = D.pages[src + ':' + page]; return p ? range(p[0], p[1]) : []; }

  function info(s) {
    var sh = D.core.shabads, src = D.src[sh.src[s - 1]], w = D.core.writers[sh.wr[s - 1]], sec = D.sec[sh.sec[s - 1]];
    return {
      source: src, page: D.pg[sh.first[s - 1] - 1],
      writerEn: w ? w[0] : '', writerPa: w ? w[1] : '', secEn: sec ? sec.en : '', secPa: sec ? sec.pa : '',
    };
  }
  function shortSource(src) { return src.id === 1 ? 'Guru Granth Sahib' : src.id === 2 ? 'Dasam Granth' : src.en; }
  function where(s) {
    var i = info(s);
    return shortSource(i.source) + ' · ' + i.source.pageEn + ' ' + i.page + (i.writerEn ? ' · ' + i.writerEn : '');
  }
  function firstLine(s) {
    var ids = shabadIds(s);
    for (var i = 0; i < ids.length; i++) if (D.ty[ids[i] - 1] !== 1 && D.ty[ids[i] - 1] !== 2) return ids[i];
    return ids[0];
  }
  function shabadOfTheDay() {
    var d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
    var mixed = Math.floor(Math.abs(Math.sin(day * 12.9898) * 43758.5453) * 1e6);
    return D.sggs[0] + mixed % (D.sggs[1] - D.sggs[0] + 1);
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Screens stack up; Back closes the top one. Each keeps its page (and scroll) while covered.
  var stack = [];
  function push(scr) {
    var top = stack[stack.length - 1];
    if (top) top.node.style.display = 'none';
    scr.node = scr.build();
    app.appendChild(scr.node);
    stack.push(scr);
    if (scr.shown) scr.shown();
  }
  function pop() {
    if (stack.length <= 1) return;
    var top = stack.pop();
    if (top.closed) top.closed();
    top.node.remove();
    var s = stack[stack.length - 1];
    s.node.style.display = '';
    if (s.back) s.back();
  }
  function replaceTop(scr) {
    var top = stack.pop();
    if (top) { if (top.closed) top.closed(); top.node.remove(); }
    push(scr);
  }
  function topBar(pa, en, extra) {
    return '<div class="top"><button class="back" data-a="back">‹ Back</button><div class="titles"><div class="title">' + esc(pa) +
      '</div><div class="subtitle">' + esc(en) + '</div></div>' + (extra || '') + '</div>';
  }
  function bindBack(node) { on(node, '[data-a="back"]', pop); }

  // --- Home -------------------------------------------------------------------------------------------------------
  function Home() {
    var self = {};
    self.build = function () {
      var n = el('<div class="screen home"><div class="home-grid">' +
        '<div class="brand"><img src="img/onkar.png" alt="">' +
        '<div><div class="name">ਪੰਗਤੀ</div><div class="en">PANGTI</div>' +
        '<div class="tag">Find any line of Gurbani, and read it large.</div></div>' +
        '<button class="day" data-a="day"><div class="lab">ਅੱਜ ਦਾ ਸ਼ਬਦ · Shabad of the day</div><div class="g"></div><div class="w"></div></button></div>' +
        '<div class="tiles">' + [
          ['search', 'ਖੋਜ', 'Search', 'First letter of each word, or English words'],
          ['banis', 'ਨਿਤਨੇਮ ਤੇ ਬਾਣੀਆਂ', 'Nitnem & Banis', 'Jap Ji, Rehras, Sukhmani and more'],
          ['ang', 'ਅੰਗ', 'Sri Guru Granth Sahib Ji', 'Open any Ang, or start of a Raag'],
          ['granths', 'ਹੋਰ ਬਾਣੀ', 'Other Granths', 'Dasam Granth, Bhai Gurdas Ji, Bhai Nand Lal Ji'],
          ['saved', 'ਸੰਭਾਲੇ', 'Saved & Recent', 'Shabads you saved, and what you read last'],
          ['settings', 'ਸੈਟਿੰਗ', 'Settings', 'Light or Dark, text size, translations'],
        ].map(function (t) {
          return '<button class="tile" data-a="' + t[0] + '"><div class="p">' + t[1] + '</div><div class="n">' + t[2] +
            '</div><div class="s">' + t[3] + '</div></button>';
        }).join('') + '</div></div></div>');
      on(n, '[data-a]', function (b) {
        var a = b.getAttribute('data-a');
        if (a === 'day') push(Reader({ kind: 'shabad', id: self.day }));
        if (a === 'search') push(Search());
        if (a === 'banis') push(Banis());
        if (a === 'ang') push(Ang(1));
        if (a === 'granths') push(Granths());
        if (a === 'saved') push(Saved());
        if (a === 'settings') push(Settings());
      });
      return n;
    };
    self.shown = self.back = function () {
      applyTheme();
      self.node.style.backgroundImage = 'url(img/' + (isDark() ? 'home-dark.jpg' : 'home-light.jpg') + ')';
      self.day = shabadOfTheDay();
      self.node.querySelector('.day .g').textContent = plain(D.g[firstLine(self.day) - 1]);
      self.node.querySelector('.day .w').textContent = where(self.day);
    };
    return self;
  }

  // --- Search -----------------------------------------------------------------------------------------------------
  function Search() {
    var self = {}, mode = 0, q = '', seq = 0, timer = null;
    var MODES = ['Starts with', 'Anywhere', 'English'];
    self.build = function () {
      var keys = KEYS_PA.split('').map(function (c, i) {
        return '<button class="key" data-k="' + esc(KEYS_CODE.charAt(i)) + '">' + c + '</button>';
      }).join('') + '<button class="key w span3" data-k="\b">⌫ delete</button><button class="key w span2" data-k="\u0000">clear</button>';
      var n = el('<div class="screen">' + topBar('ਖੋਜ', 'Search Gurbani') +
        '<div class="search"><div class="kbd"><div class="shown empty"></div><div class="chips">' +
        MODES.map(function (m, i) { return '<button class="chip' + (i === 0 ? ' on' : '') + '" data-m="' + i + '">' + m + '</button>'; }).join('') +
        '</div><div class="keys">' + keys + '</div></div>' +
        '<div class="results"><div class="status"></div><div class="list"></div></div></div></div>');
      bindBack(n);
      on(n, '[data-k]', function (b) { type(b.getAttribute('data-k')); });
      on(n, '[data-m]', function (b) { setMode(+b.getAttribute('data-m')); });
      on(n, '.res', function (b) {
        var id = +b.getAttribute('data-id');
        push(Reader({ kind: 'shabad', id: D.sh[id - 1], line: id }));
      });
      self.n = n;
      refresh();
      run();
      return n;
    };
    function type(k) {
      if (k === '\b') q = q.slice(0, -1);
      else if (k === '\u0000') q = '';
      else if (q.length < 30) q += k;
      refresh();
      clearTimeout(timer);
      timer = setTimeout(run, 120);
    }
    function setMode(m) {
      if (m === mode) return;
      var wasEn = mode === 2;
      mode = m;
      self.n.querySelectorAll('[data-m]').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-m') === mode); });
      if (wasEn !== (mode === 2)) q = '';
      self.n.querySelector('.keys').style.display = mode === 2 ? 'none' : '';
      refresh();
      run();
    }
    function refresh() {
      var shown = self.n.querySelector('.shown');
      if (mode === 2) {
        if (!shown.querySelector('input')) {
          shown.className = 'shown';
          shown.innerHTML = '<input type="search" placeholder="Type English words, e.g. true name" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false">';
          var inp = shown.querySelector('input');
          inp.value = q;
          inp.addEventListener('input', function () { q = inp.value; clearTimeout(timer); timer = setTimeout(run, 300); });
          setTimeout(function () { inp.focus(); }, 50);
        }
        return;
      }
      shown.className = 'shown' + (q ? '' : ' empty');
      shown.textContent = q ? paOf(q) : 'Tap the first letter of each word';
    }
    function run() {
      var my = ++seq, status = self.n.querySelector('.status'), listEl = self.n.querySelector('.list');
      var need = mode === 1 ? 2 : mode === 2 ? 3 : 1;
      var query = mode === 2 ? q.trim().toLowerCase() : q;
      if (query.length < need) {
        listEl.innerHTML = '';
        status.textContent = query ? 'Type ' + (need - query.length) + ' more letter' + (need - query.length === 1 ? '' : 's')
          : mode === 2 ? 'Words from the English translation or the transliteration' : 'e.g. ਸ ਨ ਕ ਪ finds ਸਤਿ ਨਾਮੁ ਕਰਤਾ ਪੁਰਖੁ';
        return;
      }
      if (mode === 2) {
        status.textContent = 'Searching…';
        loadAllText(function (done, total) { if (my === seq) status.textContent = 'Getting English ready… ' + Math.round(done * 100 / total) + '%'; })
          .then(function () { if (my === seq) show(englishSearch(query.split(/\s+/)), query); })
          .catch(function () { if (my === seq) status.textContent = 'Couldn\'t load the English. Connect to the internet once and try again.'; });
        return;
      }
      var found = [], any = mode === 1;
      for (var i = 0; i < D.n && found.length <= 150; i++) {
        var f = D.fl[i];
        if (any ? f.indexOf(query) >= 0 : f.lastIndexOf(query, 0) === 0) found.push(i + 1);
      }
      show(found, query);
    }
    function show(found, query) {
      var status = self.n.querySelector('.status'), listEl = self.n.querySelector('.list');
      var more = found.length > 150;
      if (more) found = found.slice(0, 150);
      status.textContent = !found.length ? 'No lines found. Check the letters, or try Anywhere.'
        : (more ? 'The first 150 lines' : found.length + (found.length === 1 ? ' line' : ' lines')) + ' · tap one to open it';
      var words = mode === 2 ? query.split(/\s+/) : null;
      listEl.innerHTML = found.map(function (id) {
        var g = D.g[id - 1], extra = '';
        if (words) {
          var c = D.chunks[Math.floor((id - 1) / D.chunk)].done, j = (id - 1) % D.chunk;
          var t = c.en[j] && c.en[j].toLowerCase().indexOf(words[0]) >= 0 ? c.en[j] : c.tr[j];
          extra = '<div class="e">' + marked(t, words) + '</div>';
        }
        return '<button class="res" data-id="' + id + '"><div class="g">' +
          gurHTML(g, false, words ? null : match(g, query, mode === 1)) + '</div>' + extra +
          '<div class="w">' + esc(where(D.sh[id - 1])) + '</div></button>';
      }).join('');
      listEl.scrollTop = 0;
    }
    return self;
  }

  function marked(text, words) {
    var s = esc(text);
    words.forEach(function (w) {
      if (!w) return;
      var re = new RegExp('(' + esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      s = s.replace(re, '<span class="hl">$1</span>');
    });
    return s;
  }

  /** Every line's English and transliteration (for English search, or to save everything for offline). */
  function loadAllText(progress) {
    var total = nChunks(), done = 0, ks = range(0, total - 1);
    return Promise.all(ks.map(function (k) {
      return chunk(k).then(function (c) { D.chunks[k].done = c; done++; if (progress) progress(done, total); });
    }));
  }
  function englishSearch(words) {
    var found = [];
    for (var k = 0; k < nChunks() && found.length <= 150; k++) {
      var c = D.chunks[k].done;
      for (var j = 0; j < c.en.length && found.length <= 150; j++) {
        var t = (c.en[j] + ' ' + c.tr[j]).toLowerCase(), ok = true;
        for (var w = 0; w < words.length; w++) if (words[w] && t.indexOf(words[w]) < 0) { ok = false; break; }
        if (ok) found.push(k * D.chunk + j + 1);
      }
    }
    return found;
  }

  // --- Reader: a shabad, a page (Ang), or a bani -----------------------------------------------------------------
  function Reader(o) {
    var self = {}, data = [], sel = -1;
    self.build = function () {
      var n = el('<div class="screen">' + topBar('…', '', '<div class="tools">' +
        '<button class="chip" data-t="save"></button><button class="chip" data-t="size"></button>' +
        '<button class="chip" data-t="pa">ਪੰਜਾਬੀ</button><button class="chip" data-t="en">English</button>' +
        '<button class="chip" data-t="tr">Roman</button><button class="chip" data-t="full">⛶ Full screen</button></div>') +
        '<div class="lines"></div><div class="nav">' +
        '<button class="navb" data-n="-1">◀ Previous</button><div class="hint"></div><button class="navb" data-n="1">Next ▶</button></div></div>');
      bindBack(n);
      self.n = n;
      on(n, '[data-t]', function (b) { tool(b.getAttribute('data-t')); });
      on(n, '[data-n]', function (b) { move(+b.getAttribute('data-n')); });
      on(n, '.ln', function (b) {
        var i = +b.getAttribute('data-i');
        if (i === sel) openSangat(i); else select(i);
      });
      swipe(n.querySelector('.lines'), function (d) { if (o.kind !== 'bani') move(d); });
      var lv = n.querySelector('.lines');
      lv.addEventListener('scroll', function () {
        if (o.kind !== 'bani') return;
        clearTimeout(self.st);
        self.st = setTimeout(function () { store.set('pos:b:' + o.id, firstVisible()); }, 250);
      });
      if (o.kind === 'bani') n.querySelectorAll('[data-n]').forEach(function (b) { b.style.visibility = 'hidden'; });
      chips();
      load();
      return n;
    };
    function key() {
      if (o.kind === 'bani') return 'b:' + o.id;
      if (o.kind === 'shabad') return 's:' + o.id;
      var l = data[sel >= 0 ? sel : 0];
      return l ? 's:' + l.sh : null;
    }
    function chips() {
      var k = key(), saved = k && isSaved(k);
      var b = self.n.querySelector('[data-t="save"]');
      b.textContent = saved ? '★ Saved' : '☆ Save';
      b.classList.toggle('on', !!saved);
      self.n.querySelector('[data-t="size"]').textContent = 'Aa ' + ['S', 'M', 'L', 'XL'][S.size];
      ['pa', 'en', 'tr'].forEach(function (t) { self.n.querySelector('[data-t="' + t + '"]').classList.toggle('on', !!S[t]); });
      var lv = self.n.querySelector('.lines');
      lv.classList.toggle('no-pa', !S.pa);
      lv.classList.toggle('no-en', !S.en);
      lv.classList.toggle('no-tr', !S.tr);
    }
    function tool(t) {
      if (t === 'save') { var k = key(); if (k) { toggleSaved(k); toast(isSaved(k) ? 'Saved ★' : 'Removed from Saved'); } }
      if (t === 'size') { S.size = (S.size + 1) % 4; saveSettings(); applyTheme(); }
      if (t === 'pa' || t === 'en' || t === 'tr') { S[t] = !S[t]; saveSettings(); }
      if (t === 'full') { openSangat(Math.max(0, sel)); return; }
      chips();
    }
    function ids() {
      if (o.kind === 'shabad') return shabadIds(o.id);
      if (o.kind === 'page') return pageIds(o.source, o.id);
      return (D.banis[o.id] || []).slice();
    }
    function load() {
      var my = self.seq = (self.seq || 0) + 1;
      var lv = self.n.querySelector('.lines');
      lv.innerHTML = '<div class="empty-note">…</div>';
      titles();
      lines(ids()).then(function (ls) {
        if (my !== self.seq) return;
        data = ls;
        lv.innerHTML = ls.map(function (l, i) {
          var head = l.ty === 1 || l.ty === 2;
          return '<button class="ln' + (head ? ' head' : '') + '" data-i="' + i + '"><div class="g">' + gurHTML(l.g, S.vish, null) + '</div>' +
            (l.pa ? '<div class="pa">' + esc(l.pa) + '</div>' : '') + (l.en ? '<div class="en">' + esc(l.en) + '</div>' : '') +
            (l.tr ? '<div class="tr">' + esc(l.tr) + '</div>' : '') + '</button>';
        }).join('') || '<div class="empty-note">Nothing on this page.</div>';
        var at = -1;
        if (o.line) data.forEach(function (l, i) { if (l.id === o.line) at = i; });
        o.line = null;
        if (at >= 0) select(at, true);
        else if (o.kind === 'bani') {
          var pos = store.get('pos:b:' + o.id, 0);
          if (pos > 0 && pos < data.length) {
            lv.children[pos].scrollIntoView();
            toast('Carrying on where you left off');
          }
        } else lv.scrollTop = 0;
        remember();
        titles();
        chips();
      }).catch(function () {
        lv.innerHTML = '<div class="empty-note">Couldn\'t load this. Connect to the internet once, or save everything for offline in Settings.</div>';
      });
    }
    function titles() {
      var t = '', sub = '';
      if (o.kind === 'bani') {
        var b = D.bani[o.id];
        t = b.pa;
        sub = b.en + ' · ' + b.count + ' lines';
      } else {
        var first = o.kind === 'shabad' ? firstLine(o.id) : (pageIds(o.source, o.id)[0] || 1);
        var inf = info(D.sh[first - 1]), page = o.kind === 'page' ? o.id : inf.page;
        t = inf.source.pa + ' · ' + inf.source.pagePa + ' ' + paNum(page);
        sub = inf.source.pageEn + ' ' + page + (o.kind === 'shabad' && inf.writerEn ? ' · ' + inf.writerEn : '') + (inf.secEn ? ' · ' + inf.secEn : '');
      }
      self.n.querySelector('.title').textContent = t;
      self.n.querySelector('.subtitle').textContent = sub;
      var word = o.kind === 'page' ? (o.source === 1 ? 'Ang' : 'page') : 'shabad';
      self.n.querySelector('.hint').textContent = o.kind === 'bani' ? 'Tap a line to mark it, tap it again for full screen'
        : 'Swipe or tap ◀ ▶ for the previous / next ' + word + ' · tap a line twice for full screen';
    }
    function remember() {
      if (o.kind === 'bani') addRecent('b:' + o.id);
      else if (o.kind === 'shabad') addRecent('s:' + o.id);
      else { addRecent('p:' + o.source + ':' + o.id); store.set('page:' + o.source, o.id); }
    }
    function select(i, scroll) {
      var lv = self.n.querySelector('.lines');
      var old = lv.querySelector('.ln.sel');
      if (old) old.classList.remove('sel');
      sel = i;
      var b = lv.children[i];
      if (b) {
        b.classList.add('sel');
        if (scroll) b.scrollIntoView({ block: 'center' });
      }
      chips();
    }
    function firstVisible() {
      var lv = self.n.querySelector('.lines'), top = lv.scrollTop;
      for (var i = 0; i < lv.children.length; i++) if (lv.children[i].offsetTop + lv.children[i].offsetHeight > top + 10) return i;
      return 0;
    }
    function move(d) {
      if (o.kind === 'shabad') {
        var nid = o.id + d;
        if (nid < 1 || nid > D.core.shabads.src.length) return;
        o.id = nid;
      } else if (o.kind === 'page') {
        var np = o.id + d, max = D.src[o.source].pages;
        if (np < 1 || np > max) return;
        o.id = np;
      } else return;
      sel = -1;
      load();
    }
    function openSangat(i) { if (data.length) push(Sangat(data, i, self)); }
    self.selectLine = function (i) { select(i, true); };
    self.back = function () { chips(); };
    return self;
  }

  /** Horizontal swipes: fn(+1) for a swipe to the left (next), fn(-1) to the right (previous). */
  function swipe(node, fn) {
    var x0 = 0, y0 = 0, t0 = 0;
    node.addEventListener('touchstart', function (e) { var t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; t0 = Date.now(); }, { passive: true });
    node.addEventListener('touchend', function (e) {
      var t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
      if (Math.abs(dx) > 90 && Math.abs(dy) < 60 && Date.now() - t0 < 600) fn(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  // --- Sangat: one line, as big as it fits --------------------------------------------------------------------------
  function Sangat(data, i, reader) {
    var self = {}, plainView = false;
    self.build = function () {
      var n = el('<div class="screen sangat"><button class="x" data-a="back">✕</button><div class="g"></div><div class="pa"></div>' +
        '<div class="en"></div><div class="tr"></div><div class="foot"></div></div>');
      bindBack(n);
      n.addEventListener('click', function (e) {
        if (e.target.closest('[data-a]')) return;
        var w = n.clientWidth;
        if (e.clientX < w * 0.3) go(-1);
        else if (e.clientX > w * 0.7) go(1);
        else { plainView = !plainView; draw(); }
      });
      swipe(n, go);
      self.n = n;
      draw();
      return n;
    };
    function go(d) {
      var ni = i + d;
      if (ni < 0 || ni >= data.length) return;
      i = ni;
      draw();
    }
    function draw() {
      var l = data[i], n = self.n;
      var g = n.querySelector('.g');
      g.innerHTML = gurHTML(l.g, S.vish, null);
      g.style.color = (l.ty === 1 || l.ty === 2) ? 'var(--accent)' : '';
      [['pa', S.pa], ['en', S.en], ['tr', S.tr]].forEach(function (p) {
        var d = n.querySelector('.' + p[0]);
        d.textContent = !plainView && p[1] ? l[p[0]] || '' : '';
        d.style.display = d.textContent ? '' : 'none';
      });
      n.querySelector('.foot').textContent = 'Line ' + (i + 1) + ' of ' + data.length + ' · tap the right side for next, left for previous, the middle to ' +
        (plainView ? 'show' : 'hide') + ' translations';
      fit(g);
    }
    function fit(g) {
      var size = window.innerWidth > 900 ? 72 : 52;
      g.style.fontSize = size + 'px';
      requestAnimationFrame(function () {
        var limit = self.n.clientHeight * 0.5;
        while (g.scrollHeight > limit && size > 26) { size -= 3; g.style.fontSize = size + 'px'; }
      });
    }
    self.closed = function () { reader.selectLine(i); };
    return self;
  }

  // --- Banis --------------------------------------------------------------------------------------------------------
  function Banis() {
    var self = {};
    self.build = function () {
      var all = D.core.banis.map(function (b) { return D.bani[b[0]]; });
      function card(b) {
        var pos = store.get('pos:b:' + b.id, 0);
        return '<button class="card" data-b="' + b.id + '"><div class="p">' + esc(b.pa) + '</div><div class="n">' + esc(b.en) + '</div>' +
          (pos > 0 ? '<div class="c">Carry on at line ' + (pos + 1) + '</div>' : '') + '</button>';
      }
      var n = el('<div class="screen">' + topBar('ਨਿਤਨੇਮ ਤੇ ਬਾਣੀਆਂ', 'Nitnem & Banis') + '<div class="body">' +
        '<div class="sec-lab">Nitnem · ਨਿਤਨੇਮ</div><div class="grid">' + all.slice(0, 9).map(card).join('') + '</div>' +
        '<div class="sec-lab">More banis · ਹੋਰ ਬਾਣੀਆਂ</div><div class="grid">' + all.slice(9).map(card).join('') + '</div></div></div>');
      bindBack(n);
      on(n, '[data-b]', function (b) { push(Reader({ kind: 'bani', id: +b.getAttribute('data-b') })); });
      return n;
    };
    self.back = function () { var fresh = self.build(); self.node.replaceWith(fresh); self.node = fresh; };
    return self;
  }

  // --- Ang / page keypad --------------------------------------------------------------------------------------------
  function Ang(source) {
    var self = {}, num = '', src = D.src[source];
    var word = source === 1 ? 'Ang' : src.pageEn;
    self.build = function () {
      var secs = D.core.sections.filter(function (s) { return s[1] === source; });
      var keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'Open'];
      var n = el('<div class="screen">' + topBar(src.pa, src.en + ' · open a ' + word.toLowerCase()) +
        '<div class="ang"><div class="ang-left"><div class="num empty">–</div><div class="note"></div><div class="pad">' +
        keys.map(function (k) { return '<button class="key' + (k === 'Open' ? ' go' : '') + '" data-k="' + k + '">' + k + '</button>'; }).join('') +
        '</div><button class="navb main" data-a="cont" style="display:none"></button></div>' +
        '<div class="results"><div class="status">Or start at</div><div class="list">' +
        secs.map(function (s) {
          return '<button class="row" data-p="' + s[4] + '"><span class="p">' + esc(s[3]) + '</span><span class="n">' + esc(s[2]) + ' · ' + esc(word) + ' ' + s[4] + '</span></button>';
        }).join('') + '</div></div></div></div>');
      bindBack(n);
      self.n = n;
      on(n, '[data-k]', function (b) { press(b.getAttribute('data-k')); });
      on(n, '[data-p]', function (b) { open(+b.getAttribute('data-p')); });
      on(n, '[data-a="cont"]', function () { open(store.get('page:' + source, 1)); });
      refresh();
      return n;
    };
    function refresh(msg, bad) {
      var d = self.n.querySelector('.num');
      d.textContent = num || '–';
      d.classList.toggle('empty', !num);
      var note = self.n.querySelector('.note');
      note.textContent = msg || (word + ' 1 to ' + src.pages);
      note.classList.toggle('bad', !!bad);
      var last = store.get('page:' + source, 0), c = self.n.querySelector('[data-a="cont"]');
      c.style.display = last ? '' : 'none';
      c.textContent = 'Carry on at ' + word + ' ' + last;
    }
    function press(k) {
      if (k === '⌫') num = num.slice(0, -1);
      else if (k === 'Open') { if (num) open(+num); return; }
      else if (num.length < 4 && !(num === '' && k === '0')) num += k;
      refresh();
    }
    function open(p) {
      if (p < 1 || p > src.pages) { refresh('There\'s no ' + word + ' ' + p + '. Choose 1 to ' + src.pages + '.', true); return; }
      num = '';
      refresh();
      push(Reader({ kind: 'page', source: source, id: p }));
    }
    self.back = function () { refresh(); };
    return self;
  }

  // --- Other granths ------------------------------------------------------------------------------------------------
  function Granths() {
    var self = {};
    self.build = function () {
      var srcs = D.core.sources.filter(function (s) { return s.id !== 1 && s.pages > 0; });
      var n = el('<div class="screen">' + topBar('ਹੋਰ ਬਾਣੀ', 'Other Granths') + '<div class="body"><div class="grid">' +
        srcs.map(function (s) {
          return '<button class="card" data-s="' + s.id + '"><div class="p">' + esc(s.pa) + '</div><div class="n">' + esc(s.en) + '</div><div class="c">' +
            (s.pages === 1 ? 'One ' + esc(s.pageEn.toLowerCase()) : s.pages + ' ' + esc(s.pageEn.toLowerCase()) + 's') + '</div></button>';
        }).join('') + '</div></div></div>');
      bindBack(n);
      on(n, '[data-s]', function (b) {
        var s = D.src[+b.getAttribute('data-s')];
        if (s.pages === 1) push(Reader({ kind: 'page', source: s.id, id: 1 }));
        else push(Ang(s.id));
      });
      return n;
    };
    return self;
  }

  // --- Saved & recent -----------------------------------------------------------------------------------------------
  function describe(k) {
    var p = k.split(':');
    if (p[0] === 's') { var s = +p[1]; if (!D.core.shabads.src[s - 1]) return null; return { pa: plain(D.g[firstLine(s) - 1]), w: where(s) }; }
    if (p[0] === 'b') { var b = D.bani[+p[1]]; if (!b) return null; var pos = store.get('pos:' + k, 0); return { pa: b.pa, w: b.en + (pos > 0 ? ' · at line ' + (pos + 1) : '') }; }
    if (p[0] === 'p') { var src = D.src[+p[1]]; if (!src) return null; return { pa: src.pa + ' · ' + src.pagePa + ' ' + paNum(+p[2]), w: shortSource(src) + ' · ' + src.pageEn + ' ' + p[2] }; }
    return null;
  }
  function openKey(k) {
    var p = k.split(':');
    if (p[0] === 's') push(Reader({ kind: 'shabad', id: +p[1] }));
    if (p[0] === 'b') push(Reader({ kind: 'bani', id: +p[1] }));
    if (p[0] === 'p') push(Reader({ kind: 'page', source: +p[1], id: +p[2] }));
  }
  function Saved() {
    var self = {};
    self.build = function () {
      function rows(keys, del) {
        var html = keys.map(function (k) {
          var d = describe(k);
          if (!d) return '';
          return '<div class="row"><button class="row" data-o="' + esc(k) + '" style="padding:0"><span class="p" style="white-space:normal">' + esc(d.pa) +
            '<br><span class="n" style="font-family:var(--ui);font-weight:400">' + esc(d.w) + '</span></span></button>' +
            (del ? '<button class="del" data-d="' + esc(k) + '">✕</button>' : '') + '</div>';
        }).join('');
        return html || '<div class="empty-note">' + (del ? 'Nothing saved yet. While reading, tap ☆ Save.' : 'Shabads, Angs and banis you read show up here.') + '</div>';
      }
      var n = el('<div class="screen">' + topBar('ਸੰਭਾਲੇ', 'Saved & Recent') + '<div class="body"><div class="two">' +
        '<div><div class="sec-lab">★ Saved</div>' + rows(list('saved'), true) + '</div>' +
        '<div><div class="sec-lab">Recent</div>' + rows(list('recent'), false) + '</div></div></div></div>');
      bindBack(n);
      on(n, '[data-o]', function (b) { openKey(b.getAttribute('data-o')); });
      on(n, '[data-d]', function (b) { toggleSaved(b.getAttribute('data-d')); self.back(); });
      return n;
    };
    self.back = function () { var fresh = self.build(); self.node.replaceWith(fresh); self.node = fresh; };
    return self;
  }

  // --- Settings -----------------------------------------------------------------------------------------------------
  function Settings() {
    var self = {};
    var ROWS = [
      ['theme', 'Light or Dark', 'ਦਿੱਖ', function () { return THEMES[S.theme]; }, function () { S.theme = (S.theme + 1) % 3; }],
      ['size', 'Text size', 'ਅੱਖਰਾਂ ਦਾ ਆਕਾਰ', function () { return SIZE_NAMES[S.size]; }, function () { S.size = (S.size + 1) % 4; }],
      ['sans', 'Gurbani letters', 'ਗੁਰਮੁਖੀ ਅੱਖਰ', function () { return S.sans ? 'Simple' : 'Classic'; }, function () { S.sans = !S.sans; }],
      ['pa', 'Punjabi meaning (Teeka)', 'ਪੰਜਾਬੀ ਟੀਕਾ', function () { return S.pa ? 'On' : 'Off'; }, function () { S.pa = !S.pa; }],
      ['en', 'English translation', 'ਅੰਗਰੇਜ਼ੀ ਅਰਥ', function () { return S.en ? 'On' : 'Off'; }, function () { S.en = !S.en; }],
      ['tr', 'Transliteration (Roman letters)', 'ਰੋਮਨ ਅੱਖਰਾਂ ਵਿੱਚ', function () { return S.tr ? 'On' : 'Off'; }, function () { S.tr = !S.tr; }],
      ['vish', 'Vishraam colours (where to pause)', 'ਵਿਸ਼ਰਾਮ', function () { return S.vish ? 'On' : 'Off'; }, function () { S.vish = !S.vish; }],
      ['recent', 'Clear recent reading', 'ਹਾਲੀਆ ਸੂਚੀ ਸਾਫ਼ ਕਰੋ', function () { var n = list('recent').length; return n ? n + ' items' : 'Empty'; }, function () { store.set('recent', []); }],
      ['offline', 'Save all Gurbani on this iPad', 'Then search and reading work without internet', function () { return store.get('offline', false) ? 'Saved ✓' : 'Tap to save (about 10 MB)'; }, null],
      ['about', 'About Pangti, and credits', 'ਜਾਣਕਾਰੀ', function () { return '›'; }, null],
    ];
    self.build = function () {
      var n = el('<div class="screen">' + topBar('ਸੈਟਿੰਗ', 'Settings') + '<div class="body">' +
        ROWS.map(function (r) {
          return '<button class="setting" data-r="' + r[0] + '"><div class="t"><b>' + esc(r[1]) + '</b><span>' + esc(r[2]) + '</span></div><div class="v"></div></button>';
        }).join('') +
        '<div class="sec-lab">Vishraam: <span style="font-family:var(--gur);font-weight:500;font-size:18px">' +
        gurHTML('ਹੁਕਮੀ, ਉਤਮੁ ਨੀਚੁ; ਹੁਕਮਿ ਲਿਖਿ, ਦੁਖ ਸੁਖ ਪਾਈਅਹਿ ॥', true, null) + '</span> · orange: a full pause, green: a short pause</div></div></div>');
      bindBack(n);
      self.n = n;
      on(n, '[data-r]', function (b) {
        var id = b.getAttribute('data-r'), r = ROWS.filter(function (x) { return x[0] === id; })[0];
        if (id === 'about') { push(About()); return; }
        if (id === 'offline') { saveOffline(b.querySelector('.v')); return; }
        r[4]();
        saveSettings();
        applyTheme();
        values();
      });
      values();
      return n;
    };
    function values() {
      ROWS.forEach(function (r) { self.n.querySelector('[data-r="' + r[0] + '"] .v').textContent = r[3](); });
    }
    function saveOffline(v) {
      if (self.busy) return;
      self.busy = true;
      loadAllText(function (d, t) { v.textContent = 'Saving… ' + Math.round(d * 100 / t) + '%'; }).then(function () {
        store.set('offline', true);
        v.textContent = 'Saved ✓';
        toast('All Gurbani is saved on this iPad');
      }).catch(function () {
        v.textContent = 'Couldn\'t finish: check the internet and tap again';
      }).then(function () { self.busy = false; });
    }
    self.back = values;
    return self;
  }

  function About() {
    var self = {};
    self.build = function () {
      var n = el('<div class="screen">' + topBar('ਜਾਣਕਾਰੀ', 'About Pangti') + '<div class="body"><div class="about">' + esc(
        'Pangti finds any line (pangti) of Gurbani from the first letter of each word, and shows it large enough to read across the room. ' +
        'Once saved on this iPad it works without internet, and it collects nothing.\n\n' +
        'GURBANI, TRANSLITERATION AND TRANSLATIONS\nFrom the Shabad OS Database (github.com/shabados/database), used under its MIT licence. ' +
        'Gurmukhi converted to Unicode with Shabad OS gurmukhiutils (MIT).\n\n' +
        'Translations, with thanks to their authors:\n' +
        'Sri Guru Granth Sahib Ji: Dr. Sant Singh Khalsa (English), Prof. Sahib Singh (Punjabi)\n' +
        'Sri Dasam Granth: Dr. Surinder Singh Kohli (English), Dr. Rattan Singh Jaggi (Punjabi)\n' +
        'Vaaran Bhai Gurdas Ji: Dr. Jodh Singh (English), Bhai Vir Singh (Punjabi)\n' +
        'Kabit Savaiye Bhai Gurdas Ji: Shamsher Singh Puri (English), Sant Sampuran Singh (Punjabi)\n' +
        'Bhai Nand Lal Ji: Pritpal Singh Bindra (English), Dr. Ganda Singh (Punjabi)\n' +
        'Ardaas: SGPC (English) · Sarabloh Granth: W. H. McLeod (English)\n\n' +
        'Some lines have no translation in the database yet; those show the Gurmukhi only.\n\n' +
        'FONTS\nNoto Serif Gurmukhi and Noto Sans Gurmukhi (Google), Mukta Mahee (Ek Type): SIL Open Font Licence. ' +
        'Unzipping: pako (MIT). The licences are in the licences folder.') + '</div></div></div>');
      bindBack(n);
      return n;
    };
    return self;
  }

  // ---------------------------------------------------------------------------------------------------------------
  // Start
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && stack.length === 1) { applyTheme(); if (stack[0].back) stack[0].back(); }
  });
  loadData().then(function () {
    app.innerHTML = '';
    push(Home());
  }).catch(function (e) {
    var note = document.getElementById('splash-note');
    if (note) note.textContent = 'Couldn\'t load Gurbani. Connect to the internet and open Pangti again. (' + e.message + ')';
  });

  window.__pangti = { D: D, S: S, push: push, Reader: Reader, Search: Search, Ang: Ang, Banis: Banis, Saved: Saved, Settings: Settings };
})();
