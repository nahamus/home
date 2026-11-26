// nahamus.com: twinkling stars and a small orbiting system, drawn on one canvas.
// Planets travel on tilted ellipses and pass behind the sun when they're "far" side.
// With prefers-reduced-motion it draws a single still frame.

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

let W = 0, H = 0, dpr = 1, stars = [];

// Orbits: radius as a share of the system size, tilt, speed (radians/s), planet size and colour
const ORBITS = [
  { r: 0.36, tilt: -0.28, speed: 0.55, size: 4.5, color: [120, 190, 255], phase: 0.4 },
  { r: 0.62, tilt: 0.18, speed: 0.32, size: 6.5, color: [255, 190, 120], phase: 2.1 },
  { r: 0.9, tilt: -0.1, speed: 0.19, size: 5.5, color: [190, 150, 255], phase: 4.4 },
];
const FLATTEN = 0.34;   // vertical squash of every orbit (the system is seen from slightly above)
const TRAIL = 26;       // trail length in samples

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  // about one star per 4,500 px², capped so big screens stay light
  const count = Math.min(420, Math.round((W * H) / 4500));
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  stars = Array.from({ length: count }, () => ({
    x: rand() * W, y: rand() * H, r: 0.3 + rand() * 1.2,
    base: 0.25 + rand() * 0.6, speed: 0.4 + rand() * 1.6, phase: rand() * Math.PI * 2,
  }));
}

function drawStars(t) {
  for (const s of stars) {
    const a = s.base * (0.65 + 0.35 * Math.sin(t * s.speed + s.phase));
    ctx.fillStyle = `rgba(230,236,255,${a.toFixed(3)})`;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
  }
}

// Position on orbit o at angle a: [x, y, depth] (depth > 0 means in front of the sun)
function orbitPoint(o, a, R, cx, cy) {
  const ex = Math.cos(a) * o.r * R, ey = Math.sin(a) * o.r * R * FLATTEN;
  const c = Math.cos(o.tilt), s = Math.sin(o.tilt);
  return [cx + ex * c - ey * s, cy + ex * s + ey * c, Math.sin(a)];
}

function drawRing(o, R, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(o.tilt);
  ctx.strokeStyle = "rgba(200,215,255,0.13)"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(0, 0, o.r * R, o.r * R * FLATTEN, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawSun(R, cx, cy, t) {
  const pulse = 1 + 0.04 * Math.sin(t * 1.3);
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.42 * pulse);
  glow.addColorStop(0, "rgba(255,236,200,0.95)");
  glow.addColorStop(0.18, "rgba(255,200,130,0.75)");
  glow.addColorStop(0.45, "rgba(255,140,80,0.18)");
  glow.addColorStop(1, "rgba(255,120,60,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.42 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,246,226,1)";
  ctx.beginPath(); ctx.arc(cx, cy, R * 0.07, 0, Math.PI * 2); ctx.fill();
}

function drawPlanet(o, t, R, cx, cy) {
  const a = o.phase + t * o.speed;
  const [c0, c1, c2] = o.color;
  // trail: earlier positions, fading out
  for (let i = TRAIL; i > 0; i--) {
    const [x, y] = orbitPoint(o, a - i * 0.035, R, cx, cy);
    const k = 1 - i / TRAIL;
    ctx.fillStyle = `rgba(${c0},${c1},${c2},${(0.35 * k * k).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(x, y, o.size * (0.35 + 0.5 * k), 0, Math.PI * 2); ctx.fill();
  }
  const [x, y, depth] = orbitPoint(o, a, R, cx, cy);
  const size = o.size * (0.85 + 0.25 * depth);          // a touch bigger when nearer
  const halo = ctx.createRadialGradient(x, y, 0, x, y, size * 4);
  halo.addColorStop(0, `rgba(${c0},${c1},${c2},0.5)`);
  halo.addColorStop(1, `rgba(${c0},${c1},${c2},0)`);
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, size * 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = `rgb(${Math.min(255, c0 + 60)},${Math.min(255, c1 + 50)},${Math.min(255, c2 + 40)})`;
  ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
}

function frame(ms) {
  const t = ms / 1000;
  ctx.clearRect(0, 0, W, H);
  drawStars(t);
  const R = Math.min(W, H) * 0.38, cx = W / 2, cy = H / 2 - Math.min(W, H) * 0.03;
  for (const o of ORBITS) drawRing(o, R, cx, cy);
  // far side first, then the sun, then the near side, so planets pass behind it
  const sorted = ORBITS.map((o) => ({ o, depth: Math.sin(o.phase + t * o.speed) }));
  for (const { o, depth } of sorted) if (depth < 0) drawPlanet(o, t, R, cx, cy);
  drawSun(R, cx, cy, t);
  for (const { o, depth } of sorted) if (depth >= 0) drawPlanet(o, t, R, cx, cy);
  if (!still) requestAnimationFrame(frame);
}

resize();
window.addEventListener("resize", () => { resize(); if (still) frame(0); });
if (still) frame(12000); else requestAnimationFrame(frame);
