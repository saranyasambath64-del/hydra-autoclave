(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const scoreEl = document.getElementById("scoreValue");
  const deliveredEl = document.getElementById("deliveredValue");
  const timeEl = document.getElementById("timeValue");
  const overlay = document.getElementById("overlay");
  const overlayTitle = document.getElementById("overlayTitle");
  const overlaySubtitle = document.getElementById("overlaySubtitle");
  const startButton = document.getElementById("startButton");

  const ZONE_COLORS = [
    { name: "North", color: "#38bdf8" },
    { name: "East", color: "#4ade80" },
    { name: "South", color: "#fb7185" },
    { name: "West", color: "#c084fc" },
  ];

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    running: false,
    score: 0,
    delivered: 0,
    timeLeft: 60,
    lastTime: 0,
    keys: new Set(),
    pointerTarget: null,
    player: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 18,
      speed: 290,
      carrying: null,
      angle: 0,
    },
    hub: { x: 0, y: 0, radius: 44 },
    zones: [],
    packages: [],
    popups: [],
    spawnTimer: 0,
  };

  function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = Math.max(320, Math.floor(rect.width));
    state.height = Math.max(320, Math.floor(rect.height));

    canvas.width = Math.floor(state.width * state.dpr);
    canvas.height = Math.floor(state.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    layoutWorld();
  }

  function layoutWorld() {
    const cx = state.width / 2;
    const cy = state.height / 2;
    state.hub.x = cx;
    state.hub.y = cy;

    const padX = Math.min(130, state.width * 0.22);
    const padY = Math.min(110, state.height * 0.22);

    const positions = [
      { x: cx, y: padY },
      { x: state.width - padX, y: cy },
      { x: cx, y: state.height - padY },
      { x: padX, y: cy },
    ];

    state.zones = positions.map((pos, idx) => ({
      id: idx,
      x: pos.x,
      y: pos.y,
      radius: 34,
      ...ZONE_COLORS[idx],
    }));

    if (!state.running && state.player.x === 0 && state.player.y === 0) {
      state.player.x = cx;
      state.player.y = cy + 75;
    } else {
      state.player.x = Math.max(24, Math.min(state.width - 24, state.player.x));
      state.player.y = Math.max(24, Math.min(state.height - 24, state.player.y));
    }
  }

  function spawnPackage() {
    if (state.packages.length >= 4) return;
    const zoneIndex = Math.floor(Math.random() * state.zones.length);
    const angle = Math.random() * Math.PI * 2;
    const dist = 16 + Math.random() * 18;
    state.packages.push({
      x: state.hub.x + Math.cos(angle) * dist,
      y: state.hub.y + Math.sin(angle) * dist,
      zoneId: zoneIndex,
      color: ZONE_COLORS[zoneIndex].color,
      label: ZONE_COLORS[zoneIndex].name[0],
    });
  }

  function addPopup(x, y, text, color) {
    state.popups.push({ x, y, text, color, life: 1.0 });
  }

  function resetGame() {
    state.score = 0;
    state.delivered = 0;
    state.timeLeft = 60;
    state.packages = [];
    state.popups = [];
    state.spawnTimer = 0;
    state.player.x = state.hub.x;
    state.player.y = state.hub.y + 75;
    state.player.carrying = null;
    state.pointerTarget = null;

    spawnPackage();
    spawnPackage();
    updateHud();
  }

  function startGame() {
    resetGame();
    state.running = true;
    state.lastTime = performance.now();
    overlay.classList.add("hidden");
  }

  function endGame() {
    state.running = false;
    overlayTitle.textContent = "Shift Complete!";
    overlaySubtitle.innerHTML = `You delivered <strong>${state.delivered}</strong> packages for a total score of <strong>${state.score}</strong>.`;
    startButton.textContent = "Play Again";
    overlay.classList.remove("hidden");
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    deliveredEl.textContent = String(state.delivered);
    timeEl.textContent = `${Math.ceil(state.timeLeft)}s`;
  }

  function update(dt) {
    if (!state.running) return;

    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      updateHud();
      endGame();
      return;
    }

    state.spawnTimer += dt;
    if (state.spawnTimer >= 1.8) {
      state.spawnTimer = 0;
      spawnPackage();
    }

    let dx = 0;
    let dy = 0;
    if (state.keys.has("ArrowUp") || state.keys.has("KeyW")) dy -= 1;
    if (state.keys.has("ArrowDown") || state.keys.has("KeyS")) dy += 1;
    if (state.keys.has("ArrowLeft") || state.keys.has("KeyA")) dx -= 1;
    if (state.keys.has("ArrowRight") || state.keys.has("KeyD")) dx += 1;

    if (dx === 0 && dy === 0 && state.pointerTarget) {
      const tx = state.pointerTarget.x - state.player.x;
      const ty = state.pointerTarget.y - state.player.y;
      const dist = Math.hypot(tx, ty);
      if (dist > 8) {
        dx = tx / dist;
        dy = ty / dist;
      } else {
        state.pointerTarget = null;
      }
    }

    const len = Math.hypot(dx, dy);
    if (len > 0) {
      dx /= len;
      dy /= len;
      state.player.x += dx * state.player.speed * dt;
      state.player.y += dy * state.player.speed * dt;
      state.player.angle = Math.atan2(dy, dx);
    }

    state.player.x = Math.max(24, Math.min(state.width - 24, state.player.x));
    state.player.y = Math.max(24, Math.min(state.height - 24, state.player.y));

    // Pick up package
    if (!state.player.carrying) {
      for (let i = 0; i < state.packages.length; i++) {
        const pkg = state.packages[i];
        if (Math.hypot(state.player.x - pkg.x, state.player.y - pkg.y) < state.player.radius + 14) {
          state.player.carrying = pkg;
          state.packages.splice(i, 1);
          addPopup(state.player.x, state.player.y - 24, "Picked up!", pkg.color);
          break;
        }
      }
    } else {
      // Deliver package
      const targetZone = state.zones[state.player.carrying.zoneId];
      if (
        targetZone &&
        Math.hypot(state.player.x - targetZone.x, state.player.y - targetZone.y) <
          state.player.radius + targetZone.radius
      ) {
        state.score += 100;
        state.delivered += 1;
        state.timeLeft = Math.min(99, state.timeLeft + 2);
        addPopup(targetZone.x, targetZone.y - 30, "+100 (+2s)", targetZone.color);
        state.player.carrying = null;
        spawnPackage();
      }
    }

    for (let i = state.popups.length - 1; i >= 0; i--) {
      state.popups[i].y -= 28 * dt;
      state.popups[i].life -= dt * 1.2;
      if (state.popups[i].life <= 0) {
        state.popups.splice(i, 1);
      }
    }

    updateHud();
  }

  function drawGrid() {
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    const step = 48;

    for (let x = 0; x < state.width; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, state.height);
      ctx.stroke();
    }
    for (let y = 0; y < state.height; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(state.width, y);
      ctx.stroke();
    }
  }

  function draw() {
    ctx.clearRect(0, 0, state.width, state.height);
    drawGrid();

    // Draw roads from hub to zones
    ctx.strokeStyle = "rgba(148, 163, 184, 0.16)";
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    for (const zone of state.zones) {
      ctx.beginPath();
      ctx.moveTo(state.hub.x, state.hub.y);
      ctx.lineTo(zone.x, zone.y);
      ctx.stroke();
    }

    // Draw Drop Zones
    for (const zone of state.zones) {
      const isTarget = state.player.carrying && state.player.carrying.zoneId === zone.id;
      ctx.beginPath();
      ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
      ctx.fillStyle = isTarget ? `${zone.color}44` : `${zone.color}22`;
      ctx.fill();
      ctx.lineWidth = isTarget ? 4 : 2;
      ctx.strokeStyle = zone.color;
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(zone.name, zone.x, zone.y);
    }

    // Draw Central Hub
    ctx.beginPath();
    ctx.arc(state.hub.x, state.hub.y, state.hub.radius, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(245, 158, 11, 0.2)";
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "#f59e0b";
    ctx.stroke();

    ctx.fillStyle = "#fbbf24";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("HUB", state.hub.x, state.hub.y);

    // Draw Packages
    for (const pkg of state.packages) {
      ctx.fillStyle = pkg.color;
      ctx.fillRect(pkg.x - 10, pkg.y - 10, 20, 20);
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2;
      ctx.strokeRect(pkg.x - 10, pkg.y - 10, 20, 20);

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 11px system-ui, sans-serif";
      ctx.fillText(pkg.label, pkg.x, pkg.y + 1);
    }

    // Draw Player Van
    ctx.save();
    ctx.translate(state.player.x, state.player.y);
    ctx.rotate(state.player.angle);
    ctx.fillStyle = "#f8fafc";
    ctx.beginPath();
    ctx.roundRect(-16, -12, 32, 24, 6);
    ctx.fill();
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(6, -8, 6, 16);
    ctx.restore();

    if (state.player.carrying) {
      ctx.fillStyle = state.player.carrying.color;
      ctx.fillRect(state.player.x - 7, state.player.y - 7, 14, 14);
    }

    // Draw Popups
    for (const p of state.popups) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(p.text, p.x, p.y);
      ctx.globalAlpha = 1;
    }
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000 || 0);
    state.lastTime = now;
    update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  window.addEventListener("keydown", (e) => {
    state.keys.add(e.code);
    state.pointerTarget = null;
  });

  window.addEventListener("keyup", (e) => {
    state.keys.delete(e.code);
  });

  canvas.addEventListener("pointerdown", (e) => {
    const rect = canvas.getBoundingClientRect();
    state.pointerTarget = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  });

  startButton.addEventListener("click", startGame);
  window.addEventListener("resize", resizeCanvas);

  resizeCanvas();
  requestAnimationFrame(loop);
})();
