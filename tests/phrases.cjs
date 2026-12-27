// Mots en phrases.
// 1. Contenu (sans navigateur) : chaque phrase a un seul {mot} et un seul [donneur], jamais en début de phrase,
//    un code connu et une forme qui va avec le code ; chaque nom, adjectif, participe et verbe des dictées a ses phrases
//    (2 par nom, 3 par adjectif ou verbe), sauf les mots qui ne changent jamais (EXCLUS).
// 2. Site (EN LIGNE par défaut) à 7 tailles de téléphone : une séance complète (erreur, explication, réécriture,
//    le mot raté revient avec une autre phrase, bilan), sans ascenseur, sans texte coupé, sans erreur console,
//    et sans toucher au trésor de mots.
// Usage : node tests/phrases.cjs [url]   (captures dans captures/)
const fs = require('fs');
const html = fs.readFileSync('index.html', 'utf8');
const PHRASES = JSON.parse(html.match(/var PHRASES = (\{[\s\S]*?\n  \});/)[1]);
const DICTEES = JSON.parse(html.match(/var DICTEES = (\[.*\]);/)[1]);
const EXCLUS = ['N:fer', 'N:Gaule', 'N:France', 'N:Révolution', 'N:Moyen-Âge', 'N:chacun', 'N:Préhistoire', 'N:Europe', 'N:printemps', 'N:été', 'N:automne', 'N:hiver', 'N:neige', 'N:froid', 'N:Paris', 'N:imagination', 'N:hasard', 'N:beauté', 'N:argent', 'N:réalité', 'N:Amérique', 'N:jazz', 'N:Afrique', 'N:puissance', 'N:eau', 'N:ciel', 'N:début', 'N:intérieur', 'N:gauche', 'N:droite', 'N:Temps modernes', 'N:Renaissance', 'N:paix', 'N:Antiquité', 'N:août', 'N:gens', 'N:Roi-Soleil', 'N:justice', 'N:Seconde Guerre mondiale', 'N:Japon', 'N:Impression', 'N:sommeil', 'N:écume', 'N:domination', 'N:extérieur'];
const errs = [];
const words = {};
// Dictées dont les phrases ne sont pas encore écrites (elles arrivent par lots) : leurs mots nouveaux ne sont pas exigés.
const SANS_PHRASES = [];
for (const d of DICTEES) for (const g in d.g) for (const c of ['N', 'A', 'V']) ((d.g[g] || {})[c] || []).forEach(x => { words[c + ':' + (Array.isArray(x) ? x[0] : x)] = 1; });
let n = 0, same = 0;
for (const k in PHRASES) {
  const [cat, w] = [k[0], k.slice(2)], base = w.replace(/^(se |s')/, ''), b = base.toLowerCase();
  if (!words[k]) errs.push('mot absent des dictées : ' + k);
  if (PHRASES[k].length !== (cat === 'N' ? 2 : 3)) errs.push(k + ' : ' + PHRASES[k].length + ' phrases');
  const vus = new Set();
  for (const [code, ph] of PHRASES[k]) {
    n++;
    const t = ph.match(/\{[^}]*\}/g) || [], d = ph.match(/\[[^\]]*\]/g) || [];
    if (t.length !== 1 || d.length !== 1) { errs.push(k + ' : un {mot} et un [donneur] : ' + ph); continue; }
    if (!/[a-zà-ÿ]/i.test(ph.slice(0, ph.indexOf('{')).replace(/[[\]]/g, ''))) errs.push(k + ' : mot en début de phrase : ' + ph);
    if (!/[.!?]$/.test(ph) || /  /.test(ph) || /"/.test(ph)) errs.push(k + ' : ponctuation : ' + ph);
    const a = t[0].slice(1, -1).replace('|', '').toLowerCase();
    if (vus.has(code + a)) errs.push(k + ' : deux phrases pareilles : ' + ph);
    vus.add(code + a);
    if (a === b) same++;
    const okCode = {
      s: a === b, p: /[sx]$/.test(a) && (a !== b || /[sxz]$/.test(b)), ms: a === b, fs: /e$/.test(a),
      mp: /[sx]$/.test(a), fp: /es$/.test(a), inf: a === b, pc: a !== b
    }[code];
    const verbe = /^(présent|imparfait|futur):[123][sp]$/.test(code);
    if (okCode === undefined && !verbe) errs.push(k + ' : code inconnu ' + code);
    else if (okCode === false) errs.push(k + ' : forme ' + a + ' et code ' + code);
    if ((cat === 'N') !== /^[sp]$/.test(code)) errs.push(k + ' : code ' + code + ' pour un ' + cat);
    if (cat !== 'V' && (verbe || code === 'pc' || code === 'inf')) errs.push(k + ' : code de verbe pour un ' + cat);
  }
}
const exiges = {};
for (const d of DICTEES) if (!SANS_PHRASES.includes(d.n)) for (const g in d.g) for (const c of ['N', 'A', 'V']) ((d.g[g] || {})[c] || []).forEach(x => { exiges[c + ':' + (Array.isArray(x) ? x[0] : x)] = 1; });
for (const w in exiges) if (!PHRASES[w] && !EXCLUS.includes(w)) errs.push('mot sans phrases : ' + w);
console.log('Contenu : ' + Object.keys(PHRASES).length + ' mots, ' + n + ' phrases, ' + Math.round(100 * same / n) + ' % sans changement');
if (errs.length) { console.log('ÉCHEC contenu\n' + errs.join('\n')); process.exit(1); }

const { chromium } = require('playwright');
const URL = process.argv[2] || 'https://lechampdelaurore-boop.github.io/mots-a-retenir/';
const SIZES = [[320, 568], [360, 640], [375, 667], [390, 664], [390, 844], [412, 780], [430, 932]];
(async () => {
  fs.mkdirSync('captures', { recursive: true });
  const browser = await chromium.launch();
  const lines = ['| Écran | Dictée | Phrase | Erreur | Réécrire | Bilan | Toutes les phrases | Console |', '|---|---|---|---|---|---|---|---|'];
  let failed = false;
  for (const [w, h] of SIZES) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const errors = [];
    const check = (c, m) => { if (!c) errors.push(m); };
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => {
      if (sessionStorage.getItem('fait')) return;
      sessionStorage.setItem('fait', 1);
      localStorage.clear();
      localStorage.setItem('marc.mots.reglages', JSON.stringify({ sound: false, anim: false, voice: false, syl: true, size: 6, quiz: 'non' }));
    });
    await page.goto(URL + '?nocache=' + Date.now());
    const side = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    const over = () => page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
    // Texte coupé dans la carte (la carte cache ce qui dépasse).
    const cut = () => page.evaluate(() => { const c = document.querySelector('#pCard'); return c.scrollHeight - c.clientHeight; });
    const etat = () => page.evaluate(() => window.__phrases.etat());
    const tape = async t => { for (const ch of t) { if (ch !== ch.toLowerCase()) await page.click('#kb [data-k="maj"]'); await page.click(`#kb [data-k="${ch.toLowerCase()}"]`); } };
    const clavier = t => page.evaluate(t => { for (const c of t) document.dispatchEvent(new KeyboardEvent('keydown', { key: c, shiftKey: c !== c.toLowerCase() })); }, t);
    const r = {};
    // Dictée 5, groupe violet : noms, adjectifs et verbes.
    await page.click('#homeDicts li:nth-child(5) .dict-open');
    await page.click('#dGroupes [data-g="violet"]');
    check(!(await page.isDisabled('#dPhrases')), 'bouton Mots en phrases désactivé');
    r.dictee = await side();
    await page.screenshot({ path: `captures/${w}x${h}-phrases-0-dictee.png`, fullPage: true });
    await page.click('#dPhrases');
    await page.waitForSelector('#pCard .trou');
    check((await page.textContent('#pCount')) === '1 / 10', 'compteur : ' + await page.textContent('#pCount'));
    let e = await etat();
    const rate = e.k;
    // Erreur : on écrit le mot de la liste tel quel (ou avec une lettre en trop s'il ne change pas).
    const liste = e.k.slice(2).replace(/^(se |s')/, '');
    await tape(liste === e.rep ? e.rep + 'x' : liste);
    r.phrase = Math.max(await over(), await cut());
    await page.screenshot({ path: `captures/${w}x${h}-phrases-1-phrase.png` });
    await page.click('#pCheck');
    await page.waitForSelector('#pRetry');
    check(await page.$('#pCard .donneur') && await page.$('#pCard .pourquoi .d'), 'donneur pas souligné');
    r.erreur = Math.max(await over(), await cut());
    await page.screenshot({ path: `captures/${w}x${h}-phrases-2-erreur.png` });
    await page.click('#pRetry');
    await page.waitForSelector('#pCard .pourquoi');
    r.reecrire = Math.max(await over(), await cut());
    await page.screenshot({ path: `captures/${w}x${h}-phrases-3-reecrire.png` });
    await tape(e.rep);
    await page.click('#pCheck');
    await page.waitForSelector('#pNext');
    await page.click('#pNext');
    // Les autres phrases : justes. Le mot raté revient à la fin avec une autre phrase.
    let revu = null;
    for (let i = 0; i < 12; i++) {
      if (await page.$('#pFin:not([hidden])')) break;
      await page.waitForSelector('#pCheck');
      e = await etat();
      if (e.k === rate) revu = await page.textContent('#pCard .phrase');
      r.phrase = Math.max(r.phrase, await over(), await cut());
      await clavier(e.rep);
      await page.click('#pCheck');
      await page.waitForSelector('#pNext');
      await page.click('#pNext');
    }
    await page.waitForSelector('#pFin:not([hidden])');
    check(revu, 'le mot raté (' + rate + ') n\'est pas revenu');
    check((await page.$$('#pfKo li')).length === 1, 'bilan : ' + (await page.$$('#pfKo li')).length + ' mots à revoir');
    check((await page.textContent('#pfTitle')).startsWith('9 sur 10'), 'titre : ' + await page.textContent('#pfTitle'));
    r.bilan = await side();
    await page.screenshot({ path: `captures/${w}x${h}-phrases-4-bilan.png`, fullPage: true });
    const st = await page.evaluate(() => ({ acc: JSON.parse(localStorage.getItem('marc.mots.accords')), prog: localStorage.getItem('marc.mots.progres') }));
    check(st.acc.w[rate] && st.acc.w[rate].rate === true, 'mot raté pas noté');
    check(!st.prog || st.prog === '{}', 'le trésor a changé : ' + st.prog);
    await page.click('#pfBack');
    check((await page.textContent('#dPhrasesLast')).includes('9 sur 10'), 'dernière séance : ' + await page.textContent('#dPhrasesLast'));
    // Séance suivante : le mot raté revient en premier (parmi les 10).
    await page.click('#dPhrases');
    await page.waitForSelector('#pCard .trou');
    const reste = await page.evaluate(() => window.__phrases.etat().reste);
    check(reste === 9, 'deuxième séance : ' + (reste + 1) + ' phrases');
    // Toutes les phrases, aux 3 écrans (écrire, erreur, réécrire) : rien de coupé, pas d'ascenseur.
    const coupees = await page.evaluate(P => {
      const out = [];
      for (const k in P) P[k].forEach((_, j) => ['write', 'fix', 'copy'].forEach(ph => {
        const x = window.__phrases.montre(k, j, ph);
        if (x.coupe > 1 || x.page > 1) out.push(k + ' ' + j + ' ' + ph);
      }));
      return out;
    }, PHRASES);
    r.toutes = coupees.length;
    if (coupees.length) console.log(w + '×' + h + ' phrases coupées : ' + coupees.join(', '));
    const bad = Object.entries(r).filter(([k, v]) => k !== 'toutes' && v > 1).map(([k, v]) => k + ' ' + v + 'px');
    if (bad.length || errors.length || r.toutes) failed = true;
    lines.push(`| ${w}×${h} | ${r.dictee} | ${r.phrase} | ${r.erreur} | ${r.reecrire} | ${r.bilan} | ${r.toutes ? '❌ ' + r.toutes : '✅'} | ${errors.length ? '❌ ' + errors.join(' ; ') : '✅'} |`);
    if (bad.length) console.log(w + '×' + h + ' dépasse : ' + bad.join(', '));
    await page.close();
  }
  await browser.close();
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## Mots en phrases\n\n' + lines.join('\n') + '\n');
  console.log(failed ? 'ÉCHEC' : 'Mots en phrases : OK');
  process.exit(failed ? 1 : 0);
})();
