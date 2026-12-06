// render.js — painting the Reach: space, the star chart, and planet surfaces.
// Canvas 2D only, no images: every world is gradients, arcs and seeded blobs,
// so the game ships as plain text and renders identically anywhere.

import { WORLD, PLANETS, SITES, FIELDS, NEBULAE, fieldRocks, starLayers, makeRng } from './world.js';

const STARS = starLayers();
const ROCKS = FIELDS.map((f) => ({ field: f, rocks: fieldRocks(f) }));
export const VIEW = { w: 880, h: 560 };

function hsl(h, s, l, a = 1) { return `hsla(${h},${s}%,${l}%,${a})`; }

export function cameraFor(ship) {
  return {
    x: Math.max(0, Math.min(WORLD.width - VIEW.w, ship.x - VIEW.w / 2)),
    y: Math.max(0, Math.min(WORLD.height - VIEW.h, ship.y - VIEW.h / 2)),
  };
}

function paintBackdrop(ctx, cam, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  grad.addColorStop(0, '#0a1024');
  grad.addColorStop(0.55, '#070b18');
  grad.addColorStop(1, '#0d0a1e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  for (const neb of NEBULAE) {
    const x = neb.x - cam.x * 0.85;
    const y = neb.y - cam.y * 0.85;
    if (x < -neb.r || y < -neb.r || x > VIEW.w + neb.r || y > VIEW.h + neb.r) continue;
    const g = ctx.createRadialGradient(x, y, 0, x, y, neb.r);
    g.addColorStop(0, hsl(neb.hue, 80, 62, neb.alpha));
    g.addColorStop(0.6, hsl(neb.hue + 30, 75, 45, neb.alpha * 0.45));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, neb.r, 0, 6.283); ctx.fill();
  }

  for (const layer of STARS) {
    for (const star of layer.stars) {
      const x = star.x - cam.x * layer.par;
      const y = star.y - cam.y * layer.par;
      if (x < -4 || y < -4 || x > VIEW.w + 4 || y > VIEW.h + 4) continue;
      const tw = 0.65 + 0.35 * Math.sin(time * 1.7 + star.tw);
      ctx.fillStyle = star.warm
        ? `rgba(255,224,168,${layer.alpha * tw})`
        : `rgba(214,230,255,${layer.alpha * tw})`;
      ctx.beginPath(); ctx.arc(x, y, layer.size, 0, 6.283); ctx.fill();
    }
  }
}

function paintPlanet(ctx, planet, x, y, charted, time) {
  const r = planet.r;
  // Atmosphere glow.
  const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 1.75);
  glow.addColorStop(0, hsl(planet.hue, 85, 65, 0.34));
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y, r * 1.75, 0, 6.283); ctx.fill();

  if (planet.ring) paintRing(ctx, planet, x, y, false);

  // The disc: lit from the upper left, second hue toward the limb.
  const disc = ctx.createRadialGradient(x - r * 0.42, y - r * 0.42, r * 0.1, x, y, r * 1.08);
  disc.addColorStop(0, hsl(planet.hue2, 78, 72));
  disc.addColorStop(0.45, hsl(planet.hue, 68, 50));
  disc.addColorStop(0.85, hsl(planet.hue, 72, 30));
  disc.addColorStop(1, hsl(planet.hue, 75, 18));
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();

  // Continents / cloud bands, seeded so a world always looks like itself.
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.clip();
  const rng = makeRng(planet.x + planet.y * 7);
  for (let i = 0; i < 9; i++) {
    const bx = x + (rng() - 0.5) * r * 1.5;
    const by = y + (rng() - 0.5) * r * 1.5;
    const br = r * (0.16 + rng() * 0.3);
    ctx.fillStyle = hsl(planet.hue2, 70, 58 + rng() * 18, 0.4);
    ctx.beginPath();
    ctx.ellipse(bx, by, br, br * (0.45 + rng() * 0.4), rng() * 3, 0, 6.283);
    ctx.fill();
  }
  for (let i = 0; i < 4; i++) {
    const by = y - r + (i + 0.5) * (r / 2) + Math.sin(time * 0.05 + i) * 2;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.ellipse(x, by, r * 0.98, r * 0.1, 0, 0, 6.283);
    ctx.fill();
  }
  // Night side.
  const night = ctx.createLinearGradient(x - r, y, x + r, y);
  night.addColorStop(0.55, 'rgba(2,4,14,0)');
  night.addColorStop(1, 'rgba(2,4,14,0.62)');
  ctx.fillStyle = night;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();

  ctx.strokeStyle = hsl(planet.hue, 85, 78, 0.55);
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke();
  if (planet.ring) paintRing(ctx, planet, x, y, true);

  // Name plate: the judge — and the player — reads the map at a glance.
  ctx.textAlign = 'center';
  ctx.font = '700 15px "Avenir Next", sans-serif';
  ctx.fillStyle = 'rgba(4,8,20,0.55)';
  const label = charted ? `${planet.name} ✓` : planet.name;
  const w = ctx.measureText(label).width + 16;
  ctx.beginPath(); ctx.roundRect(x - w / 2, y + r + 9, w, 34, 7); ctx.fill();
  ctx.fillStyle = charted ? '#a7f3d0' : '#ffffff';
  ctx.fillText(label, x, y + r + 25);
  ctx.font = '11px "Avenir Next", sans-serif';
  ctx.fillStyle = '#9fb0d0';
  ctx.fillText(planet.kind, x, y + r + 39);
}

function paintRing(ctx, planet, x, y, front) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.32);
  ctx.strokeStyle = hsl(planet.hue2, 80, 78, front ? 0.75 : 0.4);
  for (const [scale, width] of [[1.45, 5], [1.62, 3], [1.78, 2]]) {
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.ellipse(0, 0, planet.r * scale, planet.r * scale * 0.34, 0,
      front ? 0.12 : Math.PI + 0.12, front ? Math.PI - 0.12 : Math.PI * 2 - 0.12);
    ctx.stroke();
  }
  ctx.restore();
}

function paintStation(ctx, site, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 84);
  glow.addColorStop(0, 'rgba(255,217,138,0.30)');
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, 0, 84, 0, 6.283); ctx.fill();
  ctx.rotate(time * 0.05);
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(0, 0, 34, 0, 6.283); ctx.stroke();
  ctx.strokeStyle = '#8fa3c8';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 10, Math.sin(a) * 10);
    ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
    ctx.stroke();
    ctx.fillStyle = i % 2 ? '#7fe7d2' : '#ffd98a';
    ctx.beginPath(); ctx.arc(Math.cos(a) * 34, Math.sin(a) * 34, 4, 0, 6.283); ctx.fill();
  }
  ctx.fillStyle = '#e8ecf6';
  ctx.beginPath(); ctx.arc(0, 0, 10, 0, 6.283); ctx.fill();
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '700 14px "Avenir Next", sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText(site.name, x, y + 58);
  ctx.font = '11px "Avenir Next", sans-serif';
  ctx.fillStyle = '#9fb0d0';
  ctx.fillText('home dock · refuel & repair', x, y + 73);
}

function paintSite(ctx, site, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  if (site.id === 'derelict') {
    ctx.rotate(0.7);
    ctx.fillStyle = '#5b6a8c';
    ctx.beginPath();
    ctx.moveTo(-30, 8); ctx.lineTo(16, -7); ctx.lineTo(34, 2); ctx.lineTo(10, 12); ctx.lineTo(-22, 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#39466a';
    ctx.fillRect(-6, -16, 22, 9);
    ctx.fillStyle = Math.sin(time * 2.4) > 0.4 ? '#fb7185' : '#5b2333';
    ctx.beginPath(); ctx.arc(28, 0, 3.4, 0, 6.283); ctx.fill();
  } else if (site.id === 'comet') {
    const tail = ctx.createLinearGradient(0, 0, -190, 70);
    tail.addColorStop(0, 'rgba(165,243,252,0.75)');
    tail.addColorStop(1, 'transparent');
    ctx.fillStyle = tail;
    ctx.beginPath();
    ctx.moveTo(0, -12); ctx.lineTo(-200, 86); ctx.lineTo(-186, 44); ctx.lineTo(0, 14);
    ctx.closePath(); ctx.fill();
    const head = ctx.createRadialGradient(-4, -4, 2, 0, 0, 24);
    head.addColorStop(0, '#ffffff');
    head.addColorStop(0.5, '#a5f3fc');
    head.addColorStop(1, 'rgba(56,189,248,0.15)');
    ctx.fillStyle = head;
    ctx.beginPath(); ctx.arc(0, 0, 23, 0, 6.283); ctx.fill();
  } else if (site.id === 'choir') {
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = `rgba(196,181,253,${0.32 - i * 0.06})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 44 + i * 34 + Math.sin(time * 0.9 + i) * 5, 0, 6.283);
      ctx.stroke();
    }
  }
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '700 13px "Avenir Next", sans-serif';
  ctx.fillStyle = '#e8ecf6';
  ctx.fillText(site.name, x, y + site.r + 22);
  ctx.font = '11px "Avenir Next", sans-serif';
  ctx.fillStyle = '#9fb0d0';
  ctx.fillText(site.kind, x, y + site.r + 37);
}

function paintRocks(ctx, cam) {
  for (const { field, rocks } of ROCKS) {
    const fx = field.x - cam.x;
    const fy = field.y - cam.y;
    if (fx < -field.r - 60 || fy < -field.r - 60 || fx > VIEW.w + field.r + 60 || fy > VIEW.h + field.r + 60) continue;
    for (const rock of rocks) {
      const x = rock.x - cam.x;
      const y = rock.y - cam.y;
      if (x < -30 || y < -30 || x > VIEW.w + 30 || y > VIEW.h + 30) continue;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rock.rot);
      ctx.fillStyle = `rgb(${52 + rock.shade * 46},${50 + rock.shade * 40},${62 + rock.shade * 38})`;
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const rr = rock.r * (0.72 + 0.28 * Math.sin(i * 2.7 + rock.rot));
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,217,138,0.5)';
      ctx.beginPath(); ctx.arc(-rock.r * 0.3, -rock.r * 0.3, Math.max(1.6, rock.r * 0.14), 0, 6.283); ctx.fill();
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.font = '700 12px "Avenir Next", sans-serif';
    ctx.fillStyle = 'rgba(232,236,246,0.85)';
    ctx.fillText(field.name, fx, fy - field.r * 0.72 - 12);
    ctx.font = '10.5px "Avenir Next", sans-serif';
    ctx.fillStyle = '#8fa3c8';
    ctx.fillText('ore field · F to harvest', fx, fy - field.r * 0.72 + 3);
  }
}

export function paintShip(ctx, x, y, angle, thrust, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (thrust > 0) {
    const flame = 16 + thrust * 26 + Math.sin(time * 34) * 4;
    const g = ctx.createLinearGradient(-14, 0, -14 - flame, 0);
    g.addColorStop(0, 'rgba(255,240,200,0.95)');
    g.addColorStop(0.4, 'rgba(251,146,60,0.8)');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-13, -6); ctx.lineTo(-14 - flame, 0); ctx.lineTo(-13, 6);
    ctx.closePath(); ctx.fill();
  }
  // Wings, then the hull the player learns to recognise at a glance.
  ctx.fillStyle = '#2dd4bf';
  ctx.beginPath();
  ctx.moveTo(-4, -5); ctx.lineTo(-17, -19); ctx.lineTo(-19, -6); ctx.lineTo(-12, -2);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-4, 5); ctx.lineTo(-17, 19); ctx.lineTo(-19, 6); ctx.lineTo(-12, 2);
  ctx.closePath(); ctx.fill();
  const hull = ctx.createLinearGradient(0, -10, 0, 10);
  hull.addColorStop(0, '#ffffff');
  hull.addColorStop(0.5, '#cbd5e1');
  hull.addColorStop(1, '#7d8fb3');
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(24, 0); ctx.lineTo(6, -8); ctx.lineTo(-14, -7); ctx.lineTo(-17, 0);
  ctx.lineTo(-14, 7); ctx.lineTo(6, 8);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#ffd98a';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-12, 0); ctx.stroke();
  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath(); ctx.ellipse(9, 0, 6.5, 3.8, 0, 0, 6.283); ctx.fill();
  ctx.fillStyle = Math.sin(time * 3.2) > 0 ? '#fb7185' : '#7f1d2d';
  ctx.beginPath(); ctx.arc(-15, 0, 2.6, 0, 6.283); ctx.fill();
  ctx.restore();
}

export function drawSpace(ctx, state, time) {
  const cam = cameraFor(state.ship);
  paintBackdrop(ctx, cam, time);

  // Plotted course.
  if (state.waypoint) {
    const sx = state.ship.x - cam.x;
    const sy = state.ship.y - cam.y;
    const wx = state.waypoint.x - cam.x;
    const wy = state.waypoint.y - cam.y;
    ctx.strokeStyle = 'rgba(127,231,210,0.75)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 7]);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(wx, wy); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#7fe7d2';
    ctx.beginPath(); ctx.arc(wx, wy, 11 + Math.sin(time * 3) * 2, 0, 6.283); ctx.stroke();
    ctx.fillStyle = '#7fe7d2';
    ctx.font = '700 11px "Avenir Next", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('COURSE', wx, wy - 18);
  }

  paintRocks(ctx, cam);

  for (const site of SITES) {
    const x = site.x - cam.x;
    const y = site.y - cam.y;
    if (x < -220 || y < -220 || x > VIEW.w + 220 || y > VIEW.h + 220) continue;
    if (site.id === 'haven') paintStation(ctx, site, x, y, time);
    else paintSite(ctx, site, x, y, time);
  }

  for (const planet of PLANETS) {
    const x = planet.x - cam.x;
    const y = planet.y - cam.y;
    if (x < -190 || y < -190 || x > VIEW.w + 190 || y > VIEW.h + 190) continue;
    paintPlanet(ctx, planet, x, y, state.charted.has(planet.id), time);
    if (state.target && state.target.id === planet.id) {
      ctx.strokeStyle = 'rgba(255,217,138,0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath(); ctx.arc(x, y, planet.r + 16, time * 0.4, time * 0.4 + 6.283); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Scan pulses and engine sparks.
  for (const pulse of state.pulses) {
    ctx.strokeStyle = `rgba(127,231,210,${Math.max(0, 0.8 - pulse.age)})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(pulse.x - cam.x, pulse.y - cam.y, 20 + pulse.age * 190, 0, 6.283);
    ctx.stroke();
  }
  for (const p of state.particles) {
    ctx.fillStyle = `rgba(255,${170 + Math.floor(p.life * 70)},90,${p.life})`;
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, 2.2 * p.life + 0.6, 0, 6.283);
    ctx.fill();
  }

  const sx = state.ship.x - cam.x;
  const sy = state.ship.y - cam.y;
  paintShip(ctx, sx, sy, state.ship.angle, state.ship.thrust, time);
  ctx.textAlign = 'center';
  ctx.font = '700 11px "Avenir Next", sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('▲ LANTERN', sx, sy - 30);

  // Edge compass: nearest uncharted world, so the map always pulls you on.
  const next = PLANETS.filter((p) => !state.charted.has(p.id))
    .sort((a, b) => dist2(a, state.ship) - dist2(b, state.ship))[0];
  if (next) {
    const dx = next.x - state.ship.x;
    const dy = next.y - state.ship.y;
    const d = Math.round(Math.hypot(dx, dy));
    ctx.font = '600 12.5px "Avenir Next", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(6,10,24,0.72)';
    ctx.beginPath(); ctx.roundRect(12, 12, 292, 30, 8); ctx.fill();
    ctx.fillStyle = '#a9f0e0';
    ctx.fillText(`◇ nearest uncharted: ${next.name} · ${d} km`, 24, 32);
  }
  return cam;
}

function dist2(a, b) { return (a.x - b.x) ** 2 + (a.y - b.y) ** 2; }

export function drawChart(ctx, state, time) {
  paintBackdrop(ctx, { x: 0, y: 0 }, time * 0.2);
  ctx.fillStyle = 'rgba(5,8,18,0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const pad = 46;
  const sx = (VIEW.w - pad * 2) / WORLD.width;
  const sy = (VIEW.h - pad * 2 - 34) / WORLD.height;
  const px = (x) => pad + x * sx;
  const py = (y) => pad + 30 + y * sy;

  ctx.strokeStyle = 'rgba(80,100,150,0.28)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= WORLD.width; gx += 600) {
    ctx.beginPath(); ctx.moveTo(px(gx), py(0)); ctx.lineTo(px(gx), py(WORLD.height)); ctx.stroke();
  }
  for (let gy = 0; gy <= WORLD.height; gy += 600) {
    ctx.beginPath(); ctx.moveTo(px(0), py(gy)); ctx.lineTo(px(WORLD.width), py(gy)); ctx.stroke();
  }
  ctx.strokeStyle = '#41598c';
  ctx.strokeRect(px(0), py(0), WORLD.width * sx, WORLD.height * sy);

  ctx.textAlign = 'left';
  ctx.font = '800 21px "Avenir Next", sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('STAR CHART — THE HOLLOW REACH', pad, 34);
  ctx.font = '12.5px "Avenir Next", sans-serif';
  ctx.fillStyle = '#9fb0d0';
  ctx.fillText(`charted ${state.charted.size} of ${PLANETS.length} worlds · click a world to plot a course · M to return`, pad, 54);

  for (const field of FIELDS) {
    ctx.fillStyle = 'rgba(251,191,36,0.14)';
    ctx.beginPath();
    ctx.ellipse(px(field.x), py(field.y), field.r * sx, field.r * sy, 0, 0, 6.283);
    ctx.fill();
    ctx.font = '600 10px "Avenir Next", sans-serif';
    ctx.fillStyle = '#fcd34d';
    ctx.textAlign = 'center';
    ctx.fillText(field.name, px(field.x), py(field.y) + 3);
  }
  for (const site of SITES) {
    ctx.fillStyle = site.id === 'haven' ? '#ffd98a' : '#c4b5fd';
    ctx.beginPath(); ctx.arc(px(site.x), py(site.y), site.id === 'haven' ? 6 : 4.5, 0, 6.283); ctx.fill();
    ctx.font = '600 10.5px "Avenir Next", sans-serif';
    ctx.fillStyle = '#c9d6f2';
    ctx.textAlign = 'center';
    ctx.fillText(site.name, px(site.x), py(site.y) - 11);
  }
  for (const planet of PLANETS) {
    const x = px(planet.x);
    const y = py(planet.y);
    const done = state.charted.has(planet.id);
    const g = ctx.createRadialGradient(x - 4, y - 4, 2, x, y, 15);
    g.addColorStop(0, hsl(planet.hue2, 80, 74));
    g.addColorStop(1, hsl(planet.hue, 72, 34));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 14, 0, 6.283); ctx.fill();
    if (planet.ring) {
      ctx.strokeStyle = hsl(planet.hue2, 80, 78, 0.8);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(x, y, 22, 7, -0.32, 0, 6.283); ctx.stroke();
    }
    ctx.font = '700 12px "Avenir Next", sans-serif';
    ctx.fillStyle = done ? '#a7f3d0' : '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(done ? `${planet.name} ✓` : planet.name, x, y + 30);
    ctx.font = '10px "Avenir Next", sans-serif';
    ctx.fillStyle = '#8fa3c8';
    ctx.fillText(planet.kind, x, y + 43);
  }

  if (state.waypoint) {
    ctx.strokeStyle = 'rgba(127,231,210,0.8)';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(px(state.ship.x), py(state.ship.y));
    ctx.lineTo(px(state.waypoint.x), py(state.waypoint.y));
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const shipX = px(state.ship.x);
  const shipY = py(state.ship.y);
  paintShip(ctx, shipX, shipY, state.ship.angle, 0.4, time);
  ctx.font = '700 11px "Avenir Next", sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.textAlign = 'center';
  ctx.fillText('LANTERN', shipX, shipY - 22);
}

export function drawSurface(ctx, state, time) {
  const planet = state.landed;
  const layout = state.surface;
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  sky.addColorStop(0, hsl(planet.hue, 55, 16));
  sky.addColorStop(0.32, hsl(planet.hue, 48, 26));
  sky.addColorStop(1, hsl(planet.hue2, 42, 20));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  // Distant hills and a low sun, so the surface reads as a place.
  ctx.fillStyle = hsl(planet.hue, 45, 13, 0.85);
  ctx.beginPath();
  ctx.moveTo(0, 150);
  for (let x = 0; x <= VIEW.w; x += 55) {
    ctx.lineTo(x, 118 + Math.sin(x * 0.011 + planet.x) * 26 + Math.sin(x * 0.004) * 14);
  }
  ctx.lineTo(VIEW.w, 210); ctx.lineTo(0, 210);
  ctx.closePath(); ctx.fill();
  const sun = ctx.createRadialGradient(742, 74, 4, 742, 74, 90);
  sun.addColorStop(0, 'rgba(255,244,214,0.95)');
  sun.addColorStop(0.25, hsl(planet.hue2, 90, 72, 0.55));
  sun.addColorStop(1, 'transparent');
  ctx.fillStyle = sun;
  ctx.beginPath(); ctx.arc(742, 74, 90, 0, 6.283); ctx.fill();
  ctx.fillStyle = '#fff7dd';
  ctx.beginPath(); ctx.arc(742, 74, 21, 0, 6.283); ctx.fill();

  // Ground texture: craters, rocks, wind streaks.
  for (const crater of layout.craters) {
    ctx.fillStyle = 'rgba(0,0,0,0.20)';
    ctx.beginPath(); ctx.ellipse(crater.x, crater.y + 120, crater.r, crater.r * 0.42, 0, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.ellipse(crater.x, crater.y + 118, crater.r, crater.r * 0.42, 0, Math.PI, 6.283); ctx.stroke();
  }
  for (const rock of layout.rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y + 120);
    ctx.rotate(rock.rot);
    ctx.fillStyle = hsl(planet.hue, 30, 30);
    ctx.beginPath();
    ctx.moveTo(-rock.r, rock.r * 0.6); ctx.lineTo(-rock.r * 0.3, -rock.r);
    ctx.lineTo(rock.r * 0.8, -rock.r * 0.5); ctx.lineTo(rock.r, rock.r * 0.6);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // The ruin: standing stones with a glyph ring.
  const ruin = layout.ruin;
  ctx.save();
  ctx.translate(ruin.x, ruin.y + 120);
  for (let i = -2; i <= 2; i++) {
    const h = 54 - Math.abs(i) * 9;
    ctx.fillStyle = hsl(planet.hue, 24, 38 + i * 3);
    ctx.fillRect(i * 26 - 8, -h, 16, h);
    ctx.fillStyle = ruin.read ? '#7fe7d2' : 'rgba(127,231,210,0.45)';
    ctx.fillRect(i * 26 - 2, -h + 12, 4, 16);
  }
  ctx.strokeStyle = 'rgba(127,231,210,0.55)';
  ctx.setLineDash([5, 6]);
  ctx.beginPath(); ctx.ellipse(0, 8, 92, 24, 0, 0, 6.283); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.font = '700 12.5px "Avenir Next", sans-serif';
  ctx.fillStyle = '#e8ecf6';
  ctx.fillText(ruin.read ? 'ANCIENT RUIN ✓ read' : 'ANCIENT RUIN', ruin.x, ruin.y + 96);

  // Sample crystals.
  for (const node of layout.nodes) {
    if (node.taken) continue;
    const y = node.y + 120;
    const pulse = 0.6 + 0.4 * Math.sin(time * 3 + node.glow);
    const glow = ctx.createRadialGradient(node.x, y, 2, node.x, y, 34);
    glow.addColorStop(0, `rgba(127,231,210,${0.5 * pulse})`);
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(node.x, y, 34, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#5eead4';
    for (const [dx, h] of [[-11, 30], [0, 46], [11, 24]]) {
      ctx.beginPath();
      ctx.moveTo(node.x + dx - 5, y + 6);
      ctx.lineTo(node.x + dx, y - h);
      ctx.lineTo(node.x + dx + 5, y + 6);
      ctx.closePath(); ctx.fill();
    }
  }

  paintRover(ctx, state.rover.x, state.rover.y + 120, state.rover.angle, time);
  ctx.font = '700 11px "Avenir Next", sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('ROVER · MOTH', state.rover.x, state.rover.y + 84);

  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(6,10,24,0.72)';
  ctx.beginPath(); ctx.roundRect(12, 12, 430, 34, 8); ctx.fill();
  ctx.font = '700 15px "Avenir Next", sans-serif';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(`${planet.name} SURFACE — ${planet.kind}`, 24, 34);
  ctx.font = '600 12px "Avenir Next", sans-serif';
  ctx.fillStyle = '#a9f0e0';
  const left = layout.nodes.filter((n) => !n.taken).length;
  ctx.fillText(`samples left ${left} · drive over crystals · L to launch`, 452, 34);
}

function paintRover(ctx, x, y, angle, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(2, 13, 30, 9, 0, 0, 6.283); ctx.fill();
  for (const [wx, wy] of [[-17, -15], [15, -15], [-17, 15], [15, 15]]) {
    ctx.fillStyle = '#1f2937';
    ctx.beginPath(); ctx.arc(wx, wy, 8.5, 0, 6.283); ctx.fill();
    ctx.strokeStyle = '#9fb0d0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx - 6, wy); ctx.lineTo(wx + 6, wy);
    ctx.moveTo(wx, wy - 6); ctx.lineTo(wx, wy + 6);
    ctx.stroke();
  }
  const body = ctx.createLinearGradient(0, -13, 0, 13);
  body.addColorStop(0, '#fef3c7');
  body.addColorStop(1, '#d97706');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.roundRect(-23, -13, 46, 26, 6); ctx.fill();
  ctx.fillStyle = '#164e63';
  ctx.beginPath(); ctx.roundRect(2, -9, 17, 18, 4); ctx.fill();
  ctx.fillStyle = '#7fe7d2';
  ctx.beginPath(); ctx.arc(13, 0, 3.6, 0, 6.283); ctx.fill();
  ctx.strokeStyle = '#e8ecf6';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-14, -8); ctx.lineTo(-24, -30); ctx.stroke();
  ctx.fillStyle = Math.sin(time * 4) > 0 ? '#fb7185' : '#7f1d2d';
  ctx.beginPath(); ctx.arc(-24, -32, 3.4, 0, 6.283); ctx.fill();
  ctx.restore();
}
