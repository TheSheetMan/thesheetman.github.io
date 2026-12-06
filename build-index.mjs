// Writes index.html from the sheets in each character folder, saves each
// character's portrait, and adds an "All sheets" link to every sheet's header.
// Usage: node build-index.mjs
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const root = import.meta.dirname
const HOME_TAB = '<a class="tab" href="../">All sheets</a>'
const NAV = '<nav class="tabs" aria-label="Sheets">'

function need(match, what, file) {
  if (!match) throw new Error(`${file}: ${what} not found`)
  return match
}

function escape(text) {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

function addHomeLink(file) {
  const html = readFileSync(file, 'utf8')
  if (html.includes(HOME_TAB)) return
  need(html.includes(NAV), 'the header tabs', file)
  writeFileSync(file, html.replace(NAV, NAV + HOME_TAB))
}

function readSheet(folder) {
  const file = join(root, folder, 'team-dps.html')
  const html = readFileSync(file, 'utf8')
  const name = need(html.match(/class="kicker">Team DPS · ([^<]+)</), 'the character', file)[1]
  const [, teams, date] = need(html.match(/class="sub">(\d+) teams? · ([^<]+)</), 'the team count', file)
  const dps = need(html.match(/class="figure">([\d,]+)<small>DPS/), 'the best DPS', file)[1]
  const pulls = need(html.match(/<b>(\d+)<\/b>pulls/), 'the best team pulls', file)[1]
  const hero = need(html.match(/<div class="hero">([\s\S]*?)<div class="figure">/), 'the best team', file)[1]
  const best = [...hero.matchAll(/aria-label="([^"]+)"/g)].map((m) => m[1])
  const portrait = need(
    html.match(new RegExp(`aria-label="${name} C\\d+"[^>]*><span class="pt-img (i\\d+)"`)),
    'the portrait',
    file,
  )[1]
  const png = need(
    html.match(new RegExp(`\\.${portrait}\\{background-image:url\\("data:image/png;base64,([^"]+)"`)),
    'the portrait image',
    file,
  )[1]
  writeFileSync(join(root, folder, 'portrait.png'), Buffer.from(png, 'base64'))
  addHomeLink(file)
  const pullFile = join(root, folder, 'pull-priority.html')
  const hasPulls = existsSync(pullFile)
  if (hasPulls) addHomeLink(pullFile)
  return { folder, name, teams, date, dps, pulls, best, hasPulls, time: Date.parse(date) || 0 }
}

const sheets = readdirSync(root)
  .filter((d) => !d.startsWith('.') && statSync(join(root, d)).isDirectory())
  .filter((d) => existsSync(join(root, d, 'team-dps.html')))
  .map(readSheet)
  .sort((a, b) => b.time - a.time || a.name.localeCompare(b.name))

const cards = sheets
  .map(
    (s) => `<article class="card">
  <img class="portrait" src="${s.folder}/portrait.png" alt="" width="96" height="96">
  <div class="body">
    <h2>${escape(s.name)}</h2>
    <p class="sub">${s.teams} teams · ${escape(s.date)}</p>
    <p class="best"><b>${s.dps}</b> DPS <span>best team, ${s.pulls} pulls</span></p>
    <p class="team">${s.best.map(escape).join(' · ')}</p>
    <div class="links"><a class="btn" href="${s.folder}/team-dps.html">Team DPS</a>${
      s.hasPulls ? `<a class="btn" href="${s.folder}/pull-priority.html">Pull priority</a>` : ''
    }</div>
  </div>
</article>`,
  )
  .join('\n')

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="description" content="Genshin Impact team DPS and pull priority sheets, one character at a time.">
<title>TheSheetMan</title>
<style>
:root{color-scheme:dark;--plane:#0b0c0f;--surface:#14161a;--raised:#1c1f25;--hover:#242832;--line:rgba(232,236,242,.08);--line-strong:rgba(232,236,242,.16);--text:#e9ecf1;--text-2:rgba(233,236,241,.64);--text-3:rgba(233,236,241,.42);--s1:#338ced;--s2:#e76624}
:root[data-theme=light]{color-scheme:light;--plane:#f4f5f7;--surface:#fff;--raised:#f0f2f5;--hover:#e7eaef;--line:rgba(12,16,24,.08);--line-strong:rgba(12,16,24,.16);--text:#151821;--text-2:#5a606c;--text-3:#8a909b;--s1:#257de0;--s2:#f47230}
*{box-sizing:border-box;min-width:0}
html{background:var(--plane)}
body{margin:0;color:var(--text);background:var(--plane);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--plane) 86%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.top-in{max-width:1120px;margin:0 auto;padding:10px 20px;display:flex;gap:14px;align-items:center}
.brand{display:flex;gap:8px;align-items:center;text-decoration:none;font-size:16px;white-space:nowrap;font-weight:500}
.brand b{font-weight:750}
.logo{width:24px;height:24px}
.theme{margin-left:auto;font:inherit;font-size:16px;line-height:1;color:var(--text);background:var(--surface);border:1px solid var(--line-strong);border-radius:8px;width:44px;height:40px;cursor:pointer}
main{max-width:1120px;margin:0 auto;padding:28px 20px 56px}
h1{font-size:clamp(28px,4vw,40px);line-height:1.1;margin:0;font-weight:720;letter-spacing:-.02em;text-wrap:balance}
.lead{color:var(--text-2);max-width:62ch;margin:10px 0 0}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,340px),1fr));gap:14px;margin-top:26px}
.card{display:flex;gap:16px;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:18px}
.portrait{width:96px;height:96px;border-radius:14px;background:linear-gradient(160deg,#6b4a2f,#b98142);flex:none}
h2{font-size:20px;margin:0;font-weight:700}
.sub{color:var(--text-3);font-size:13px;margin:2px 0 0}
.best{margin:10px 0 0;font-size:14px;color:var(--text-2)}
.best b{font-size:22px;color:var(--text);font-variant-numeric:tabular-nums;margin-right:2px}
.best span{display:block;font-size:13px}
.team{margin:6px 0 0;font-size:13px;color:var(--text-2)}
.links{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.btn{display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border-radius:10px;background:var(--raised);border:1px solid var(--line-strong);text-decoration:none;font-weight:600;font-size:14px}
.btn:hover{background:var(--hover)}
.btn:focus-visible,.theme:focus-visible{outline:2px solid var(--s1);outline-offset:2px}
.how{margin-top:40px;padding-top:18px;border-top:1px solid var(--line);color:var(--text-2);font-size:13.5px}
.how h2{font-size:15px;color:var(--text);margin-bottom:6px}
.how ul{margin:0;padding-left:18px}
footer{max-width:1120px;margin:0 auto;padding:0 20px 32px;color:var(--text-3);font-size:12.5px}
@media(max-width:420px){.card{flex-direction:column}.portrait{width:72px;height:72px}}
</style>
</head>
<body>
<header class="top"><div class="top-in">
<a class="brand" href="./"><svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2.5h9.5L19 7v14.5H5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14.5 2.5V7H19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><rect x="8" y="14" width="2.2" height="4.5" rx=".6" fill="var(--s1)"/><rect x="11" y="11.5" width="2.2" height="7" rx=".6" fill="var(--s1)"/><rect x="14" y="9" width="2.2" height="9.5" rx=".6" fill="var(--s2)"/></svg><span>The<b>Sheet</b>Man</span></a>
<button class="theme" type="button" data-theme-toggle aria-label="Switch light or dark theme">◐</button>
</div></header>
<main>
<h1>Team DPS and pull priority, one character at a time</h1>
<p class="lead">Every team a character can run, ranked by damage and by how many pulls it costs, and which constellations and signature weapons are worth pulling first.</p>
<section class="grid" aria-label="Sheets">
${cards}
</section>
<section class="how">
<h2>How the numbers are made</h2>
<ul>
<li>Every team is measured on the same account: the same artifacts for everyone, a bit above KQM standards, and 4★ weapons at R5.</li>
<li>Talents 10/10/10, and each team plays the rotation shown on its sheet.</li>
<li>Pulls: each limited 5★ copy (C0 = 1) and each signature weapon refinement.</li>
</ul>
</section>
</main>
<footer>TheSheetMan</footer>
<script>(function(){
var root=document.documentElement,key='sheetmanTheme';
function get(){try{return localStorage.getItem(key)}catch(e){return null}}
function set(v){try{localStorage.setItem(key,v)}catch(e){}}
var theme=get()||(window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches?'light':'dark');
root.setAttribute('data-theme',theme);
document.querySelector('[data-theme-toggle]').addEventListener('click',function(){theme=theme==='light'?'dark':'light';root.setAttribute('data-theme',theme);set(theme)});
})()</script>
</body>
</html>
`

writeFileSync(join(root, 'index.html'), page)
console.log(sheets.map((s) => `${s.folder}: ${s.name}, ${s.teams} teams, best ${s.dps} DPS at ${s.pulls} pulls`).join('\n'))
