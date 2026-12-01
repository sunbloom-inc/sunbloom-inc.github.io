// note の新着記事を読み込み、index.html のコラム欄と sitemap.xml・llms.txt を書きかえる。
// GitHub Actions から1時間ごとに動く（.github/workflows/note.yml）。
// note の ID は .github/workflows/note.yml の既定値（fair_bison2626）。リポジトリの変数 NOTE_USER を設定すればそちらが優先される。
import fs from 'node:fs';

const USER = process.env.NOTE_USER;
const SITE = 'https://misanburumu-alt.github.io/sunbloom-hp/';
const MAX = 6;

if (!USER) { console.log('NOTE_USER が未設定なので何もしません'); process.exit(0); }

const res = await fetch(`https://note.com/${encodeURIComponent(USER)}/rss`, { headers: { 'User-Agent': 'sunbloom-hp-updater' } });
if (!res.ok) { console.error('note の読み込みに失敗:', res.status); process.exit(1); }
const xml = await res.text();

const pick = (s, tag) => {
  const m = s.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`));
  return m ? m[1].replace(/^<!\[CDATA\[|\]\]>$/g, '').trim() : '';
};
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const plain = (html) => unesc(html).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, MAX).map(([, it]) => {
  const thumb = (it.match(/<media:thumbnail[^>]*>([^<]+)<\/media:thumbnail>/) || it.match(/<media:thumbnail[^>]*url="([^"]+)"/) || [])[1] || '';
  const d = new Date(pick(it, 'pubDate'));
  return {
    title: plain(pick(it, 'title')),
    link: plain(pick(it, 'link')),
    date: isNaN(d) ? '' : d.toISOString().slice(0, 10),
    desc: plain(pick(it, 'description')).replace(/続きをみる$/, "").slice(0, 120),
    thumb: thumb.trim(),
  };
}).filter((x) => x.title && /^https:\/\/note\.com\//.test(x.link));

const cards = items.length ? `    <div class="column-grid stagger">
${items.map((x) => `      <a class="col-card reveal" href="${esc(x.link)}" target="_blank" rel="noopener">
        <div class="thumb">${x.thumb ? `<img src="${esc(x.thumb)}" alt="" loading="lazy">` : ''}</div>
        <div class="body"><time datetime="${x.date}">${x.date.replace(/-/g, '.')}</time><h3>${esc(x.title)}</h3><p>${esc(x.desc)}</p></div>
      </a>`).join('\n')}
    </div>
    <div class="more reveal"><a class="btn dark" href="https://note.com/${esc(USER)}" target="_blank" rel="noopener">コラムをもっと読む（note）</a></div>
    <script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'ItemList', name: 'さんぶるーむ コラム',
      itemListElement: items.map((x, n) => ({ '@type': 'ListItem', position: n + 1, item: { '@type': 'BlogPosting', headline: x.title, url: x.link, datePublished: x.date, description: x.desc, ...(x.thumb ? { image: x.thumb } : {}), publisher: { '@id': SITE + '#org' } } })),
    })}</script>` : '    <div class="column-empty reveal">コラムは準備中です。</div>';

const html = fs.readFileSync('index.html', 'utf8');
const next = html.replace(/<!--NOTE:START-->[\s\S]*?<!--NOTE:END-->/, `<!--NOTE:START-->\n${cards}\n<!--NOTE:END-->`);

const llmsBase = fs.readFileSync('llms.txt', 'utf8').replace(/\n## コラム（note）[\s\S]*$/, '');
const llms = llmsBase.trimEnd() + (items.length ? `\n\n## コラム（note）\n${items.map((x) => `- [${x.title}](${x.link}) ${x.date}：${x.desc}`).join('\n')}\n` : '\n');

let changed = false;
if (next !== html) { fs.writeFileSync('index.html', next); changed = true; }
if (llms !== fs.readFileSync('llms.txt', 'utf8')) { fs.writeFileSync('llms.txt', llms); changed = true; }
if (changed) {
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync('sitemap.xml', fs.readFileSync('sitemap.xml', 'utf8').replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${today}</lastmod>`));
}
console.log(`${items.length} 件の記事を確認。変更 ${changed ? 'あり' : 'なし'}`);
