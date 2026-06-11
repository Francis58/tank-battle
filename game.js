// ============================================================
//  坦克大战 - Battle City (HTML5 Canvas)
// ============================================================

// -------- Constants --------
const CELL = 20;
const COLS = 26;
const ROWS = 26;
const W = COLS * CELL;
const H = ROWS * CELL;

const EMPTY = 0, BRICK = 1, STEEL = 2, BASE = 3;

const TSIZE = 30;         // tank size
const BSIZE = 8;          // bullet size
const PAD = (CELL - TSIZE) / 2; // centering offset: -5

const DIR = { up: 0, right: 1, down: 2, left: 3 };
const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

// -------- Map --------
const MAP_DATA = [
  '..........................',
  '..........................',
  '..HH..HH....HH....HH..HH..',
  '..HH..HH....HH....HH..HH..',
  '..SS........................',
  '...HH..HH..HH..HH..HH..HH.',
  '...HH..HH..HH..HH..HH..HH.',
  '..........................',
  '.HH..HH..HH..HH..HH..HH...',
  '.HH..HH..HH..HH..HH..HH...',
  '........SS..SS............',
  '.....HH........HH.........',
  '.....HH........HH.........',
  '..........................',
  '..HH..HH..HH..HH..HH..HH..',
  '..HH..HH..HH..HH..HH..HH..',
  '..........................',
  '...HH..HH....HH....HH..HH.',
  '...HH..HH....HH....HH..HH.',
  '..........SS..SS..........',
  '........HH......HH........',
  '........HH......HH........',
  '..........................',
  '......HH..HH..HH..........',
  '......HH..@@..HH..........',
  '..........................',
];

const ENEMY_SPAWN = [
  { x: 10, y: 10 },
  { x: 250, y: 10 },
  { x: 480, y: 10 },
];

const PLAYER_SPAWN = { x: 140, y: 470 };

// -------- Canvas --------
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// -------- Game State --------
let gameMap = [];
let player = null;
let enemies = [];
let bullets = [];
let particles = [];
let keys = {};
let score = 0;
let lives = 3;
let totalEnemies = 20;  // total enemies to spawn this level (constant during level)
let enemiesKilled = 0;  // how many have been destroyed
let enemiesSpawned = 0;
let spawnTimer = 0;
let maxActiveEnemies = 4;
let gameState = 'START'; // START | PLAYING | PAUSED | GAMEOVER | WIN
let level = 1;
let animFrame = 0;

// -------- DOM --------
const scoreEl = document.getElementById('score');
const livesEl = document.getElementById('lives');
const enemiesEl = document.getElementById('enemies');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayMsg = document.getElementById('overlay-msg');

// ============================================================
//  Utility
// ============================================================
function rectCollide(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x &&
         a.y < b.y + b.h && a.y + a.h > b.y;
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function randInt(min, max) {
  return Math.floor(rand(min, max + 1));
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// ============================================================
//  Map
// ============================================================
function parseMap(data) {
  const m = [];
  for (let y = 0; y < ROWS; y++) {
    m[y] = [];
    for (let x = 0; x < COLS; x++) {
      const ch = data[y] && data[y][x] || '.';
      if (ch === 'H') m[y][x] = BRICK;
      else if (ch === 'S') m[y][x] = STEEL;
      else if (ch === '@') m[y][x] = BASE;
      else m[y][x] = EMPTY;
    }
  }
  return m;
}

function isWall(x, y) {
  const col = Math.floor(x / CELL);
  const row = Math.floor(y / CELL);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return true;
  const v = gameMap[row][col];
  return v === BRICK || v === STEEL;
}

function getCell(x, y) {
  const col = Math.floor(x / CELL);
  const row = Math.floor(y / CELL);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return -1;
  return gameMap[row][col];
}

function destroyWall(cx, cy) {
  const col = Math.floor(cx / CELL);
  const row = Math.floor(cy / CELL);
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
  if (gameMap[row][col] === BRICK) {
    gameMap[row][col] = EMPTY;
    spawnBrickParticles(col * CELL + CELL / 2, row * CELL + CELL / 2);
    return true;
  }
  return false;
}

function isBaseAt(col, row) {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return false;
  return gameMap[row][col] === BASE;
}

// ============================================================
//  Particles
// ============================================================
function spawnBrickParticles(x, y) {
  for (let i = 0; i < 6; i++) {
    particles.push({
      x, y,
      vx: rand(-3, 3),
      vy: rand(-3, 3),
      life: randInt(15, 30),
      maxLife: 30,
      size: rand(4, 8),
      color: '#8B4513',
    });
  }
}

function spawnExplosion(x, y, big) {
  const count = big ? 20 : 10;
  const colors = ['#FF4400', '#FF8800', '#FFCC00', '#FFFFFF'];
  for (let i = 0; i < count; i++) {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(1, big ? 5 : 3);
    particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: randInt(big ? 20 : 10, big ? 40 : 25),
      maxLife: 40,
      size: rand(3, big ? 8 : 5),
      color: colors[randInt(0, colors.length - 1)],
    });
  }
  if (big) {
    // extra smoke ring
    for (let i = 0; i < 8; i++) {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(0.5, 2);
      particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: randInt(30, 60),
        maxLife: 60,
        size: rand(6, 14),
        color: 'rgba(100,100,100,0.5)',
      });
    }
  }
}

function spawnSpawnParticles(x, y) {
  for (let i = 0; i < 8; i++) {
    particles.push({
      x: x + rand(-10, 10),
      y: y + rand(-10, 10),
      vx: rand(-1, 1),
      vy: rand(-1, 1),
      life: randInt(10, 25),
      maxLife: 25,
      size: rand(3, 6),
      color: '#00CCFF',
    });
  }
}

// ============================================================
//  Bullet
// ============================================================
function createBullet(x, y, dir, owner) {
  const s = BSIZE;
  // Offset bullet to front of tank
  x += (TSIZE - s) / 2 + DX[dir] * (TSIZE / 2);
  y += (TSIZE - s) / 2 + DY[dir] * (TSIZE / 2);
  return { x, y, w: s, h: s, dir, speed: 4, owner, alive: true, life: 0 };
}

function updateBullet(b) {
  if (!b.alive) return;
  b.x += DX[b.dir] * b.speed;
  b.y += DY[b.dir] * b.speed;
  b.life++;

  // Out of bounds
  if (b.x < 0 || b.x > W - BSIZE || b.y < 0 || b.y > H - BSIZE) {
    b.alive = false;
    return;
  }

  // Hit wall or base
  const cx = b.x + BSIZE / 2;
  const cy = b.y + BSIZE / 2;
  const col = Math.floor(cx / CELL);
  const row = Math.floor(cy / CELL);

  if (col >= 0 && col < COLS && row >= 0 && row < ROWS) {
    const cell = gameMap[row][col];
    if (cell === BRICK) {
      b.alive = false;
      destroyWall(cx, cy);
      return;
    }
    if (cell === STEEL) {
      b.alive = false;
      spawnBrickParticles(col * CELL + CELL / 2, row * CELL + CELL / 2);
      return;
    }
    if (cell === BASE) {
      b.alive = false;
      gameMap[row][col] = EMPTY;
      spawnExplosion(col * CELL + CELL / 2, row * CELL + CELL / 2, true);
      gameOver('基地被摧毁！');
      return;
    }
  }

  // Hit tanks
  if (b.owner === 'player') {
    for (const e of enemies) {
      if (!e.alive) continue;
      if (rectCollide(b, e)) {
        b.alive = false;
        e.alive = false;
        spawnExplosion(e.x + TSIZE / 2, e.y + TSIZE / 2, true);
        score += 100;
        enemiesKilled++;
        updateHUD();
        if (enemiesKilled >= totalEnemies) {
          levelWin();
        }
        return;
      }
    }
  } else {
    if (player && player.alive && rectCollide(b, player)) {
      b.alive = false;
      playerHit();
      return;
    }
  }

  // Bullet-bullet collision
  for (const other of bullets) {
    if (other === b || !other.alive) continue;
    if (rectCollide(b, other)) {
      b.alive = false;
      other.alive = false;
      spawnBrickParticles((b.x + other.x) / 2 + BSIZE / 2, (b.y + other.y) / 2 + BSIZE / 2);
      return;
    }
  }
}

// ============================================================
//  Tank
// ============================================================
function createTank(x, y, isPlayer) {
  return {
    x, y,
    w: TSIZE, h: TSIZE,
    dir: isPlayer ? DIR.up : DIR.down,
    speed: isPlayer ? 2 : 1,
    isPlayer,
    alive: true,
    cooldown: 0,
    fireRate: isPlayer ? 12 : randInt(30, 70),
    changeTimer: randInt(60, 150),
    frozen: 0,
    spawnFlash: isPlayer ? 0 : 40,
  };
}

function canMove(tank, nx, ny) {
  if (nx < 0 || ny < 0 || nx + TSIZE > W || ny + TSIZE > H) return false;

  // Check wall collision
  const cols = [
    Math.floor(nx / CELL),
    Math.floor((nx + TSIZE - 1) / CELL)
  ];
  const rows = [
    Math.floor(ny / CELL),
    Math.floor((ny + TSIZE - 1) / CELL)
  ];

  for (let r = rows[0]; r <= rows[1]; r++) {
    for (let c = cols[0]; c <= cols[1]; c++) {
      if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return false;
      const v = gameMap[r][c];
      if (v === BRICK || v === STEEL) return false;
      if (v === BASE) return false;
    }
  }

  // Check tank collision (player vs enemies, enemy vs enemy)
  const myRect = { x: nx, y: ny, w: TSIZE, h: TSIZE };
  const others = tank.isPlayer ? enemies : [...enemies, player].filter(t => t && t !== tank && t.alive);
  for (const other of others) {
    if (!other || !other.alive) continue;
    if (rectCollide(myRect, other)) return false;
  }

  return true;
}

function fireTank(tank) {
  if (tank.cooldown > 0) return;
  const b = createBullet(tank.x, tank.y, tank.dir, tank.isPlayer ? 'player' : 'enemy');
  bullets.push(b);
  tank.cooldown = tank.fireRate;
}

function getTankCellCenter(tank) {
  return {
    cx: tank.x + TSIZE / 2,
    cy: tank.y + TSIZE / 2,
  };
}

function updateTank(tank) {
  if (!tank.alive) return;
  if (tank.frozen > 0) tank.frozen--;
  if (tank.cooldown > 0) tank.cooldown--;

  if (tank.spawnFlash > 0) {
    tank.spawnFlash--;
    if (tank.spawnFlash === 0) {
      spawnSpawnParticles(tank.x + TSIZE / 2, tank.y + TSIZE / 2);
    }
    return;
  }

  if (tank.isPlayer) {
    // Player controls
    let nd = tank.dir;
    let moving = false;
    if (keys['ArrowUp'] || keys['KeyW']) { nd = DIR.up; moving = true; }
    else if (keys['ArrowDown'] || keys['KeyS']) { nd = DIR.down; moving = true; }
    else if (keys['ArrowLeft'] || keys['KeyA']) { nd = DIR.left; moving = true; }
    else if (keys['ArrowRight'] || keys['KeyD']) { nd = DIR.right; moving = true; }

    if (moving) {
      tank.dir = nd;
      const nx = tank.x + DX[nd] * tank.speed;
      const ny = tank.y + DY[nd] * tank.speed;
      if (canMove(tank, nx, ny)) {
        tank.x = nx;
        tank.y = ny;
      }
    }

    if (keys['Space'] || keys['KeyJ']) {
      fireTank(tank);
    }
  } else {
    // Enemy AI
    tank.changeTimer--;
    if (tank.changeTimer <= 0) {
      const dirs = [DIR.up, DIR.down, DIR.left, DIR.right];
      // Bias towards down (toward base)
      if (Math.random() < 0.3) {
        tank.dir = DIR.down;
      } else {
        tank.dir = dirs[randInt(0, 3)];
      }
      tank.changeTimer = randInt(60, 180);
    }

    const nx = tank.x + DX[tank.dir] * tank.speed;
    const ny = tank.y + DY[tank.dir] * tank.speed;

    if (canMove(tank, nx, ny)) {
      tank.x = nx;
      tank.y = ny;
    } else {
      // Change direction when blocked
      tank.dir = randInt(0, 3);
      tank.changeTimer = randInt(40, 100);
    }

    // Enemy firing
    if (Math.random() < 0.02) {
      fireTank(tank);
    }
  }
}

// ============================================================
//  Player hit / Game over
// ============================================================
function playerHit() {
  if (!player || !player.alive) return;
  player.alive = false;
  lives--;
  spawnExplosion(player.x + TSIZE / 2, player.y + TSIZE / 2, true);
  updateHUD();

  if (lives <= 0) {
    gameOver('游戏结束！');
  } else {
    // Respawn after delay
    setTimeout(() => {
      if (gameState === 'PLAYING') {
        player = createTank(PLAYER_SPAWN.x, PLAYER_SPAWN.y, true);
        spawnSpawnParticles(player.x + TSIZE / 2, player.y + TSIZE / 2);
      }
    }, 1000);
  }
}

function gameOver(msg) {
  gameState = 'GAMEOVER';
  showOverlay('游戏结束', msg || '坦克被摧毁！', '按 Enter 重新开始');
}

function levelWin() {
  gameState = 'WIN';
  showOverlay('胜利！', '关卡 ' + level + ' 通过！', '按 Enter 进入下一关');
}

function showOverlay(title, msg, sub) {
  overlay.classList.remove('hidden');
  overlayTitle.textContent = title;
  overlayMsg.innerHTML = msg + '<br><span class="highlight">' + sub + '</span>';
}

function hideOverlay() {
  overlay.classList.add('hidden');
}

// ============================================================
//  Spawn enemies
// ============================================================
function spawnEnemy() {
  if (gameState !== 'PLAYING') return;
  if (enemiesSpawned >= totalEnemies) return;
  if (enemies.filter(e => e.alive).length >= maxActiveEnemies) return;

  const spawn = ENEMY_SPAWN[randInt(0, ENEMY_SPAWN.length - 1)];

  // Check if spawn point is clear
  for (const e of enemies) {
    if (!e.alive) continue;
    if (Math.abs(e.x - spawn.x) < TSIZE && Math.abs(e.y - spawn.y) < TSIZE) return;
  }
  if (player && player.alive) {
    if (Math.abs(player.x - spawn.x) < TSIZE && Math.abs(player.y - spawn.y) < TSIZE) return;
  }

  const tank = createTank(spawn.x, spawn.y, false);
  enemies.push(tank);
  enemiesSpawned++;
  updateHUD();
}

// ============================================================
//  HUD
// ============================================================
function updateHUD() {
  scoreEl.textContent = score;
  livesEl.textContent = lives;
  const remaining = totalEnemies - enemiesKilled;
  enemiesEl.textContent = Math.max(0, remaining);
  levelEl.textContent = level;
}

// ============================================================
//  Drawing
// ============================================================
function drawMap() {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const v = gameMap[y][x];
      if (v === EMPTY) continue;
      const px = x * CELL;
      const py = y * CELL;

      if (v === BRICK) {
        ctx.fillStyle = '#8B4513';
        ctx.fillRect(px, py, CELL, CELL);
        // Brick pattern
        ctx.strokeStyle = '#654321';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, CELL, CELL);
        ctx.beginPath();
        ctx.moveTo(px, py + CELL / 2);
        ctx.lineTo(px + CELL, py + CELL / 2);
        ctx.moveTo(px + CELL / 2, py);
        ctx.lineTo(px + CELL / 2, py + CELL / 2);
        ctx.stroke();
        // Dot pattern on bricks
        ctx.fillStyle = '#A0522D';
        ctx.fillRect(px + 4, py + 4, 4, 4);
        ctx.fillRect(px + 12, py + 14, 4, 4);
      } else if (v === STEEL) {
        ctx.fillStyle = '#808080';
        ctx.fillRect(px, py, CELL, CELL);
        ctx.strokeStyle = '#A0A0A0';
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, CELL, CELL);
        // Steel shine
        ctx.fillStyle = '#B0B0B0';
        ctx.fillRect(px + 3, py + 3, 6, 6);
        ctx.fillRect(px + 11, py + 11, 6, 6);
      } else if (v === BASE) {
        // Draw eagle
        const cx = px + CELL / 2;
        const cy = py + CELL / 2;
        ctx.fillStyle = '#FFD700';
        // Eagle body
        ctx.beginPath();
        ctx.moveTo(cx, py + 2);
        ctx.lineTo(cx + 8, cy + 2);
        ctx.lineTo(cx + 6, py + 16);
        ctx.lineTo(cx, py + 18);
        ctx.lineTo(cx - 6, py + 16);
        ctx.lineTo(cx - 8, cy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FF8C00';
        ctx.fillRect(cx - 2, py + 8, 4, 6);
        ctx.fillStyle = '#FFF';
        ctx.fillRect(cx - 1, py + 4, 2, 3);
      }
    }
  }
}

function drawTank(tank) {
  if (!tank.alive) return;
  const { x, y, dir, isPlayer } = tank;

  if (tank.spawnFlash > 0) {
    // Flashing effect during spawn
    if (Math.floor(tank.spawnFlash / 4) % 2 === 0) return;
  }

  ctx.save();
  const cx = x + TSIZE / 2;
  const cy = y + TSIZE / 2;

  // Rotate based on direction
  const angle = dir * Math.PI / 2;
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.translate(-cx, -cy);

  // Tank body
  const color = isPlayer ? '#4CAF50' : '#E53935';
  const darkColor = isPlayer ? '#2E7D32' : '#B71C1C';
  const trackColor = isPlayer ? '#1B5E20' : '#7F0000';

  // Tracks (left and right)
  ctx.fillStyle = trackColor;
  ctx.fillRect(x, y, 6, TSIZE);
  ctx.fillRect(x + TSIZE - 6, y, 6, TSIZE);

  // Track details
  ctx.fillStyle = darkColor;
  for (let i = 0; i < 5; i++) {
    const ty = y + 4 + i * 6;
    ctx.fillRect(x + 1, ty, 4, 2);
    ctx.fillRect(x + TSIZE - 5, ty, 4, 2);
  }

  // Body
  const bodyPad = 5;
  ctx.fillStyle = color;
  ctx.fillRect(x + bodyPad, y + bodyPad, TSIZE - bodyPad * 2, TSIZE - bodyPad * 2);

  // Body highlight
  ctx.fillStyle = isPlayer ? '#66BB6A' : '#EF5350';
  ctx.fillRect(x + bodyPad + 2, y + bodyPad + 2, TSIZE - bodyPad * 2 - 4, 3);

  // Turret circle
  ctx.fillStyle = isPlayer ? '#1B5E20' : '#7F0000';
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 7, 0, Math.PI * 2);
  ctx.fill();

  // Barrel
  ctx.fillStyle = darkColor;
  ctx.fillRect(cx - 2, y - 1, 4, 12);

  ctx.restore();
}

function drawBullet(b) {
  if (!b.alive) return;
  const color = b.owner === 'player' ? '#FFD700' : '#FF6B6B';
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 8;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.shadowBlur = 0;
}

function drawParticles() {
  for (const p of particles) {
    const alpha = p.life / p.maxLife;
    ctx.globalAlpha = alpha;

    if (p.color.startsWith('rgba')) {
      ctx.fillStyle = p.color;
      // Smoke ring
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }
  ctx.globalAlpha = 1;
}

function drawGridBackground() {
  ctx.fillStyle = '#1a1a1a';
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#2a2a2a';
  ctx.lineWidth = 0.5;
  for (let i = 0; i <= COLS; i++) {
    ctx.beginPath();
    ctx.moveTo(i * CELL, 0);
    ctx.lineTo(i * CELL, H);
    ctx.stroke();
  }
  for (let i = 0; i <= ROWS; i++) {
    ctx.beginPath();
    ctx.moveTo(0, i * CELL);
    ctx.lineTo(W, i * CELL);
    ctx.stroke();
  }
}

function drawEnemyCount() {
  const remaining = totalEnemies - enemiesKilled;
  if (remaining <= 0) return;

  ctx.save();
  for (let i = 0; i < Math.min(remaining, 10); i++) {
    const ex = W + 10 + (i % 5) * 16;
    const ey = 50 + Math.floor(i / 5) * 16;
    ctx.fillStyle = '#E53935';
    ctx.fillRect(ex, ey, 12, 12);
    ctx.fillStyle = '#B71C1C';
    ctx.fillRect(ex + 2, ey + 2, 8, 8);
  }
  ctx.restore();
}

// ============================================================
//  Update
// ============================================================
function update() {
  if (gameState !== 'PLAYING') return;
  animFrame++;

  // Update player
  if (player && player.alive) {
    updateTank(player);
  }

  // Update enemies
  for (const e of enemies) {
    updateTank(e);
  }
  enemies = enemies.filter(e => e.alive || e.spawnFlash > 0);

  // Update bullets
  for (const b of bullets) {
    updateBullet(b);
  }
  bullets = bullets.filter(b => b.alive);

  // Update particles
  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.95;
    p.vy *= 0.95;
    p.life--;
  }
  particles = particles.filter(p => p.life > 0);

  // Spawn enemies
  spawnTimer++;
  if (spawnTimer >= 120 && enemies.filter(e => e.alive).length < maxActiveEnemies) {
    spawnTimer = 0;
    spawnEnemy();
  }

  updateHUD();
}

// ============================================================
//  Render
// ============================================================
function render() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Draw hint on right side
  drawGridBackground();
  drawMap();

  // Draw spawn flash zones
  for (const e of enemies) {
    drawTank(e);
  }

  if (player) drawTank(player);

  for (const b of bullets) {
    drawBullet(b);
  }

  drawParticles();
  drawEnemyCount();
}

// ============================================================
//  Game Loop
// ============================================================
function gameLoop() {
  update();
  render();
  requestAnimationFrame(gameLoop);
}

// ============================================================
//  Game Control
// ============================================================
function startGame() {
  score = 0;
  lives = 3;
  level = 1;
  startLevel();
}

function startLevel() {
  gameMap = parseMap(MAP_DATA);
  enemies = [];
  bullets = [];
  particles = [];
  enemiesKilled = 0;
  enemiesSpawned = 0;
  spawnTimer = 0;
  totalEnemies = 20 + (level - 1) * 5;

  player = createTank(PLAYER_SPAWN.x, PLAYER_SPAWN.y, true);

  gameState = 'PLAYING';
  hideOverlay();
  updateHUD();

  // Spawn first enemy quickly
  setTimeout(() => spawnEnemy(), 500);
}

function restartGame() {
  startGame();
}

function togglePause() {
  if (gameState === 'PLAYING') {
    gameState = 'PAUSED';
    showOverlay('暂停', '', '按 P 继续');
  } else if (gameState === 'PAUSED') {
    gameState = 'PLAYING';
    hideOverlay();
  }
}

// ============================================================
//  Input
// ============================================================
document.addEventListener('keydown', (e) => {
  keys[e.code] = true;

  if (e.code === 'KeyP') {
    togglePause();
  }

  if (e.code === 'Enter') {
    if (gameState === 'START') {
      startGame();
    } else if (gameState === 'GAMEOVER') {
      restartGame();
    } else if (gameState === 'WIN') {
      level++;
      startLevel();
    }
  }

  // Prevent scrolling with arrow keys / space
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
});

document.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

// ============================================================
//  Init
// ============================================================
gameMap = parseMap(MAP_DATA);
showOverlay('坦克大战', 'Battle City', '按 Enter 开始游戏');
gameLoop();

// Keep HUD up to date every frame
setInterval(updateHUD, 100);
