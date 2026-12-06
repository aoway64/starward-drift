// game.js — Starward Drift: state, input, and the expedition loop.
// Sail the Hollow Reach, chart its worlds, land the rover, bring the data
// home to Haven Ring. Fuel and hull make every route a decision; the log
// remembers what the Reach showed you.

import { WORLD, PLANETS, SITES, FIELDS, fieldRocks, surfaceLayout } from './world.js';
import { VIEW, cameraFor, drawSpace, drawChart, drawSurface } from './render.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const ROCKS = FIELDS.flatMap((f) => fieldRocks(f).map((r) => ({ ...r, field: f })));
const HAVEN = SITES[0];

const state = {
  mode: 'space', // space | chart | surface
  paused: false,
  over: false,
  ship: { x: 925, y: 1085, vx: 14, vy: -8, angle: -0.5, thrust: 0 },
  rover: { x: 150, y: 300, angle: 0 },
  waypoint: { x: PLANETS[0].x - 130, y: PLANETS[0].y + 70 },
  target: PLANETS[0],
  charted: new Set(),
  scannedSites: new Set(),
  landed: null,
  surface: null,
  fuel: 100, hull: 100, data: 0, ore: 0, scrip: 140, samples: 0,
  sol: 1, solClock: 0,
  pulses: [], particles: [],
  cooldowns: { scan: 0, harvest: 0, hurt: 0 },
  log: [],
};

const keys = new Set();
let lastTime = performance.now();
let elapsed = 0;

// ---------- discovery log & HUD ----------

function addLog(title, text) {
  state.log.unshift({ sol: state.sol, title, text });
  state.log = state.log.slice(0, 14);
  $('log').innerHTML = state.log.slice(0, 3).map((e) =>
    `<li><span class="sol">SOL ${e.sol}</span> <b>${e.title}</b> — ${e.text}</li>`).join('');
}

function objectives() {
  return [
    { text: `Chart 6 worlds (${state.charted.size}/6) — scan with E`, done: state.charted.size >= 6 },
    { text: `Gather 90 data (${Math.floor(state.data)}/90) — scans, samples, ruins`, done: state.data >= 90 },
    { text: 'Land a rover and bring samples home', done: state.samples >= 3 },
    { text: 'Return to Haven Ring and dock [Enter]', done: state.over },
  ];
}

let objectiveSignature = '';
function syncHud() {
  const set = (id, bar, value, pct) => {
    $(id).textContent = value;
    $(bar).style.width = `${Math.max(0, Math.min(100, pct))}%`;
  };
  set('res-fuel', 'bar-fuel', Math.ceil(state.fuel), state.fuel);
  set('res-hull', 'bar-hull', Math.ceil(state.hull), state.hull);
  set('res-data', 'bar-data', Math.floor(state.data), state.data / 0.9);
  set('res-ore', 'bar-ore', `${state.ore}/40`, state.ore * 2.5);
  set('res-scrip', 'bar-scrip', state.scrip, Math.min(100, state.scrip / 2.4));
  set('res-sol', 'bar-sol', state.sol, (state.solClock / 50) * 100);
  document.querySelectorAll('.res')[0].classList.toggle('low', state.fuel < 25);
  document.querySelectorAll('.res')[1].classList.toggle('low', state.hull < 30);

  const objs = objectives();
  const sig = objs.map((o) => `${o.done}:${o.text}`).join('|');
  if (sig !== objectiveSignature) {
    objectiveSignature = sig;
    $('objectives').innerHTML = objs.map((o) =>
      `<li class="${o.done ? 'done' : ''}">${o.text}</li>`).join('');
  }
  syncTargetPanel();
}

function nearest(list, maxDist = Infinity) {
  let best = null;
  let bestD = maxDist;
  for (const item of list) {
    const d = Math.hypot(item.x - state.ship.x, item.y - state.ship.y);
    if (d < bestD) { best = item; bestD = d; }
  }
  return best ? { item: best, dist: bestD } : null;
}

function context() {
  const planet = nearest(PLANETS);
  const site = nearest(SITES);
  const field = nearest(FIELDS);
  return { planet, site, field };
}

function syncTargetPanel() {
  const { planet, site, field } = context();
  let target = state.target;
  if (state.mode === 'surface' && state.landed) target = state.landed;
  else if (site && site.dist < 150) target = site.item;
  else if (field && field.dist < field.item.r + 60) target = field.item;
  else if (planet) target = planet.item;
  state.target = target;

  const dist = Math.round(Math.hypot(target.x - state.ship.x, target.y - state.ship.y));
  $('target-name').textContent = target.name;
  const chips = [];
  if (PLANETS.includes(target)) {
    $('target-desc').textContent = state.charted.has(target.id)
      ? target.note
      : `Uncharted ${target.kind}. Close to ${target.r + 150} km and scan to chart it.`;
    chips.push(target.kind);
    chips.push(state.charted.has(target.id) ? 'charted ✓' : `scan +${target.data} data`);
    chips.push(`yield: ${target.yield}`);
  } else if (FIELDS.includes(target)) {
    $('target-desc').textContent = 'Ore-bearing rocks. Harvest with F; drift in slowly or the hull pays.';
    chips.push('ore field', 'harvest +ore');
  } else {
    $('target-desc').textContent = target.note;
    chips.push(target.kind);
    if (target.id === 'haven') chips.push('refuel · repair · sell ore');
  }
  chips.push(state.mode === 'surface' ? 'rover deployed' : `${dist} km away`);
  $('target-meta').innerHTML = chips.map((c) => `<span class="chip">${c}</span>`).join('');

  const inSpace = state.mode !== 'surface';
  $('btn-scan').disabled = !inSpace || !canScan();
  $('btn-land').disabled = state.mode === 'surface' ? false : !canLandOrDock();
  $('btn-land').textContent = state.mode === 'surface'
    ? 'Launch [L]'
    : (site && site.item.id === 'haven' && site.dist < 150 ? 'Dock [Enter]' : 'Land [Enter]');
  $('btn-harvest').disabled = !inSpace || !canHarvest();
  $('btn-chart').disabled = state.mode === 'surface';
  $('btn-chart').textContent = state.mode === 'chart' ? 'Close chart [M]' : 'Star chart [M]';
}

function canScan() {
  const { planet, site, field } = context();
  return (planet && planet.dist < planet.item.r + 170)
    || (site && site.dist < site.item.r + 170)
    || (field && field.dist < field.item.r + 80);
}
function canLandOrDock() {
  const { planet, site } = context();
  return (planet && planet.dist < planet.item.r + 135)
    || (site && site.item.id === 'haven' && site.dist < 150);
}
function canHarvest() {
  const { planet, field } = context();
  return (field && field.dist < field.item.r + 50)
    || (planet && state.charted.has(planet.item.id) && planet.dist < planet.item.r + 120);
}

// ---------- actions ----------

function scan() {
  if (state.mode === 'surface' || state.cooldowns.scan > 0) return;
  const { planet, site, field } = context();
  state.pulses.push({ x: state.ship.x, y: state.ship.y, age: 0 });
  sfx.scan();
  state.cooldowns.scan = 0.9;
  if (planet && planet.dist < planet.item.r + 170) {
    const p = planet.item;
    if (!state.charted.has(p.id)) {
      state.charted.add(p.id);
      state.data += p.data;
      addLog(p.name, `charted (+${p.data} data). ${p.note}`);
      sfx.found();
    } else {
      state.data += 2;
      addLog(p.name, `rescan complete (+2 data). Yield: ${p.yield}.`);
    }
  } else if (site && site.dist < site.item.r + 170) {
    const s = site.item;
    if (!state.scannedSites.has(s.id)) {
      state.scannedSites.add(s.id);
      const gain = s.id === 'haven' ? 0 : 12;
      state.data += gain;
      addLog(s.name, gain ? `surveyed (+${gain} data). ${s.note}` : s.note);
      if (gain) sfx.found();
    } else addLog(s.name, 'already surveyed; the log holds its story.');
  } else if (field && field.dist < field.item.r + 80) {
    state.data += 3;
    addLog(field.item.name, 'rock density mapped (+3 data). Rich veins marked for harvest.');
  } else {
    addLog('SCAN', 'nothing in range — close on a world, site, or ore field first.');
  }
  syncHud();
}

function harvest() {
  if (state.mode === 'surface' || state.cooldowns.harvest > 0) return;
  if (state.ore >= 40) { addLog('HOLD FULL', '40 ore aboard — sell at Haven Ring.'); return; }
  const { planet, field } = context();
  state.cooldowns.harvest = 1.1;
  if (field && field.dist < field.item.r + 50) {
    const gain = Math.min(40 - state.ore, 3 + Math.floor(Math.random() * 4));
    state.ore += gain;
    state.fuel = Math.max(0, state.fuel - 1);
    addLog(field.item.name, `harvested +${gain} ore (hold ${state.ore}/40).`);
    sfx.harvest();
  } else if (planet && state.charted.has(planet.item.id) && planet.dist < planet.item.r + 120) {
    const gain = Math.min(40 - state.ore, 2);
    state.ore += gain;
    state.data += 1;
    addLog(planet.item.name, `skimmed ${planet.item.yield} (+${gain} ore, +1 data).`);
    sfx.harvest();
  } else addLog('HARVEST', 'no ore in reach — find a marked field on the chart [M].');
  syncHud();
}

function landOrDock() {
  if (state.mode === 'surface') return launch();
  const { planet, site } = context();
  if (site && site.item.id === 'haven' && site.dist < 150) return dock();
  if (planet && planet.dist < planet.item.r + 135) {
    const p = planet.item;
    if (!state.charted.has(p.id)) {
      addLog(p.name, 'scan before landing — no chart, no descent. Press E.');
      return;
    }
    state.mode = 'surface';
    state.landed = p;
    state.surface = surfaceLayout(p);
    state.rover = { x: 150, y: 300, angle: -0.4 };
    state.fuel = Math.max(0, state.fuel - 3);
    addLog(p.name, `touchdown. Rover Moth deployed; hunt ${p.yield} crystals and the ruin.`);
    sfx.launch();
    syncHud();
    return;
  }
  addLog('NAV', 'too far to land or dock — close on a charted world or Haven Ring.');
}

function launch() {
  const p = state.landed;
  state.mode = 'space';
  state.ship.x = p.x + p.r + 70;
  state.ship.y = p.y - 30;
  state.ship.vx = 26; state.ship.vy = -10;
  state.fuel = Math.max(0, state.fuel - 4);
  state.landed = null;
  state.surface = null;
  addLog(p.name, `launch clear. Samples aboard: ${state.samples}; data ${Math.floor(state.data)}.`);
  sfx.launch();
  syncHud();
}

function dock() {
  const sold = state.ore * 6;
  state.scrip += sold;
  const fuelNeed = 100 - state.fuel;
  const hullNeed = 100 - state.hull;
  const cost = Math.ceil(fuelNeed / 2) + Math.ceil(hullNeed);
  const paid = Math.min(state.scrip, cost);
  const ratio = cost === 0 ? 1 : paid / cost;
  state.scrip -= paid;
  state.fuel += fuelNeed * ratio;
  state.hull += hullNeed * ratio;
  const oreSold = state.ore;
  state.ore = 0;
  state.ship.vx *= 0.2; state.ship.vy *= 0.2;
  addLog('HAVEN RING',
    `docked. Sold ${oreSold} ore (+${sold} scrip); refuel & repair ${paid} scrip. Fuel ${Math.ceil(state.fuel)}, hull ${Math.ceil(state.hull)}.`);
  sfx.dock();
  if (state.charted.size >= 6 && state.data >= 90 && !state.over) winExpedition();
  syncHud();
}

function winExpedition() {
  state.over = true;
  const score = Math.floor(state.data) * 10 + state.charted.size * 120
    + state.samples * 45 + state.scrip + Math.ceil(state.fuel) * 2;
  showBanner('EXPEDITION COMPLETE',
    `The Hollow Reach is charted: ${state.charted.size} worlds, ${Math.floor(state.data)} data, `
    + `${state.samples} samples, home in ${state.sol} sols.<br><b>Score ${score}</b> — `
    + 'keep sailing to chart all eight, or press R for a new expedition.');
  addLog('HAVEN RING', `expedition complete — score ${score}. The kettle is on.`);
  sfx.win();
}

function showBanner(title, html) {
  const banner = $('banner');
  banner.innerHTML = `<h1>${title}</h1><p>${html}</p>`;
  banner.classList.remove('hidden');
}
function hideBanner() { $('banner').classList.add('hidden'); }

// ---------- simulation ----------

function stepSpace(dt) {
  const ship = state.ship;
  let ax = 0;
  let ay = 0;
  const manual = keys.has('w') || keys.has('a') || keys.has('s') || keys.has('d')
    || keys.has('arrowup') || keys.has('arrowdown') || keys.has('arrowleft') || keys.has('arrowright');
  if (manual) state.waypoint = null;
  if (keys.has('w') || keys.has('arrowup')) ay -= 1;
  if (keys.has('s') || keys.has('arrowdown')) ay += 1;
  if (keys.has('a') || keys.has('arrowleft')) ax -= 1;
  if (keys.has('d') || keys.has('arrowright')) ax += 1;

  if (!manual && state.waypoint) {
    const dx = state.waypoint.x - ship.x;
    const dy = state.waypoint.y - ship.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 46) {
      state.waypoint = null;
      addLog('NAV', 'course complete — holding position. Scan [E] or plot onward.');
    } else {
      const wantVx = (dx / dist) * Math.min(150, dist * 0.55);
      const wantVy = (dy / dist) * Math.min(150, dist * 0.55);
      ax = (wantVx - ship.vx) / 90;
      ay = (wantVy - ship.vy) / 90;
      const mag = Math.hypot(ax, ay);
      if (mag > 1) { ax /= mag; ay /= mag; }
    }
  }

  const boost = keys.has('shift') ? 1.9 : 1;
  const thrusting = (ax !== 0 || ay !== 0) && state.fuel > 0;
  ship.thrust = thrusting ? Math.min(1, Math.hypot(ax, ay)) * (boost > 1 ? 1.4 : 1) : 0;
  if (thrusting) {
    const accel = 150 * boost;
    ship.vx += ax * accel * dt;
    ship.vy += ay * accel * dt;
    state.fuel = Math.max(0, state.fuel - dt * (boost > 1 ? 4.2 : 1.7));
    if (Math.random() < 0.75) {
      state.particles.push({
        x: ship.x - Math.cos(ship.angle) * 18 + (Math.random() - 0.5) * 6,
        y: ship.y - Math.sin(ship.angle) * 18 + (Math.random() - 0.5) * 6,
        life: 0.9,
      });
    }
    const want = Math.atan2(ay, ax);
    let turn = want - ship.angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    ship.angle += turn * Math.min(1, dt * 7);
  }
  if (keys.has(' ')) { ship.vx *= Math.pow(0.12, dt); ship.vy *= Math.pow(0.12, dt); }

  // The Choir's gas drags and teaches.
  const choir = SITES.find((s) => s.id === 'choir');
  if (Math.hypot(choir.x - ship.x, choir.y - ship.y) < choir.r + 60) {
    ship.vx *= Math.pow(0.55, dt);
    ship.vy *= Math.pow(0.55, dt);
    state.data += dt * 0.7;
  }

  const drag = Math.pow(0.86, dt);
  ship.vx *= drag; ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = 235;
  if (speed > cap) { ship.vx *= cap / speed; ship.vy *= cap / speed; }
  ship.x = Math.max(30, Math.min(WORLD.width - 30, ship.x + ship.vx * dt));
  ship.y = Math.max(30, Math.min(WORLD.height - 30, ship.y + ship.vy * dt));

  // Asteroid knocks.
  if (state.cooldowns.hurt <= 0) {
    for (const rock of ROCKS) {
      const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
      if (d < rock.r + 15 && speed > 55) {
        const damage = Math.min(14, Math.round((speed - 45) / 9));
        state.hull = Math.max(0, state.hull - damage);
        ship.vx = (ship.x - rock.x) / (d || 1) * 70;
        ship.vy = (ship.y - rock.y) / (d || 1) * 70;
        state.cooldowns.hurt = 1.2;
        addLog(rock.field.name, `asteroid strike — hull -${damage} (${Math.ceil(state.hull)} left). Brake with Space in fields.`);
        sfx.thud();
        break;
      }
    }
  }

  if (state.fuel <= 0 && speed < 9 && !state.over) stranded();
  if (state.hull <= 0 && !state.over) stranded(true);
}

function stranded(wrecked = false) {
  const fee = Math.min(state.scrip, 60);
  state.scrip -= fee;
  state.fuel = 38;
  state.hull = Math.max(state.hull, 45);
  state.ship.x = HAVEN.x + 90;
  state.ship.y = HAVEN.y - 60;
  state.ship.vx = 0; state.ship.vy = 0;
  state.waypoint = null;
  addLog('HAVEN RING', wrecked
    ? `tow crew fished Lantern home; repairs ${fee} scrip. The Reach keeps its secrets a little longer.`
    : `out of fuel — towed home for ${fee} scrip and 38 fuel. Chart closer worlds first.`);
  showBanner(wrecked ? 'TOWED HOME' : 'OUT OF FUEL',
    'Haven Ring hauled <em>Lantern</em> back. Your charts and data survive — '
    + 'refuel, then sail again. (Click or press any key to continue.)');
  sfx.thud();
}

function stepSurface(dt) {
  const rover = state.rover;
  let ax = 0;
  let ay = 0;
  if (keys.has('w') || keys.has('arrowup')) ay -= 1;
  if (keys.has('s') || keys.has('arrowdown')) ay += 1;
  if (keys.has('a') || keys.has('arrowleft')) ax -= 1;
  if (keys.has('d') || keys.has('arrowright')) ax += 1;
  if (ax || ay) {
    const mag = Math.hypot(ax, ay);
    rover.x = Math.max(36, Math.min(VIEW.w - 36, rover.x + (ax / mag) * 165 * dt));
    rover.y = Math.max(26, Math.min(418, rover.y + (ay / mag) * 165 * dt));
    rover.angle = Math.atan2(ay, ax);
    state.fuel = Math.max(0, state.fuel - dt * 0.35);
  }
  for (const node of state.surface.nodes) {
    if (!node.taken && Math.hypot(node.x - rover.x, node.y - rover.y) < 38) {
      node.taken = true;
      state.samples += 1;
      state.data += 4;
      state.ore = Math.min(40, state.ore + 2);
      addLog(state.landed.name, `sample secured: ${state.landed.yield} (+4 data, +2 ore). Samples: ${state.samples}.`);
      sfx.found();
    }
  }
  const ruin = state.surface.ruin;
  if (!ruin.read && Math.hypot(ruin.x - rover.x, ruin.y - rover.y) < 92) {
    ruin.read = true;
    state.data += 12;
    addLog(state.landed.name, 'ruin glyphs read (+12 data): “We also came looking. Leave the lights on.”');
    sfx.found();
  }
}

function step(dt) {
  elapsed += dt;
  for (const k of Object.keys(state.cooldowns)) {
    state.cooldowns[k] = Math.max(0, state.cooldowns[k] - dt);
  }
  state.pulses = state.pulses.filter((p) => (p.age += dt) < 0.85);
  state.particles = state.particles.filter((p) => (p.life -= dt * 1.6) > 0);

  state.solClock += dt;
  if (state.solClock >= 50) {
    state.solClock = 0;
    state.sol += 1;
    const notes = [
      'solar wind fair; the aurora over Velora is showing off.',
      'Haven Ring reports ore prices steady at 6 scrip.',
      'a bright meteor crossed the Kharon Belt and was applauded.',
      'long-range ears hear the Choir humming in tune.',
    ];
    addLog(`SOL ${state.sol}`, notes[state.sol % notes.length]);
  }

  if (state.mode === 'surface') stepSurface(dt);
  else stepSpace(dt);
  syncHud();
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!state.paused) step(dt);
  const time = now / 1000;
  if (state.mode === 'chart') drawChart(ctx, state, time);
  else if (state.mode === 'surface') drawSurface(ctx, state, time);
  else drawSpace(ctx, state, time);
  requestAnimationFrame(frame);
}

// ---------- input ----------

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) event.preventDefault();
  hideBanner();
  keys.add(key);
  if (key === 'e') scan();
  else if (key === 'f') harvest();
  else if (key === 'enter') landOrDock();
  else if (key === 'l' && state.mode === 'surface') launch();
  else if (key === 'm' && state.mode !== 'surface') {
    state.mode = state.mode === 'chart' ? 'space' : 'chart';
    syncHud();
  } else if (key === 'p') {
    state.paused = !state.paused;
    if (state.paused) showBanner('PAUSED', 'Press P to resume the expedition.');
  } else if (key === 'h') {
    showBanner('SHIP CONSOLE',
      'WASD / arrows thrust · click plots an autopilot course · Shift boost · Space brake<br>'
      + 'E scan · F harvest · Enter land / dock · L launch rover · M star chart · P pause<br>'
      + 'Chart 6 worlds, gather 90 data, and dock at Haven Ring to complete the expedition.');
  } else if (key === 'r') window.location.reload();
});
window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));

canvas.addEventListener('click', (event) => {
  hideBanner();
  const rect = canvas.getBoundingClientRect();
  const mx = (event.clientX - rect.left) * (VIEW.w / rect.width);
  const my = (event.clientY - rect.top) * (VIEW.h / rect.height);
  if (state.mode === 'surface') return;
  if (state.mode === 'chart') {
    const pad = 46;
    const wx = (mx - pad) / ((VIEW.w - pad * 2) / WORLD.width);
    const wy = (my - pad - 30) / ((VIEW.h - pad * 2 - 34) / WORLD.height);
    state.waypoint = {
      x: Math.max(30, Math.min(WORLD.width - 30, wx)),
      y: Math.max(30, Math.min(WORLD.height - 30, wy)),
    };
    const near = nearest(PLANETS.concat(SITES), 0);
    void near;
    addLog('NAV', 'course plotted from the star chart. M to return to the helm.');
  } else {
    const cam = cameraFor(state.ship);
    state.waypoint = { x: cam.x + mx, y: cam.y + my };
    const hit = PLANETS.concat(SITES).find((p) =>
      Math.hypot(p.x - state.waypoint.x, p.y - state.waypoint.y) < p.r + 26);
    if (hit) {
      state.target = hit;
      // Park in orbit, not on the surface: approach point on the ship's side.
      const dx = state.ship.x - hit.x;
      const dy = state.ship.y - hit.y;
      const d = Math.hypot(dx, dy) || 1;
      const orbit = hit.r + 85;
      state.waypoint = { x: hit.x + (dx / d) * orbit, y: hit.y + (dy / d) * orbit };
      addLog('NAV', `course set for ${hit.name}. Autopilot engaged; WASD takes the helm.`);
    } else addLog('NAV', 'course plotted. Autopilot engaged; WASD takes the helm.');
  }
  syncHud();
});

$('btn-scan').addEventListener('click', scan);
$('btn-land').addEventListener('click', landOrDock);
$('btn-harvest').addEventListener('click', harvest);
$('btn-chart').addEventListener('click', () => {
  if (state.mode === 'surface') return;
  state.mode = state.mode === 'chart' ? 'space' : 'chart';
  syncHud();
});

// ---------- departure ----------

addLog('HAVEN RING', 'Lantern cast off with full tanks. Velora is first on the chart.');
addLog('ORDERS', 'chart 6 worlds, gather 90 data, bring samples home.');
addLog('NAV', 'course set for VELORA — click anywhere to replot, WASD to fly by hand.');
syncHud();
requestAnimationFrame(frame);
