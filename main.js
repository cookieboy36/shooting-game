window.addEventListener('DOMContentLoaded', () => {
  const title = document.getElementById('title');
  if (title) title.textContent = 'Hello Shooting Game';

  const canvas = document.getElementById('game');
  const ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;

  // 星空背景 --------------------------------------------
  const stars = [];
  function initStars() {
    stars.length = 0;
    const layers = [
      { count: 40, speed: 20, size: 1, alpha: 0.5 },
      { count: 30, speed: 40, size: 1.5, alpha: 0.7 },
      { count: 20, speed: 70, size: 2, alpha: 0.95 }
    ];
    for (const layer of layers) {
      for (let i = 0; i < layer.count; i++) {
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          speed: layer.speed * (0.8 + Math.random() * 0.4),
          size: layer.size,
          alpha: layer.alpha
        });
      }
    }
  }
  function updateStars(dt) {
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > H) s.y -= H;
    }
  }
  function renderStars() {
    ctx.fillStyle = '#101830';
    ctx.fillRect(0, 0, W, H);
    for (const s of stars) {
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = '#e8ecf1';
      ctx.fillRect(s.x, s.y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  const keys = new Set();
  const bullets = [];
  const enemies = [];
  const particles = [];

  let shake = 0; // 画面シェイク量
  let flash = 0; // フラッシュ強度（0-1）

  const player = { w: 32, h: 40, x: W / 2 - 16, y: H - 64, speed: 260 };

  const state = {
    running: true,
    paused: false,
    score: 0,
    best: loadBest(),
    lastSpawn: 0,
    time: 0,
    spawnBase: 1200,
    spawnMin: 450,
    spawnRamp: 18 // ms / sec
  };

  let last = performance.now();
  let lastShot = 0;
  const shotCooldown = 220;

  function spawnEnemy(now) {
    const w = 28, h = 28;
    const x = Math.random() * (W - w);
    const speed = (80 + Math.random() * 80) * (1 + Math.min(state.time * 0.06, 2));
    enemies.push({ x, y: -h, w, h, speed });
    state.lastSpawn = now;
  }

  function shoot(now) {
    bullets.push({ x: player.x + player.w / 2 - 2, y: player.y, w: 4, h: 10, speed: 500 });
    lastShot = now;
    sfxShoot();
    spawnMuzzle(player.x + player.w / 2, player.y);
  }

  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function update(dt, now) {
    // 背景
    updateStars(dt);

    // 時間経過（難易度）
    state.time += dt;
    const currentSpawnInterval = Math.max(state.spawnMin, state.spawnBase - state.time * state.spawnRamp);

    if (keys.has('left')) player.x -= player.speed * dt;
    if (keys.has('right')) player.x += player.speed * dt;
    if (player.x < 0) player.x = 0;
    if (player.x > W - player.w) player.x = W - player.w;

    if (keys.has('shoot') && now - lastShot > shotCooldown) shoot(now);

    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.y -= b.speed * dt;
      if (b.y + b.h < 0) bullets.splice(i, 1);
    }

    if (now - state.lastSpawn > currentSpawnInterval) spawnEnemy(now);

    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.y += e.speed * dt;
      if (e.y > H) gameOver('leak');
    }

    outer: for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (aabb(b, e)) {
          bullets.splice(i, 1);
          enemies.splice(j, 1);
          state.score += 10;
          sfxExplode();
          spawnExplosion(e.x + e.w / 2, e.y + e.h / 2, '#ef5350');
          break outer;
        }
      }
    }

    for (let i = 0; i < enemies.length; i++) {
      if (aabb({ x: player.x, y: player.y, w: player.w, h: player.h }, enemies[i])) {
        gameOver('hit');
        break;
      }
    }

    // パーティクル更新
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy = p.vy * 0.98 + 20 * dt; // 弱めの重力
      if (p.age >= p.life) particles.splice(i, 1);
    }

    // フラッシュ減衰
    if (flash > 0) flash *= 0.92;
  }

  function render() {
    // 背景と星
    renderStars();

    // 画面シェイク適用（ワールドにのみ）
    ctx.save();
    if (shake > 0) {
      shake *= 0.9;
      const sx = (Math.random() * 2 - 1) * shake;
      const sy = (Math.random() * 2 - 1) * shake;
      ctx.translate(sx, sy);
    }

    // プレイヤー
    ctx.fillStyle = '#80e27e';
    ctx.fillRect(player.x, player.y, player.w, player.h);

    // 弾
    ctx.fillStyle = '#4fc3f7';
    for (const b of bullets) ctx.fillRect(b.x, b.y, b.w, b.h);

    // 敵
    ctx.fillStyle = '#ef5350';
    for (const e of enemies) ctx.fillRect(e.x, e.y, e.w, e.h);

    // パーティクル
    for (const p of particles) {
      const alpha = Math.max(0, 1 - p.age / p.life);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // フラッシュオーバーレイ（ホワイト）
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${Math.min(0.6, flash)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // UI（スコア/ベスト）
    ctx.fillStyle = '#e8ecf1';
    ctx.font = '16px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Score: ${state.score}`, 12, 22);
    ctx.textAlign = 'right';
    ctx.fillText(`Best: ${state.best}`, W - 12, 22);

    if (state.paused && state.running) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e8ecf1';
      ctx.textAlign = 'center';
      ctx.font = '28px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillText('PAUSED', W / 2, H / 2 - 12);
      ctx.font = '16px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillText('Pで再開 / ← → / Space 使用可', W / 2, H / 2 + 18);
    }

    if (!state.running) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#e8ecf1';
      ctx.textAlign = 'center';
      ctx.font = '28px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillText('GAME OVER', W / 2, H / 2 - 12);
      ctx.font = '16px system-ui, -apple-system, Segoe UI, Roboto, sans-serif';
      ctx.fillText('Enterでリスタート / ← → で移動 / Spaceで発射', W / 2, H / 2 + 18);
    }
  }

  function reset() {
    bullets.length = 0;
    enemies.length = 0;
    particles.length = 0;
    state.score = 0;
    state.running = true;
    state.paused = false;
    state.lastSpawn = 0;
    state.time = 0;
    lastShot = 0;
    shake = 0;
    flash = 0;
    player.x = W / 2 - player.w / 2;
    player.y = H - 64;
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'Space', 'KeyA', 'KeyD', 'Enter', 'KeyP'].includes(e.code)) e.preventDefault();
    resumeAudio();
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.add('left');
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.add('right');
    if (e.code === 'Space') keys.add('shoot');
    if (e.code === 'Enter' && !state.running) reset();
    if (e.code === 'KeyP' && state.running) state.paused = !state.paused;
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.delete('left');
    if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.delete('right');
    if (e.code === 'Space') keys.delete('shoot');
  });

  // モバイル/ポインタ操作
  let pointerActive = false;
  function updatePointerControls(e) {
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * (canvas.width / rect.width);
    keys.delete('left');
    keys.delete('right');
    if (x < W / 3) keys.add('left');
    else if (x > (2 * W) / 3) keys.add('right');
  }
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    resumeAudio();
    pointerActive = true;
    keys.add('shoot');
    updatePointerControls(e);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointerActive) return;
    updatePointerControls(e);
  });
  function clearPointer() {
    pointerActive = false;
    keys.delete('shoot');
    keys.delete('left');
    keys.delete('right');
  }
  canvas.addEventListener('pointerup', clearPointer);
  canvas.addEventListener('pointercancel', clearPointer);

  function loop(now) {
    const dt = Math.min((now - last) / 1000, 0.033);
    last = now;
    if (state.running && !state.paused) update(dt, now);
    render();
    requestAnimationFrame(loop);
  }

  // サウンド --------------------------------------------
  let audioCtx = null;
  function resumeAudio() {
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
  }
  function sfxShoot() {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(880, t);
    g.gain.setValueAtTime(0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.09);
  }
  function sfxExplode() {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(320, t);
    o.frequency.exponentialRampToValueAtTime(90, t + 0.25);
    g.gain.setValueAtTime(0.05, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    o.connect(g).connect(audioCtx.destination);
    o.start(t);
    o.stop(t + 0.26);
  }

  initStars();
  requestAnimationFrame((t) => { last = t; loop(t); });

  // ------- エフェクト/ユーティリティ -------
  function spawnExplosion(x, y, color = '#ef5350', count = 24) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 50 + Math.random() * 180;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.6 + Math.random() * 0.4,
        age: 0,
        size: 1 + Math.random() * 2,
        color
      });
    }
    shake = Math.max(shake, Math.min(count / 4, 10));
    flash = Math.max(flash, 0.12);
  }

  function spawnMuzzle(x, y) {
    const count = 6;
    for (let i = 0; i < count; i++) {
      const vx = (Math.random() * 2 - 1) * 40;
      const vy = -120 - Math.random() * 120;
      particles.push({
        x,
        y,
        vx,
        vy,
        life: 0.25 + Math.random() * 0.15,
        age: 0,
        size: 1,
        color: i % 2 ? '#b3e5fc' : '#4fc3f7'
      });
    }
  }

  function gameOver(reason) {
    if (!state.running) return;
    state.running = false;
    if (reason === 'hit') {
      spawnExplosion(player.x + player.w / 2, player.y + player.h / 2, '#ffcc80', 60);
      sfxExplode();
      shake = Math.max(shake, 16);
      flash = Math.max(flash, 0.25);
    } else {
      flash = Math.max(flash, 0.15);
    }
    if (state.score > state.best) {
      state.best = state.score;
      saveBest(state.best);
    }
  }

  function loadBest() {
    try {
      return Number(localStorage.getItem('shooting_best_v1')) || 0;
    } catch (_) {
      return 0;
    }
  }
  function saveBest(v) {
    try {
      localStorage.setItem('shooting_best_v1', String(v));
    } catch (_) {}
  }
});
