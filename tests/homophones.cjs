// Dictée blanche : les homophones (dictée 11 « chant » / « champ ») sont dictés avec une petite phrase
// qui donne le sens, et le mot seul (ou avec son petit mot de la fiche) reste la bonne réponse.
// Usage : node tests/homophones.cjs [url]
const { chromium } = require('playwright');
const URL = process.argv[2] || 'https://lechampdelaurore-boop.github.io/mots-a-retenir/';

(async () => {
  const browser = await chromium.launch();
  const p = await browser.newPage({ viewport: { width: 360, height: 640 } });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.addInitScript(() => {
    // Fausse voix : on note ce qui est dit.
    window.__dit = [];
    const fake = { speak: u => window.__dit.push(u.text), cancel: () => {}, getVoices: () => [{ lang: 'fr-FR', name: 'test' }], onvoiceschanged: null };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    if (!sessionStorage.getItem('fait')) { sessionStorage.setItem('fait', 1); localStorage.clear(); localStorage.setItem('marc.mots.reglages', JSON.stringify({ sound: false, anim: false, voice: false, syl: true, size: 6 })); }
  });
  await p.goto(URL + '?nocache=' + Date.now());
  await p.click('#homeDicts li:nth-child(11) .dict-open');
  await p.click('#dGroupes [data-g="rouge"]');
  await p.click('#dBlanche');
  await p.waitForSelector('#bSay');
  const mots = await p.evaluate(() => JSON.parse(localStorage.getItem('marc.mots.blanche')).words);
  const attendu = { chant: 'le chant des oiseaux', champ: 'un champ de blé', dans: 'dans la maison' };
  // Réponses : chant écrit seul, champ écrit avec son petit mot, dans juste ; les autres justes.
  const reponse = { chant: 'chant', champ: 'un champ' };
  for (let i = 0; i < mots.length; i++) {
    const w = mots[i];
    const dit = await p.evaluate(() => { const d = window.__dit.slice(); window.__dit.length = 0; return d; });
    if (attendu[w] && (dit[0] !== w || dit[1] !== attendu[w])) errors.push(`« ${w} » dit : ${JSON.stringify(dit)}`);
    if (w === 'artiste' && JSON.stringify(dit) !== JSON.stringify(['artiste', 'un artiste'])) errors.push('petit mot perdu : ' + JSON.stringify(dit));
    await p.evaluate(t => { for (const c of t) document.dispatchEvent(new KeyboardEvent('keydown', { key: c })); }, reponse[w] || w);
    await p.click('#bNext');
  }
  await p.click('#rGo');
  await p.waitForSelector('#cTitle');
  const titre = await p.textContent('#cTitle');
  if (titre !== 'Zéro faute !') errors.push('score : ' + titre);
  await browser.close();
  console.log(errors.length ? '❌ ' + errors.join('\n') : '✅ homophones dictés avec leur phrase, réponses acceptées');
  process.exit(errors.length ? 1 : 0);
})();
