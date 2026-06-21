// ============================================================
// CANDY GRAND PRIX — moteur de jeu
// Rendu top-down haute résolution, piste en chocolat, décor bonbon
// ============================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d', { alpha: false });

// ---------- Rendu "4K" : on cale la résolution interne du canvas
// sur la résolution physique de l'écran (devicePixelRatio inclus),
// pour un rendu toujours net quelle que soit la dalle.
let DPR = Math.min(window.devicePixelRatio || 1, 3);
function resizeCanvas() {
  const w = window.innerWidth, h = window.innerHeight;
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  canvas.width = Math.floor(w * DPR);
  canvas.height = Math.floor(h * DPR);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// ---------- Palettes de bolides ----------
const CAR_COLORS = [
  { name: 'Fraise',  body: '#ff3d6e', dark: '#c4173f', light: '#ff8aab' },
  { name: 'Citron',  body: '#ffd23f', dark: '#d49b00', light: '#ffe98a' },
  { name: 'Menthe',  body: '#3ee6c4', dark: '#1aa98a', light: '#9bf5e4' },
  { name: 'Myrtille',body: '#5b6dff', dark: '#3543c4', light: '#aab3ff' },
  { name: 'Réglisse',body: '#3a2a3d', dark: '#1c1420', light: '#7a6480' },
];

// ---------- Définitions de pistes (points de centre de piste) ----------
// Chaque piste est une boucle fermée de points de contrôle (coordonnées monde).
function buildOval(cx, cy, rx, ry, points = 64) {
  const pts = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}
function buildFigure(cx, cy, points = 96) {
  // piste sinueuse façon "S" géant
  const pts = [];
  for (let i = 0; i < points; i++) {
    const t = (i / points) * Math.PI * 2;
    const x = cx + Math.sin(t) * 900;
    const y = cy + Math.sin(t * 2) * 500 + Math.cos(t) * 250;
    pts.push({ x, y });
  }
  return pts;
}

// Construit une piste lisse à partir d'une liste de "points clés" (virages),
// en interpolant des points intermédiaires entre chaque paire consécutive
// avec une spline de Catmull-Rom — ça donne des courbes fluides plutôt que
// des angles brusques, même avec un tracé complexe à beaucoup de virages.
function buildFromKeyPoints(keyPoints, segmentsPerLeg = 14) {
  const n = keyPoints.length;
  const pts = [];
  const get = (i) => keyPoints[((i % n) + n) % n];
  for (let i = 0; i < n; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    for (let s = 0; s < segmentsPerLeg; s++) {
      const t = s / segmentsPerLeg;
      const t2 = t * t, t3 = t2 * t;
      // Catmull-Rom standard
      const x = 0.5 * (
        (2 * p1.x) + (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
      );
      const y = 0.5 * (
        (2 * p1.y) + (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
      );
      pts.push({ x, y });
    }
  }
  return pts;
}

// Circuit "Grand Prix Pralines" — tracé complexe à 14 virages nommés :
// grande courbe rapide, épingles serrées, chicane en S, longue ligne droite.
// Sert aussi à valider qu'on a bien dépassé la barre des 10 virages demandée.
const PRALINE_KEYPOINTS = [
  { x: 0,     y: -900  }, // 1  - ligne de départ, sortie en courbe rapide
  { x: 700,  y: -950  }, // 2  - grand virage rapide vers la droite
  { x: 1250, y: -650  }, // 3  - enchaînement
  { x: 1350, y: -150  }, // 4  - épingle serrée à droite
  { x: 1000, y: 150   }, // 5  - sortie d'épingle
  { x: 1150, y: 600   }, // 6  - chicane gauche
  { x: 800,  y: 850   }, // 7  - chicane droite
  { x: 350,  y: 700   }, // 8  - courbe en S
  { x: 100,  y: 1050  }, // 9  - épingle large
  { x: -400, y: 1100  }, // 10 - longue courbe extérieure
  { x: -900, y: 800   }, // 11 - enchaînement rapide
  { x: -1300,y: 300   }, // 12 - épingle serrée à gauche (zone raccourci visuel)
  { x: -1100,y: -250  }, // 13 - remontée
  { x: -600, y: -700  }, // 14 - dernière courbe avant la ligne droite de retour
];

const TRACKS = [
  {
    id: 'sucrerie',
    name: 'Anneau Sucrerie',
    diff: 'Facile',
    width: 260,
    path: buildOval(0, 0, 1100, 750),
    deco: 'mixed',
  },
  {
    id: 'serpentin',
    name: 'Serpentin Caramel',
    diff: 'Moyen',
    width: 230,
    path: buildFigure(0, 0),
    deco: 'lollipop',
  },
  {
    id: 'pralines',
    name: 'Grand Prix Pralines',
    diff: 'Expert',
    width: 200,
    path: buildFromKeyPoints(PRALINE_KEYPOINTS),
    deco: 'mixed',
  },
];

// ---------- État global ----------
const state = {
  screen: 'title', // title | countdown | race | result
  carColorIdx: 0,
  trackIdx: 0,
  track: null,
  trackLen: 0,
  player: null,
  rivals: [],
  candies: [],
  decor: [],
  totalLaps: 3,
  raceTime: 0,
  countdownVal: 3,
  keys: {},
  touch: { left: false, right: false, gas: false, brake: false },
  camera: { x: 0, y: 0, zoom: 1 },
};

// ============================================================
// GÉOMÉTRIE DE PISTE
// ============================================================
function buildTrackGeometry(track) {
  const path = track.path;
  const n = path.length;
  const segs = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = path[i], b = path[(i + 1) % n];
    const dx = b.x - a.x, dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    segs.push({ a, b, len, nx: -dy / len, ny: dx / len, start: total });
    total += len;
  }
  track._segs = segs;
  track._total = total;
  return total;
}

// Retourne {pos, normal, dist} le point le plus proche sur la piste pour (x,y)
// et la distance curviligne (progression sur le tour).
function projectToTrack(track, x, y) {
  const segs = track._segs;
  let best = null, bestD = Infinity, bestT = 0, bestIdx = 0;
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const dx = s.b.x - s.a.x, dy = s.b.y - s.a.y;
    const len2 = dx * dx + dy * dy;
    let t = ((x - s.a.x) * dx + (y - s.a.y) * dy) / len2;
    t = Math.max(0, Math.min(1, t));
    const px = s.a.x + dx * t, py = s.a.y + dy * t;
    const d = Math.hypot(x - px, y - py);
    if (d < bestD) {
      bestD = d; bestT = t; bestIdx = i;
      best = { x: px, y: py, nx: s.nx, ny: s.ny };
    }
  }
  const s = segs[bestIdx];
  const progress = s.start + s.len * bestT;
  // signe de l'écart latéral
  const cross = (x - best.x) * s.nx + (y - best.y) * s.ny;
  return { progress, lateral: cross, distToCenter: bestD, segIdx: bestIdx };
}

function pointAtProgress(track, prog) {
  const segs = track._segs;
  let p = ((prog % track._total) + track._total) % track._total;
  for (const s of segs) {
    if (p <= s.len || s === segs[segs.length - 1]) {
      const t = Math.min(1, p / s.len);
      return {
        x: s.a.x + (s.b.x - s.a.x) * t,
        y: s.a.y + (s.b.y - s.a.y) * t,
        nx: s.nx, ny: s.ny,
        angle: Math.atan2(s.b.y - s.a.y, s.b.x - s.a.x),
      };
    }
    p -= s.len;
  }
  return { x: segs[0].a.x, y: segs[0].a.y, nx: segs[0].nx, ny: segs[0].ny, angle: 0 };
}

// ============================================================
// INITIALISATION DE COURSE
// ============================================================
function initRace() {
  const trackDef = TRACKS[state.trackIdx];
  buildTrackGeometry(trackDef);
  state.track = trackDef;
  state.trackLen = trackDef._total;

  const startPt = pointAtProgress(trackDef, 0);

  // Joueur
  state.player = makeKart(startPt, 0, true, CAR_COLORS[state.carColorIdx]);

  // Rivaux (IA) — décalés en grille de départ
  state.rivals = [];
  const rivalColors = CAR_COLORS.filter((_, i) => i !== state.carColorIdx);
  for (let i = 0; i < 5; i++) {
    const offset = -((i + 1) * 70);
    const startRival = pointAtProgress(trackDef, offset);
    const lateral = ((i % 2 === 0) ? 1 : -1) * 45;
    startRival.x += startRival.nx * lateral;
    startRival.y += startRival.ny * lateral;
    const k = makeKart(startRival, offset, false, rivalColors[i % rivalColors.length]);
    k.aiSkill = 0.75 + Math.random() * 0.4;
    state.rivals.push(k);
  }

  // Bonbons bonus le long de la piste
  state.candies = [];
  const candyCount = 40;
  for (let i = 0; i < candyCount; i++) {
    const prog = (trackDef._total / candyCount) * i + Math.random() * 40;
    const lat = (Math.random() - 0.5) * (trackDef.width * 0.6);
    const p = pointAtProgress(trackDef, prog);
    state.candies.push({
      x: p.x + p.nx * lat, y: p.y + p.ny * lat,
      taken: false, kind: Math.floor(Math.random() * 3),
      spin: Math.random() * Math.PI * 2,
    });
  }

  // Décor (sucettes, gommes, guimauves) le long du bord de piste
  state.decor = [];
  const decoCount = 90;
  for (let i = 0; i < decoCount; i++) {
    const prog = (trackDef._total / decoCount) * i;
    const p = pointAtProgress(trackDef, prog);
    const side = (i % 2 === 0) ? 1 : -1;
    const lat = side * (trackDef.width / 2 + 70 + Math.random() * 60);
    state.decor.push({
      x: p.x + p.nx * lat, y: p.y + p.ny * lat,
      kind: Math.floor(Math.random() * 4),
      scale: 0.8 + Math.random() * 0.6,
      rot: Math.random() * Math.PI * 2,
    });
  }

  state.raceTime = 0;
  state.candyCollected = 0;
}

function makeKart(startPt, progress, isPlayer, color) {
  return {
    x: startPt.x, y: startPt.y,
    angle: startPt.angle,
    speed: 0,
    progress,
    lap: 1,
    isPlayer,
    color,
    aiSkill: 1,
    boost: 0,
    finished: false,
    finishTime: 0,
    steerVisual: 0,
  };
}

// ============================================================
// PHYSIQUE
// ============================================================
const MAX_SPEED = 480;
const ACCEL = 260;
const BRAKE = 420;
const FRICTION = 90;
const TURN_RATE = 2.6;
const OFFTRACK_SLOW = 0.45;

function updateKartPhysics(kart, input, dt, track) {
  // input: { gas, brake, steer (-1..1) }
  let targetSpeed = kart.speed;

  if (input.gas) targetSpeed += (ACCEL + kart.boost) * dt;
  if (input.brake) targetSpeed -= BRAKE * dt;
  if (!input.gas && !input.brake) targetSpeed -= FRICTION * dt;

  targetSpeed = Math.max(0, Math.min(MAX_SPEED + kart.boost, targetSpeed));
  kart.speed = targetSpeed;

  // Vérif hors piste -> ralentit
  const proj = projectToTrack(track, kart.x, kart.y);
  const halfW = track.width / 2;
  const offTrack = Math.abs(proj.lateral) > halfW;
  if (offTrack) kart.speed *= (1 - OFFTRACK_SLOW * dt * 3);

  // Direction
  const steerAmount = input.steer * TURN_RATE * (kart.speed / MAX_SPEED + 0.25);
  kart.angle += steerAmount * dt;
  kart.steerVisual = input.steer;

  // Déplacement
  kart.x += Math.cos(kart.angle) * kart.speed * dt;
  kart.y += Math.sin(kart.angle) * kart.speed * dt;

  // Progression sur piste (pour classement / tours)
  const newProj = projectToTrack(track, kart.x, kart.y);
  let delta = newProj.progress - (kart._lastProg ?? newProj.progress);
  // gestion du passage 0/total (tour complet)
  if (kart._lastProg !== undefined) {
    if (delta > track._total / 2) delta -= track._total;
    if (delta < -track._total / 2) delta += track._total;
  }
  kart.progress += delta;
  kart._lastProg = newProj.progress;

  kart.boost = Math.max(0, kart.boost - dt * 200);

  return offTrack;
}

// ============================================================
// IA DES RIVAUX — version avancée
// Anticipe la courbure de la piste pour freiner avant les virages
// serrés (au lieu de les découvrir au dernier moment), choisit une
// trajectoire de corde plutôt que de suivre bêtement le centre, et
// évite les autres karts pour ne pas leur foncer dedans.
// ============================================================
function updateAI(kart, dt, track, allKarts) {
  const speedRatio = Math.max(0.15, kart.speed / MAX_SPEED);

  // --- 1) Anticipation de la courbure à venir ---
  // On regarde 3 points à différentes distances devant le kart pour
  // estimer si la piste va beaucoup tourner bientôt (virage serré).
  const nearDist = 90 + kart.speed * 0.18;
  const midDist = 220 + kart.speed * 0.45;
  const farDist = 420 + kart.speed * 0.85;

  const pNear = pointAtProgress(track, kart.progress + nearDist);
  const pMid = pointAtProgress(track, kart.progress + midDist);
  const pFar = pointAtProgress(track, kart.progress + farDist);

  // Angle entre la direction "proche" et la direction "lointaine" :
  // plus c'est grand, plus le virage à venir est serré.
  const angNear = Math.atan2(pMid.y - pNear.y, pMid.x - pNear.x);
  const angFar = Math.atan2(pFar.y - pMid.y, pFar.x - pMid.x);
  let curveAhead = angFar - angNear;
  while (curveAhead > Math.PI) curveAhead -= Math.PI * 2;
  while (curveAhead < -Math.PI) curveAhead += Math.PI * 2;
  const curveSeverity = Math.min(1, Math.abs(curveAhead) / 1.4); // 0 = ligne droite, 1 = épingle

  // --- 2) Choix de trajectoire (corde) ---
  // En virage, l'IA vise légèrement à l'intérieur de la courbe plutôt
  // que le centre exact de la piste, ce qui raccourcit sa trajectoire
  // — un comportement de pilotage nettement plus crédible.
  const lookAhead = 150 + kart.speed * 0.3;
  const target = pointAtProgress(track, kart.progress + lookAhead);
  const cordeBias = Math.sign(curveAhead) * curveSeverity * (track.width * 0.32);
  target.x += target.nx * cordeBias;
  target.y += target.ny * cordeBias;

  // léger bruit individuel pour que tous les rivaux ne soient pas des clones
  const wobble = Math.sin(kart.progress * 0.008 + kart.aiSkill * 12) * (track.width * 0.06);
  target.x += target.nx * wobble;
  target.y += target.ny * wobble;

  // --- 3) Évitement des autres karts proches devant ---
  let avoidSteer = 0;
  let veryClose = false;
  if (allKarts) {
    for (const other of allKarts) {
      if (other === kart) continue;
      const ddx = other.x - kart.x, ddy = other.y - kart.y;
      const d = Math.hypot(ddx, ddy);
      if (d < 80 && d > 1) {
        if (d < 45) veryClose = true;
        // est-ce que l'autre kart est globalement devant nous ?
        const relAngle = Math.atan2(ddy, ddx) - kart.angle;
        const aheadness = Math.cos(relAngle);
        if (aheadness > 0.1) {
          // pousse la cible vers le côté opposé pour le dépasser — effet
          // renforcé pour garantir un vrai dégagement plutôt qu'un blocage
          const side = Math.sin(relAngle) >= 0 ? -1 : 1;
          avoidSteer += side * (1 - d / 80) * 1.6;
        }
      }
    }
  }

  const dx = target.x - kart.x, dy = target.y - kart.y;
  const desiredAngle = Math.atan2(dy, dx);
  let diff = desiredAngle - kart.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  const steer = Math.max(-1, Math.min(1, diff * 2 + avoidSteer));

  // --- 4) Freinage anticipé avant les virages serrés ---
  // Plus le virage à venir est serré et plus on va vite, plus on freine
  // tôt — exactement ce qui distingue un pilote "intelligent" d'un kart
  // qui fonce tout droit et corrige au dernier moment.
  // Règle de sécurité : si un autre kart est tout proche, on ne freine
  // JAMAIS (sinon deux karts collés se figent en se gênant l'un l'autre
  // sans jamais réussir à se dégager).
  const brakeThreshold = 0.45; // à partir de quelle sévérité on commence à freiner
  const shouldBrake = !veryClose && curveSeverity > brakeThreshold && speedRatio > (1 - curveSeverity * 0.6);
  const shouldEaseOff = !veryClose && curveSeverity > 0.25 && !shouldBrake;

  // --- 5) Rythme individuel résiduel (petites variations de relance) ---
  if (kart._rhythmTimer === undefined) {
    kart._rhythmTimer = Math.random() * 4;
    kart._rhythmPhase = 'gas';
  }
  kart._rhythmTimer -= dt;
  if (kart._rhythmTimer <= 0) {
    if (kart._rhythmPhase === 'gas') {
      kart._rhythmPhase = 'ease';
      kart._rhythmTimer = 0.3 + Math.random() * 0.4;
    } else {
      kart._rhythmPhase = 'gas';
      kart._rhythmTimer = 2.5 + Math.random() * 3;
    }
  }
  const inSharpTurn = Math.abs(steer) > 0.6;
  const microEase = !veryClose && kart._rhythmPhase === 'ease' && !inSharpTurn && !shouldBrake;

  // Quand on est collé à un autre kart, on remet du gaz pour se dégager
  // au lieu de risquer de rester figé sur place.
  const gasOn = veryClose || (!shouldBrake && !microEase);
  const input = { gas: gasOn, brake: shouldBrake, steer: steer * kart.aiSkill };
  updateKartPhysics(kart, input, dt, track);

  // petit ralenti supplémentaire en sortie de freinage si le virage est très serré
  if (shouldEaseOff) kart.speed *= (1 - 0.15 * curveSeverity * dt * 3);
}

// ============================================================
// CONTRÔLES JOUEUR
// ============================================================
window.addEventListener('keydown', e => { state.keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', e => { state.keys[e.key.toLowerCase()] = false; });

function bindTouch(id, key) {
  const el = document.getElementById(id);
  const set = (v) => (e) => { e.preventDefault(); state.touch[key] = v; el.classList.toggle('pressed', v); };
  el.addEventListener('touchstart', set(true), { passive: false });
  el.addEventListener('touchend', set(false), { passive: false });
  el.addEventListener('touchcancel', set(false), { passive: false });
  el.addEventListener('mousedown', set(true));
  el.addEventListener('mouseup', set(false));
  el.addEventListener('mouseleave', set(false));
}
bindTouch('leftBtn', 'left');
bindTouch('rightBtn', 'right');
bindTouch('gasBtn', 'gas');
bindTouch('brakeBtn', 'brake');

// ============================================================
// BOUCLE DE JEU
// ============================================================
let lastTs = 0;
function gameLoop(ts) {
  const dt = Math.min(0.033, (ts - lastTs) / 1000 || 0);
  lastTs = ts;

  if (state.screen === 'race') {
    stepRace(dt);
  }
  render();
  requestAnimationFrame(gameLoop);
}

function stepRace(dt) {
  state.raceTime += dt;

  // Input joueur
  const rawGas = state.keys['arrowup'] || state.keys['z'] || state.keys['w'] || state.touch.gas;
  const rawBrake = state.keys['arrowdown'] || state.keys['s'] || state.touch.brake;
  const left = state.keys['arrowleft'] || state.keys['q'] || state.keys['a'] || state.touch.left;
  const right = state.keys['arrowright'] || state.keys['d'] || state.touch.right;
  let steer = 0;
  if (left) steer -= 1;
  if (right) steer += 1;

  const input = { gas: !!rawGas, brake: !!rawBrake, steer };
  const player = state.player;
  if (!player.finished) {
    updateKartPhysics(player, input, dt, state.track);
    checkCandyPickup(player);
    checkLap(player);
  }

  const allKarts = [state.player, ...state.rivals];
  for (const rival of state.rivals) {
    if (!rival.finished) {
      updateAI(rival, dt, state.track, allKarts);
      checkCandyPickup(rival);
      checkLap(rival);
    }
  }

  updateHUD();

  // Fin de course : joueur a fini ses tours
  if (player.finished && player.lap > state.totalLaps) {
    // déjà géré dans checkLap via finished=true
  }
}

function checkCandyPickup(kart) {
  for (const c of state.candies) {
    if (c.taken) continue;
    const d = Math.hypot(kart.x - c.x, kart.y - c.y);
    if (d < 36) {
      c.taken = true;
      kart.boost = Math.min(260, kart.boost + 90);
      if (kart.isPlayer) state.candyCollected++;
    }
  }
}

function checkLap(kart) {
  // +1 pour que le tour 1 démarre dès la ligne de départ, même si la
  // progression initiale du kart est négative (grille de départ en retrait).
  const lapsDone = Math.floor(kart.progress / state.trackLen) + 1;
  const newLap = Math.max(1, lapsDone);
  if (newLap > kart.lap) {
    kart.lap = newLap;
  }
  if (kart.lap > state.totalLaps && !kart.finished) {
    kart.finished = true;
    kart.finishTime = state.raceTime;
    if (kart.isPlayer) {
      setTimeout(() => endRace(), 600);
    }
  }
}

function getRanking() {
  const all = [state.player, ...state.rivals];
  return all.slice().sort((a, b) => b.progress - a.progress);
}

function updateHUD() {
  const lap = Math.min(state.player.lap, state.totalLaps);
  document.getElementById('lapVal').textContent = `${lap}/${state.totalLaps}`;
  const t = state.raceTime;
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(Math.floor(t % 60)).padStart(2, '0');
  const ms = String(Math.floor((t % 1) * 10));
  document.getElementById('timeVal').textContent = `${mm}:${ss}.${ms}`;

  const ranking = getRanking();
  const pos = ranking.indexOf(state.player) + 1;
  const suffix = pos === 1 ? 'er' : 'e';
  document.getElementById('posVal').textContent = `${pos}${suffix}`;

  document.getElementById('speedVal').textContent = Math.round(state.player.speed * 1.4);
}

// ============================================================
// RENDU
// ============================================================
function worldToScreen(wx, wy) {
  const cx = canvas.width / 2, cy = canvas.height / 2;
  const zoom = state.camera.zoom * DPR;
  return {
    x: cx + (wx - state.camera.x) * zoom,
    y: cy + (wy - state.camera.y) * zoom,
  };
}

function render() {
  if (state.screen !== 'race' && state.screen !== 'countdown') return;

  // Caméra suit le joueur
  const p = state.player;
  state.camera.x += (p.x - state.camera.x) * 0.12;
  state.camera.y += (p.y - state.camera.y) * 0.12;
  const speedRatio = p.speed / MAX_SPEED;
  const targetZoom = 0.62 - speedRatio * 0.12;
  state.camera.zoom += (targetZoom - state.camera.zoom) * 0.08;

  // Fond chocolat
  ctx.fillStyle = '#1a0f0a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  drawGround();
  drawTrack();
  drawDecor();
  drawCandies();
  drawKarts();
}

function drawGround() {
  // texture "terre chocolatée" en damier subtil
  const tile = 90 * state.camera.zoom * DPR;
  const offX = (-state.camera.x * state.camera.zoom * DPR) % (tile * 2);
  const offY = (-state.camera.y * state.camera.zoom * DPR) % (tile * 2);
  ctx.save();
  for (let y = -tile * 2; y < canvas.height + tile * 2; y += tile) {
    for (let x = -tile * 2; x < canvas.width + tile * 2; x += tile) {
      const isDark = (Math.floor((x - offX) / tile) + Math.floor((y - offY) / tile)) % 2 === 0;
      ctx.fillStyle = isDark ? '#22140d' : '#2a1810';
      ctx.fillRect(x + offX, y + offY, tile, tile);
    }
  }
  ctx.restore();
}

function drawTrack() {
  const track = state.track;
  const segs = track._segs;
  const halfW = track.width / 2;

  // Route en chocolat fondu avec bord caramel
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Bordure caramel extérieure (rayures sécurité)
  ctx.beginPath();
  for (let i = 0; i <= segs.length; i++) {
    const s = segs[i % segs.length];
    const pt = worldToScreen(s.a.x, s.a.y);
    if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
  ctx.lineWidth = (track.width + 46) * state.camera.zoom * DPR;
  ctx.strokeStyle = '#ffd23f';
  ctx.stroke();

  ctx.beginPath();
  for (let i = 0; i <= segs.length; i++) {
    const s = segs[i % segs.length];
    const pt = worldToScreen(s.a.x, s.a.y);
    if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
  ctx.lineWidth = (track.width + 36) * state.camera.zoom * DPR;
  ctx.strokeStyle = '#ff5d8f';
  ctx.stroke();

  // Chocolat (surface de course)
  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, '#5a3520');
  grad.addColorStop(1, '#3a2010');
  ctx.beginPath();
  for (let i = 0; i <= segs.length; i++) {
    const s = segs[i % segs.length];
    const pt = worldToScreen(s.a.x, s.a.y);
    if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
  ctx.lineWidth = track.width * state.camera.zoom * DPR;
  ctx.strokeStyle = grad;
  ctx.stroke();

  // Filet de caramel brillant au centre (effet glaçage)
  ctx.beginPath();
  for (let i = 0; i <= segs.length; i++) {
    const s = segs[i % segs.length];
    const pt = worldToScreen(s.a.x, s.a.y);
    if (i === 0) ctx.moveTo(pt.x, pt.y); else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
  ctx.lineWidth = (track.width * 0.18) * state.camera.zoom * DPR;
  ctx.strokeStyle = 'rgba(201,118,42,0.45)';
  ctx.stroke();

  // Ligne de départ/arrivée
  const startA = pointAtProgress(track, 0);
  const p1 = worldToScreen(startA.x + startA.nx * halfW, startA.y + startA.ny * halfW);
  const p2 = worldToScreen(startA.x - startA.nx * halfW, startA.y - startA.ny * halfW);
  ctx.beginPath();
  ctx.moveTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineWidth = 14 * state.camera.zoom * DPR;
  ctx.strokeStyle = '#fff3e0';
  ctx.setLineDash([10 * state.camera.zoom * DPR, 10 * state.camera.zoom * DPR]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.restore();
}

function drawCandies() {
  for (const c of state.candies) {
    if (c.taken) continue;
    const pt = worldToScreen(c.x, c.y);
    const r = 14 * state.camera.zoom * DPR;
    if (pt.x < -r || pt.x > canvas.width + r || pt.y < -r || pt.y > canvas.height + r) continue;
    const bob = Math.sin(performance.now() / 200 + c.spin) * 3 * state.camera.zoom * DPR;
    ctx.save();
    ctx.translate(pt.x, pt.y + bob);
    ctx.rotate(c.spin + performance.now() / 800);
    const colors = ['#ff5d8f', '#ffd23f', '#3ee6c4'];
    ctx.fillStyle = colors[c.kind];
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const rr = i % 2 === 0 ? r : r * 0.6;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 2 * DPR;
    ctx.stroke();
    ctx.restore();
  }
}

function drawDecor() {
  const zoom = state.camera.zoom * DPR;
  for (const d of state.decor) {
    const pt = worldToScreen(d.x, d.y);
    const size = 50 * d.scale * zoom;
    if (pt.x < -size || pt.x > canvas.width + size || pt.y < -size || pt.y > canvas.height + size) continue;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(d.rot * 0.05);
    if (d.kind === 0) drawLollipop(size);
    else if (d.kind === 1) drawGummy(size);
    else if (d.kind === 2) drawMarshmallow(size);
    else drawCandyCane(size);
    ctx.restore();
  }
}

function drawLollipop(size) {
  ctx.strokeStyle = '#fff3e0';
  ctx.lineWidth = size * 0.12;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.3);
  ctx.lineTo(0, size * 1.1);
  ctx.stroke();
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 0.5);
  grad.addColorStop(0, '#ffd23f');
  grad.addColorStop(0.5, '#ff5d8f');
  grad.addColorStop(1, '#c4173f');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = size * 0.05;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(0, 0, size * (0.15 + i * 0.12), i * 0.6, i * 0.6 + Math.PI * 1.4);
    ctx.stroke();
  }
}

function drawGummy(size) {
  ctx.fillStyle = '#3ee6c4';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.5);
  ctx.bezierCurveTo(size * 0.5, -size * 0.5, size * 0.5, size * 0.3, 0, size * 0.5);
  ctx.bezierCurveTo(-size * 0.5, size * 0.3, -size * 0.5, -size * 0.5, 0, -size * 0.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.12, -size * 0.18, size * 0.12, size * 0.18, 0.4, 0, Math.PI * 2);
  ctx.fill();
}

function drawMarshmallow(size) {
  ctx.fillStyle = '#fff3e0';
  ctx.strokeStyle = '#e8c9a8';
  ctx.lineWidth = size * 0.04;
  ctx.beginPath();
  ctx.roundRect(-size * 0.3, -size * 0.45, size * 0.6, size * 0.9, size * 0.18);
  ctx.fill();
  ctx.stroke();
}

function drawCandyCane(size) {
  ctx.strokeStyle = '#fff3e0';
  ctx.lineWidth = size * 0.16;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, size * 0.6);
  ctx.quadraticCurveTo(0, -size * 0.2, size * 0.3, -size * 0.4);
  ctx.stroke();
  ctx.strokeStyle = '#ff5d8f';
  ctx.lineWidth = size * 0.16;
  ctx.setLineDash([size * 0.15, size * 0.15]);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawKarts() {
  const all = [...state.rivals, state.player]; // joueur dessiné en dernier (au-dessus)
  for (const k of all) {
    const pt = worldToScreen(k.x, k.y);
    const size = 26 * state.camera.zoom * DPR;
    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(k.angle);

    // Ombre
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(0, size * 0.15, size * 1.1, size * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Corps du kart
    ctx.fillStyle = k.color.body;
    ctx.beginPath();
    ctx.roundRect(-size * 1.1, -size * 0.55, size * 2.2, size * 1.1, size * 0.4);
    ctx.fill();

    // Bande sombre
    ctx.fillStyle = k.color.dark;
    ctx.fillRect(-size * 1.1, -size * 0.12, size * 2.2, size * 0.24);

    // Bulle / casque
    ctx.fillStyle = k.color.light;
    ctx.beginPath();
    ctx.ellipse(size * 0.35, 0, size * 0.4, size * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boost (flammes bonbon)
    if (k.boost > 10) {
      ctx.fillStyle = 'rgba(255,210,63,0.85)';
      ctx.beginPath();
      ctx.moveTo(-size * 1.1, -size * 0.25);
      ctx.lineTo(-size * 1.1 - size * 0.7 * (k.boost / 260), 0);
      ctx.lineTo(-size * 1.1, size * 0.25);
      ctx.fill();
    }

    ctx.restore();
  }
}

// ============================================================
// UI / NAVIGATION
// ============================================================
function buildMenus() {
  const colorPicker = document.getElementById('colorPicker');
  CAR_COLORS.forEach((c, i) => {
    const el = document.createElement('div');
    el.className = 'swatch' + (i === state.carColorIdx ? ' active' : '');
    el.style.background = c.body;
    el.title = c.name;
    el.addEventListener('click', () => {
      state.carColorIdx = i;
      document.querySelectorAll('.swatch').forEach(s => s.classList.remove('active'));
      el.classList.add('active');
    });
    colorPicker.appendChild(el);
  });

  const trackPicker = document.getElementById('trackPicker');
  TRACKS.forEach((t, i) => {
    const el = document.createElement('div');
    el.className = 'track-btn' + (i === state.trackIdx ? ' active' : '');
    el.innerHTML = `<span>${t.name}</span><span class="diff">${t.diff}</span>`;
    el.addEventListener('click', () => {
      state.trackIdx = i;
      document.querySelectorAll('.track-btn').forEach(s => s.classList.remove('active'));
      el.classList.add('active');
    });
    trackPicker.appendChild(el);
  });
}

function showScreen(name) {
  state.screen = name;
  document.getElementById('titleScreen').style.display = name === 'title' ? 'flex' : 'none';
  document.getElementById('hud').style.display = (name === 'race' || name === 'countdown') ? 'block' : 'none';
  document.getElementById('touchControls').style.display = (name === 'race') ? 'block' : 'none';
  document.getElementById('resultScreen').style.display = name === 'result' ? 'flex' : 'none';
}

function startCountdown() {
  initRace();
  showScreen('countdown');
  state.countdownVal = 3;
  const el = document.getElementById('countdown');
  el.style.display = 'flex';
  el.textContent = '3';
  let n = 3;
  const iv = setInterval(() => {
    n--;
    if (n > 0) {
      el.textContent = n;
    } else if (n === 0) {
      el.textContent = 'GO !';
    } else {
      clearInterval(iv);
      el.style.display = 'none';
      showScreen('race');
    }
  }, 800);
}

function endRace() {
  const ranking = getRanking();
  const pos = ranking.indexOf(state.player) + 1;
  showScreen('result');
  const titles = {1:'🏆 Victoire sucrée !', 2:'🥈 Belle 2e place !', 3:'🥉 Sur le podium !'};
  document.getElementById('resultTitle').textContent = titles[pos] || `🍬 ${pos}e place, encore un effort !`;
  const t = state.player.finishTime;
  const mm = String(Math.floor(t / 60)).padStart(2, '0');
  const ss = String(Math.floor(t % 60)).padStart(2, '0');
  const ms = String(Math.floor((t % 1) * 10));
  document.getElementById('finalTime').textContent = `${mm}:${ss}.${ms}`;
  document.getElementById('finalPos').textContent = `${pos}${pos === 1 ? 'er' : 'e'}`;
  document.getElementById('finalCandy').textContent = state.candyCollected;
}

document.getElementById('playBtn').addEventListener('click', startCountdown);
document.getElementById('retryBtn').addEventListener('click', startCountdown);
document.getElementById('menuBtn').addEventListener('click', () => showScreen('title'));

buildMenus();
showScreen('title');
requestAnimationFrame(gameLoop);

// ---------- PWA : enregistrement du service worker ----------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}
