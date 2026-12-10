// Majuscules : un nom propre (Paris) écrit sans majuscule est faux, avec le message « Attention à la majuscule ! » ;
// avec la touche ⇧ du clavier, il est juste. La touche ⇧ ne vaut que pour une lettre.
// En dictée blanche aussi, « amérique » sans majuscule est compté faux.
// Usage : node tests/majuscules.cjs [url]
const { chromium } = require('playwright');
const URL = process.argv[2] || 'https://lechampdelaurore-boop.github.io/mots-a-retenir/';
const LIST = [{ id: 'test', name: 'Liste d\'essai', test: '', created: 1, words: [{ w: 'Paris', syl: '', marks: {}, tip: '' }] }];

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const check = (c, m) => { if (!c) errors.push(m); };
  const p = await browser.newPage({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true });
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(l => {
    if (sessionStorage.getItem('fait')) return;
    sessionStorage.setItem('fait', 1);
    localStorage.clear();
    localStorage.setItem('marc.mots.listes', JSON.stringify(l));
    localStorage.setItem('marc.mots.reglages', JSON.stringify({ sound: false, anim: false, voice: false, syl: true, size: 6, quiz: 'non' }));
  }, LIST);
  await p.goto(URL + '?nocache=' + Date.now());
  const tape = async t => { for (const ch of t) await p.click(`#kb [data-k="${ch}"]`); };
  await p.click('#startBtn');
  await p.click('#seenBtn');
  await p.waitForSelector('#kb', { timeout: 8000 });
  await tape('paris');
  await p.click('#checkBtn');
  await p.waitForSelector('#retryBtn');
  check((await p.textContent('.feedback')).includes('majuscule'), 'pas de message majuscule : ' + await p.textContent('.feedback'));
  await p.click('#retryBtn');
  await p.waitForSelector('#kb', { timeout: 8000 });
  await p.click('#kb [data-k="maj"]');
  check(await p.getAttribute('#kb [data-k="maj"]', 'aria-pressed') === 'true', 'touche ⇧ pas enfoncée');
  check(await p.$eval('#kb [data-k="p"]', b => getComputedStyle(b).textTransform) === 'uppercase', 'lettres pas en capitales');
  await p.screenshot({ path: 'captures/majuscule-clavier.png' });
  await tape('paris');
  check(await p.textContent('#typed') === 'Paris', 'écrit : ' + await p.textContent('#typed'));
  check(await p.getAttribute('#kb [data-k="maj"]', 'aria-pressed') === 'false', 'touche ⇧ restée enfoncée');
  await p.click('#checkBtn');
  await p.waitForSelector('#nextBtn');
  // Dictée blanche 11 (rouge) : Amérique sans majuscule = faux ; Afrique avec = juste.
  await p.goto(URL + '?nocache=' + Date.now());
  await p.click('#homeDicts li:nth-child(11) .dict-open');
  await p.click('#dGroupes [data-g="rouge"]');
  await p.click('#dBlanche');
  await p.waitForSelector('#bSay');
  const mots = await p.evaluate(() => JSON.parse(localStorage.getItem('marc.mots.blanche')).words);
  for (const w of mots) {
    await p.evaluate(t => { for (const c of t) document.dispatchEvent(new KeyboardEvent('keydown', { key: c })); }, w === 'Amérique' ? 'amérique' : w);
    await p.click('#bNext');
  }
  await p.click('#rGo');
  await p.waitForSelector('#cTitle');
  const ko = await p.$$eval('#cKo .word', l => l.map(x => x.textContent));
  check(ko.length === 1 && ko[0] === 'Amérique', 'à revoir : ' + JSON.stringify(ko));
  await browser.close();
  console.log(errors.length ? 'ÉCHEC\n' + errors.join('\n') : 'Majuscules : OK');
  process.exit(errors.length ? 1 : 0);
})();
