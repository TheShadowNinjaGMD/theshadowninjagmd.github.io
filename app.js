(function () {
  'use strict';

  var USER = 'TheShadowNinjaGMD';
  var PAGES_BASE = 'https://' + USER.toLowerCase() + '.github.io/';
  var TAP = USER.toLowerCase() + '/tap';
  var API = 'https://api.github.com/users/' + USER + '/repos?per_page=100&type=owner&sort=updated';
  var CACHE_KEY = 'sn-repos-v2';
  var CACHE_TTL = 10 * 60 * 1000;

  // The profile repo and this site's own repo are not projects.
  var EXCLUDE = [USER.toLowerCase(), USER.toLowerCase() + '.github.io'];

  var CATEGORY_MAP = {
    'swiftnote': 'macOS Swift Apps',
    'focus-shade': 'macOS Swift Apps',
    'macclicker': 'macOS Swift Apps',
    'remindersmenubar': 'macOS Swift Apps',
    'wordle': 'Web Games & Testers',
    'cps-test': 'Web Games & Testers',
    'aim-trainer': 'Web Games & Testers',
    'reaction-test': 'Web Games & Testers',
    'typing-test': 'Web Games & Testers',
    'timely.app': 'Web Games & Testers',
    'timelyv2': 'Web Games & Testers',
    'paste-image-to-download': 'Web Games & Testers',
    'cobra-chess': 'Chess Tools',
    'chess-analysis-extension': 'Chess Tools',
    'homebrew-swiftnote': 'Productivity',
    'homebrew-tap': 'Productivity',
    'project-updates': 'Productivity'
  };

  // Repos with a playable GitHub Pages demo whatever their GitHub homepage says
  // (keys are lower-case repo names).
  var EXTRA_DEMOS = { 'cobra-chess': true };

  // A repo has a live demo when its GitHub homepage points at its Pages site (the SEO
  // script sets that only for repos that have an index.html), or it is listed above.
  function hasDemo(repo) {
    return !!EXTRA_DEMOS[repo.name.toLowerCase()] ||
      (repo.homepage || '').toLowerCase().indexOf(PAGES_BASE.toLowerCase()) === 0;
  }

  // Only used when the GitHub API is unreachable (rate limit, offline).
  var FALLBACK = [
    { name: 'SwiftNote', description: 'A native macOS notes app written in Swift.', language: 'Swift' },
    { name: 'Focus-Shade', description: 'A macOS focus utility.', language: 'Swift' },
    { name: 'remindersmenubar', description: 'Apple Reminders in your menu bar.', language: 'Swift' },
    { name: 'MacClicker', description: 'An auto-clicker for macOS.', language: 'Swift' },
    { name: 'cobra-chess', description: 'Play Stockfish 18 in your browser, offline, with post-game move review.', language: 'JavaScript' },
    { name: 'Timely.app', description: 'A free browser app.', language: 'JavaScript' },
    { name: 'Wordle', description: 'A browser word-guessing game.', language: 'JavaScript' },
    { name: 'aim-trainer', description: 'A browser aim trainer.', language: 'JavaScript' },
    { name: 'cps-test', description: 'A clicks-per-second test.', language: 'JavaScript' },
    { name: 'reaction-test', description: 'A reaction-time test.', language: 'JavaScript' },
    { name: 'typing-test', description: 'A typing speed test.', language: 'JavaScript' }
  ].map(function (r) {
    r.html_url = 'https://github.com/' + USER + '/' + r.name;
    r.stargazers_count = 0;
    r.fork = false;
    r.topics = [];
    if (['cps-test', 'reaction-test'].indexOf(r.name) === -1 && r.language === 'JavaScript') {
      r.homepage = PAGES_BASE + r.name + '/';
    }
    return r;
  });

  var LANG_COLORS = {
    'Swift': '#f05138', 'JavaScript': '#f1e05a', 'TypeScript': '#3178c6', 'HTML': '#e34c26',
    'CSS': '#7d57c1', 'Python': '#3572a5', 'Shell': '#89e051', 'Ruby': '#cc342d', 'Objective-C': '#438eff'
  };

  var state = { repos: [], category: 'All', query: '', sort: 'stars', offline: false };

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function categorize(repo) {
    var key = repo.name.toLowerCase();
    if (CATEGORY_MAP[key]) return CATEGORY_MAP[key];
    var topics = repo.topics || [];
    if (topics.indexOf('chess') !== -1) return 'Chess Tools';
    if (repo.language === 'Swift' || repo.language === 'Objective-C') return 'macOS Swift Apps';
    if (repo.homepage && repo.homepage.indexOf('github.io') !== -1) return 'Web Games & Testers';
    return 'Productivity';
  }

  function brewName(repo) {
    return repo.name.toLowerCase().replace(/\.app$/, '').replace(/[^a-z0-9-]/g, '-');
  }

  function relTime(iso) {
    if (!iso) return '';
    var diff = (new Date(iso).getTime() - Date.now()) / 1000;
    var units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
    try {
      var rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
      for (var i = 0; i < units.length; i++) {
        if (Math.abs(diff) >= units[i][1] || i === units.length - 1) {
          return rtf.format(Math.round(diff / units[i][1]), units[i][0]);
        }
      }
    } catch (e) { /* older browsers */ }
    return new Date(iso).toLocaleDateString();
  }

  var toastTimer;
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1600);
  }

  function copyText(text, button) {
    function done() {
      toast('Copied to clipboard');
      if (!button) return;
      var old = button.textContent;
      button.textContent = 'Copied';
      button.classList.add('is-done');
      setTimeout(function () { button.textContent = old; button.classList.remove('is-done'); }, 1500);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { toast('Press ⌘C to copy'); });
    } else {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Press ⌘C to copy'); }
      document.body.removeChild(ta);
    }
  }

  function buildCard(repo, index) {
    var category = categorize(repo);
    var card = el('article', 'card');

    var top = el('div', 'card-top');
    var h = el('h3', 'card-title');
    var a = el('a', null, repo.name);
    a.href = repo.html_url; a.rel = 'noopener';
    h.appendChild(a);
    top.appendChild(h);
    var stars = el('span', 'stars', '★ ' + (repo.stargazers_count || 0));
    stars.title = (repo.stargazers_count || 0) + ' GitHub stars';
    top.appendChild(stars);
    card.appendChild(top);

    card.appendChild(el('p', 'card-desc', repo.description || 'No description yet.'));

    var meta = el('div', 'card-meta');
    meta.appendChild(el('span', 'tag', category));
    if (repo.language) {
      var lang = el('span', 'lang');
      var dot = el('span', 'dot');
      dot.style.setProperty('--lang', LANG_COLORS[repo.language] || '#8b949e');
      lang.appendChild(dot);
      lang.appendChild(document.createTextNode(repo.language));
      meta.appendChild(lang);
    }
    if (repo.pushed_at) meta.appendChild(el('span', null, 'Updated ' + relTime(repo.pushed_at)));
    card.appendChild(meta);

    if (category === 'macOS Swift Apps') {
      var cmd = 'brew install --cask ' + TAP + '/' + brewName(repo);
      var block = el('div', 'codeblock');
      block.appendChild(el('code', null, cmd));
      var btn = el('button', 'copy', 'Copy');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Copy install command for ' + repo.name);
      btn.addEventListener('click', function () { copyText(cmd, btn); });
      block.appendChild(btn);
      card.appendChild(block);
    }

    var actions = el('div', 'actions');
    if (hasDemo(repo)) {
      var demo = el('a', 'primary', 'Live demo');
      demo.href = PAGES_BASE + repo.name + '/'; demo.rel = 'noopener';
      actions.appendChild(demo);
    }
    var src = el('a', null, 'Source');
    src.href = repo.html_url; src.rel = 'noopener';
    actions.appendChild(src);
    if (repo.homepage && repo.homepage.indexOf(PAGES_BASE) !== 0 && /^https?:\/\//.test(repo.homepage)) {
      var site = el('a', null, 'Website');
      site.href = repo.homepage; site.rel = 'noopener';
      actions.appendChild(site);
    }
    card.appendChild(actions);
    return card;
  }

  function visibleRepos() {
    var q = state.query.trim().toLowerCase();
    var list = state.repos.filter(function (r) {
      if (state.category !== 'All' && categorize(r) !== state.category) return false;
      if (!q) return true;
      var hay = (r.name + ' ' + (r.description || '') + ' ' + (r.language || '') + ' ' + (r.topics || []).join(' ')).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    list.sort(function (a, b) {
      if (state.sort === 'name') return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
      if (state.sort === 'updated') return new Date(b.pushed_at || 0) - new Date(a.pushed_at || 0);
      return (b.stargazers_count || 0) - (a.stargazers_count || 0) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
    return list;
  }

  function renderStats() {
    var stars = 0, langs = {};
    state.repos.forEach(function (r) {
      stars += r.stargazers_count || 0;
      if (r.language) langs[r.language] = true;
    });
    $('stat-projects').textContent = state.repos.length;
    $('stat-stars').textContent = state.offline ? '—' : stars;
    $('stat-langs').textContent = Object.keys(langs).length;
  }

  function render() {
    var grid = $('grid');
    var list = visibleRepos();
    grid.textContent = '';
    list.forEach(function (r, i) { grid.appendChild(buildCard(r, i)); });
    grid.setAttribute('aria-busy', 'false');
    $('empty').hidden = list.length > 0;
    $('projects-meta').textContent = state.offline
      ? 'Showing a saved list — live data is unavailable right now.'
      : list.length + ' of ' + state.repos.length + ' projects · live from GitHub';
  }

  function setCategory(cat, skipHash) {
    state.category = cat;
    var chips = document.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      var on = chips[i].getAttribute('data-category') === cat;
      chips[i].classList.toggle('is-active', on);
      chips[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    if (!skipHash) {
      try { history.replaceState(null, '', cat === 'All' ? location.pathname + '#projects' : '#cat=' + encodeURIComponent(cat)); } catch (e) {}
    }
    render();
  }

  function readHash() {
    var m = /^#cat=(.+)$/.exec(location.hash);
    if (!m) return;
    var cat = decodeURIComponent(m[1]);
    var chips = document.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].getAttribute('data-category') === cat) { state.category = cat; return; }
    }
  }

  function bindUI() {
    var chips = document.querySelectorAll('.chip');
    for (var i = 0; i < chips.length; i++) {
      chips[i].addEventListener('click', function (e) { setCategory(e.currentTarget.getAttribute('data-category')); });
    }
    $('search').addEventListener('input', function (e) { state.query = e.target.value; render(); });
    $('sort').addEventListener('change', function (e) { state.sort = e.target.value; render(); });

    var copyButtons = document.querySelectorAll('[data-copy]');
    for (var j = 0; j < copyButtons.length; j++) {
      copyButtons[j].addEventListener('click', function (e) {
        copyText(e.currentTarget.getAttribute('data-copy'), e.currentTarget);
      });
    }

    $('theme-toggle').addEventListener('click', function () {
      var root = document.documentElement;
      var next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('sn-theme', next); } catch (e) {}
    });

    document.addEventListener('keydown', function (e) {
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (e.key === '/' && tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') {
        e.preventDefault();
        $('search').focus();
      } else if (e.key === 'Escape' && document.activeElement === $('search')) {
        $('search').value = ''; state.query = ''; $('search').blur(); render();
      }
    });
  }

  function readCache() {
    try {
      var raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (raw && Array.isArray(raw.repos)) return raw;
    } catch (e) {}
    return null;
  }

  function applyRepos(repos, offline) {
    state.repos = repos.filter(function (r) {
      return !r.fork && EXCLUDE.indexOf(r.name.toLowerCase()) === -1;
    });
    state.offline = !!offline;
    renderStats();
    render();
  }

  function load() {
    var cached = readCache();
    if (cached && Date.now() - cached.t < CACHE_TTL) { applyRepos(cached.repos, false); return; }

    fetch(API, { headers: { Accept: 'application/vnd.github+json' } })
      .then(function (res) {
        if (!res.ok) throw new Error('GitHub API ' + res.status);
        return res.json();
      })
      .then(function (repos) {
        var slim = repos.map(function (r) {
          return {
            name: r.name, description: r.description, html_url: r.html_url, homepage: r.homepage,
            language: r.language, stargazers_count: r.stargazers_count, pushed_at: r.pushed_at,
            topics: r.topics || [], fork: r.fork
          };
        });
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ t: Date.now(), repos: slim })); } catch (e) {}
        applyRepos(slim, false);
      })
      .catch(function () {
        applyRepos(cached ? cached.repos : FALLBACK, true);
      });
  }

  readHash();
  bindUI();
  setCategory(state.category, true);
  load();
})();
