const canvas = document.getElementById("caveCanvas");
const ctx = canvas.getContext("2d");
const shieldHud = document.getElementById("shieldHud");
const scoreHud = document.getElementById("scoreHud");

const W = canvas.width;
const H = canvas.height;
let shakeTimer = 0;

function triggerChainReaction(originX, radius) {
  shakeTimer = Math.max(shakeTimer, 14);

  for (const r of fallingRocks) {
    if (r.state === "idle" && Math.abs(r.x + r.w / 2 - originX) <= radius) {
      r.state = "warning";
      r.timer = 14;
      r.fallTime = 0;
      r.vx = r.pattern === "angled" ? (player.x + player.w / 2 >= r.x + r.w / 2 ? 1.35 : -1.35) : 0;
    }
  }

  for (const b of rollingBoulders) {
    if (b.state === "idle" && Math.abs(b.x - originX) <= radius + 40) {
      b.state = "rolling";
      b.vx = player.x + player.w / 2 < b.x ? -2.6 : 2.6;
    }
  }
}

// Input state
const keys = new Set();
window.addEventListener("keydown", (e) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
    e.preventDefault();
  }
  keys.add(e.code);
  if (e.code === "KeyR" || (e.code === "Enter" && player.reachedExit)) {
    resetPlayer();
  }
  if ((e.code === "KeyE" || e.code === "ShiftLeft" || e.code === "ShiftRight") && !e.repeat) {
    activateShield();
  }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => keys.clear());
canvas.addEventListener("click", () => {
  if (player.reachedExit) {
    resetPlayer();
  }
});

// Pressure switches, temporary bridges, and blocked pathways
const switches = [
  { id: "sw1", x: 138, y: 396, w: 34, h: 8, targetId: "bridge-1", duration: 185, timer: 0, color: "#4ef2ff" },
  { id: "sw2", x: 495, y: 258, w: 34, h: 8, targetId: "gate-1", duration: 195, timer: 0, color: "#5cffb0" }
];

const temporaryBridges = [
  { id: "bridge-1", x: 385, y: 310, w: 95, h: 16, active: false, color: "#4ef2ff" }
];

const blockedGates = [
  { id: "gate-1", x: 766, y: 132, w: 22, h: 80, open: false, color: "#5cffb0" }
];

// Floating & temporary crystal platforms that disappear after being landed on
const crystalPlatforms = [
  { id: "cp-1", x: 318, baseY: 224, y: 224, w: 74, h: 16, phase: 0.4, state: "solid", timer: 0, color: "#ff5ce1" },
  { id: "cp-2", x: 650, baseY: 245, y: 245, w: 76, h: 16, phase: 2.1, state: "solid", timer: 0, color: "#4ef2ff" }
];

// Moving platforms that oscillate horizontally and carry the player
const movingPlatforms = [
  { id: "mp-1", baseX: 255, x: 255, y: 276, w: 68, h: 16, range: 46, speed: 0.0022, phase: 0, dx: 0 },
  { id: "mp-2", baseX: 605, x: 605, y: 186, w: 64, h: 16, range: 42, speed: 0.0026, phase: 1.6, dx: 0 }
];

// Spike floors along the cavern floor
const spikeFloors = [
  { x: 300, y: 480, w: 90, h: 12 },
  { x: 620, y: 480, w: 84, h: 12 }
];

// Hidden rock traps that trigger when stepped on
const hiddenTraps = [
  { x: 455, y: 406, w: 28, h: 4, state: "armed", timer: 0, burstY: 410 },
  { x: 660, y: 321, w: 28, h: 4, state: "armed", timer: 0, burstY: 325 }
];

// Collapsing stone platforms that crumble after being landed on
const collapsingPlatforms = [
  { id: "col-1", x: 185, y: 215, w: 68, h: 18, state: "solid", timer: 0 },
  { id: "col-2", x: 520, y: 336, w: 64, h: 18, state: "solid", timer: 0 }
];

function getActivePlatforms() {
  const active = [...platforms];
  for (const b of temporaryBridges) {
    if (b.active) active.push(b);
  }
  for (const g of blockedGates) {
    if (!g.open) active.push(g);
  }
  for (const cp of crystalPlatforms) {
    if (cp.state !== "gone") active.push(cp);
  }
  for (const mp of movingPlatforms) {
    active.push(mp);
  }
  for (const cp of collapsingPlatforms) {
    if (cp.state !== "collapsed") active.push(cp);
  }
  return active;
}

// Rocky platforms (single-screen layout)
const platforms = [
  // Cave floor
  { x: 0, y: 492, w: 960, h: 48, type: "floor" },
  // Left starting ledge
  { x: 36, y: 404, w: 170, h: 26, type: "rock" },
  // Mid-left stepping stone
  { x: 245, y: 344, w: 140, h: 24, type: "rock" },
  // Lower-center bridge
  { x: 425, y: 410, w: 165, h: 26, type: "rock" },
  // Center-high crystal shelf
  { x: 430, y: 266, w: 150, h: 24, type: "rock" },
  // Right-mid ledge
  { x: 635, y: 325, w: 145, h: 25, type: "rock" },
  // Narrow precision landing pillars
  { x: 585, y: 242, w: 46, h: 18, type: "rock" },
  { x: 702, y: 248, w: 44, h: 18, type: "rock" },
  // Upper-right exit ledge
  { x: 760, y: 212, w: 175, h: 28, type: "rock" }
];

// Glowing crystals placed on platforms and cave walls
const crystals = [
  { x: 92, y: 404, color: "#4ef2ff", glow: "rgba(78, 242, 255, 0.32)", scale: 1.0, phase: 0.2 },
  { x: 315, y: 344, color: "#ff5ce1", glow: "rgba(255, 92, 225, 0.30)", scale: 0.9, phase: 1.4 },
  { x: 505, y: 266, color: "#5cffb0", glow: "rgba(92, 255, 176, 0.30)", scale: 1.15, phase: 2.3 },
  { x: 520, y: 492, color: "#4ef2ff", glow: "rgba(78, 242, 255, 0.28)", scale: 1.25, phase: 0.8 },
  { x: 706, y: 325, color: "#ffbd4a", glow: "rgba(255, 189, 74, 0.28)", scale: 0.95, phase: 3.1 },
  { x: 795, y: 492, color: "#ff5ce1", glow: "rgba(255, 92, 225, 0.28)", scale: 1.1, phase: 4.0 },
  // Ceiling crystals
  { x: 210, y: 26, color: "#4ef2ff", glow: "rgba(78, 242, 255, 0.22)", scale: 0.85, phase: 1.9, inverted: true },
  { x: 615, y: 22, color: "#5cffb0", glow: "rgba(92, 255, 176, 0.22)", scale: 0.9, phase: 2.8, inverted: true }
];

// Visible exit archway on upper-right ledge
const exitPortal = {
  x: 842,
  y: 128,
  w: 64,
  h: 84
};

// Ambient floating dust / crystal motes
const motes = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 97) % W,
  y: (i * 61) % (H - 60),
  r: 1 + (i % 3) * 0.7,
  speedY: -0.15 - (i % 4) * 0.06,
  drift: (i % 5) * 0.3,
  alpha: 0.25 + (i % 5) * 0.1
}));

// Static stalactites along the ceiling
const stalactites = [
  { x: 65, w: 34, h: 68 },
  { x: 145, w: 24, h: 46 },
  { x: 285, w: 40, h: 82 },
  { x: 390, w: 26, h: 52 },
  { x: 525, w: 38, h: 74 },
  { x: 685, w: 30, h: 58 },
  { x: 785, w: 22, h: 42 }
];

// Collectible crystals placed throughout the cave
const collectibles = [
  { x: 295, y: 318, value: 100, color: "#7ee8fa", collected: false, phase: 0.2 },
  { x: 355, y: 196, value: 250, color: "#ff5ce1", collected: false, phase: 1.1 },
  { x: 465, y: 382, value: 100, color: "#5cffb0", collected: false, phase: 2.0 },
  { x: 688, y: 215, value: 250, color: "#ffbd4a", collected: false, phase: 2.9 },
  { x: 705, y: 296, value: 100, color: "#7ee8fa", collected: false, phase: 3.7 },
  { x: 895, y: 462, value: 250, color: "#ff5ce1", collected: false, phase: 4.5 }
];

// Rolling boulders that react to player movement and platform interactions
const rollingBoulders = [
  { homeX: 555, homeY: 382, x: 555, y: 382, r: 14, vx: 0, vy: 0, angle: 0, state: "idle", timer: 0, triggerRange: 140 },
  { homeX: 860, homeY: 464, x: 860, y: 464, r: 16, vx: 0, vy: 0, angle: 0, state: "idle", timer: 0, triggerRange: 180 }
];

// Falling rocks triggered by player movement (varied sizes & falling patterns)
const fallingRocks = [
  { homeX: 165, homeY: 30, x: 165, y: 30, w: 18, h: 16, size: "small", pattern: "straight", vx: 0, vy: 0, state: "idle", timer: 0, triggerRange: 85, fallTime: 0 },
  { homeX: 255, homeY: 28, x: 255, y: 28, w: 26, h: 24, size: "medium", pattern: "sway", vx: 0, vy: 0, state: "idle", timer: 0, triggerRange: 90, fallTime: 0 },
  { homeX: 375, homeY: 26, x: 375, y: 26, w: 36, h: 32, size: "large", pattern: "straight", vx: 0, vy: 0, state: "idle", timer: 0, triggerRange: 95, fallTime: 0 },
  { homeX: 495, homeY: 30, x: 495, y: 30, w: 20, h: 18, size: "small", pattern: "angled", vx: 0, vy: 0, state: "idle", timer: 0, triggerRange: 90, fallTime: 0 },
  { homeX: 615, homeY: 28, x: 615, y: 28, w: 28, h: 25, size: "medium", pattern: "sway", vx: 0, vy: 0, state: "idle", timer: 0, triggerRange: 95, fallTime: 0 },
  { homeX: 745, homeY: 26, x: 745, y: 26, w: 34, h: 30, size: "large", pattern: "angled", vx: 0, vy: 0, state: "idle", timer: 0, triggerRange: 90, fallTime: 0 }
];

// Player state
const player = {
  x: 70,
  y: 446,
  w: 24,
  h: 36,
  vx: 0,
  vy: 0,
  maxSpeed: 3.8,
  accel: 0.55,
  airAccel: 0.38,
  friction: 0.78,
  airFriction: 0.9,
  jumpForce: -10.8,
  gravity: 0.52,
  grounded: false,
  coyoteTimer: 0,
  jumpBufferTimer: 0,
  jumpHeld: false,
  facing: 1,
  reachedExit: false,
  maxShields: 1,
  shields: 1,
  shieldTimer: 0,
  score: 0,
  elapsedTime: 0,
  totalScore: 0
};

function updateScoreHud() {
  if (!scoreHud) return;
  scoreHud.textContent = `Score: ${player.score}`;
}

function updateShieldHud() {
  if (!shieldHud) return;
  shieldHud.textContent = `Shields: ${player.shields} / ${player.maxShields}`;
  shieldHud.style.color = player.shields > 0 ? "#7ee8fa" : "#ff7b7b";
}

function activateShield() {
  if (player.reachedExit || player.shields <= 0 || player.shieldTimer > 0) return;
  player.shields -= 1;
  player.shieldTimer = 85;
  updateShieldHud();
}

function resetPlayer() {
  player.x = 70;
  player.y = 446;
  player.vx = 0;
  player.vy = 0;
  player.grounded = false;
  player.coyoteTimer = 0;
  player.jumpBufferTimer = 0;
  player.jumpHeld = false;
  player.facing = 1;
  player.reachedExit = false;
  player.shields = player.maxShields;
  player.shieldTimer = 0;
  player.score = 0;
  player.elapsedTime = 0;
  player.totalScore = 0;
  updateShieldHud();
  updateScoreHud();

  for (const c of collectibles) {
    c.collected = false;
  }

  for (const r of fallingRocks) {
    r.x = r.homeX;
    r.y = r.homeY;
    r.vx = 0;
    r.vy = 0;
    r.state = "idle";
    r.timer = 0;
    r.fallTime = 0;
  }

  for (const sw of switches) {
    sw.timer = 0;
  }
  for (const b of temporaryBridges) {
    b.active = false;
  }
  for (const g of blockedGates) {
    g.open = false;
  }
  for (const cp of crystalPlatforms) {
    cp.y = cp.baseY;
    cp.state = "solid";
    cp.timer = 0;
  }
  for (const mp of movingPlatforms) {
    mp.x = mp.baseX;
    mp.dx = 0;
  }
  for (const b of rollingBoulders) {
    b.x = b.homeX;
    b.y = b.homeY;
    b.vx = 0;
    b.vy = 0;
    b.angle = 0;
    b.state = "idle";
    b.timer = 0;
  }
}

function updatePlayer(dt) {
  if (player.reachedExit) return;

  player.elapsedTime += dt / 60;

  if (player.shieldTimer > 0) {
    player.shieldTimer = Math.max(0, player.shieldTimer - dt);
  }

  const left = keys.has("ArrowLeft") || keys.has("KeyA");
  const right = keys.has("ArrowRight") || keys.has("KeyD");
  const jumpDown = keys.has("ArrowUp") || keys.has("KeyW") || keys.has("Space");
  const jumpJustPressed = jumpDown && !player.jumpHeld;
  player.jumpHeld = jumpDown;

  if (jumpJustPressed) {
    player.jumpBufferTimer = 7;
  } else if (player.jumpBufferTimer > 0) {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }
  const moveDir = (right ? 1 : 0) - (left ? 1 : 0);

  if (moveDir !== 0) {
    const accel = player.grounded ? player.accel : player.airAccel;
    player.vx += moveDir * accel * dt;
    player.vx = Math.max(-player.maxSpeed, Math.min(player.maxSpeed, player.vx));
    player.facing = moveDir;
  } else {
    const damping = Math.pow(player.grounded ? player.friction : player.airFriction, dt);
    player.vx *= damping;
    if (Math.abs(player.vx) < 0.08) player.vx = 0;
  }

  if (player.grounded) {
    player.coyoteTimer = 7;
  } else if (player.coyoteTimer > 0) {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }

  if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
    player.vy = player.jumpForce;
    player.grounded = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
  }

  // Variable jump height when releasing jump early
  if (!jumpDown && player.vy < -2.5) {
    player.vy *= Math.pow(0.55, dt);
  }

  player.vy = Math.min(player.vy + player.gravity * dt, 12);

  // Horizontal movement & solid platform side collision
  player.x += player.vx * dt;
  if (player.x < 12) {
    player.x = 12;
    player.vx = 0;
  }
  if (player.x + player.w > W - 12) {
    player.x = W - 12 - player.w;
    player.vx = 0;
  }

  const activePlatforms = getActivePlatforms();

  for (const p of activePlatforms) {
    if (
      player.x < p.x + p.w &&
      player.x + player.w > p.x &&
      player.y < p.y + p.h &&
      player.y + player.h > p.y
    ) {
      if (player.vx > 0) {
        player.x = p.x - player.w;
        player.vx = 0;
      } else if (player.vx < 0) {
        player.x = p.x + p.w;
        player.vx = 0;
      }
    }
  }

  // Vertical movement & solid platform top/bottom collision
  player.y += player.vy * dt;
  player.grounded = false;

  for (const p of activePlatforms) {
    if (
      player.x < p.x + p.w &&
      player.x + player.w > p.x &&
      player.y < p.y + p.h &&
      player.y + player.h > p.y
    ) {
      if (player.vy >= 0) {
        player.y = p.y - player.h;
        player.vy = 0;
        player.grounded = true;
      } else if (player.vy < 0) {
        player.y = p.y + p.h;
        player.vy = 0;
      }
    }
  }

  // Check exit portal overlap
  const overlapExit =
    player.x + player.w > exitPortal.x + 12 &&
    player.x < exitPortal.x + exitPortal.w - 12 &&
    player.y + player.h > exitPortal.y + 14 &&
    player.y < exitPortal.y + exitPortal.h;

  if (overlapExit) {
    player.reachedExit = true;
    const shieldBonus = player.shields * 200;
    const timeBonus = Math.max(0, Math.round((60 - player.elapsedTime) * 5));
    player.totalScore = player.score + shieldBonus + timeBonus;
  }
}

function drawBackground(time) {
  // Deep cave gradient
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#090c16");
  bg.addColorStop(0.55, "#111728");
  bg.addColorStop(1, "#0b0e18");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Distant rock silhouettes
  ctx.fillStyle = "#141b2e";
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, 290);
  ctx.lineTo(120, 240);
  ctx.lineTo(260, 310);
  ctx.lineTo(420, 215);
  ctx.lineTo(610, 295);
  ctx.lineTo(770, 200);
  ctx.lineTo(960, 260);
  ctx.lineTo(960, H);
  ctx.closePath();
  ctx.fill();

  // Ceiling rock border
  ctx.fillStyle = "#181f30";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(W, 0);
  ctx.lineTo(W, 34);
  ctx.lineTo(820, 24);
  ctx.lineTo(660, 36);
  ctx.lineTo(470, 22);
  ctx.lineTo(290, 38);
  ctx.lineTo(130, 24);
  ctx.lineTo(0, 34);
  ctx.closePath();
  ctx.fill();

  // Stalactites
  for (const s of stalactites) {
    ctx.fillStyle = "#1e263b";
    ctx.beginPath();
    ctx.moveTo(s.x, 22);
    ctx.lineTo(s.x + s.w, 22);
    ctx.lineTo(s.x + s.w * 0.5, 22 + s.h);
    ctx.closePath();
    ctx.fill();
  }

  // Ambient floating motes
  for (const m of motes) {
    m.y += m.speedY;
    if (m.y < 20) m.y = H - 55;
    const x = m.x + Math.sin(time * 0.0015 + m.drift) * 8;
    ctx.fillStyle = `rgba(145, 225, 255, ${m.alpha})`;
    ctx.beginPath();
    ctx.arc(x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlatforms() {
  for (const p of platforms) {
    // Base rock body
    const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
    grad.addColorStop(0, "#3a455e");
    grad.addColorStop(0.35, "#283044");
    grad.addColorStop(1, "#191e2c");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.w, p.h, p.type === "floor" ? 0 : 6);
    ctx.fill();

    // Top rocky rim highlight
    ctx.fillStyle = "#526284";
    ctx.fillRect(p.x + 2, p.y, p.w - 4, 4);

    // Subtle rock cracks / facets
    ctx.strokeStyle = "rgba(12, 16, 26, 0.55)";
    ctx.lineWidth = 1.5;
    for (let cx = p.x + 22; cx < p.x + p.w - 18; cx += 38) {
      ctx.beginPath();
      ctx.moveTo(cx, p.y + 5);
      ctx.lineTo(cx - 6, p.y + Math.min(16, p.h - 4));
      ctx.stroke();
    }
  }
}

function drawCrystal(c, time) {
  const pulse = 0.85 + 0.15 * Math.sin(time * 0.0035 + c.phase);
  const dir = c.inverted ? 1 : -1;

  // Radial glow
  const glowRadius = 56 * c.scale * pulse;
  const rg = ctx.createRadialGradient(c.x, c.y + dir * 16, 2, c.x, c.y + dir * 16, glowRadius);
  rg.addColorStop(0, c.glow);
  rg.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.arc(c.x, c.y + dir * 16, glowRadius, 0, Math.PI * 2);
  ctx.fill();

  // Crystal cluster shards
  const shards = [
    { dx: -9, w: 8, h: 20, tilt: -0.22 },
    { dx: 0, w: 11, h: 30, tilt: 0.04 },
    { dx: 9, w: 8, h: 18, tilt: 0.25 }
  ];

  for (const s of shards) {
    ctx.save();
    ctx.translate(c.x + s.dx * c.scale, c.y);
    ctx.rotate(s.tilt);
    ctx.scale(c.scale, c.scale * (c.inverted ? -1 : 1));

    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.moveTo(-s.w / 2, 0);
    ctx.lineTo(-s.w / 2 + 1, -s.h * 0.72);
    ctx.lineTo(0, -s.h);
    ctx.lineTo(s.w / 2 - 1, -s.h * 0.72);
    ctx.lineTo(s.w / 2, 0);
    ctx.closePath();
    ctx.fill();

    // Inner bright facet
    ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
    ctx.beginPath();
    ctx.moveTo(-1, -2);
    ctx.lineTo(-s.w * 0.25, -s.h * 0.7);
    ctx.lineTo(0, -s.h + 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }
}

function drawExit(time) {
  const { x, y, w, h } = exitPortal;
  const pulse = 0.88 + 0.12 * Math.sin(time * 0.004);

  // Outer daylight/exit aura
  const aura = ctx.createRadialGradient(x + w / 2, y + h / 2, 10, x + w / 2, y + h / 2, 85 * pulse);
  aura.addColorStop(0, "rgba(180, 245, 255, 0.45)");
  aura.addColorStop(0.5, "rgba(100, 210, 255, 0.18)");
  aura.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 85 * pulse, 0, Math.PI * 2);
  ctx.fill();

  // Carved stone archway
  ctx.fillStyle = "#313c54";
  ctx.beginPath();
  ctx.roundRect(x - 8, y - 8, w + 16, h + 8, [36, 36, 4, 4]);
  ctx.fill();

  // Glowing exit opening
  const portalGrad = ctx.createLinearGradient(x, y, x, y + h);
  portalGrad.addColorStop(0, "#e6fbff");
  portalGrad.addColorStop(0.55, "#7be6ff");
  portalGrad.addColorStop(1, "#3399cc");
  ctx.fillStyle = portalGrad;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, [30, 30, 2, 2]);
  ctx.fill();

  // "EXIT" sign above archway
  ctx.fillStyle = "#bdf4ff";
  ctx.font = "bold 12px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("EXIT", x + w / 2, y - 14);
}

function updateFallingRocks(dt) {
  if (player.reachedExit) return;

  const playerCenterX = player.x + player.w / 2;
  // Progressively increase rock-fall intensity as the player advances toward the exit
  const progress = Math.min(1, Math.max(0, (playerCenterX - 80) / (W - 200)));
  const intensity = 1 + progress * 0.65;

  for (const r of fallingRocks) {
    const rockCenterX = r.x + r.w / 2;
    const dist = Math.abs(playerCenterX - rockCenterX);

    if (r.state === "idle") {
      const playerMoving = Math.abs(player.vx) > 0.2 || !player.grounded;
      const effectiveRange = r.triggerRange + progress * 35;
      if (dist < effectiveRange && (playerMoving || progress > 0.45) && player.y > r.y) {
        r.state = "warning";
        const baseWarn = r.size === "small" ? 14 : r.size === "large" ? 22 : 18;
        r.timer = Math.max(8, baseWarn / intensity);
        r.fallTime = 0;
        if (r.pattern === "angled") {
          r.vx = playerCenterX >= rockCenterX ? 1.35 * intensity : -1.35 * intensity;
        } else {
          r.vx = 0;
        }
      }
    } else if (r.state === "warning") {
      r.timer -= dt;
      if (r.timer <= 0) {
        r.state = "falling";
        r.vy = (r.size === "small" ? 1.1 : 0.7) * intensity;
      }
    } else if (r.state === "falling") {
      const grav = (r.size === "large" ? 0.52 : r.size === "small" ? 0.38 : 0.44) * intensity;
      const maxFall = (r.size === "large" ? 12 : 10.5) * (1 + progress * 0.25);
      r.vy = Math.min(r.vy + grav * dt, maxFall);
      r.fallTime += dt;

      if (r.pattern === "sway") {
        r.x += Math.sin(r.fallTime * 0.16) * 1.6 * dt;
      } else if (r.pattern === "angled") {
        r.x += r.vx * dt;
      }
      r.y += r.vy * dt;

      // Check hazard collision with player
      if (
        player.x < r.x + r.w - 3 &&
        player.x + player.w > r.x + 3 &&
        player.y < r.y + r.h - 2 &&
        player.y + player.h > r.y + 2
      ) {
        if (player.shieldTimer > 0) {
          // Shield absorbs the falling rock
          r.y = -100;
          r.vx = 0;
          r.vy = 0;
          r.state = "landed";
          r.timer = 45;
          continue;
        }
        resetPlayer();
        return;
      }

      // Land on platforms or floor
      for (const p of getActivePlatforms()) {
        if (
          r.x + r.w > p.x + 4 &&
          r.x < p.x + p.w - 4 &&
          r.y + r.h >= p.y &&
          r.y < p.y + p.h
        ) {
          r.y = p.y - r.h;
          r.vx = 0;
          r.vy = 0;
          r.state = "landed";
          r.timer = Math.max(20, 45 / intensity);
          break;
        }
      }
    } else if (r.state === "landed") {
      r.timer -= dt;
      if (r.timer <= 0) {
        r.x = r.homeX;
        r.y = r.homeY;
        r.vy = 0;
        r.state = "idle";
      }
    }
  }
}

function drawFallingRocks(time) {
  for (const r of fallingRocks) {
    const shakeX = r.state === "warning" ? Math.sin(time * 0.08) * 3 : 0;
    const x = r.x + shakeX;
    const y = r.y;

    ctx.save();
    ctx.fillStyle = r.state === "warning" ? "#7a5c58" : "#4a5368";
    ctx.strokeStyle = r.state === "warning" ? "#ff9f7f" : "#252c3b";
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.moveTo(x + r.w * 0.2, y);
    ctx.lineTo(x + r.w * 0.85, y + 2);
    ctx.lineTo(x + r.w, y + r.h * 0.55);
    ctx.lineTo(x + r.w * 0.65, y + r.h);
    ctx.lineTo(x + r.w * 0.15, y + r.h * 0.9);
    ctx.lineTo(x, y + r.h * 0.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function updateSwitches(dt) {
  if (player.reachedExit) return;

  for (const sw of switches) {
    const steppedOn =
      player.x + player.w > sw.x &&
      player.x < sw.x + sw.w &&
      player.y + player.h >= sw.y - 2 &&
      player.y + player.h <= sw.y + sw.h + 6;

    if (steppedOn) {
      if (sw.timer <= 0) {
        triggerChainReaction(sw.x + sw.w / 2, 190);
      }
      sw.timer = sw.duration;
    } else if (sw.timer > 0) {
      sw.timer = Math.max(0, sw.timer - dt);
    }

    const isActive = sw.timer > 0;
    for (const b of temporaryBridges) {
      if (b.id === sw.targetId) b.active = isActive;
    }
    for (const g of blockedGates) {
      if (g.id === sw.targetId) g.open = isActive;
    }
  }
}

function drawSwitches() {
  for (const sw of switches) {
    const active = sw.timer > 0;
    const pressOffset = active ? 3 : 0;

    // Base plate
    ctx.fillStyle = "#222b3d";
    ctx.fillRect(sw.x - 2, sw.y + 4, sw.w + 4, 4);

    // Switch pad
    ctx.fillStyle = active ? sw.color : "#7e8ca8";
    ctx.beginPath();
    ctx.roundRect(sw.x, sw.y + pressOffset, sw.w, sw.h - pressOffset, 3);
    ctx.fill();

    // Timer bar above active switch
    if (active) {
      const ratio = sw.timer / sw.duration;
      ctx.fillStyle = "rgba(10, 14, 24, 0.7)";
      ctx.fillRect(sw.x, sw.y - 8, sw.w, 4);
      ctx.fillStyle = sw.color;
      ctx.fillRect(sw.x, sw.y - 8, sw.w * ratio, 4);
    }
  }
}

function drawTemporaryBridges(time) {
  for (const b of temporaryBridges) {
    if (b.active) {
      const pulse = 0.75 + 0.25 * Math.sin(time * 0.008);
      ctx.save();
      ctx.fillStyle = `rgba(78, 242, 255, ${0.28 * pulse})`;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else {
      // Faint dashed outline showing where the bridge will appear
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(78, 242, 255, 0.22)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.restore();
    }
  }
}

function drawBlockedGates(time) {
  for (const g of blockedGates) {
    if (!g.open) {
      ctx.save();
      ctx.fillStyle = "#2b354a";
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(g.x, g.y, g.w, g.h, 4);
      ctx.fill();
      ctx.stroke();

      // Glowing lock bars
      const pulse = 0.6 + 0.4 * Math.sin(time * 0.006);
      ctx.fillStyle = `rgba(92, 255, 176, ${0.55 * pulse})`;
      ctx.fillRect(g.x + 5, g.y + 12, g.w - 10, g.h - 24);
      ctx.restore();
    } else {
      // Subtle open-gate frame
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(92, 255, 176, 0.25)";
      ctx.strokeRect(g.x, g.y, g.w, g.h);
      ctx.restore();
    }
  }
}

function updateCrystalPlatforms(dt, time) {
  for (const cp of crystalPlatforms) {
    cp.y = cp.baseY + Math.sin(time * 0.0025 + cp.phase) * 5;

    if (cp.state === "solid") {
      const landedOn =
        player.grounded &&
        player.x + player.w > cp.x + 2 &&
        player.x < cp.x + cp.w - 2 &&
        Math.abs(player.y + player.h - cp.y) <= 3;

      if (landedOn) {
        cp.state = "fading";
        cp.timer = 45;
      }
    } else if (cp.state === "fading") {
      cp.timer -= dt;
      if (cp.timer <= 0) {
        cp.state = "gone";
        cp.timer = 130;
      }
    } else if (cp.state === "gone") {
      cp.timer -= dt;
      if (cp.timer <= 0) {
        cp.state = "solid";
        cp.timer = 0;
      }
    }
  }
}

function drawCrystalPlatforms(time) {
  for (const cp of crystalPlatforms) {
    if (cp.state === "gone") {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
      ctx.strokeRect(cp.x, cp.y, cp.w, cp.h);
      ctx.restore();
      continue;
    }

    const flicker = cp.state === "fading" ? (Math.sin(time * 0.04) > 0 ? 0.9 : 0.3) : 0.88;
    ctx.save();
    ctx.globalAlpha = flicker;
    ctx.fillStyle = cp.color;
    ctx.beginPath();
    ctx.roundRect(cp.x, cp.y, cp.w, cp.h, 6);
    ctx.fill();

    // Inner crystal highlight
    ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
    ctx.fillRect(cp.x + 6, cp.y + 3, cp.w - 12, 3);
    ctx.restore();
  }
}

function updateRollingBoulders(dt) {
  if (player.reachedExit) return;

  const activePlatforms = getActivePlatforms();
  const playerCenterX = player.x + player.w / 2;

  for (const b of rollingBoulders) {
    if (b.state === "idle") {
      const dist = Math.hypot(playerCenterX - b.x, player.y + player.h / 2 - b.y);
      const playerMoving = Math.abs(player.vx) > 0.25 || !player.grounded;
      if (dist < b.triggerRange && playerMoving) {
        b.state = "rolling";
        b.vx = playerCenterX < b.x ? -2.4 : 2.4;
      }
    } else if (b.state === "rolling") {
      b.vy = Math.min(b.vy + 0.45 * dt, 10);
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += (b.vx / b.r) * dt;

      // Platform interactions (land on platforms, roll off edges, bounce off walls/gates)
      for (const p of activePlatforms) {
        if (
          b.x + b.r > p.x &&
          b.x - b.r < p.x + p.w &&
          b.y + b.r >= p.y &&
          b.y - b.r < p.y + p.h
        ) {
          if (b.vy >= 0 && b.y + b.r - b.vy * dt <= p.y + 10) {
            b.y = p.y - b.r;
            b.vy = 0;
          } else if (b.vx > 0) {
            b.x = p.x - b.r;
            b.vx = -b.vx;
          } else if (b.vx < 0) {
            b.x = p.x + p.w + b.r;
            b.vx = -b.vx;
          }
        }
      }

      // Check collision with player
      const dx = player.x + player.w / 2 - b.x;
      const dy = player.y + player.h / 2 - b.y;
      if (Math.hypot(dx, dy) < b.r + 12) {
        if (player.shieldTimer > 0) {
          b.state = "respawn";
          b.timer = 90;
          continue;
        }
        resetPlayer();
        return;
      }

      // Respawn if boulder rolls off screen
      if (b.x < -b.r || b.x > W + b.r) {
        b.state = "respawn";
        b.timer = 75;
      }
    } else if (b.state === "respawn") {
      b.timer -= dt;
      if (b.timer <= 0) {
        b.x = b.homeX;
        b.y = b.homeY;
        b.vx = 0;
        b.vy = 0;
        b.angle = 0;
        b.state = "idle";
      }
    }
  }
}

function drawRollingBoulders() {
  for (const b of rollingBoulders) {
    if (b.state === "respawn") continue;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);

    ctx.fillStyle = "#525b70";
    ctx.strokeStyle = "#252c3b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rock facets to show rotation
    ctx.strokeStyle = "rgba(200, 215, 240, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-b.r * 0.6, -b.r * 0.2);
    ctx.lineTo(b.r * 0.4, -b.r * 0.5);
    ctx.moveTo(-b.r * 0.2, b.r * 0.5);
    ctx.lineTo(b.r * 0.6, b.r * 0.1);
    ctx.stroke();
    ctx.restore();
  }
}

function updateCollectibles() {
  if (player.reachedExit) return;

  const px = player.x + player.w / 2;
  const py = player.y + player.h / 2;

  for (const c of collectibles) {
    if (c.collected) continue;
    if (Math.hypot(px - c.x, py - c.y) < 22) {
      c.collected = true;
      player.score += c.value;
      updateScoreHud();
    }
  }
}

function drawCollectibles(time) {
  for (const c of collectibles) {
    if (c.collected) continue;

    const bobY = c.y + Math.sin(time * 0.004 + c.phase) * 4;
    const size = c.value >= 250 ? 9 : 7;

    ctx.save();
    ctx.fillStyle = c.color;
    ctx.shadowColor = c.color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(c.x, bobY - size);
    ctx.lineTo(c.x + size * 0.75, bobY);
    ctx.lineTo(c.x, bobY + size);
    ctx.lineTo(c.x - size * 0.75, bobY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
    ctx.beginPath();
    ctx.moveTo(c.x, bobY - size + 2);
    ctx.lineTo(c.x + size * 0.35, bobY);
    ctx.lineTo(c.x, bobY);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function updateMovingPlatforms(time) {
  for (const mp of movingPlatforms) {
    const prevX = mp.x;
    mp.x = mp.baseX + Math.sin(time * mp.speed + mp.phase) * mp.range;
    mp.dx = mp.x - prevX;

    // Carry player if standing on this moving platform
    const standingOn =
      player.grounded &&
      player.x + player.w > mp.x + 2 &&
      player.x < mp.x + mp.w - 2 &&
      Math.abs(player.y + player.h - mp.y) <= 3;

    if (standingOn) {
      player.x = Math.max(12, Math.min(W - 12 - player.w, player.x + mp.dx));
    }
  }
}

function drawMovingPlatforms() {
  for (const mp of movingPlatforms) {
    ctx.save();
    ctx.fillStyle = "#3f5378";
    ctx.strokeStyle = "#8ab4f8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(mp.x, mp.y, mp.w, mp.h, 5);
    ctx.fill();
    ctx.stroke();

    // Center crystal core
    ctx.fillStyle = "#ffd166";
    ctx.fillRect(mp.x + mp.w / 2 - 8, mp.y + 5, 16, 4);
    ctx.restore();
  }
}

function updateHazardsAndCollapsing(dt) {
  if (player.reachedExit) return;

  // Spike floor collision
  for (const s of spikeFloors) {
    if (
      player.x + player.w > s.x + 4 &&
      player.x < s.x + s.w - 4 &&
      player.y + player.h > s.y + 3 &&
      player.y < s.y + s.h
    ) {
      resetPlayer();
      return;
    }
  }

  // Hidden rock traps
  for (const t of hiddenTraps) {
    if (t.state === "armed") {
      const steppedOn =
        player.grounded &&
        player.x + player.w > t.x &&
        player.x < t.x + t.w &&
        Math.abs(player.y + player.h - (t.y + t.h)) <= 4;
      if (steppedOn) {
        t.state = "primed";
        t.timer = 20;
        triggerChainReaction(t.x + t.w / 2, 160);
      }
    } else if (t.state === "primed") {
      t.timer -= dt;
      if (t.timer <= 0) {
        t.state = "sprung";
        t.timer = 28;
      }
    } else if (t.state === "sprung") {
      t.timer -= dt;
      if (
        player.x + player.w > t.x + 2 &&
        player.x < t.x + t.w - 2 &&
        player.y + player.h > t.y - 26 &&
        player.y < t.y + t.h
      ) {
        if (player.shieldTimer <= 0) {
          resetPlayer();
          return;
        }
      }
      if (t.timer <= 0) {
        t.state = "cooldown";
        t.timer = 90;
      }
    } else if (t.state === "cooldown") {
      t.timer -= dt;
      if (t.timer <= 0) {
        t.state = "armed";
      }
    }
  }

  // Collapsing platforms
  for (const cp of collapsingPlatforms) {
    if (cp.state === "solid") {
      const landedOn =
        player.grounded &&
        player.x + player.w > cp.x + 2 &&
        player.x < cp.x + cp.w - 2 &&
        Math.abs(player.y + player.h - cp.y) <= 3;
      if (landedOn) {
        cp.state = "shaking";
        cp.timer = 24;
      }
    } else if (cp.state === "shaking") {
      cp.timer -= dt;
      if (cp.timer <= 0) {
        cp.state = "collapsed";
        cp.timer = 110;
        triggerChainReaction(cp.x + cp.w / 2, 150);
      }
    } else if (cp.state === "collapsed") {
      cp.timer -= dt;
      if (cp.timer <= 0) {
        cp.state = "solid";
      }
    }
  }
}

function drawSpikeFloors() {
  for (const s of spikeFloors) {
    ctx.fillStyle = "#9aa7c2";
    const spikeW = 10;
    for (let sx = s.x; sx < s.x + s.w - 4; sx += spikeW) {
      ctx.beginPath();
      ctx.moveTo(sx, s.y + s.h);
      ctx.lineTo(sx + spikeW / 2, s.y);
      ctx.lineTo(sx + spikeW, s.y + s.h);
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawHiddenTraps() {
  for (const t of hiddenTraps) {
    ctx.fillStyle = t.state === "primed" ? "#ff9f7f" : "#30394f";
    ctx.fillRect(t.x, t.y, t.w, t.h);

    if (t.state === "sprung") {
      ctx.fillStyle = "#ff6b6b";
      for (let sx = t.x + 2; sx < t.x + t.w - 4; sx += 8) {
        ctx.beginPath();
        ctx.moveTo(sx, t.y + t.h);
        ctx.lineTo(sx + 4, t.y - 24);
        ctx.lineTo(sx + 8, t.y + t.h);
        ctx.closePath();
        ctx.fill();
      }
    }
  }
}

function drawCollapsingPlatforms(time) {
  for (const cp of collapsingPlatforms) {
    if (cp.state === "collapsed") continue;

    const shakeX = cp.state === "shaking" ? Math.sin(time * 0.09) * 3 : 0;
    ctx.save();
    ctx.fillStyle = cp.state === "shaking" ? "#6e5656" : "#444c63";
    ctx.strokeStyle = "#222838";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cp.x + shakeX, cp.y, cp.w, cp.h, 4);
    ctx.fill();
    ctx.stroke();

    // Visible crack lines
    ctx.strokeStyle = "#161a24";
    ctx.beginPath();
    ctx.moveTo(cp.x + shakeX + cp.w * 0.35, cp.y + 2);
    ctx.lineTo(cp.x + shakeX + cp.w * 0.45, cp.y + cp.h - 2);
    ctx.moveTo(cp.x + shakeX + cp.w * 0.7, cp.y + 3);
    ctx.lineTo(cp.x + shakeX + cp.w * 0.62, cp.y + cp.h - 3);
    ctx.stroke();
    ctx.restore();
  }
}

function drawPlayer() {
  const { x, y, w, h, facing } = player;

  // Soft lantern/suit glow around player
  const pg = ctx.createRadialGradient(x + w / 2, y + h / 2, 4, x + w / 2, y + h / 2, 34);
  pg.addColorStop(0, "rgba(255, 215, 130, 0.22)");
  pg.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 34, 0, Math.PI * 2);
  ctx.fill();

  // Body
  ctx.fillStyle = "#e07a5f";
  ctx.beginPath();
  ctx.roundRect(x + 2, y + 12, w - 4, h - 14, 5);
  ctx.fill();

  // Head / helmet
  ctx.fillStyle = "#f4f1de";
  ctx.beginPath();
  ctx.arc(x + w / 2, y + 10, 9, 0, Math.PI * 2);
  ctx.fill();

  // Headlamp
  ctx.fillStyle = "#ffd166";
  const lampX = facing === 1 ? x + w / 2 + 6 : x + w / 2 - 6;
  ctx.beginPath();
  ctx.arc(lampX, y + 9, 3, 0, Math.PI * 2);
  ctx.fill();

  // Active Crystal Shield barrier
  if (player.shieldTimer > 0) {
    const alpha = Math.min(0.85, 0.35 + (player.shieldTimer / 120) * 0.5);
    ctx.save();
    ctx.strokeStyle = `rgba(126, 232, 250, ${alpha})`;
    ctx.fillStyle = `rgba(78, 242, 255, ${alpha * 0.22})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x + w / 2, y + h / 2, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawWinBanner() {
  if (!player.reachedExit) return;

  const collectedCount = collectibles.filter((c) => c.collected).length;

  ctx.fillStyle = "rgba(8, 12, 22, 0.78)";
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = "#162038";
  ctx.strokeStyle = "#6ce5ff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(W / 2 - 210, H / 2 - 100, 420, 200, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#8ef2ff";
  ctx.font = "bold 24px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("Cave Exit Reached!", W / 2, H / 2 - 62);

  ctx.fillStyle = "#d9e2f2";
  ctx.font = "15px Segoe UI, sans-serif";
  ctx.fillText(`Crystals Collected: ${collectedCount} / ${collectibles.length}`, W / 2, H / 2 - 26);
  ctx.fillText(`Shields Remaining: ${player.shields} / ${player.maxShields}`, W / 2, H / 2 - 2);
  ctx.fillText(`Survival Time: ${player.elapsedTime.toFixed(1)}s`, W / 2, H / 2 + 22);

  ctx.fillStyle = "#ffd166";
  ctx.font = "bold 18px Segoe UI, sans-serif";
  ctx.fillText(`Total Score: ${player.totalScore}`, W / 2, H / 2 + 52);

  ctx.fillStyle = "#9fb0cc";
  ctx.font = "13px Segoe UI, sans-serif";
  ctx.fillText("Press R, Enter, or Click to play again", W / 2, H / 2 + 80);
}

let lastTime = 0;

function loop(time) {
  const dt = lastTime ? Math.min((time - lastTime) / (1000 / 60), 2.5) : 1;
  lastTime = time;

  updateMovingPlatforms(time);
  updatePlayer(dt);
  updateCrystalPlatforms(dt, time);
  updateSwitches(dt);
  updateFallingRocks(dt);
  updateRollingBoulders(dt);
  updateHazardsAndCollapsing(dt);
  updateCollectibles();

  ctx.save();
  if (shakeTimer > 0) {
    shakeTimer = Math.max(0, shakeTimer - dt);
    ctx.translate((Math.random() - 0.5) * 5, (Math.random() - 0.5) * 5);
  }

  drawBackground(time);
  drawExit(time);
  drawPlatforms();
  drawSpikeFloors();
  drawHiddenTraps();
  drawCollapsingPlatforms(time);
  drawMovingPlatforms();
  drawCrystalPlatforms(time);
  drawTemporaryBridges(time);
  drawBlockedGates(time);
  drawSwitches();
  drawCollectibles(time);
  drawFallingRocks(time);
  drawRollingBoulders();
  for (const c of crystals) {
    drawCrystal(c, time);
  }
  drawPlayer();
  drawWinBanner();
  ctx.restore();
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
