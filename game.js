(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const touchControls = document.getElementById("touchControls");
  const levelEl = document.getElementById("levelValue");
  const scoreEl = document.getElementById("scoreValue");
  const deliveredEl = document.getElementById("deliveredValue");
  const timeEl = document.getElementById("timeValue");
  const speedEl = document.getElementById("speedValue");

  const homeMenu = document.getElementById("homeMenu");
  const howToPlayModal = document.getElementById("howToPlayModal");
  const settingsModal = document.getElementById("settingsModal");
  const levelCompleteModal = document.getElementById("levelCompleteModal");
  const levelCompleteSubtitle = document.getElementById("levelCompleteSubtitle");
  const gameOverModal = document.getElementById("gameOverModal");
  const gameOverSubtitle = document.getElementById("gameOverSubtitle");
  const victoryModal = document.getElementById("victoryModal");
  const victorySubtitle = document.getElementById("victorySubtitle");
  const exitModal = document.getElementById("exitModal");

  const playButton = document.getElementById("playButton");
  const howToPlayButton = document.getElementById("howToPlayButton");
  const settingsButton = document.getElementById("settingsButton");
  const exitButton = document.getElementById("exitButton");
  const closeHowToPlay = document.getElementById("closeHowToPlay");
  const closeSettings = document.getElementById("closeSettings");
  const nextLevelBtn = document.getElementById("nextLevelBtn");
  const levelMenuBtn = document.getElementById("levelMenuBtn");
  const gameOverRestartBtn = document.getElementById("gameOverRestartBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");
  const victoryRestartBtn = document.getElementById("victoryRestartBtn");
  const victoryMenuBtn = document.getElementById("victoryMenuBtn");
  const exitMenuBtn = document.getElementById("exitMenuBtn");
  const soundToggle = document.getElementById("soundToggle");
  const particlesToggle = document.getElementById("particlesToggle");

  const LEVELS = [
    { level: 1, time: 40, deliveries: 1, trafficCount: 2, trafficSpeed: 150, routeLength: 1600 },
    { level: 2, time: 45, deliveries: 2, trafficCount: 3, trafficSpeed: 185, routeLength: 2000 },
    { level: 3, time: 50, deliveries: 2, trafficCount: 4, trafficSpeed: 220, routeLength: 2300 },
    { level: 4, time: 55, deliveries: 3, trafficCount: 5, trafficSpeed: 255, routeLength: 2600 },
    { level: 5, time: 60, deliveries: 3, trafficCount: 6, trafficSpeed: 290, routeLength: 3000 },
  ];

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    running: false,
    level: 1,
    score: 0,
    totalDeliveries: 0,
    levelDeliveries: 0,
    timeLeft: 40,
    lastTime: 0,
    keys: new Set(),
    road: { x: 0, w: 0 },
    player: {
      x: 0,
      y: 0,
      worldY: 0,
      speed: 0,
      maxSpeed: 360,
      vx: 0,
      hasFood: false,
      radius: 16,
    },
    restaurantY: 160,
    customerY: 1600,
    traffic: [],
    particles: [],
    popups: [],
  };

  // --- Web Audio API: Horror-Atmosphere Driving Soundtrack & SFX ---
  let audioCtx = null;
  let bgmTimer = null;
  let bgmStep = 0;

  function ensureAudio() {
    if (!soundToggle.checked) return;
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type = "sine", vol = 0.1, delay = 0) {
    if (!soundToggle.checked || !audioCtx) return;
    const now = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function startHorrorBgm() {
    ensureAudio();
    if (bgmTimer) return;
    // Suspenseful minor/tritone horror progression
    const notes = [110.0, 116.54, 130.81, 103.83, 98.0, 103.83, 123.47, 92.5];
    bgmTimer = setInterval(() => {
      if (!state.running || !soundToggle.checked) return;
      const freq = notes[bgmStep % notes.length];
      playTone(freq, 0.38, "sawtooth", 0.032);
      if (bgmStep % 4 === 0) playTone(55, 0.65, "triangle", 0.06);
      bgmStep += 1;
    }, 340);
  }

  function stopBgm() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function playPickupSound() {
    ensureAudio();
    playTone(440, 0.09, "triangle", 0.12, 0);
    playTone(660, 0.12, "triangle", 0.12, 0.07);
  }

  function playDeliverySound() {
    ensureAudio();
    playTone(523.25, 0.1, "sine", 0.14, 0);
    playTone(659.25, 0.1, "sine", 0.14, 0.08);
    playTone(783.99, 0.18, "sine", 0.14, 0.16);
  }

  function playCrashSound() {
    ensureAudio();
    playTone(130, 0.25, "sawtooth", 0.2, 0);
    playTone(75, 0.35, "sawtooth", 0.22, 0.08);
  }

  function playBrakeSound() {
    if (Math.random() < 0.15) playTone(210, 0.08, "sawtooth", 0.03);
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(320, Math.floor(rect.width));
    state.height = Math.max(400, Math.floor(rect.height));

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    state.road.w = Math.min(380, state.width * 0.72);
    state.road.x = (state.width - state.road.w) / 2;
    if (state.player.x === 0) state.player.x = state.width / 2;
    state.player.x = Math.max(state.road.x + 22, Math.min(state.road.x + state.road.w - 22, state.player.x));
    state.player.y = state.height * 0.74;
  }

  function setupLevel(levelNum) {
    const cfg = LEVELS[levelNum - 1];
    state.level = levelNum;
    state.levelDeliveries = 0;
    state.timeLeft = cfg.time;
    state.player.worldY = 120;
    state.player.speed = 0;
    state.player.vx = 0;
    state.player.hasFood = false;
    state.player.x = state.width / 2;

    state.restaurantY = 180;
    state.customerY = cfg.routeLength;

    state.traffic = [];
    state.particles = [];
    state.popups = [];

    for (let i = 0; i < cfg.trafficCount; i++) {
      spawnTraffic(i * (cfg.routeLength / cfg.trafficCount) + 420, cfg.trafficSpeed);
    }
    updateHud();
  }

  function spawnTraffic(worldY, baseSpeed) {
    const laneCount = 3;
    const laneW = state.road.w / laneCount;
    const lane = Math.floor(Math.random() * laneCount);
    const isBicycle = Math.random() < 0.45;
    state.traffic.push({
      x: state.road.x + lane * laneW + laneW / 2,
      worldY,
      speed: baseSpeed * (isBicycle ? 0.7 : 1.05),
      type: isBicycle ? "bicycle" : "bike",
      color: isBicycle ? "#38bdf8" : "#fb7185",
      radius: isBicycle ? 13 : 16,
    });
  }

  function addPopup(x, y, text, color) {
    state.popups.push({ x, y, text, color, life: 1.0 });
  }

  function hideAllModals() {
    homeMenu.classList.add("hidden");
    howToPlayModal.classList.add("hidden");
    settingsModal.classList.add("hidden");
    levelCompleteModal.classList.add("hidden");
    gameOverModal.classList.add("hidden");
    victoryModal.classList.add("hidden");
    exitModal.classList.add("hidden");
  }

  function startNewGame() {
    state.score = 0;
    state.totalDeliveries = 0;
    setupLevel(1);
    hideAllModals();
    hud.classList.remove("hidden");
    touchControls.classList.remove("hidden");
    state.running = true;
    state.lastTime = performance.now();
    startHorrorBgm();
  }

  function showHomeMenu() {
    state.running = false;
    stopBgm();
    hud.classList.add("hidden");
    touchControls.classList.add("hidden");
    hideAllModals();
    homeMenu.classList.remove("hidden");
  }

  function triggerGameOver(reason) {
    state.running = false;
    stopBgm();
    playCrashSound();
    gameOverSubtitle.innerHTML = `${reason}<br/>Final Score: <strong>${state.score}</strong> | Deliveries: <strong>${state.totalDeliveries}</strong>`;
    gameOverModal.classList.remove("hidden");
  }

  function completeLevel() {
    state.running = false;
    stopBgm();
    playDeliverySound();
    if (state.level >= 5) {
      victorySubtitle.innerHTML = `You completed all 5 levels!<br/>Final Score: <strong>${state.score}</strong><br/>Total Deliveries: <strong>${state.totalDeliveries}</strong>`;
      victoryModal.classList.remove("hidden");
    } else {
      levelCompleteSubtitle.innerHTML = `Level ${state.level} Complete!<br/>Score: <strong>${state.score}</strong>`;
      levelCompleteModal.classList.remove("hidden");
    }
  }

  function updateHud() {
    const cfg = LEVELS[state.level - 1];
    levelEl.textContent = `${state.level} / 5`;
    scoreEl.textContent = String(state.score);
    deliveredEl.textContent = `${state.levelDeliveries} / ${cfg.deliveries}`;
    timeEl.textContent = `${Math.ceil(state.timeLeft)}s`;
    timeEl.classList.toggle("time-crit", state.timeLeft <= 10);
    speedEl.textContent = `${Math.round(state.player.speed * 0.25)} km/h`;
  }

  function update(dt) {
    if (!state.running) return;

    const cfg = LEVELS[state.level - 1];
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateHud();
      triggerGameOver("Time's Up! You ran out of time.");
      return;
    }

    // Acceleration & Braking
    const gas = state.keys.has("ArrowUp") || state.keys.has("KeyW");
    const brake = state.keys.has("ArrowDown") || state.keys.has("KeyS") || state.keys.has("Space");
    if (gas) {
      state.player.speed = Math.min(state.player.maxSpeed, state.player.speed + 280 * dt);
    } else if (brake) {
      state.player.speed = Math.max(0, state.player.speed - 420 * dt);
      if (state.player.speed > 20) playBrakeSound();
    } else {
      state.player.speed = Math.max(0, state.player.speed - 140 * dt);
    }

    // Steering
    let steer = 0;
    if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) steer -= 1;
    if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) steer += 1;
    const targetVx = steer * 240;
    state.player.vx += (targetVx - state.player.vx) * Math.min(1, dt * 14);
    state.player.x = Math.max(
      state.road.x + 22,
      Math.min(state.road.x + state.road.w - 22, state.player.x + state.player.vx * dt)
    );

    // Move along road
    state.player.worldY += state.player.speed * dt;

    // Dust particles
    if (particlesToggle.checked && state.player.speed > 40 && Math.random() < 0.6) {
      state.particles.push({
        x: state.player.x + (Math.random() - 0.5) * 10,
        y: state.player.y + 18,
        r: 3 + Math.random() * 4,
        life: 0.6,
      });
    }

    // Restaurant Pickup
    if (!state.player.hasFood && Math.abs(state.player.worldY - state.restaurantY) < 48) {
      state.player.hasFood = true;
      playPickupSound();
      addPopup(state.player.x, state.player.y - 30, "Food Collected!", "#fbbf24");
    }

    // Customer Delivery
    if (state.player.hasFood && Math.abs(state.player.worldY - state.customerY) < 55) {
      state.player.hasFood = false;
      state.levelDeliveries += 1;
      state.totalDeliveries += 1;
      state.score += 200 + Math.ceil(state.timeLeft) * 5;
      playDeliverySound();
      addPopup(state.player.x, state.player.y - 30, "Delivered! +200", "#4ade80");

      if (state.levelDeliveries >= cfg.deliveries) {
        updateHud();
        completeLevel();
        return;
      } else {
        // Loop back to restaurant for next delivery in this level
        state.player.worldY = 80;
      }
    }

    // Update Opposite-Direction Traffic & Collision Detection
    for (const t of state.traffic) {
      t.worldY -= t.speed * dt;
      if (t.worldY < state.player.worldY - 450) {
        t.worldY = state.player.worldY + 700 + Math.random() * 350;
        const laneW = state.road.w / 3;
        t.x = state.road.x + Math.floor(Math.random() * 3) * laneW + laneW / 2;
      }

      const screenY = state.player.y - (t.worldY - state.player.worldY);
      const dist = Math.hypot(state.player.x - t.x, state.player.y - screenY);
      if (dist < state.player.radius + t.radius - 4) {
        triggerGameOver("CRASH! You collided with oncoming traffic.");
        return;
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      state.particles[i].y += 40 * dt;
      state.particles[i].life -= dt * 1.4;
      if (state.particles[i].life <= 0) state.particles.splice(i, 1);
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      state.popups[i].y -= 30 * dt;
      state.popups[i].life -= dt * 1.1;
      if (state.popups[i].life <= 0) state.popups.splice(i, 1);
    }

    updateHud();
  }

  function drawMiniMap() {
    const mw = 96;
    const mh = 130;
    const mx = state.width - mw - 14;
    const my = 62;
    const cfg = LEVELS[state.level - 1];

    ctx.save();
    ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 10);
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Route line
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(mx + mw / 2, my + 16);
    ctx.lineTo(mx + mw / 2, my + mh - 16);
    ctx.stroke();

    const mapY = (wy) => my + mh - 16 - Math.max(0, Math.min(1, wy / cfg.routeLength)) * (mh - 32);

    // Restaurant dot
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.arc(mx + mw / 2, mapY(state.restaurantY), 5, 0, Math.PI * 2);
    ctx.fill();

    // Customer dot
    ctx.fillStyle = "#4ade80";
    ctx.beginPath();
    ctx.arc(mx + mw / 2, mapY(state.customerY), 5, 0, Math.PI * 2);
    ctx.fill();

    // Player dot
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(mx + mw / 2, mapY(state.player.worldY), 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, state.width, state.height);

    // Night surroundings
    ctx.fillStyle = "#060913";
    ctx.fillRect(0, 0, state.width, state.height);

    // Road
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(state.road.x, 0, state.road.w, state.height);

    // Streetlamp lighting pools
    const offset = state.player.worldY % 180;
    for (let y = -180 + offset; y < state.height + 180; y += 180) {
      const grad = ctx.createRadialGradient(state.road.x + 12, y, 4, state.road.x + 12, y, 70);
      grad.addColorStop(0, "rgba(250, 204, 21, 0.16)");
      grad.addColorStop(1, "rgba(250, 204, 21, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(state.road.x, y - 70, 140, 140);
    }

    // Lane markings
    ctx.save();
    ctx.strokeStyle = "rgba(250, 204, 21, 0.45)";
    ctx.lineWidth = 3;
    ctx.setLineDash([24, 22]);
    ctx.lineDashOffset = state.player.worldY;
    const laneW = state.road.w / 3;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(state.road.x + laneW * i, 0);
      ctx.lineTo(state.road.x + laneW * i, state.height);
      ctx.stroke();
    }
    ctx.restore();

    // Restaurant Pickup Zone & Person
    const restScreenY = state.player.y - (state.restaurantY - state.player.worldY);
    if (restScreenY > -80 && restScreenY < state.height + 80) {
      ctx.fillStyle = "rgba(245, 158, 11, 0.22)";
      ctx.fillRect(state.road.x, restScreenY - 30, state.road.w, 60);
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("RESTAURANT PICKUP", state.width / 2, restScreenY - 8);
      // Pickup Person
      ctx.fillStyle = "#f59e0b";
      ctx.beginPath();
      ctx.arc(state.road.x + 28, restScreenY + 8, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Customer Receiver Zone & Person
    const custScreenY = state.player.y - (state.customerY - state.player.worldY);
    if (custScreenY > -80 && custScreenY < state.height + 80) {
      ctx.fillStyle = "rgba(74, 222, 128, 0.22)";
      ctx.fillRect(state.road.x, custScreenY - 30, state.road.w, 60);
      ctx.fillStyle = "#4ade80";
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("CUSTOMER DROP-OFF", state.width / 2, custScreenY - 8);
      // Customer Receiver Person
      ctx.fillStyle = "#4ade80";
      ctx.beginPath();
      ctx.arc(state.road.x + state.road.w - 28, custScreenY + 8, 9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Dust particles
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = "#94a3b8";
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Opposite-Direction Traffic (Bikes & Bicycles)
    for (const t of state.traffic) {
      const sy = state.player.y - (t.worldY - state.player.worldY);
      if (sy < -40 || sy > state.height + 40) continue;
      ctx.save();
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.roundRect(t.x - 10, sy - 16, 20, 32, 6);
      ctx.fill();
      ctx.fillStyle = "#fef08a";
      ctx.fillRect(t.x - 5, sy + 12, 10, 4);
      ctx.restore();
    }

    // Player Bike Headlight Cone
    if (particlesToggle.checked) {
      const grad = ctx.createRadialGradient(state.player.x, state.player.y - 16, 6, state.player.x, state.player.y - 90, 110);
      grad.addColorStop(0, "rgba(254, 240, 138, 0.35)");
      grad.addColorStop(1, "rgba(254, 240, 138, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(state.player.x - 8, state.player.y - 16);
      ctx.lineTo(state.player.x - 55, state.player.y - 140);
      ctx.lineTo(state.player.x + 55, state.player.y - 140);
      ctx.lineTo(state.player.x + 8, state.player.y - 16);
      ctx.closePath();
      ctx.fill();
    }

    // Player Delivery Bike
    ctx.save();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.roundRect(state.player.x - 11, state.player.y - 18, 22, 36, 7);
    ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.arc(state.player.x, state.player.y - 4, 7, 0, Math.PI * 2);
    ctx.fill();
    if (state.player.hasFood) {
      ctx.fillStyle = "#4ade80";
      ctx.fillRect(state.player.x - 7, state.player.y + 4, 14, 10);
    }
    ctx.restore();

    // Popups
    for (const p of state.popups) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    }

    if (state.running) drawMiniMap();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000 || 0);
    state.lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  // Keyboard & On-Screen Controls
  window.addEventListener("keydown", (e) => state.keys.add(e.code));
  window.addEventListener("keyup", (e) => state.keys.delete(e.code));

  document.querySelectorAll(".ctrl-btn").forEach((btn) => {
    const key = btn.dataset.key;
    const release = () => state.keys.delete(key);
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      state.keys.add(key);
    });
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("pointercancel", release);
  });

  // Menu & Modal Buttons
  playButton.addEventListener("click", startNewGame);
  howToPlayButton.addEventListener("click", () => {
    homeMenu.classList.add("hidden");
    howToPlayModal.classList.remove("hidden");
  });
  closeHowToPlay.addEventListener("click", showHomeMenu);

  settingsButton.addEventListener("click", () => {
    homeMenu.classList.add("hidden");
    settingsModal.classList.remove("hidden");
  });
  closeSettings.addEventListener("click", showHomeMenu);

  exitButton.addEventListener("click", () => {
    homeMenu.classList.add("hidden");
    exitModal.classList.remove("hidden");
  });
  exitMenuBtn.addEventListener("click", showHomeMenu);

  nextLevelBtn.addEventListener("click", () => {
    hideAllModals();
    setupLevel(state.level + 1);
    state.running = true;
    state.lastTime = performance.now();
    startHorrorBgm();
  });
  levelMenuBtn.addEventListener("click", showHomeMenu);
  gameOverRestartBtn.addEventListener("click", startNewGame);
  gameOverMenuBtn.addEventListener("click", showHomeMenu);
  victoryRestartBtn.addEventListener("click", startNewGame);
  victoryMenuBtn.addEventListener("click", showHomeMenu);

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  requestAnimationFrame(loop);
})();
