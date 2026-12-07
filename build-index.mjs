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

const metaOf = (html, name) => html.match(new RegExp(`<meta name="sheetman:${name}" content="([^"]*)"`))?.[1]

function imageOf(html, cls, file) {
  return need(
    html.match(new RegExp(`\\.${cls}\\{background-image:url\\("data:image/png;base64,([^"]+)"`)),
    'a portrait image',
    file,
  )[1]
}

function readSheet(folder) {
  const file = join(root, folder, 'team-dps.html')
  const html = readFileSync(file, 'utf8')
  const name = metaOf(html, 'character') ?? need(html.match(/class="kicker">Team DPS · ([^<]+)</), 'the character', file)[1]
  const role = metaOf(html, 'role')
  const [, teams, date] = need(html.match(/class="sub">(\d+) teams? · ([^<]+)</), 'the team count', file)
  const dps = need(html.match(/class="figure">([\d,]+)<small>DPS/), 'the best DPS', file)[1]
  const pulls = need(html.match(/<b>(\d+)<\/b>pulls/), 'the best team pulls', file)[1]
  const hero = need(html.match(/<div class="hero">([\s\S]*?)<div class="figure">/), 'the best team', file)[1]
  const best = [...hero.matchAll(/class="pt \w+ (r\d)"[^>]*aria-label="([^"]+)"[^>]*><span class="pt-img (i\d+)"/g)].map(
    ([, rarity, label, cls], i) => {
      writeFileSync(join(root, folder, `best-${i + 1}.png`), Buffer.from(imageOf(html, cls, file), 'base64'))
      const [, who, cons] = need(label.match(/^(.*) (C\d+)$/), 'a member', file)
      return { who, cons, rarity, src: `${folder}/best-${i + 1}.png` }
    },
  )
  const ladder = html.match(/Best team for each budget[\s\S]*?<span class="pulls"[^>]*>(\d+)<\/span>[\s\S]*?<span class="num"><b>([\d,]+)<\/b>/)
  const start = ladder ? { pulls: ladder[1], dps: ladder[2] } : undefined
  const portrait = need(
    html.match(new RegExp(`aria-label="${name} C\\d+"[^>]*><span class="pt-img (i\\d+)"`)),
    'the portrait',
    file,
  )[1]
  writeFileSync(join(root, folder, 'portrait.png'), Buffer.from(imageOf(html, portrait, file), 'base64'))
  addHomeLink(file)
  const pullFile = join(root, folder, 'pull-priority.html')
  const hasPulls = existsSync(pullFile)
  if (hasPulls) addHomeLink(pullFile)
  const takeFile = join(root, folder, 'takeaways.html')
  const hasTakeaways = existsSync(takeFile)
  if (hasTakeaways) addHomeLink(takeFile)
  return { folder, name, role, teams, date, dps, pulls, best, start, hasPulls, hasTakeaways, time: Date.parse(date) || 0 }
}

const sheets = readdirSync(root)
  .filter((d) => !d.startsWith('.') && statSync(join(root, d)).isDirectory())
  .filter((d) => existsSync(join(root, d, 'team-dps.html')))
  .map(readSheet)
const ROLES = ['DPS', 'Support']
const roleOrder = (role) => (role ? (ROLES.indexOf(role) + 1 || ROLES.length + 1) : 0)
const newest = new Map()
for (const s of sheets) newest.set(s.name, Math.max(s.time, newest.get(s.name) ?? 0))
sheets.sort(
  (a, b) =>
    newest.get(b.name) - newest.get(a.name) ||
    a.name.localeCompare(b.name) ||
    roleOrder(a.role) - roleOrder(b.role),
)

const cards = sheets
  .map(
    (s) => `<article class="card">
  <div class="head">
    <img class="portrait" src="${s.folder}/portrait.png" alt="" width="64" height="64">
    <div>
      <h2>${escape(s.name)}${s.role ? ` <span class="role">${escape(s.role)}</span>` : ''}</h2>
      <p class="sub">${s.teams} teams</p>
    </div>
  </div>
  <div class="best">
    <div class="row">
      <ul class="team" aria-label="${escape(s.best.map((m) => `${m.who} ${m.cons}`).join(', '))}">${s.best
        .map((m) => `<li class="pt ${m.rarity}" title="${escape(`${m.who} ${m.cons}`)}"><img src="${m.src}" alt="" width="44" height="44"><b>${m.cons}</b></li>`)
        .join('')}</ul>
      <p class="dps"><b>${s.dps}</b> DPS<span>${s.pulls} pulls</span></p>
    </div>
  </div>
  <div class="links"><a class="btn primary" href="${s.folder}/team-dps.html">Team DPS</a>${
    s.hasPulls ? `<a class="btn" href="${s.folder}/pull-priority.html">Pull priority</a>` : ''
  }${s.hasTakeaways ? `<a class="btn" href="${s.folder}/takeaways.html">Takeaways</a>` : ''}</div>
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
:root{color-scheme:dark;--plane:#0b0c0f;--surface:#14161a;--raised:#1c1f25;--hover:#242832;--line:rgba(232,236,242,.08);--line-strong:rgba(232,236,242,.16);--text:#e9ecf1;--text-2:rgba(233,236,241,.64);--text-3:rgba(233,236,241,.42);--s1:#338ced;--s2:#e76624;--on-s1:#fff;--r5:linear-gradient(160deg,#6b4a2f,#b98142);--r4:linear-gradient(160deg,#463a6b,#8d70c0);--r0:linear-gradient(160deg,#30343c,#4a505b)}
:root[data-theme=light]{color-scheme:light;--plane:#f4f5f7;--surface:#fff;--raised:#f0f2f5;--hover:#e7eaef;--line:rgba(12,16,24,.08);--line-strong:rgba(12,16,24,.16);--text:#151821;--text-2:#5a606c;--text-3:#8a909b;--s1:#257de0;--s2:#f47230;--on-s1:#fff;--r5:linear-gradient(160deg,#a36d3c,#d9a35c);--r4:linear-gradient(160deg,#6c5aa3,#a98ad8);--r0:linear-gradient(160deg,#8a909b,#b4bac4)}
*{box-sizing:border-box;min-width:0}
html{background:var(--plane)}
body{margin:0;color:var(--text);background:var(--plane);font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
a{color:inherit}
.top{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--plane) 86%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.top-in{max-width:1120px;margin:0 auto;padding:10px 20px;display:flex;gap:14px;align-items:center}
.brand{display:flex;gap:8px;align-items:center;text-decoration:none;font-size:16px;white-space:nowrap;font-weight:500}
.brand b{font-weight:750}
.logo{width:24px;height:24px}
.x{margin-left:auto;font-size:14px;font-weight:600;color:var(--text-2);text-decoration:none;padding:8px 4px}
.x:hover{color:var(--text)}
.x:focus-visible{outline:2px solid var(--s1);outline-offset:2px;border-radius:6px}
.theme{font:inherit;font-size:16px;line-height:1;color:var(--text);background:var(--surface);border:1px solid var(--line-strong);border-radius:8px;width:44px;height:40px;cursor:pointer}
main{max-width:1120px;margin:0 auto;padding:6px 20px 56px}
h1{font-size:clamp(28px,4vw,40px);line-height:1.1;margin:0;font-weight:720;letter-spacing:-.02em;text-wrap:balance}
.lead{color:var(--text-2);max-width:62ch;margin:10px 0 0}
.note{margin:14px 0 0;padding:12px 14px;border-radius:12px;background:var(--raised);border:1px solid var(--line);color:var(--text-2);font-size:13.5px;max-width:80ch}
.note b{color:var(--text)}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,380px),1fr));gap:16px;margin-top:18px}
.card{display:flex;flex-direction:column;gap:16px;background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:20px}
.head{display:flex;gap:14px;align-items:center}
.portrait{width:64px;height:64px;border-radius:16px;background:var(--r5);flex:none}
h2{font-size:22px;line-height:1.15;margin:0;font-weight:720;letter-spacing:-.01em;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.role{font-size:12px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--on-s1);background:var(--s1);border-radius:999px;padding:2px 9px}
.sub{color:var(--text-3);font-size:13px;margin:3px 0 0}
.best{background:var(--raised);border-radius:14px;padding:12px 14px}
.label{margin:0 0 8px;font-size:11.5px;font-weight:650;letter-spacing:.07em;text-transform:uppercase;color:var(--text-2)}
.row{display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap}
.team{display:flex;gap:6px;list-style:none;margin:0;padding:0}
.pt{position:relative;width:44px;height:44px;border-radius:12px;background:var(--r0)}
.pt.r5{background:var(--r5)}.pt.r4{background:var(--r4)}
.pt img{display:block;width:100%;height:100%;border-radius:12px}
.pt b{position:absolute;right:-4px;bottom:-4px;font-size:10px;line-height:1;font-weight:750;padding:3px 4px;border-radius:6px;background:var(--surface);color:var(--text);border:1px solid var(--line-strong)}
.dps{margin:0;text-align:right;color:var(--text-2);font-size:13px;line-height:1.2}
.dps b{font-size:26px;font-weight:760;color:var(--text);letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.dps span{display:block;margin-top:3px}
.from{margin:10px 0 0;font-size:13px;color:var(--text-2)}
.from b{color:var(--text);font-variant-numeric:tabular-nums}
.links{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:auto}
.links:has(>.primary:nth-last-child(3)){grid-template-columns:repeat(2,minmax(0,1fr))}
.links .primary:nth-last-child(3){grid-column:1/-1}
.btn{display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:0 14px;border-radius:10px;background:var(--raised);border:1px solid var(--line-strong);text-decoration:none;font-weight:650;font-size:14px}
.btn:hover{background:var(--hover)}
.btn.primary{background:var(--s1);border-color:var(--s1);color:var(--on-s1)}
.btn.primary:hover{filter:brightness(1.08)}
.btn:focus-visible,.theme:focus-visible{outline:2px solid var(--s1);outline-offset:2px}
.how{margin-top:40px;padding-top:18px;border-top:1px solid var(--line);color:var(--text-2);font-size:13.5px}
.how h2{font-size:15px;color:var(--text);margin-bottom:6px}
.how ul{margin:0;padding-left:18px}
footer{max-width:1120px;margin:0 auto;padding:0 20px 32px;color:var(--text-3);font-size:12.5px}
@media(max-width:420px){.card{padding:16px}.pt{width:40px;height:40px}.dps{text-align:left}.dps b{font-size:22px}.dps span{display:inline;margin-left:8px}}
</style>
</head>
<body>
<header class="top"><div class="top-in">
<a class="brand" href="./"><svg class="logo" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2.5h9.5L19 7v14.5H5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14.5 2.5V7H19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><rect x="8" y="14" width="2.2" height="4.5" rx=".6" fill="var(--s1)"/><rect x="11" y="11.5" width="2.2" height="7" rx=".6" fill="var(--s1)"/><rect x="14" y="9" width="2.2" height="9.5" rx=".6" fill="var(--s2)"/></svg><span>The<b>Sheet</b>Man</span></a>
<a class="x" href="https://x.com/TheSheitMan" rel="me noopener" target="_blank">@TheSheitMan</a>
<button class="theme" type="button" data-theme-toggle aria-label="Switch light or dark theme">◐</button>
</div></header>
<main>
<p class="note"><b>Heads up:</b> not every simulation uses the best possible rotation, weapons or artifacts for its team. The numbers are meant to give you an idea of how teams and pulls compare, not to be exact ceilings.</p>
<section class="grid" aria-label="Sheets">
${cards}
</section>
<section class="how">
<h2>How the numbers are made</h2>
<ul>
<li>Every team is measured on the same account: artifacts at KQM Standards roll values, the same pieces for everyone, and 4★ weapons at R5.</li>
<li>Talents 10/10/10, and each team plays the rotation shown on its sheet.</li>
<li>Pulls: each limited 5★ copy (C0 = 1) and each signature weapon refinement.</li>
</ul>
</section>
</main>
<footer>TheSheetMan · <a href="https://x.com/TheSheitMan" rel="noopener" target="_blank">@TheSheitMan</a> on X</footer>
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
