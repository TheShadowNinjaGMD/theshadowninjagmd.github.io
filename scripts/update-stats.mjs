// Writes data/stats.json from the GitHub API. Run by .github/workflows/stats.yml.
// A value that cannot be fetched keeps its previous figure instead of being blanked.
import { readFile, writeFile, mkdir } from 'node:fs/promises';

const USER = 'TheShadowNinjaGMD';
const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const OUT = process.env.STATS_OUT || 'data/stats.json';
const TOKEN = process.env.GITHUB_TOKEN;

async function api(path) {
  const res = await fetch(`${API}/${path}`, {
    headers: { Accept: 'application/vnd.github+json', ...(TOKEN && { Authorization: `Bearer ${TOKEN}` }) },
  });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  return { body: await res.json(), link: res.headers.get('link') || '' };
}

async function all(path) {
  const out = [];
  for (let page = 1; ; page++) {
    const { body, link } = await api(`${path}${path.includes('?') ? '&' : '?'}per_page=100&page=${page}`);
    out.push(...body);
    if (!link.includes('rel="next"')) return out;
  }
}

const previous = await readFile(OUT, 'utf8').then(JSON.parse).catch(() => ({ repos: [] }));
const list = await all(`users/${USER}/repos?type=owner`);   // a failure here stops the run
if (!list.length) throw new Error('GitHub returned no repositories; keeping the old snapshot.');

const repos = [];
for (const r of list.filter((r) => !r.fork && !r.private).sort((a, b) => a.name.localeCompare(b.name))) {
  const old = previous.repos.find((o) => o.name === r.name) || {};
  const repo = {
    name: r.name,
    description: r.description ?? old.description ?? null,
    html_url: r.html_url,
    homepage: r.homepage || old.homepage || null,
    language: r.language,
    stars: r.stargazers_count,
    forks: r.forks_count,
    pushedAt: r.pushed_at,
    fork: false,
    commits: old.commits ?? null,
    commitsAt: old.commitsAt ?? null,
    downloads: old.downloads ?? null,
    version: old.version ?? null,
  };
  try {
    const { body, link } = await api(`repos/${USER}/${r.name}/commits?per_page=1`);
    const last = /[?&]page=(\d+)>;\s*rel="last"/.exec(link);
    repo.commits = last ? Number(last[1]) : body.length;
    repo.commitsAt = r.pushed_at;
  } catch (e) { console.warn(e.message); }
  try {
    const releases = (await all(`repos/${USER}/${r.name}/releases`)).filter((x) => !x.draft);
    if (releases.length) {
      repo.version = releases.find((x) => !x.prerelease)?.tag_name ?? null;
      // Keep in step with app.js: update feeds and checksums are not downloads.
      repo.downloads = releases.flatMap((x) => x.assets)
        .filter((a) => !/\.(xml|sig|sha256|txt)$/i.test(a.name))
        .reduce((n, a) => n + a.download_count, 0);
    }
  } catch (e) { console.warn(e.message); }
  repos.push(repo);
}

// Leave the file alone (and make no commit) when nothing changed.
if (JSON.stringify(repos) === JSON.stringify(previous.repos)) {
  console.log('No change.');
} else {
  await mkdir(OUT.replace(/[^/]*$/, '') || '.', { recursive: true });
  await writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), repos }, null, 1) + '\n');
  console.log(`Wrote ${repos.length} repositories to ${OUT}.`);
}
