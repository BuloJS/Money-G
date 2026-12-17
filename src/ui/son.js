// Son léger, entièrement généré par le code (Web Audio) : vagues, clic d'achat,
// petit jingle. Coupé par défaut ; le choix est retenu dans ce navigateur.

const CLE = "money-g:son";
let ctx = null;
let maitre = null;
let actif = false;

function lirePreference() {
  try {
    return localStorage.getItem(CLE) === "1";
  } catch {
    return false;
  }
}

function demarrer() {
  if (ctx) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  ctx = new Audio();
  maitre = ctx.createGain();
  maitre.gain.value = 0;
  maitre.connect(ctx.destination);
  vagues();
}

// Bruit filtré dont le volume monte et descend lentement, comme le ressac.
function vagues() {
  const duree = 4;
  const tampon = ctx.createBuffer(1, ctx.sampleRate * duree, ctx.sampleRate);
  const d = tampon.getChannelData(0);
  let brun = 0;
  for (let i = 0; i < d.length; i++) {
    brun = (brun + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    d[i] = brun * 3.5;
  }
  const source = ctx.createBufferSource();
  source.buffer = tampon;
  source.loop = true;
  const filtre = ctx.createBiquadFilter();
  filtre.type = "lowpass";
  filtre.frequency.value = 700;
  const volume = ctx.createGain();
  volume.gain.value = 0.18;
  const houle = ctx.createOscillator();
  houle.frequency.value = 0.11;
  const ampleur = ctx.createGain();
  ampleur.gain.value = 0.12;
  houle.connect(ampleur).connect(volume.gain);
  source.connect(filtre).connect(volume).connect(maitre);
  source.start();
  houle.start();
}

function note(frequence, debut, duree, { type = "triangle", force = 0.25 } = {}) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = frequence;
  const t = ctx.currentTime + debut;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(force, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
  o.connect(g).connect(maitre);
  o.start(t);
  o.stop(t + duree + 0.05);
}

export function sonActif() {
  return actif;
}

export function activerSon(oui) {
  actif = oui;
  try {
    localStorage.setItem(CLE, oui ? "1" : "0");
  } catch {
    // préférence non retenue : tant pis
  }
  if (oui) demarrer();
  if (!ctx) return;
  if (oui) ctx.resume();
  maitre.gain.setTargetAtTime(oui ? 0.8 : 0, ctx.currentTime, 0.15);
}

// Si le son était allumé à la dernière visite, il repart au premier geste
// (les navigateurs refusent de jouer du son avant).
export function preparerSon(surChangement) {
  if (!lirePreference()) return;
  const reprendre = (e) => {
    window.removeEventListener("pointerdown", reprendre);
    if (e.target.closest?.("#bouton-son")) return; // le bouton fera lui-même le changement
    activerSon(true);
    surChangement?.(true);
  };
  window.addEventListener("pointerdown", reprendre);
}

export function clic() {
  if (!actif || !ctx) return;
  note(880, 0, 0.08, { type: "square", force: 0.08 });
  note(1320, 0.05, 0.12, { force: 0.12 });
}

export function jingle() {
  if (!actif || !ctx) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(f, i * 0.11, 0.35, { force: 0.18 }));
}

// ------------------------------------------------------------- jet ski --
// Un moteur : dent de scie filtrée dont la note suit la vitesse.
let moteur = null;

export function moteurJetski(marche) {
  if (marche && actif && ctx && !moteur) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 55;
    const filtre = ctx.createBiquadFilter();
    filtre.type = "lowpass";
    filtre.frequency.value = 420;
    const volume = ctx.createGain();
    volume.gain.value = 0;
    volume.gain.setTargetAtTime(0.06, ctx.currentTime, 0.2);
    osc.connect(filtre).connect(volume).connect(maitre);
    osc.start();
    moteur = { osc, volume };
  } else if (!marche && moteur) {
    const { osc, volume } = moteur;
    volume.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
    osc.stop(ctx.currentTime + 0.5);
    moteur = null;
  }
}

export function regimeJetski(vitesse, enLair) {
  if (!moteur) return;
  moteur.osc.frequency.setTargetAtTime(50 + vitesse * 8 + (enLair ? 45 : 0), ctx.currentTime, 0.12);
}

// La voiture : le même moteur, plus grave, qui monte dans les tours avec la
// vitesse, s'emballe en l'air (les roues ne touchent plus) et au boost.
// Chaque engin a sa voix : la moto hurle plus aigu, le scooter bourdonne,
// le kart rugit sec.
const VOIX = { voiture: [38, 5], moto: [50, 7], scooter: [72, 6.5], kart: [58, 7.5] };
export function regimeVoiture(vitesse, enLair, booste, engin = "voiture") {
  if (!moteur) return;
  const [base, k] = VOIX[engin] ?? VOIX.voiture;
  const f = base + Math.abs(vitesse) * k + (enLair ? 35 : 0) + (booste ? 18 : 0);
  moteur.osc.frequency.setTargetAtTime(f, ctx.currentTime, enLair ? 0.25 : 0.1);
}

// Deux souffles continus : le vent (en l'air, à grande vitesse) et le
// crissement des pneus (en dérapage). Un seul bruit en boucle, deux filtres.
let souffles = null;
function preparerSouffles() {
  const source = bruit(2, () => 1);
  source.loop = true;
  const branche = (type, frequence, q) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequence;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    source.connect(f).connect(g).connect(maitre);
    return { f, g };
  };
  souffles = { vent: branche("bandpass", 700, 0.6), crisse: branche("bandpass", 2600, 9) };
  source.start();
}

// `vent` et `crisse` de 0 à 1 ; appelé régulièrement pendant le pilotage.
export function ambianceVehicule({ vent = 0, crisse = 0 } = {}) {
  if (!actif || !ctx) return;
  if (!souffles) preparerSouffles();
  const t = ctx.currentTime;
  souffles.vent.g.gain.setTargetAtTime(0.32 * vent, t, 0.15);
  souffles.vent.f.frequency.setTargetAtTime(500 + 900 * vent, t, 0.2);
  souffles.crisse.g.gain.setTargetAtTime(0.1 * crisse, t, 0.06);
}

// Un décollage : un souffle qui monte.
export function envol(force = 1) {
  if (!actif || !ctx) return;
  const duree = 0.45 + 0.25 * force;
  const source = bruit(duree, (k) => Math.sin(Math.PI * k));
  const filtre = ctx.createBiquadFilter();
  filtre.type = "bandpass";
  filtre.Q.value = 1.2;
  const t = ctx.currentTime;
  filtre.frequency.setValueAtTime(400, t);
  filtre.frequency.exponentialRampToValueAtTime(1800 + 1200 * force, t + duree);
  const volume = ctx.createGain();
  volume.gain.value = 0.18 + 0.12 * force;
  source.connect(filtre).connect(volume).connect(maitre);
  source.start();
}

// Une réception : un « boum » sourd, plus fort après un long saut.
export function reception(force = 1) {
  if (!actif || !ctx) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(110, t);
  o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.25 + 0.25 * force, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
  o.connect(g).connect(maitre);
  o.start(t);
  o.stop(t + 0.35);
  plouf(0.25 + 0.3 * force);
}

// Un combo : deux notes, d'autant plus aiguës que le combo est long.
export function notesCombo(n) {
  if (!actif || !ctx) return;
  const f = 523.25 * Math.pow(2, Math.min(12, (n - 2) * 2) / 12);
  note(f, 0, 0.18, { force: 0.14 });
  note(f * 1.5, 0.08, 0.28, { force: 0.14 });
}

function bruit(duree, enveloppe) {
  const tampon = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duree), ctx.sampleRate);
  const d = tampon.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * enveloppe(i / d.length);
  const source = ctx.createBufferSource();
  source.buffer = tampon;
  return source;
}

// ---------------------------------------------------------------- avion --
// Un ronronnement grave, battu par l'hélice (un trémolo qui accélère).
let helice = null;

export function moteurAvion(marche) {
  if (marche && actif && ctx && !helice) {
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.value = 45;
    const filtre = ctx.createBiquadFilter();
    filtre.type = "lowpass";
    filtre.frequency.value = 520;
    const battement = ctx.createGain();
    battement.gain.value = 0.7;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 12;
    const profondeur = ctx.createGain();
    profondeur.gain.value = 0.3;
    lfo.connect(profondeur).connect(battement.gain);
    const volume = ctx.createGain();
    volume.gain.value = 0;
    volume.gain.setTargetAtTime(0.07, ctx.currentTime, 0.3);
    osc.connect(filtre).connect(battement).connect(volume).connect(maitre);
    osc.start();
    lfo.start();
    helice = { osc, lfo, volume };
  } else if (!marche && helice) {
    const { osc, lfo, volume } = helice;
    volume.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    osc.stop(ctx.currentTime + 0.6);
    lfo.stop(ctx.currentTime + 0.6);
    helice = null;
  }
}

// `coupe` : après un crash, le moteur se tait.
export function regimeAvion(vitesse, monte, coupe = false) {
  if (!helice) return;
  const t = ctx.currentTime;
  helice.osc.frequency.setTargetAtTime(coupe ? 30 : 42 + vitesse * 2.6 + (monte ? 10 : 0), t, 0.2);
  helice.lfo.frequency.setTargetAtTime(coupe ? 2 : 8 + vitesse * 0.9, t, 0.2);
  helice.volume.gain.setTargetAtTime(coupe ? 0 : 0.07, t, 0.2);
}

// Plouf : un souffle de bruit qui retombe.
export function plouf(force = 1) {
  if (!actif || !ctx) return;
  const duree = 0.5;
  const tampon = ctx.createBuffer(1, Math.floor(ctx.sampleRate * duree), ctx.sampleRate);
  const d = tampon.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
  const source = ctx.createBufferSource();
  source.buffer = tampon;
  const filtre = ctx.createBiquadFilter();
  filtre.type = "lowpass";
  filtre.frequency.value = 900;
  const volume = ctx.createGain();
  volume.gain.value = 0.25 * force;
  source.connect(filtre).connect(volume).connect(maitre);
  source.start();
}
