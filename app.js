(function () {
  'use strict';

  var USER = 'TheShadowNinjaGMD';
  var PAGES_BASE = 'https://' + USER.toLowerCase() + '.github.io/';
  var API = 'https://api.github.com/';
  var SNAPSHOT = 'data/stats.json';
  var CACHE_KEY = 'ap-stats-v1';
  // How long each kind of live data is trusted before it is fetched again.
  var LIST_TTL = 10 * 60 * 1000;
  var RELEASE_TTL = 60 * 60 * 1000;

  // The profile repo and this site's own repo are not projects.
  var EXCLUDE = [USER.toLowerCase(), USER.toLowerCase() + '.github.io'];

  // Mac apps that publish GitHub releases (downloads and version numbers).
  var RELEASE_REPOS = ['swiftnote', 'focus-shade', 'macclicker', 'remindersmenubar'];

  // Only casks whose download link works. SwiftNote's own tap carries the newest version.
  var BREW = {
    'swiftnote': 'brew install --cask TheShadowNinjaGMD/swiftnote/swiftnote',
    'focus-shade': 'brew install --cask theshadowninjagmd/tap/focus-shade',
    'macclicker': 'brew install --cask theshadowninjagmd/tap/macclicker'
  };

  // Each project's own icon, copied from its repo. Anything not listed shows its first letter.
  var ICONS = {
    '.github': 'icons/github.svg',
    'aim-trainer': 'icons/aim-trainer.svg',
    'aios': 'icons/aios.svg',
    'chess-analysis-extension': 'icons/chess-analysis-extension.png',
    'chess-cheat-check': 'icons/chess-sus.svg',
    'chess-sus': 'icons/chess-sus.svg',
    'chesscheatcheck': 'icons/chess-sus.svg',
    'claude-upgrade-marketplace': 'icons/claude-upgrade-marketplace.svg',
    'cobra-chess': 'icons/cobra-chess.svg',
    'cps-test': 'icons/cps-test.svg',
    'drawtosolve': 'icons/drawtosolve.svg',
    'focus-shade': 'icons/focus-shade.png',
    'fair-play-check': 'icons/chess-sus.svg',
    'homebrew-swiftnote': 'icons/homebrew-swiftnote.svg',
    'homebrew-tap': 'icons/homebrew-tap.svg',
    'macclicker': 'icons/macclicker.png',
    'odds': 'icons/odds.png',
    'quickmoji': 'icons/quickmoji.png',
    'paste-image-to-download': 'icons/paste-image-to-download.svg',
    'project-updates': 'icons/project-updates.svg',
    'reaction-test': 'icons/reaction-test.svg',
    'remindersmenubar': 'icons/remindersmenubar.png',
    'snip': 'icons/snip.png',
    'swiftnote': 'icons/swiftnote.png',
    'timely.app': 'icons/timely.svg',
    'timelyv2': 'icons/timelyv2.png',
    'tuner': 'icons/tuner.svg',
    'typing-test': 'icons/typing-test.svg',
    'unfurl': 'icons/unfurl.png',
    'wordle': 'icons/wordle.svg'
  };

  var CATEGORY_MAP = {
    'swiftnote': 'macOS Swift Apps',
    'focus-shade': 'macOS Swift Apps',
    'macclicker': 'macOS Swift Apps',
    'unfurl': 'macOS Swift Apps',
    'remindersmenubar': 'macOS Swift Apps',
    'wordle': 'Web Games & Testers',
    'odds': 'Web Games & Testers',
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
    'project-updates': 'Productivity',
    'drawtosolve': 'Productivity'
  };

  // Repos that serve a playable page from GitHub Pages.
  var DEMOS = ['cobra-chess', 'timely.app', 'timelyv2', 'wordle', 'odds', 'aim-trainer', 'typing-test', 'paste-image-to-download'];

  function hasDemo(repo) {
    var home = (repo.homepage || '').toLowerCase();
    var key = repo.name.toLowerCase();
    return DEMOS.indexOf(key) !== -1 || (key !== 'swiftnote' && home.indexOf(PAGES_BASE) === 0);
  }

  var LANG_COLORS = {
    'Swift': '#f05138', 'JavaScript': '#f1e05a', 'TypeScript': '#3178c6', 'HTML': '#e34c26',
    'CSS': '#7d57c1', 'Python': '#3572a5', 'Shell': '#89e051', 'Ruby': '#cc342d', 'Objective-C': '#438eff'
  };

  var state = { repos: [], category: 'All', query: '', sort: 'stars' };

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

  function buildIcon(repo) {
    var src = ICONS[repo.name.toLowerCase()];
    if (!src) {
      var letter = el('span', 'app-icon letter', repo.name.charAt(0).toUpperCase());
      letter.setAttribute('aria-hidden', 'true');
      return letter;
    }
    var img = el('img', 'app-icon');
    img.src = src; img.alt = ''; img.width = 56; img.height = 56;
    return img;
  }

  function link(text, href) {
    var a = el('a', null, text);
    a.href = href; a.rel = 'noopener';
    return a;
  }

  // Same shape as the SwiftNote card at the top: icon, name, one line. The whole card is a link.
  function buildCard(repo) {
    var key = repo.name.toLowerCase();
    var card = el('article', 'card');
    var demo = hasDemo(repo) ? PAGES_BASE + repo.name + '/' : '';
    var website = repo.name === 'SwiftNote' ? PAGES_BASE + 'SwiftNote/' : repo.homepage;
    if (demo || !(website && /^(https?:\/\/|\/)/.test(website))) website = '';

    card.appendChild(buildIcon(repo));
    var body = el('div', 'card-body');
    var h = el('h3', 'card-title');
    var title = link(repo.name, demo || website || repo.html_url);
    title.className = 'stretched';
    h.appendChild(title);
    body.appendChild(h);
    body.appendChild(el('p', 'card-desc', repo.description || 'No description yet.'));

    var meta = el('div', 'card-meta');
    if (repo.language) {
      var lang = el('span', 'lang');
      var dot = el('span', 'dot');
      dot.style.setProperty('--lang', LANG_COLORS[repo.language] || '#8b949e');
      lang.appendChild(dot);
      lang.appendChild(document.createTextNode(repo.language));
      meta.appendChild(lang);
    }
    if (isNum(repo.stars)) meta.appendChild(el('span', 'stars', '★ ' + fmt(repo.stars)));
    repoNumbers(repo).forEach(function (n) { meta.appendChild(el('span', null, n)); });
    if (repo.pushedAt) meta.appendChild(el('span', null, 'Updated ' + relTime(repo.pushedAt)));
    body.appendChild(meta);

    var actions = el('div', 'actions');
    if (demo) actions.appendChild(link('Live demo', demo));
    if (website) actions.appendChild(link('Website', website));
    actions.appendChild(link('Source', repo.html_url));
    var cmd = BREW[key];
    if (cmd) {
      var btn = el('button', 'linkbtn', 'Copy brew command');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Copy install command for ' + repo.name);
      btn.addEventListener('click', function () { copyText(cmd, btn); });
      actions.appendChild(btn);
    }
    body.appendChild(actions);
    card.appendChild(body);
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
      if (state.sort === 'updated') return new Date(b.pushedAt || 0) - new Date(a.pushedAt || 0);
      return (b.stars || 0) - (a.stars || 0) || a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
    return list;
  }

  function isNum(n) { return typeof n === 'number' && isFinite(n); }
  function fmt(n) { return n.toLocaleString('en'); }
  function plural(n, word) { return fmt(n) + ' ' + word + (n === 1 ? '' : 's'); }

  function repoNumbers(r) {
    var out = [];
    if (r.version) out.push(r.version);
    if (isNum(r.downloads)) out.push(plural(r.downloads, 'download'));
    if (r.forks) out.push(plural(r.forks, 'fork'));
    if (isNum(r.commits)) out.push(plural(r.commits, 'commit'));
    return out;
  }

  // A total is only shown when every repo it covers has a value, so it is never an undercount.
  function total(list, key) {
    if (!list.length || !list.every(function (r) { return isNum(r[key]); })) return '—';
    return fmt(list.reduce(function (s, r) { return s + r[key]; }, 0));
  }

  function hasReleases(r) {
    return RELEASE_REPOS.indexOf(r.name.toLowerCase()) !== -1 || !!r.version;
  }

  function renderStats() {
    var langs = {};
    state.repos.forEach(function (r) { if (r.language) langs[r.language] = true; });
    $('stat-projects').textContent = state.repos.length || '—';
    $('stat-stars').textContent = total(state.repos, 'stars');
    $('stat-forks').textContent = total(state.repos, 'forks');
    $('stat-downloads').textContent = total(state.repos.filter(hasReleases), 'downloads');
    $('stat-commits').textContent = total(state.repos, 'commits');
    $('stat-langs').textContent = Object.keys(langs).length || '—';
  }

  function render() {
    var grid = $('grid');
    if (!state.repos.length && !state.loaded) return;   // keep the placeholders
    var list = visibleRepos();
    grid.textContent = '';
    list.forEach(function (r) { grid.appendChild(buildCard(r)); });
    grid.setAttribute('aria-busy', 'false');
    $('empty').hidden = list.length > 0 || !state.repos.length;
    $('projects-meta').textContent = state.repos.length ? list.length + ' of ' + state.repos.length + ' projects' : '';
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

  /* ---------- Data: saved snapshot -> browser cache -> live GitHub API ---------- */

  var store = { listAt: 0, liveAt: 0, releaseAt: {}, repos: [], blockedUntil: 0 };
  var busy = false;
  var problem = '';   // '', 'rate' or 'network'

  function find(list, name) {
    for (var i = 0; i < list.length; i++) if (list[i].name === name) return list[i];
    return null;
  }

  function readCache() {
    try {
      var raw = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (raw && Array.isArray(raw.repos)) {
        raw.releaseAt = raw.releaseAt || {};
        return raw;
      }
    } catch (e) {}
    return null;
  }

  function saveCache() {
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(store)); } catch (e) {}
  }

  // Take `newer` as the truth and fill anything it does not know from `older`.
  function fill(newer, older) {
    return newer.map(function (n) {
      var o = find(older, n.name), out = {}, k;
      if (o) for (k in o) out[k] = o[k];
      for (k in n) if (n[k] !== null && n[k] !== undefined) out[k] = n[k];
      return out;
    });
  }

  function publish() {
    state.loaded = state.loaded || store.repos.length > 0 || !busy;
    state.repos = store.repos.filter(function (r) {
      return !r.fork && EXCLUDE.indexOf(r.name.toLowerCase()) === -1;
    });
    renderStats();
    render();
    renderFreshness();
  }

  function renderFreshness() {
    var when = store.listAt ? relTime(new Date(store.listAt).toISOString()) : '';
    var text;
    if (busy) text = 'Checking GitHub…';
    else if (!store.repos.length) text = 'Stats are unavailable right now.';
    else if (problem === 'rate') text = 'GitHub’s hourly limit is reached. Showing saved stats from ' + when + '.';
    else if (problem === 'network') text = 'Couldn’t reach GitHub. Showing saved stats from ' + when + '.';
    else if (Date.now() - store.liveAt < LIST_TTL) text = 'Live from GitHub · checked ' + when;
    else text = 'Saved stats from ' + when;
    $('freshness').textContent = text;
    $('refresh').disabled = busy || Date.now() < store.blockedUntil;
  }

  function api(path) {
    if (Date.now() < store.blockedUntil) return Promise.reject({ rate: true });
    return fetch(API + path, { headers: { Accept: 'application/vnd.github+json' } }).then(function (res) {
      var left = res.headers.get('x-ratelimit-remaining');
      if ((res.status === 403 || res.status === 429) && (left === '0' || res.status === 429 || res.headers.get('retry-after'))) {
        var reset = Number(res.headers.get('x-ratelimit-reset')) * 1000;
        var wait = Number(res.headers.get('retry-after')) * 1000;
        store.blockedUntil = wait ? Date.now() + wait : (reset > Date.now() ? reset : Date.now() + 15 * 60 * 1000);
        saveCache();
        throw { rate: true };
      }
      if (!res.ok) throw { status: res.status };
      return res.json().then(function (body) { return { body: body, link: res.headers.get('link') || '' }; });
    });
  }

  function fail(err) { problem = err && err.rate ? 'rate' : (problem || 'network'); }

  function refreshList() {
    return api('users/' + USER + '/repos?per_page=100&type=owner').then(function (res) {
      var live = res.body.map(function (r) {
        return {
          name: r.name, description: r.description, html_url: r.html_url, homepage: r.homepage,
          language: r.language, stars: r.stargazers_count, forks: r.forks_count,
          pushedAt: r.pushed_at, fork: r.fork
        };
      });
      // The live list decides which repos exist; deleted or renamed ones drop out.
      store.repos = fill(live, store.repos);
      store.listAt = store.liveAt = Date.now();
    });
  }

  function refreshReleases(r) {
    return api('repos/' + USER + '/' + r.name + '/releases?per_page=100').then(function (res) {
      var downloads = 0, version = null;
      res.body.forEach(function (rel) {
        if (rel.draft) return;
        if (!version && !rel.prerelease) version = rel.tag_name;
        (rel.assets || []).forEach(function (a) {
          // The Sparkle update feed is polled by installed apps; it is not a download.
          if (!/\.(xml|sig|sha256|txt)$/i.test(a.name)) downloads += a.download_count || 0;
        });
      });
      r.downloads = downloads;
      r.version = version;
      store.releaseAt[r.name] = Date.now();
    });
  }

  // One commit per page, so the last page number is the commit count.
  function refreshCommits(r) {
    var pushed = r.pushedAt;
    return api('repos/' + USER + '/' + r.name + '/commits?per_page=1').then(function (res) {
      var last = /[?&]page=(\d+)>;\s*rel="last"/.exec(res.link);
      r.commits = last ? Number(last[1]) : res.body.length;
      r.commitsAt = pushed;
    });
  }

  function refresh(force) {
    if (busy) return;
    if (Date.now() < store.blockedUntil) { problem = 'rate'; renderFreshness(); return; }
    var now = Date.now();
    // Only this browser's own last check counts: a fresh snapshot is still not live.
    var needList = force || now - store.liveAt >= LIST_TTL;
    busy = true;
    problem = '';
    renderFreshness();

    (needList ? refreshList() : Promise.resolve())
      .then(function () {
        saveCache();
        publish();
        var jobs = [];
        store.repos.forEach(function (r) {
          if (r.fork || EXCLUDE.indexOf(r.name.toLowerCase()) !== -1) return;
          if (hasReleases(r) && (force || now - (store.releaseAt[r.name] || 0) >= RELEASE_TTL)) {
            jobs.push(function () { return refreshReleases(r); });
          }
          // Commit counts only change after a push, so unchanged repos cost no request.
          if (!isNum(r.commits) || r.commitsAt !== r.pushedAt) jobs.push(function () { return refreshCommits(r); });
        });
        return jobs.reduce(function (chain, job) {
          return chain.then(job).catch(fail);
        }, Promise.resolve());
      })
      .catch(fail)
      .then(function () {
        busy = false;
        saveCache();
        publish();
      });
  }

  function loadSnapshot() {
    return fetch(SNAPSHOT, { cache: 'no-cache' })
      .then(function (res) { return res.ok ? res.json() : null; })
      .catch(function () { return null; });
  }

  function load() {
    var cached = readCache();
    if (cached) { store = cached; publish(); }

    loadSnapshot().then(function (snap) {
      if (snap && Array.isArray(snap.repos)) {
        var at = Date.parse(snap.generatedAt) || 0;
        if (at > store.listAt) {
          store.repos = fill(snap.repos, store.repos);
          store.listAt = at;
          // The snapshot's release figures are as fresh as the snapshot itself.
          snap.repos.forEach(function (r) {
            if (isNum(r.downloads)) store.releaseAt[r.name] = Math.max(at, store.releaseAt[r.name] || 0);
          });
        } else {
          store.repos = fill(store.repos, snap.repos);
        }
        publish();
      }
      refresh(false);
    });

    $('refresh').addEventListener('click', function () { refresh(true); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(false); });
    setInterval(function () { if (!document.hidden) refresh(false); else renderFreshness(); }, 60 * 1000);
  }

  readHash();
  bindUI();
  setCategory(state.category, true);
  load();
})();
