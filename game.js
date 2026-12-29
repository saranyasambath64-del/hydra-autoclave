(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const touchControls = document.getElementById("touchControls");
  const nextPkgBtn = document.getElementById("nextPkgBtn");
  const scoreEl = document.getElementById("scoreValue");
  const sortedEl = document.getElementById("sortedValue");
  const safetyEl = document.getElementById("safetyValue");
  const timeEl = document.getElementById("timeValue");
  const levelEl = document.getElementById("levelValue");

  const homeMenu = document.getElementById("homeMenu");
  const howToPlayModal = document.getElementById("howToPlayModal");
  const settingsModal = document.getElementById("settingsModal");
  const statusModal = document.getElementById("statusModal");
  const statusTitle = document.getElementById("statusTitle");
  const statusSubtitle = document.getElementById("statusSubtitle");
  const winModal = document.getElementById("winModal");
  const winSubtitle = document.getElementById("winSubtitle");
  const winRestartBtn = document.getElementById("winRestartBtn");
  const winMenuBtn = document.getElementById("winMenuBtn");
  const gameOverModal = document.getElementById("gameOverModal");
  const gameOverSubtitle = document.getElementById("gameOverSubtitle");
  const gameOverRestartBtn = document.getElementById("gameOverRestartBtn");
  const gameOverMenuBtn = document.getElementById("gameOverMenuBtn");

  const playButton = document.getElementById("playButton");
  const howToPlayButton = document.getElementById("howToPlayButton");
  const settingsButton = document.getElementById("settingsButton");
  const exitButton = document.getElementById("exitButton");
  const closeHowToPlay = document.getElementById("closeHowToPlay");
  const closeSettings = document.getElementById("closeSettings");
  const statusPrimaryBtn = document.getElementById("statusPrimaryBtn");
  const statusMenuBtn = document.getElementById("statusMenuBtn");
  const difficultySelect = document.getElementById("difficultySelect");
  const popupsToggle = document.getElementById("popupsToggle");

  const PACKAGE_TYPES = [
    { id: "STD", name: "City Express", dest: "Metro", color: "#38bdf8", routeIndex: 0, maxAge: 18, penalty: 15 },
    { id: "FRG", name: "Fragile Care", dest: "Glassworks", color: "#f59e0b", routeIndex: 1, maxAge: 16, penalty: 25 },
    { id: "CLD", name: "Cold Chain", dest: "BioLab", color: "#22d3ee", routeIndex: 2, maxAge: 11, penalty: 20 },
    { id: "HAZ", name: "Hazmat Bay", dest: "ChemPort", color: "#fb7185", routeIndex: 3, maxAge: 15, penalty: 30 },
    { id: "SEA", name: "Sea Freight", dest: "Harbor", color: "#4ade80", routeIndex: 4, maxAge: 17, penalty: 18 },
    { id: "AIR", name: "Air Priority", dest: "Airport", color: "#c084fc", routeIndex: 5, maxAge: 13, penalty: 22 },
  ];

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    running: false,
    score: 0,
    sorted: 0,
    safety: 100,
    timeLeft: 90,
    level: 1,
    lastTime: 0,
    beltOffset: 0,
    spawnTimer: 0,
    packages: [],
    routes: [],
    popups: [],
    effects: [],
    obstacles: [],
    draggedPkg: null,
    selectedPkg: null,
    pointerPos: { x: 0, y: 0 },
    belt: { x: 0, y: 0, w: 0, h: 76 },
    keys: new Set(),
    player: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      speed: 260,
      facing: 1,
      walkPhase: 0,
      moving: false,
      carrying: null,
      invuln: 0,
    },
  };

  // Web Audio API Synthesizer for Background Music & SFX
  let audioCtx = null;
  let bgmTimer = null;
  let bgmStep = 0;

  function ensureAudio() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audioCtx = new Ctx();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type = "sine", vol = 0.12, delay = 0) {
    if (!audioCtx) return;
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

  function playSelectSound() {
    ensureAudio();
    playTone(520, 0.07, "triangle", 0.1);
  }

  function playSuccessSound() {
    ensureAudio();
    playTone(587.33, 0.1, "sine", 0.12, 0);
    playTone(880, 0.14, "sine", 0.12, 0.07);
  }

  function playErrorSound() {
    ensureAudio();
    playTone(180, 0.18, "sawtooth", 0.12, 0);
    playTone(140, 0.22, "sawtooth", 0.1, 0.09);
  }

  function playLevelCompleteSound() {
    ensureAudio();
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      playTone(f, 0.16, "triangle", 0.13, i * 0.09);
    });
  }

  function startBgm() {
    ensureAudio();
    if (bgmTimer) return;
    const notes = [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 392.0];
    bgmTimer = setInterval(() => {
      if (!state.running) return;
      const freq = notes[bgmStep % notes.length];
      playTone(freq, 0.22, "sine", 0.035);
      bgmStep += 1;
    }, 320);
  }

  function stopBgm() {
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(320, Math.floor(rect.width));
    state.height = Math.max(360, Math.floor(rect.height));

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    layoutWorld();
  }

  function getActiveTypes() {
    return state.level === 1 ? PACKAGE_TYPES.slice(0, 2) : PACKAGE_TYPES;
  }

  function layoutWorld() {
    const w = state.width;
    const h = state.height;
    const activeTypes = getActiveTypes();

    // Conveyor belt across the upper-middle area
    state.belt.x = 24;
    state.belt.w = Math.max(200, w - 48);
    state.belt.h = Math.min(82, Math.max(60, h * 0.14));
    state.belt.y = Math.max(82, h * 0.24);

    // Delivery Route Bays along the bottom half (2 in Level 1 tutorial, 6 in Level 2+)
    const cols = activeTypes.length <= 2 ? 2 : w < 640 ? 2 : 3;
    const rows = Math.ceil(activeTypes.length / cols);
    const gap = 12;
    const marginX = 20;
    const topY = state.belt.y + state.belt.h + 46;
    const bottomPad = w < 640 ? 108 : 82;
    const availH = Math.max(120, h - topY - bottomPad);
    const bayW = (w - marginX * 2 - gap * (cols - 1)) / cols;
    const bayH = (availH - gap * (rows - 1)) / rows;

    const existingLoads = state.routes.map((r) => r.load || 0);
    if (state.player.x === 0 && state.player.y === 0) {
      state.player.x = w / 2;
      state.player.y = state.belt.y + state.belt.h + 28;
    } else {
      state.player.x = Math.max(24, Math.min(w - 24, state.player.x));
      state.player.y = Math.max(24, Math.min(h - 24, state.player.y));
    }
    state.routes = activeTypes.map((type, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      return {
        index: idx,
        key: String(idx + 1),
        type,
        x: marginX + col * (bayW + gap),
        y: topY + row * (bayH + gap),
        w: bayW,
        h: bayH,
        load: existingLoads[idx] || 0,
        capacity: 4,
        flash: 0,
        shake: 0,
        departing: 0,
      };
    });
  }

  function spawnPackage() {
    const activeTypes = getActiveTypes();
    let type = activeTypes[Math.floor(Math.random() * activeTypes.length)];
    // Level 2+ competing hazard pattern: higher chance of CLD (short timer) and HAZ (high penalty)
    if (state.level >= 2 && Math.random() < 0.42) {
      type = Math.random() < 0.5 ? PACKAGE_TYPES[2] : PACKAGE_TYPES[3];
    }
    const size = Math.min(54, Math.max(44, state.belt.h * 0.68));
    state.packages.push({
      id: Math.random().toString(36).slice(2),
      type,
      x: state.belt.x + 12,
      y: state.belt.y + (state.belt.h - size) / 2,
      size,
      age: 0,
      dragging: false,
    });
  }

  function addPopup(x, y, text, color) {
    if (!popupsToggle.checked) return;
    state.popups.push({ x, y, text, color, life: 1.0 });
  }

  function applySafetyHit(amount, x, y, reason) {
    playErrorSound();
    state.safety = Math.max(0, state.safety - amount);
    addPopup(x, y, `-${amount}% ${reason}`, "#fb7185");
    updateHud();
    if (state.safety <= 0) {
      endGame();
    }
  }

  function assignPackageToRoute(pkg, route) {
    const idx = state.packages.indexOf(pkg);
    if (idx !== -1) state.packages.splice(idx, 1);
    if (state.selectedPkg === pkg) state.selectedPkg = null;
    if (state.draggedPkg === pkg) state.draggedPkg = null;

    if (pkg.type.routeIndex === route.index) {
      playSuccessSound();
      route.load += 1;
      route.flash = 0.45;
      const bonus = 100 + state.level * 15;
      state.score += bonus;
      state.sorted += 1;
      addPopup(route.x + route.w / 2, route.y + 24, `✓ +${bonus}`, "#4ade80");
      state.effects.push({ x: route.x + route.w / 2, y: route.y + route.h / 2, r: 16, maxR: 70, color: "#4ade80", life: 1 });

      if (route.load >= route.capacity) {
        route.load = 0;
        route.departing = 1.0;
        state.score += 150;
        addPopup(route.x + route.w / 2, route.y + 48, "Vehicle Departing! +150", "#4ade80");
      }

      const prevLevel = state.level;
      state.level = state.sorted < 6 ? 1 : 2 + Math.floor((state.sorted - 6) / 10);
      if (prevLevel === 1 && state.level === 2) {
        playLevelCompleteSound();
        layoutWorld();
        addPopup(state.width / 2, state.belt.y - 16, "Level 2! All 6 Routes Unlocked!", "#fbbf24");
      }
    } else {
      route.flash = -0.45;
      route.shake = 0.35;
      state.score = Math.max(0, state.score - 50);
      state.effects.push({ x: route.x + route.w / 2, y: route.y + route.h / 2, r: 16, maxR: 70, color: "#fb7185", life: 1 });
      applySafetyHit(pkg.type.penalty, route.x + route.w / 2, route.y + 24, "✕ Misrouted! -50 pts");
    }
    updateHud();
  }

  function resetGame() {
    state.score = 0;
    state.sorted = 0;
    state.safety = 100;
    state.timeLeft = 90;
    state.level = 1;
    layoutWorld();
    state.packages = [];
    state.popups = [];
    state.effects = [];
    state.obstacles = [
      { x: state.width * 0.25, y: state.belt.y + state.belt.h + 18, w: 38, h: 22, vx: 110 },
      { x: state.width * 0.75, y: state.belt.y + state.belt.h + 18, w: 38, h: 22, vx: -135 },
    ];
    state.draggedPkg = null;
    state.selectedPkg = null;
    state.spawnTimer = 0;
    state.player.x = state.width / 2;
    state.player.y = state.belt.y + state.belt.h + 28;
    state.player.vx = 0;
    state.player.vy = 0;
    state.player.carrying = null;
    state.player.walkPhase = 0;
    for (const r of state.routes) {
      r.load = 0;
      r.flash = 0;
      r.departing = 0;
    }
    spawnPackage();
    updateHud();
  }

  function startGame() {
    resetGame();
    state.running = true;
    state.lastTime = performance.now();
    homeMenu.classList.add("hidden");
    howToPlayModal.classList.add("hidden");
    settingsModal.classList.add("hidden");
    statusModal.classList.add("hidden");
    winModal.classList.add("hidden");
    gameOverModal.classList.add("hidden");
    hud.classList.remove("hidden");
    touchControls.classList.remove("hidden");
    startBgm();
  }

  function showHomeMenu() {
    state.running = false;
    stopBgm();
    hud.classList.add("hidden");
    touchControls.classList.add("hidden");
    howToPlayModal.classList.add("hidden");
    settingsModal.classList.add("hidden");
    statusModal.classList.add("hidden");
    winModal.classList.add("hidden");
    gameOverModal.classList.add("hidden");
    homeMenu.classList.remove("hidden");
  }

  function endGame(won = false) {
    state.running = false;
    stopBgm();
    const summary = `Final Score: <strong>${state.score}</strong><br/>Completed Deliveries: <strong>${state.sorted}</strong>`;
    if (won) {
      playLevelCompleteSound();
      winSubtitle.innerHTML = summary;
      winModal.classList.remove("hidden");
    } else {
      gameOverSubtitle.innerHTML = summary;
      gameOverModal.classList.remove("hidden");
    }
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    sortedEl.textContent = String(state.sorted);
    safetyEl.textContent = `${state.safety}%`;
    timeEl.textContent = `${Math.ceil(state.timeLeft)}s`;
    timeEl.classList.toggle("safety-crit", state.timeLeft <= 15);
    levelEl.textContent = String(state.level);

    safetyEl.classList.remove("safety-ok", "safety-warn", "safety-crit");
    if (state.safety > 60) safetyEl.classList.add("safety-ok");
    else if (state.safety > 30) safetyEl.classList.add("safety-warn");
    else safetyEl.classList.add("safety-crit");
  }

  function update(dt) {
    if (!state.running) return;

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateHud();
      endGame(state.safety > 0);
      return;
    }
    timeEl.textContent = `${Math.ceil(state.timeLeft)}s`;
    timeEl.classList.toggle("safety-crit", state.timeLeft <= 15);

    // Update moving warehouse forklifts
    if (state.player.invuln > 0) state.player.invuln = Math.max(0, state.player.invuln - dt);
    const activeObsCount = state.level === 1 ? 1 : state.obstacles.length;
    for (let i = 0; i < activeObsCount; i++) {
      const ob = state.obstacles[i];
      ob.y = state.belt.y + state.belt.h + 18;
      ob.x += ob.vx * dt;
      if (ob.x < 24) {
        ob.x = 24;
        ob.vx = Math.abs(ob.vx);
      } else if (ob.x + ob.w > state.width - 24) {
        ob.x = state.width - 24 - ob.w;
        ob.vx = -Math.abs(ob.vx);
      }

      // Check collision with player
      if (
        state.player.invuln <= 0 &&
        state.player.x + 12 > ob.x &&
        state.player.x - 12 < ob.x + ob.w &&
        state.player.y + 14 > ob.y &&
        state.player.y - 14 < ob.y + ob.h
      ) {
        state.player.invuln = 1.2;
        applySafetyHit(10, state.player.x, state.player.y - 20, "Forklift Hit!");
      }
    }

    // Smooth player character movement
    let ix = 0;
    let iy = 0;
    if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) ix -= 1;
    if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) ix += 1;
    if (state.keys.has("ArrowUp") || state.keys.has("KeyW")) iy -= 1;
    if (state.keys.has("ArrowDown") || state.keys.has("KeyS")) iy += 1;

    const len = Math.hypot(ix, iy);
    if (len > 0) {
      ix /= len;
      iy /= len;
      if (ix !== 0) state.player.facing = ix > 0 ? 1 : -1;
    }

    const targetVx = ix * state.player.speed;
    const targetVy = iy * state.player.speed;
    const accel = Math.min(1, dt * 14);
    state.player.vx += (targetVx - state.player.vx) * accel;
    state.player.vy += (targetVy - state.player.vy) * accel;

    state.player.x = Math.max(22, Math.min(state.width - 22, state.player.x + state.player.vx * dt));
    state.player.y = Math.max(22, Math.min(state.height - 22, state.player.y + state.player.vy * dt));

    const speedMag = Math.hypot(state.player.vx, state.player.vy);
    state.player.moving = speedMag > 15;
    if (state.player.moving) {
      state.player.walkPhase += dt * (speedMag * 0.055);
    } else {
      state.player.walkPhase = 0;
    }

    // Player picks up package on contact if hands are free
    if (!state.player.carrying) {
      for (let i = state.packages.length - 1; i >= 0; i--) {
        const pkg = state.packages[i];
        if (!pkg.dragging && Math.hypot(state.player.x - (pkg.x + pkg.size / 2), state.player.y - (pkg.y + pkg.size / 2)) < 34) {
          state.player.carrying = pkg;
          state.packages.splice(i, 1);
          if (state.selectedPkg === pkg) state.selectedPkg = null;
          playSelectSound();
          addPopup(state.player.x, state.player.y - 28, "Picked up!", pkg.type.color);
          break;
        }
      }
    } else {
      // Player delivers carried package when walking into a route bay
      for (const r of state.routes) {
        if (state.player.x >= r.x && state.player.x <= r.x + r.w && state.player.y >= r.y && state.player.y <= r.y + r.h) {
          assignPackageToRoute(state.player.carrying, r);
          state.player.carrying = null;
          break;
        }
      }
    }

    const paceMult = difficultySelect.value === "rush" ? 1.35 : 1;
    const beltSpeed = (48 + (state.level - 1) * 10) * paceMult;
    state.beltOffset = (state.beltOffset + beltSpeed * dt) % 32;

    const spawnInterval = Math.max(0.85, 2.5 - (state.level - 1) * 0.25);
    const maxPackages = state.level === 1 ? 6 : 10;
    state.spawnTimer += dt;
    if (state.spawnTimer >= spawnInterval && state.packages.length < maxPackages) {
      state.spawnTimer = 0;
      spawnPackage();
    }

    for (let i = state.packages.length - 1; i >= 0; i--) {
      const pkg = state.packages[i];
      pkg.age += dt;

      if (!pkg.dragging) {
        pkg.x += beltSpeed * dt;
      }

      // Check if package fell off the end of the conveyor
      if (!pkg.dragging && pkg.x + pkg.size > state.belt.x + state.belt.w) {
        state.packages.splice(i, 1);
        if (state.selectedPkg === pkg) state.selectedPkg = null;
        applySafetyHit(pkg.type.penalty, state.belt.x + state.belt.w - 40, state.belt.y, "Dropped!");
        continue;
      }

      // Check if Cold Chain or timed package spoiled
      if (pkg.age >= pkg.type.maxAge) {
        state.packages.splice(i, 1);
        if (state.selectedPkg === pkg) state.selectedPkg = null;
        if (state.draggedPkg === pkg) state.draggedPkg = null;
        applySafetyHit(pkg.type.penalty, pkg.x, pkg.y, "Expired!");
      }
    }

    for (const r of state.routes) {
      if (r.flash > 0) r.flash = Math.max(0, r.flash - dt);
      else if (r.flash < 0) r.flash = Math.min(0, r.flash + dt);
      if (r.shake > 0) r.shake = Math.max(0, r.shake - dt);
      if (r.departing > 0) r.departing = Math.max(0, r.departing - dt * 0.7);
    }

    for (let i = state.effects.length - 1; i >= 0; i--) {
      const ef = state.effects[i];
      ef.life -= dt * 2.2;
      ef.r += (ef.maxR - ef.r) * Math.min(1, dt * 8);
      if (ef.life <= 0) state.effects.splice(i, 1);
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      state.popups[i].y -= 28 * dt;
      state.popups[i].life -= dt * 1.1;
      if (state.popups[i].life <= 0) state.popups.splice(i, 1);
    }
  }

  function drawWarehouseEnvironment() {
    const w = state.width;
    const h = state.height;

    // Warm warehouse floor with subtle tile grid
    ctx.fillStyle = "#162032";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(148, 163, 184, 0.06)";
    ctx.lineWidth = 1;
    const tile = 48;
    for (let x = 0; x < w; x += tile) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += tile) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Road background at the bottom
    const roadH = Math.min(72, Math.max(48, h * 0.11));
    const roadY = h - roadH;
    ctx.fillStyle = "#1f2937";
    ctx.fillRect(0, roadY, w, roadH);

    // Sidewalk / loading dock curb
    ctx.fillStyle = "#475569";
    ctx.fillRect(0, roadY - 6, w, 6);

    // Dashed yellow road center line
    ctx.save();
    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 16]);
    ctx.beginPath();
    ctx.moveTo(0, roadY + roadH / 2);
    ctx.lineTo(w, roadY + roadH / 2);
    ctx.stroke();
    ctx.restore();

    // Package Storage Areas (top-left and top-right racks)
    const rackW = Math.min(130, w * 0.22);
    const rackH = 44;
    const rackY = Math.max(18, state.belt.y - rackH - 14);
    const racks = [
      { x: 24, label: "STORAGE A", boxes: ["#38bdf8", "#f59e0b", "#22d3ee"] },
      { x: w - rackW - 24, label: "STORAGE B", boxes: ["#fb7185", "#38bdf8", "#4ade80"] },
    ];
    for (const rack of racks) {
      ctx.fillStyle = "#1e293b";
      ctx.beginPath();
      ctx.roundRect(rack.x, rackY, rackW, rackH, 8);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = "#475569";
      ctx.stroke();

      // Stored colorful boxes on rack
      rack.boxes.forEach((col, i) => {
        const bx = rack.x + 10 + i * 24;
        const by = rackY + 8;
        ctx.fillStyle = col;
        ctx.fillRect(bx, by, 18, 16);
        ctx.strokeStyle = "#0f172a";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, by, 18, 16);
      });

      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(rack.label, rack.x + rackW / 2, rackY + rackH - 7);
    }

    // Sorting Desks between conveyor belt and route bays
    const deskY = state.belt.y + state.belt.h + 8;
    const deskW = Math.min(110, w * 0.2);
    const deskPositions = [w * 0.22 - deskW / 2, w * 0.5 - deskW / 2, w * 0.78 - deskW / 2];
    for (const dx of deskPositions) {
      ctx.fillStyle = "#78350f";
      ctx.beginPath();
      ctx.roundRect(dx, deskY, deskW, 20, 5);
      ctx.fill();
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Scanner pad on desk
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(dx + deskW / 2 - 10, deskY + 5, 20, 10);
    }
  }

  function drawDeliveryVehicle(r) {
    const driveOffset = r.departing > 0 ? (1 - r.departing) * 70 : 0;
    const vx = r.x + r.w / 2 - 26 + driveOffset;
    const vy = r.y + r.h - 62;
    if (vy < r.y + 52) return;

    ctx.save();
    if (r.departing > 0) {
      ctx.globalAlpha = Math.max(0.25, r.departing);
    }

    // Cargo body
    ctx.fillStyle = r.type.color;
    ctx.beginPath();
    ctx.roundRect(vx, vy, 36, 22, 4);
    ctx.fill();

    // Collected packages visible inside cargo bay
    const shownCount = r.departing > 0 ? r.capacity : r.load;
    for (let i = 0; i < shownCount; i++) {
      ctx.fillStyle = "#f8fafc";
      ctx.fillRect(vx + 4 + i * 7, vy + 6, 5, 10);
    }

    // Cab
    ctx.fillStyle = "#e2e8f0";
    ctx.beginPath();
    ctx.roundRect(vx + 36, vy + 4, 16, 18, 3);
    ctx.fill();

    // Windshield
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(vx + 42, vy + 7, 8, 8);

    // Wheels
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(vx + 10, vy + 23, 5, 0, Math.PI * 2);
    ctx.arc(vx + 42, vy + 23, 5, 0, Math.PI * 2);
    ctx.fill();

    if (r.departing > 0) {
      ctx.fillStyle = "#4ade80";
      ctx.font = "bold 10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("DELIVERING!", vx + 26, vy - 6);
    }
    ctx.restore();
  }

  function drawPlayer() {
    const p = state.player;
    const swing = p.moving ? Math.sin(p.walkPhase) * 6 : 0;
    const bob = p.moving ? Math.abs(Math.cos(p.walkPhase)) * 2.5 : 0;

    ctx.save();
    ctx.translate(p.x, p.y - bob);

    // Shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 18 + bob, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Animated Legs
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, 8);
    ctx.lineTo(-4 - swing * 0.6, 17);
    ctx.moveTo(4, 8);
    ctx.lineTo(4 + swing * 0.6, 17);
    ctx.stroke();

    // Hi-Vis Vest Body
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.roundRect(-10, -8, 20, 18, 5);
    ctx.fill();
    ctx.fillStyle = "#fef08a";
    ctx.fillRect(-9, -1, 18, 3);

    // Animated Arms
    ctx.strokeStyle = "#fcd34d";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-10, -4);
    ctx.lineTo(-14, 5 + swing * 0.5);
    ctx.moveTo(10, -4);
    ctx.lineTo(14, 5 - swing * 0.5);
    ctx.stroke();

    // Head & Cap
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(0, -14, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(0, -16, 8, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(p.facing > 0 ? 0 : -10, -17, 10, 3);

    // Carried Package
    if (p.carrying) {
      ctx.fillStyle = p.carrying.type.color;
      ctx.fillRect(-10, -34, 20, 16);
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-10, -34, 20, 16);
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 9px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.carrying.type.id, 0, -26);
    }

    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, state.width, state.height);
    drawWarehouseEnvironment();

    // Level 1 Tutorial Banner / Level 2+ Hazard Alert
    if (state.running && state.level === 1) {
      ctx.save();
      ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
      ctx.beginPath();
      ctx.roundRect(state.width / 2 - 220, state.belt.y - 34, 440, 26, 8);
      ctx.fill();
      ctx.fillStyle = "#fbbf24";
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("TUTORIAL (Level 1): Match STD → Metro & FRG → Glassworks! Drag, click, or press 1–2", state.width / 2, state.belt.y - 21);
      ctx.restore();
    } else if (state.running && state.level >= 2) {
      const hasHazard = state.packages.some((p) => p.type.id === "HAZ" || p.type.id === "CLD");
      if (hasHazard) {
        ctx.save();
        ctx.fillStyle = "rgba(127, 29, 29, 0.85)";
        ctx.beginPath();
        ctx.roundRect(state.width / 2 - 190, state.belt.y - 34, 380, 26, 8);
        ctx.fill();
        ctx.fillStyle = "#fecdd3";
        ctx.font = "bold 12px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("⚠ HAZARD SURGE: Prioritize CLD Timers & Route HAZ Safely!", state.width / 2, state.belt.y - 21);
        ctx.restore();
      }
    }

    // Conveyor Belt
    const { x: bx, y: by, w: bw, h: bh } = state.belt;
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#334155";
    ctx.stroke();

    // Moving belt chevrons
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 12);
    ctx.clip();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 3;
    for (let cx = bx - 32 + state.beltOffset; cx < bx + bw + 32; cx += 32) {
      ctx.beginPath();
      ctx.moveTo(cx, by + 10);
      ctx.lineTo(cx + 14, by + bh / 2);
      ctx.lineTo(cx, by + bh - 10);
      ctx.stroke();
    }
    ctx.restore();

    // Danger zone at end of belt
    ctx.fillStyle = "rgba(251, 113, 133, 0.18)";
    ctx.fillRect(bx + bw - 28, by + 2, 26, bh - 4);

    // Delivery Route Bays
    for (const r of state.routes) {
      ctx.save();
      const shakeX = r.shake > 0 ? Math.sin(r.shake * 55) * 6 : 0;
      ctx.translate(shakeX, 0);

      let bg = "rgba(30, 41, 59, 0.85)";
      if (r.flash > 0) bg = "rgba(74, 222, 128, 0.32)";
      else if (r.flash < 0) bg = "rgba(251, 113, 133, 0.36)";

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 14);
      ctx.fill();

      ctx.lineWidth = r.flash !== 0 ? 4 : 2.5;
      ctx.strokeStyle = r.flash > 0 ? "#4ade80" : r.flash < 0 ? "#fb7185" : r.type.color;
      ctx.stroke();

      // Route Header
      ctx.fillStyle = r.type.color;
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`ROUTE ${r.key}: ${r.type.name.toUpperCase()}`, r.x + r.w / 2, r.y + 26);

      // Accepted Package Tag & Destination
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillText(`${r.type.id} → ${r.type.dest}`, r.x + r.w / 2, r.y + 46);

      drawDeliveryVehicle(r);

      // Van Load Bar
      const barW = Math.min(140, r.w - 32);
      const barX = r.x + (r.w - barW) / 2;
      const barY = r.y + r.h - 28;
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 12, 6);
      ctx.fill();

      const fillW = (r.load / r.capacity) * barW;
      if (fillW > 0) {
        ctx.fillStyle = r.type.color;
        ctx.beginPath();
        ctx.roundRect(barX, barY, fillW, 12, 6);
        ctx.fill();
      }
      ctx.restore();
    }

    // Packages
    for (const pkg of state.packages) {
      const isSelected = state.selectedPkg === pkg;
      ctx.save();
      ctx.fillStyle = pkg.type.color;
      ctx.beginPath();
      ctx.roundRect(pkg.x, pkg.y, pkg.size, pkg.size, 8);
      ctx.fill();

      // Packing tape stripe
      ctx.fillStyle = "rgba(255, 255, 255, 0.25)";
      ctx.fillRect(pkg.x + pkg.size * 0.38, pkg.y + 2, pkg.size * 0.24, pkg.size - 10);

      ctx.lineWidth = isSelected ? 3.5 : 2;
      ctx.strokeStyle = isSelected ? "#ffffff" : "#0f172a";
      ctx.stroke();

      // Label
      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pkg.type.id, pkg.x + pkg.size / 2, pkg.y + pkg.size * 0.36);

      // Destination name
      ctx.font = "700 9px system-ui, sans-serif";
      ctx.fillText(pkg.type.dest, pkg.x + pkg.size / 2, pkg.y + pkg.size * 0.64);

      // Urgency bar
      const lifeRatio = Math.max(0, 1 - pkg.age / pkg.type.maxAge);
      ctx.fillStyle = "rgba(15, 23, 42, 0.5)";
      ctx.fillRect(pkg.x + 4, pkg.y + pkg.size - 7, pkg.size - 8, 4);
      ctx.fillStyle = lifeRatio < 0.3 ? "#fb7185" : "#f8fafc";
      ctx.fillRect(pkg.x + 4, pkg.y + pkg.size - 7, (pkg.size - 8) * lifeRatio, 4);
      ctx.restore();
    }

    // Expanding sort feedback rings
    for (const ef of state.effects) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, ef.life);
      ctx.strokeStyle = ef.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, ef.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Popups
    for (const p of state.popups) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    }

    drawPlayer();

    // Moving Forklift Obstacles
    const activeObsCount = state.level === 1 ? 1 : state.obstacles.length;
    for (let i = 0; i < activeObsCount; i++) {
      const ob = state.obstacles[i];
      ctx.save();
      ctx.fillStyle = "#eab308";
      ctx.beginPath();
      ctx.roundRect(ob.x, ob.y, ob.w, ob.h, 5);
      ctx.fill();
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Hazard stripe
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(ob.x + 6, ob.y + 6, ob.w - 12, 5);
      ctx.restore();
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000 || 0);
    state.lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (!state.running) return;
    const pos = getPointerPos(e);
    state.pointerPos = pos;

    // Check if clicking a package
    for (let i = state.packages.length - 1; i >= 0; i--) {
      const pkg = state.packages[i];
      if (pos.x >= pkg.x && pos.x <= pkg.x + pkg.size && pos.y >= pkg.y && pos.y <= pkg.y + pkg.size) {
        state.draggedPkg = pkg;
        state.selectedPkg = pkg;
        pkg.dragging = true;
        playSelectSound();
        return;
      }
    }

    // If a package is selected, clicking a route assigns it
    if (state.selectedPkg) {
      for (const r of state.routes) {
        if (pos.x >= r.x && pos.x <= r.x + r.w && pos.y >= r.y && pos.y <= r.y + r.h) {
          assignPackageToRoute(state.selectedPkg, r);
          return;
        }
      }
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!state.draggedPkg) return;
    const pos = getPointerPos(e);
    state.draggedPkg.x = pos.x - state.draggedPkg.size / 2;
    state.draggedPkg.y = pos.y - state.draggedPkg.size / 2;
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!state.draggedPkg) return;
    const pkg = state.draggedPkg;
    pkg.dragging = false;
    state.draggedPkg = null;

    const pos = getPointerPos(e);
    for (const r of state.routes) {
      if (pos.x >= r.x && pos.x <= r.x + r.w && pos.y >= r.y && pos.y <= r.y + r.h) {
        assignPackageToRoute(pkg, r);
        return;
      }
    }

    // Snap back onto belt if not dropped on a route
    pkg.y = state.belt.y + (state.belt.h - pkg.size) / 2;
    pkg.x = Math.max(state.belt.x + 8, Math.min(state.belt.x + state.belt.w - pkg.size - 8, pkg.x));
  });

  function cycleSelectedPackage() {
    if (state.packages.length === 0) return;
    const idx = state.packages.indexOf(state.selectedPkg);
    state.selectedPkg = state.packages[(idx + 1) % state.packages.length];
  }

  window.addEventListener("keydown", (e) => {
    state.keys.add(e.code);
    if (!state.running) return;
    if (e.code === "Tab" || e.code === "KeyQ") {
      e.preventDefault();
      cycleSelectedPackage();
      return;
    }
    const keyNum = Number(e.key);
    if (keyNum >= 1 && keyNum <= PACKAGE_TYPES.length) {
      const targetPkg = state.selectedPkg || state.packages[0];
      const route = state.routes[keyNum - 1];
      if (targetPkg && route) {
        assignPackageToRoute(targetPkg, route);
      }
    }
  });

  // On-screen D-pad movement
  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    const dir = btn.dataset.dir;
    const release = () => state.keys.delete(dir);
    btn.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      state.keys.add(dir);
    });
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointerleave", release);
    btn.addEventListener("pointercancel", release);
  });

  nextPkgBtn.addEventListener("click", () => {
    if (state.running) cycleSelectedPackage();
  });

  document.querySelectorAll(".route-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.running) return;
      const route = state.routes[Number(btn.dataset.route)];
      const targetPkg = state.selectedPkg || state.packages[0];
      if (targetPkg && route) {
        assignPackageToRoute(targetPkg, route);
      }
    });
  });

  window.addEventListener("keyup", (e) => {
    state.keys.delete(e.code);
  });

  playButton.addEventListener("click", startGame);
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
    statusTitle.textContent = "Thanks for Playing!";
    statusSubtitle.textContent = "Your shift is complete. You can close this browser tab or return to the main menu.";
    statusPrimaryBtn.classList.add("hidden");
    statusModal.classList.remove("hidden");
  });

  statusPrimaryBtn.addEventListener("click", startGame);
  statusMenuBtn.addEventListener("click", showHomeMenu);
  winRestartBtn.addEventListener("click", startGame);
  winMenuBtn.addEventListener("click", showHomeMenu);
  gameOverRestartBtn.addEventListener("click", startGame);
  gameOverMenuBtn.addEventListener("click", showHomeMenu);
  window.addEventListener("resize", resizeCanvas);

  resizeCanvas();
  requestAnimationFrame(loop);
})();
