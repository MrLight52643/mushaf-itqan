'use strict';
const $ = id => document.getElementById(id);
const N = 604, KEY = 'itqan.v1';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ar = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const src = p => `pages/${String(p).padStart(3, '0')}.webp`;

/* ---------- Données ---------- */
// rec : { page : { "AAAA-MM-JJ" : nombre de fautes } }
// Limites hautes de : très bien, bien, moyen, non acquis (au-delà : mauvais), en total de fautes par partie
const LIM = { page: [0, 2, 5, 9], rub: [1, 4, 9, 16], nisf: [2, 7, 16, 30], hizb: [3, 12, 28, 50], juz: [5, 20, 50, 90], quart: [30, 130, 350, 650], tiers: [40, 175, 470, 870] };
const limOk = t => Array.isArray(t) && t.length === 4 && t.every(n => Number.isInteger(n) && n >= 0 && n <= 99999) && t[0] < t[1] && t[1] < t[2] && t[2] < t[3];
const blank = () => ({ v: 1, app: 'mushaf-itqan', rec: {}, marks: [], set: { lim: Object.fromEntries(Object.entries(LIM).map(([k, t]) => [k, [...t]])), basis: 'last', theme: 'sable', def: 'ok' }, pos: 1, saved: null });
const isDay = d => /^\d{4}-\d\d-\d\d$/.test(d);
// Ne garde que des valeurs valides : sert au chargement comme à l'import.
function clean(o) {
  const b = blank();
  if (!o || typeof o !== 'object' || typeof o.rec !== 'object' || !o.rec) return null;
  for (const p in o.rec) {
    if (!(Number.isInteger(+p) && +p >= 1 && +p <= N)) continue;
    for (const d in o.rec[p]) { const n = o.rec[p][d]; if (isDay(d) && Number.isInteger(n) && n >= 0) (b.rec[+p] ||= {})[d] = n; }
  }
  if (Array.isArray(o.marks)) b.marks = [...new Set(o.marks.filter(p => Number.isInteger(p) && p >= 1 && p <= N))];
  const s = o.set || {};
  if (Array.isArray(s.thr) && limOk([0, ...s.thr])) b.set.lim.page = [0, ...s.thr];   // ancien format
  for (const k in LIM) if (limOk(s.lim?.[k])) b.set.lim[k] = [...s.lim[k]];
  if (['last', 'avg3', 'sum'].includes(s.basis)) b.set.basis = s.basis;
  if (['sable', 'nuit'].includes(s.theme)) b.set.theme = s.theme;
  if (['ok', 'none'].includes(s.def)) b.set.def = s.def;
  if (Number.isInteger(o.pos) && o.pos >= 1 && o.pos <= N) b.pos = o.pos;
  if (typeof o.saved === 'string' && isDay(o.saved)) b.saved = o.saved;
  return b;
}
let db;
try { db = clean(JSON.parse(localStorage.getItem(KEY))) || blank(); } catch { db = blank(); }
let warned = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch { if (!warned) { warned = true; toast("Enregistrement impossible sur cet appareil. Exporte tes données."); } }
}
function today() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
const fdate = (d, y) => new Date(d + 'T12:00').toLocaleDateString('fr-FR', y ? { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' });
const f1 = x => x.toLocaleString('fr-FR', { maximumFractionDigits: 1 });
const pl = (n, w) => `${n} ${w}${n > 1 ? 's' : ''}`;

/* ---------- Découpage du Coran ---------- */
const lastIdx = (a, p) => { let i = 0; while (i + 1 < a.length && a[i + 1] <= p) i++; return i; };
const SUR = SURAHS.map(s => s[0]);
const surahAt = p => lastIdx(SUR, p);
// Une page appartient au rub qui commence dessus, sinon au rub en cours : aucune page n'est comptée deux fois.
function units(size) {
  const out = [];
  for (let i = 0; i < 240; i += size) out.push([RUBS[i], i + size < 240 ? RUBS[i + size] - 1 : N]);
  return out;
}
const KINDS = {
  page: { t: 'Page' }, rub: { t: 'Rub', n: 1, f: i => `Rub ${i % 4 + 1} · Hizb ${(i >> 2) + 1}` },
  nisf: { t: 'Nisf', n: 2, f: i => `Nisf ${i % 2 + 1} · Hizb ${(i >> 1) + 1}` }, hizb: { t: 'Hizb', n: 4, f: i => `Hizb ${i + 1}` },
  juz: { t: 'Juz', n: 8, f: i => `Juz ${i + 1}` },
  quart: { t: 'Quart', n: 60, f: i => ['1er', '2e', '3e', '4e'][i] + ' quart du Coran' }, tiers: { t: 'Tiers', n: 80, f: i => ['1er', '2e', '3e'][i] + ' tiers du Coran' }
};
for (const k in KINDS) if (KINDS[k].n) KINDS[k].u = units(KINDS[k].n);
const JUZ = KINDS.juz.u.map(u => u[0]);

/* ---------- Maîtrise ---------- */
const days = p => Object.keys(db.rec[p] || {}).sort();
function score(p) {
  const r = db.rec[p], d = days(p);
  if (!d.length) return db.set.def === 'ok' ? 0 : null;   // page jamais notée : sans faute par défaut
  if (db.set.basis === 'sum') return d.reduce((s, k) => s + r[k], 0);
  const l = db.set.basis === 'avg3' ? d.slice(-3) : d.slice(-1);
  return l.reduce((s, k) => s + r[k], 0) / l.length;
}
const level = (v, k = 'page') => { if (v === null) return 'n'; const i = db.set.lim[k].findIndex(m => v <= m); return i < 0 ? 4 : i; };
const NAMES = ['Très bien', 'Bien', 'Moyen', 'Non acquis', 'Mauvais'];
const range = (i, k) => { const t = db.set.lim[k]; if (i === 4) return `${t[3] + 1} et plus`; const a = i ? t[i - 1] + 1 : 0; return a === t[i] ? `${a}` : `${a} à ${t[i]}`; };
function stats([a, b]) {
  let n = 0, s = 0, noted = 0; const lv = [];
  for (let p = a; p <= b; p++) { const v = score(p); if (db.rec[p]) noted++; lv.push(level(v)); if (v !== null) { n++; s += v; } }
  s = Math.round(s * 100) / 100;
  return { n, noted, tot: b - a + 1, sum: n ? s : null, avg: n ? s / n : null, full: n === b - a + 1, lv };
}
// Partie incomplète : le total est provisoire, la couleur reste en contour.
const chip = (s, k) => `<span class="chip ${s.n && !s.full ? 'part b' + level(s.sum, k) : 'c' + level(s.sum, k)}">${s.n ? f1(s.sum) : '–'}</span>`;

/* ---------- Lecteur ---------- */
const book = $('book');
let two = null, slots = [], cur = db.pos, idx = -1, lock = false;
const slotOf = p => two ? (p - 1) >> 1 : p - 1;
const pagesOf = i => two ? [2 * i + 1, 2 * i + 2] : [i + 1];
function layout() {
  const w = innerWidth > innerHeight && innerWidth >= 900;
  if (w !== two) {
    two = w; idx = -1;
    book.innerHTML = '<div class="spread"></div>'.repeat(two ? N / 2 : N);
    slots = [...book.children];
  }
  jump(cur);
}
function jump(p) {
  cur = Math.min(N, Math.max(1, p)); lock = true;
  book.scrollLeft = -slotOf(cur) * book.clientWidth;
  show(slotOf(cur));
  requestAnimationFrame(() => { lock = false; });
}
function show(i) {
  if (i === idx) return;
  idx = i;
  slots.forEach((s, k) => { if (Math.abs(k - i) > 2 && s.firstChild) s.innerHTML = ''; });
  for (const k of [i, i + 1, i - 1, i + 2, i - 2]) if (slots[k] && !slots[k].firstChild) fill(k);
  if (!pagesOf(i).includes(cur)) cur = pagesOf(i)[0];
  db.pos = cur; save(); bar();
}
function fill(k) {
  slots[k].innerHTML = pagesOf(k).map(p => `<article class="pg" data-p="${p}"><div class="im"><img src="${src(p)}" alt="Page ${p}, sourate ${esc(SURAHS[surahAt(p)][1])}" draggable="false"></div><div class="ft"></div></article>`).join('');
  slots[k].querySelectorAll('.pg').forEach(e => foot(e));
  slots[k].querySelectorAll('img').forEach(im => im.onerror = () => { im.parentNode.innerHTML = '<p class="err">Page pas encore téléchargée. Connecte-toi à Internet pour la charger.</p>'; });
}
function foot(el) {
  const p = +el.dataset.p, t = today(), r = db.rec[p] || {}, n = r[t], has = n !== undefined;
  const old = days(p).filter(d => d !== t).pop();
  const zero = !has && score(p) === 0;   // déjà « sans faute » : on affiche 0. Sinon il faut confirmer, pour ne pas effacer d'anciennes fautes.
  el.querySelector('.ft').innerHTML =
    `<div class="prev">${old ? `<i class="c${level(r[old])}"></i>${pl(r[old], 'faute')}<br>le ${fdate(old)}` : ''}</div>
     <div class="cnt"><button class="b minus" data-a="-" ${has ? '' : 'disabled'} aria-label="Retirer une faute, page ${p}"><svg width="26" height="26" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 12h14"/></svg></button>
     <button class="val ${has ? 'on c' + level(n) : zero ? 'on c0' : ''}" data-a="0" aria-label="${has ? pl(n, 'faute') : zero ? '0 faute' : 'Marquer sans faute'}, page ${p}">${has ? n : zero ? 0 : '<small>sans<br>faute</small>'}</button>
     <button class="b" data-a="+" aria-label="Ajouter une faute, page ${p}"><svg width="26" height="26" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg></button></div>
     <div class="num">${ar(p)}</div>`;
}
const feet = () => book.querySelectorAll('.pg').forEach(foot);
function count(p, a) {
  const t = today(), r = db.rec[p] ||= {}, n = r[t];
  if (a === '+') r[t] = (n ?? 0) + 1;
  else if (a === '0') { if (n === undefined) r[t] = 0; }
  else if (n > 0) r[t] = n - 1;
  else delete r[t];              // « − » à zéro : annule l'évaluation du jour
  if (!Object.keys(r).length) delete db.rec[p];
  save();
}
book.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (b) { const el = b.closest('.pg'); count(+el.dataset.p, b.dataset.a); foot(el); return; }
  if (e.target.closest('.ft')) return;
  $('bar').classList.toggle('off');
});
book.addEventListener('scroll', () => {
  if (lock || !book.clientWidth) return;
  const i = Math.round(Math.abs(book.scrollLeft) / book.clientWidth);
  if (i !== idx && slots[i]) { cur = pagesOf(i)[0]; show(i); }
}, { passive: true });
addEventListener('resize', layout);
addEventListener('keydown', e => {
  if (!$('dash').hidden || !$('veil').hidden || e.target.tagName === 'INPUT') return;
  if (e.key === 'ArrowLeft') jump(cur + (two ? 2 : 1)); else if (e.key === 'ArrowRight') jump(cur - (two ? 2 : 1));
});

/* ---------- Barre ---------- */
function bar() {
  const ps = pagesOf(idx), l = ps[ps.length - 1];
  $('jz').textContent = `Juz ${lastIdx(JUZ, l) + 1}`;
  $('pg').textContent = ps.join(' – ');
  $('su').textContent = SURAHS[surahAt(l)][1];
  const on = ps.some(p => db.marks.includes(p));
  $('bm').classList.toggle('on', on); $('bm').setAttribute('aria-pressed', on);
}
$('bm').onclick = () => {
  const ps = pagesOf(idx), on = ps.some(p => db.marks.includes(p));
  db.marks = db.marks.filter(p => !ps.includes(p)); if (!on) db.marks.unshift(cur);
  save(); bar(); toast(on ? 'Signet retiré' : `Signet ajouté, page ${cur}`);
};

/* ---------- Panneaux ---------- */
function open(id) { close(); $(id).hidden = false; $('veil').hidden = false; }
function close() { $('list').hidden = $('set').hidden = $('veil').hidden = true; document.activeElement?.blur?.(); }
$('veil').onclick = close;
let ltab = 's';
function list(t) {
  if (t) ltab = t;
  $('ltab').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === ltab));
  const l = pagesOf(idx).at(-1), B = $('lbody');
  const row = (p, a, b, on) => `<button class="row ${on ? 'cur' : ''}" data-go="${p}"><span class="g">${a}</span><span class="r">${b}</span></button>`;
  B.innerHTML = ltab === 's' ? SURAHS.map((s, i) => row(s[0], `${i + 1}. ${esc(s[1])}<small><bdi>${esc(s[2])}</bdi> · <bdi>${s[3]} versets</bdi></small>`, s[0], i === surahAt(l))).join('')
    : ltab === 'j' ? JUZ.map((p, i) => row(p, `Juz ${i + 1}<small>${esc(SURAHS[surahAt(p)][1])}</small>`, p, i === lastIdx(JUZ, l))).join('')
    : db.marks.length ? db.marks.map(p => row(p, `Page ${p}<small>${esc(SURAHS[surahAt(p)][1])} · Juz ${lastIdx(JUZ, p) + 1}</small>`, '')).join('')
    : '<div class="sec"><p>Aucun signet. Touche l’icône de signet en haut du mushaf pour garder une page.</p></div>';
  const c = B.querySelector('.cur'); B.scrollTop = c ? c.offsetTop - B.offsetTop - 120 : 0;
}
$('li').onclick = $('su').onclick = () => { open('list'); list('s'); };
$('jz').onclick = () => { open('list'); list('j'); };
$('pg').onclick = () => { open('list'); list(); $('goto').value = ''; $('goto').focus(); };
$('ltab').onclick = e => e.target.dataset.t && list(e.target.dataset.t);
$('lbody').onclick = e => { const b = e.target.closest('[data-go]'); if (b) { close(); jump(+b.dataset.go); } };
$('goto').onkeydown = e => {
  if (e.key !== 'Enter') return;
  const p = +e.target.value; if (Number.isInteger(p) && p >= 1 && p <= N) { close(); jump(p); } else toast('Entre un numéro entre 1 et 604');
};

/* ---------- Paramètres ---------- */
const APK = window.ItqanApp;   // présent seulement dans l'application Android
let off = { n: APK ? N : 0, run: false, wait: 0, err: '' };
let ek = 'page';   // découpage en cours de réglage
const WHAT = { page: 'une page', rub: 'un rub', nisf: 'un nisf', hizb: 'un hizb', juz: 'un juz', quart: 'un quart du Coran', tiers: 'un tiers du Coran' };
const step = k => ({ juz: 5, quart: 10, tiers: 10 }[k] || 1);
function editor(k) {
  return `<p>Total de fautes sur ${WHAT[k]}. Touche un nombre pour le saisir.</p>` + NAMES.map((n, i) => `<div class="thr"><i class="c${i}"></i><span>${n}<br><small style="color:var(--dim)">${range(i, k)}</small></span>${i < 4 ? `<button data-th="${i}" data-k="${k}" data-d="-1" aria-label="Baisser la limite, ${n}">−</button><input type="text" inputmode="numeric" data-in="${i}" data-k="${k}" value="${db.set.lim[k][i]}" aria-label="Maximum pour ${n}"><button data-th="${i}" data-k="${k}" data-d="1" aria-label="Augmenter la limite, ${n}">+</button>` : ''}</div>`).join('')
    + (String(db.set.lim[k]) === String(LIM[k]) ? '' : `<button class="btn" data-rz="${k}">Revenir aux valeurs de départ</button>`);
}
function setLimit(k, i, v) {
  if (!Number.isInteger(v) || v < i || v > 90000) { toast(`Entre un nombre à partir de ${i}`); return; }
  const t = [...db.set.lim[k]]; t[i] = v;                  // les limites voisines suivent pour rester dans l’ordre
  for (let a = i + 1; a < 4; a++) t[a] = Math.max(t[a], t[a - 1] + 1);
  for (let a = i - 1; a >= 0; a--) t[a] = Math.min(t[a], t[a + 1] - 1);
  db.set.lim[k] = t; save();
}
// Renvoie vrai si le clic concernait les seuils
function limitClick(b) {
  const k = b.dataset.k;
  if (b.dataset.th) { const i = +b.dataset.th; setLimit(k, i, Math.max(i, db.set.lim[k][i] + b.dataset.d * step(k))); return true; }
  if (b.dataset.rz) { db.set.lim[b.dataset.rz] = [...LIM[b.dataset.rz]]; save(); return true; }
}
function limitSheet() {
  sheet(`<div class="hd"><span><b>Couleurs : ${KINDS[kind].t}</b><small>Chaque découpage a ses propres limites</small></span><button class="btn" data-ok="1">Terminé</button></div><div class="bd scr">${editor(kind)}</div>`);
}
function settings() {
  const s = db.set, sg = (k, o) => `<div class="seg" data-k="${k}">${o.map(([v, t]) => `<button data-v="${v}" aria-pressed="${s[k] === v}">${t}</button>`).join('')}</div>`;
  $('sbody').innerHTML = `
  <div class="sec"><button class="btn pri" data-x="dash">Tableau de bord</button></div>
  <div class="sec"><h3>Télécharger le Coran</h3><div id="offl"></div></div>
  <div class="sec"><h3>Couleurs selon le nombre de fautes</h3>
    <div class="seg kinds">${Object.entries(KINDS).map(([k, v]) => `<button data-ek="${k}" aria-pressed="${k === ek}">${v.t}</button>`).join('')}</div>${editor(ek)}</div>
  <div class="sec"><h3>Note d’une page</h3>${sg('basis', [['last', 'Dernière'], ['avg3', 'Moy. des 3'], ['sum', 'Cumul']])}
    <p>${{ last: 'Fautes du dernier jour où tu as récité la page.', avg3: 'Moyenne des 3 derniers jours où tu as récité la page.', sum: 'Total de toutes tes fautes depuis le début.' }[s.basis]}</p></div>
  <div class="sec"><h3>Page jamais notée</h3>${sg('def', [['ok', 'Très bien'], ['none', 'Non évaluée']])}</div>
  <div class="sec"><h3>Affichage</h3>${sg('theme', [['sable', 'Sable'], ['nuit', 'Nuit']])}</div>
  <div class="sec"><h3>Tes données</h3><p>Dernière sauvegarde : ${db.saved ? fdate(db.saved, 1) : 'jamais'}</p>
    <div class="two"><button class="btn" data-x="exp">Exporter</button><button class="btn" data-x="imp">Importer</button></div>
    <button class="danger" data-x="wipe">Effacer toutes les fautes</button></div>`;
  offline();
}
function offline() {
  const busy = off.run || off.wait, bar = $('dl');
  bar.hidden = APK || off.n >= N || !busy;
  bar.querySelector('b').style.width = off.n / N * 100 + '%';
  bar.querySelector('span').textContent = off.wait ? `Téléchargement en pause : ${off.n} / 604` : `Téléchargement du Coran : ${off.n} / 604`;
  const e = $('offl'); if (!e) return;
  e.innerHTML = off.n >= N ? '<p>Les 604 pages sont sur l’appareil. Le Coran marche sans connexion.</p>'
    : `<p style="margin-bottom:8px">${off.n} pages sur 604. ${off.err || (off.run ? 'Garde l’application ouverte.' : off.wait ? 'Connexion perdue, reprise automatique.' : '')}</p><div class="prog"><b style="width:${off.n / N * 100}%"></b></div><button class="btn pri" data-x="dl" style="width:100%;margin-top:10px" ${off.run ? 'disabled' : ''}>${off.run ? 'Téléchargement en cours…' : 'Télécharger le Coran'}</button>`;
}
$('gear').onclick = () => { open('set'); settings(); $('sbody').scrollTop = 0; };
$('sbody').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const y = $('sbody').scrollTop;
  if (b.dataset.v) { db.set[b.parentNode.dataset.k] = b.dataset.v; theme(); }
  else if (b.dataset.ek) ek = b.dataset.ek;
  else if (limitClick(b)) { }
  else return ({ dash: () => { close(); dash(); }, exp: exportData, imp: () => $('file').click(), dl: download, wipe: () => {
    if (confirm('Effacer toutes les fautes enregistrées ? Exporte tes données avant si tu veux les garder.')) { db.rec = {}; save(); feet(); toast('Fautes effacées'); }
  } })[b.dataset.x]?.();
  save(); settings(); feet(); $('sbody').scrollTop = y;
};
$('sbody').addEventListener('change', e => { if (e.target.dataset.in) { const y = $('sbody').scrollTop; setLimit(e.target.dataset.k, +e.target.dataset.in, /^\d+$/.test(e.target.value.trim()) ? +e.target.value : NaN); settings(); feet(); $('sbody').scrollTop = y; } });
$('sheet').addEventListener('change', e => { if (e.target.dataset.in) { setLimit(e.target.dataset.k, +e.target.dataset.in, /^\d+$/.test(e.target.value.trim()) ? +e.target.value : NaN); limitSheet(); dash(); feet(); } });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.dataset?.in) e.target.blur(); });
function theme() {
  document.documentElement.dataset.theme = db.set.theme;
  document.querySelector('meta[name=theme-color]').content = db.set.theme === 'nuit' ? '#14130f' : '#ece8e0';
  APK?.night(db.set.theme === 'nuit');
}
// Bouton Retour d'Android : ferme ce qui est ouvert
window.itqanBack = () => {
  if (!$('sheet').hidden) unsheet(); else if (!$('dash').hidden) $('dash').hidden = true; else if (!$('veil').hidden) close(); else return false;
  return true;
};

/* ---------- Export / import ---------- */
async function exportData() {
  const name = `itqan-${today()}.json`, txt = JSON.stringify({ ...db, saved: today() }, null, 1);
  const file = new File([txt], name, { type: 'application/json' });
  const done = () => { db.saved = today(); save(); if (!$('set').hidden) settings(); };
  if (APK) { window.itqanSaved = ok => { if (ok) { done(); toast('Sauvegarde enregistrée'); } else toast('Sauvegarde non enregistrée'); }; APK.save(name, txt); return; }
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); done(); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000); done();
}
$('file').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let d; try { d = clean(JSON.parse(await f.text())); } catch { }
  if (!d) return toast('Ce fichier n’est pas une sauvegarde de l’application');
  let n = 0;
  for (const p in d.rec) { db.rec[p] = { ...db.rec[p], ...d.rec[p] }; n++; }   // fusion : le fichier gagne sur un même jour
  db.marks = [...new Set([...db.marks, ...d.marks])]; db.set = d.set;
  save(); theme(); feet(); bar(); if (!$('set').hidden) settings(); toast(`${pl(n, 'page')} importée${n > 1 ? 's' : ''}`);
};

/* ---------- Tableau de bord ---------- */
let kind = 'page';
$('dtab').innerHTML = Object.entries(KINDS).map(([k, v]) => `<button data-k="${k}">${v.t}</button>`).join('');
$('dtab').onclick = e => { if (e.target.dataset.k) { kind = e.target.dataset.k; dash(); $('body').scrollTop = 0; } };
$('dback').onclick = () => { $('dash').hidden = true; };
const COL = l => `var(--l${l})`;
const strip = lv => `background:linear-gradient(90deg,${lv.map((l, i) => `${COL(l)} ${i / lv.length * 100}% ${(i + 1) / lv.length * 100}%`).join(',')})`;
const cell = p => { const v = score(p); return `<button class="c${level(v)}" data-p="${p}" aria-label="Page ${p}, ${v === null ? 'non évaluée' : f1(v) + ' faute(s)'}">${p}</button>`; };
function dash() {
  $('dash').hidden = false;
  $('dtab').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.k === kind));
  const g = stats([1, N]), c = [0, 0, 0, 0, 0], all = kind === 'page' ? Array.from({ length: N }, (_, i) => [i + 1, i + 1]) : KINDS[kind].u;
  let rest = 0; for (const u of all) { const s = stats(u); s.full ? c[level(s.sum, kind)]++ : rest++; }
  const seg = (n, k) => n ? `<div class="c${k}" style="flex:${n}"></div>` : '';
  const worst = []; for (let p = 1; p <= N; p++) { const v = score(p); if (level(v) >= 2 && v !== null) worst.push([v, p]); }
  worst.sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  let h = `<div class="wrap"><div class="sum"><div class="top"><span><b>${g.noted}</b> ${g.noted > 1 ? 'pages notées' : 'page notée'} sur 604${db.set.def === 'ok' ? ', les autres comptent sans faute' : ''}</span>${g.n ? `<span><b>${f1(g.avg)}</b> ${g.avg >= 2 ? 'fautes' : 'faute'} par page en moyenne</span>` : ''}</div>
    <div class="dist">${c.map(seg).join('')}${seg(rest, 'n')}</div>
    <div class="leg">${c.map((n, i) => `<span><i class="c${i}"></i>${NAMES[i]} (${range(i, kind)}) <b>${n}</b></span>`).join('')}${rest ? `<span><i class="cn"></i>${kind === 'page' ? 'Non évaluées' : 'Incomplets ou non évalués'} <b>${rest}</b></span>` : ''}</div><button class="btn" data-lim="1" style="justify-self:start">Régler les couleurs : ${KINDS[kind].t}</button></div>`;
  if (!g.noted) h += '<p style="margin:0;color:var(--dim)">Récite une page et touche « + » à chaque faute : sa couleur changera ici.</p>';
  if (worst.length) h += `<div><h2>À revoir en priorité</h2><div class="wor">${worst.slice(0, 15).map(([v, p]) => `<button class="c${level(v)}" data-p="${p}"><b>Page ${p}</b><small>${f1(v)} fautes · ${esc(SURAHS[surahAt(p)][1])}</small></button>`).join('')}</div></div>`;
  if (kind === 'page') h += '<div>' + KINDS.juz.u.map((u, i) => `<div class="jz"><span>Juz ${i + 1}</span><div class="cells">${Array.from({ length: u[1] - u[0] + 1 }, (_, k) => cell(u[0] + k)).join('')}</div></div>`).join('') + '</div>';
  else h += '<div class="grid">' + KINDS[kind].u.map((u, i) => {
    const s = stats(u);
    return `<button class="card" data-u="${i}"><div class="h"><span><b>${KINDS[kind].f(i)}</b><small>${esc(SURAHS[surahAt(u[0])][1])} · p. ${u[0]}${u[1] > u[0] ? ' à ' + u[1] : ''}</small></span>${chip(s, kind)}</div><span class="strip" style="${strip(s.lv)}"></span><small>${s.noted === s.tot ? 'Toutes les pages notées' : s.noted ? `${s.noted} sur ${s.tot} pages notées` : 'Aucune page notée'}</small></button>`;
  }).join('') + '</div><p style="margin:0;color:var(--dim);font-size:14px">Le chiffre est le total de fautes. ' + (db.set.def === 'ok' ? '' : 'En contour : total provisoire, toutes les pages ne sont pas encore évaluées. ') + 'Chaque bande montre les pages dans l’ordre.</p>';
  $('body').innerHTML = h + '</div>';
}
$('body').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.lim) limitSheet(); else if (b.dataset.p) pageSheet(+b.dataset.p); else if (b.dataset.u) unitSheet(+b.dataset.u);
};
let back = null;
function sheet(h) { $('sheet').innerHTML = h; $('sheet').hidden = $('veil2').hidden = false; }
function unsheet() { $('sheet').hidden = $('veil2').hidden = true; back = null; }
$('veil2').onclick = unsheet;
function unitSheet(i) {
  const u = KINDS[kind].u[i], s = stats(u); back = i;
  sheet(`<div class="hd"><span><b>${KINDS[kind].f(i)}</b><small>Pages ${u[0]} à ${u[1]} · ${s.noted} sur ${s.tot} notées</small></span>${chip(s, kind)}</div>
  <div class="bd scr"><div class="cells">${Array.from({ length: s.tot }, (_, k) => cell(u[0] + k)).join('')}</div><button class="btn pri" data-go="${u[0]}">Ouvrir à la page ${u[0]}</button></div>`);
}
function pageSheet(p) {
  const v = score(p), d = days(p).reverse();
  sheet(`<div class="hd"><span><b>Page ${p}</b><small>${esc(SURAHS[surahAt(p)][1])} · Juz ${lastIdx(JUZ, p) + 1}</small></span><span class="chip c${level(v)}">${v === null ? '–' : f1(v)}</span></div>
  <div class="bd scr">${d.length ? `<div>${d.map(k => `<div class="hist"><span>${fdate(k, 1)}</span><span class="chip c${level(db.rec[p][k])}">${db.rec[p][k]}</span><button data-del="${k}" data-pg="${p}" aria-label="Supprimer ce résultat">×</button></div>`).join('')}</div>` : `<p style="margin:0;color:var(--dim)">Pas encore notée${db.set.def === 'ok' ? ' : elle compte sans faute' : ''}.</p>`}
  <button class="btn pri" data-go="${p}">Ouvrir la page</button></div>`);
}
$('sheet').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ok) unsheet();
  else if (limitClick(b)) { const y = $('sheet').querySelector('.scr').scrollTop; limitSheet(); $('sheet').querySelector('.scr').scrollTop = y; dash(); feet(); }
  else if (b.dataset.go) { unsheet(); $('dash').hidden = true; jump(+b.dataset.go); }
  else if (b.dataset.del) {
    const p = +b.dataset.pg; delete db.rec[p][b.dataset.del]; if (!days(p).length) delete db.rec[p];
    save(); feet(); dash(); pageSheet(p);
  }
  else if (b.dataset.p) pageSheet(+b.dataset.p);
};

/* ---------- Divers ---------- */
let tt; function toast(m) { const e = $('toast'); e.textContent = m; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), 2600); }
// Télécharge les pages manquantes. Réessaie chaque page, puis reprend tout seul après une coupure.
async function download() {
  if (APK || off.run || off.n >= N) return;
  if (!('caches' in window)) { off.err = 'Ouvre l’application depuis son icône ou depuis Safari, hors navigation privée.'; offline(); return; }
  clearTimeout(off.wait); off.wait = 0; off.run = true; off.err = ''; offline();
  let lost = false;
  try {
    const c = await caches.open('itqan-pages-v1'), have = new Set((await c.keys()).map(r => new URL(r.url).pathname));
    const path = p => new URL(src(p), location.href).pathname, todo = [];
    // La page affichée et les suivantes d'abord
    for (let i = 0; i < N; i++) { const p = (cur - 1 + i) % N + 1; if (!have.has(path(p))) todo.push(p); }
    off.n = N - todo.length; offline();
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (todo.length && !lost && !off.err) {
        const p = todo.shift();
        for (let k = 1; ; k++) {
          let r = null;
          try { r = await fetch(src(p)); if (!r.ok) throw 0; r = new Response(await r.blob(), { headers: { 'Content-Type': 'image/webp' } }); } catch { r = null; }
          if (r) {
            try { await c.put(path(p), r); off.n++; if (off.n % 4 === 0) offline(); }
            catch { off.err = 'Espace insuffisant sur l’appareil. Libère environ 100 Mo, puis réessaie.'; }
            break;
          }
          if (k === 3) { lost = true; break; }
          await new Promise(f => setTimeout(f, 800 * k));
        }
      }
    }));
  } catch { lost = true; }
  off.run = false;
  if (off.n >= N) toast('Coran téléchargé : il marche sans connexion');
  else if (lost && !off.err) off.wait = setTimeout(download, 20000);
  offline();
}
addEventListener('online', download);
let wl; async function awake() { try { if (document.visibilityState === 'visible') wl = await navigator.wakeLock?.request('screen'); } catch { } }
let day = today();
document.addEventListener('visibilitychange', () => { awake(); if (document.visibilityState !== 'visible') return; download(); if (today() !== day) { day = today(); feet(); } });
document.addEventListener('gesturestart', e => e.preventDefault());

theme(); layout(); awake();
navigator.storage?.persist?.();
if (!APK && 'serviceWorker' in navigator && location.protocol.startsWith('http')) {
  if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });   // nouvelle version
  navigator.serviceWorker.register('sw.js').catch(() => { });
}
if (location.protocol.startsWith('http')) setTimeout(download, 1200);
