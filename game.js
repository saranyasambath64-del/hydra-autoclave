(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hud = document.getElementById("hud");
  const scoreEl = document.getElementById("scoreValue");
  const sortedEl = document.getElementById("sortedValue");
  const safetyEl = document.getElementById("safetyValue");
  const levelEl = document.getElementById("levelValue");

  const homeMenu = document.getElementById("homeMenu");
  const howToPlayModal = document.getElementById("howToPlayModal");
  const settingsModal = document.getElementById("settingsModal");
  const statusModal = document.getElementById("statusModal");
  const statusTitle = document.getElementById("statusTitle");
  const statusSubtitle = document.getElementById("statusSubtitle");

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
    { id: "STD", name: "City Express", color: "#38bdf8", routeIndex: 0, maxAge: 18, penalty: 15 },
    { id: "FRG", name: "Fragile Care", color: "#f59e0b", routeIndex: 1, maxAge: 16, penalty: 25 },
    { id: "CLD", name: "Cold Chain", color: "#22d3ee", routeIndex: 2, maxAge: 11, penalty: 20 },
    { id: "HAZ", name: "Hazmat Bay", color: "#fb7185", routeIndex: 3, maxAge: 15, penalty: 30 },
  ];

  const state = {
    width: 0,
    height: 0,
    dpr: 1,
    running: false,
    score: 0,
    sorted: 0,
    safety: 100,
    level: 1,
    lastTime: 0,
    beltOffset: 0,
    spawnTimer: 0,
    packages: [],
    routes: [],
    popups: [],
    draggedPkg: null,
    selectedPkg: null,
    pointerPos: { x: 0, y: 0 },
    belt: { x: 0, y: 0, w: 0, h: 76 },
  };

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

  function layoutWorld() {
    const w = state.width;
    const h = state.height;

    // Conveyor belt across the upper-middle area
    state.belt.x = 24;
    state.belt.w = Math.max(200, w - 48);
    state.belt.h = Math.min(82, Math.max(60, h * 0.14));
    state.belt.y = Math.max(82, h * 0.24);

    // 4 Delivery Route Bays along the bottom half
    const cols = w < 640 ? 2 : 4;
    const rows = w < 640 ? 2 : 1;
    const gap = 14;
    const marginX = 24;
    const topY = state.belt.y + state.belt.h + 36;
    const availH = Math.max(140, h - topY - 24);
    const bayW = (w - marginX * 2 - gap * (cols - 1)) / cols;
    const bayH = (availH - gap * (rows - 1)) / rows;

    const existingLoads = state.routes.map((r) => r.load || 0);
    state.routes = PACKAGE_TYPES.map((type, idx) => {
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
      };
    });
  }

  function spawnPackage() {
    const type = PACKAGE_TYPES[Math.floor(Math.random() * PACKAGE_TYPES.length)];
    const size = Math.min(46, Math.max(36, state.belt.h * 0.62));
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
      route.load += 1;
      route.flash = 0.4;
      const bonus = 100 + state.level * 15;
      state.score += bonus;
      state.sorted += 1;
      addPopup(route.x + route.w / 2, route.y + 24, `+${bonus}`, route.type.color);

      if (route.load >= route.capacity) {
        route.load = 0;
        state.score += 150;
        addPopup(route.x + route.w / 2, route.y + 48, "Van Dispatched! +150", "#4ade80");
      }

      state.level = 1 + Math.floor(state.sorted / 10);
    } else {
      route.flash = -0.4;
      applySafetyHit(pkg.type.penalty, route.x + route.w / 2, route.y + 24, "Misrouted!");
    }
    updateHud();
  }

  function resetGame() {
    state.score = 0;
    state.sorted = 0;
    state.safety = 100;
    state.level = 1;
    state.packages = [];
    state.popups = [];
    state.draggedPkg = null;
    state.selectedPkg = null;
    state.spawnTimer = 0;
    for (const r of state.routes) {
      r.load = 0;
      r.flash = 0;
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
    hud.classList.remove("hidden");
  }

  function showHomeMenu() {
    state.running = false;
    hud.classList.add("hidden");
    howToPlayModal.classList.add("hidden");
    settingsModal.classList.add("hidden");
    statusModal.classList.add("hidden");
    homeMenu.classList.remove("hidden");
  }

  function endGame() {
    state.running = false;
    statusTitle.textContent = "Shift Ended";
    statusSubtitle.innerHTML = `You sorted <strong>${state.sorted}</strong> packages safely with a final score of <strong>${state.score}</strong>.`;
    statusPrimaryBtn.textContent = "Play Again";
    statusPrimaryBtn.classList.remove("hidden");
    statusModal.classList.remove("hidden");
  }

  function updateHud() {
    scoreEl.textContent = String(state.score);
    sortedEl.textContent = String(state.sorted);
    safetyEl.textContent = `${state.safety}%`;
    levelEl.textContent = String(state.level);

    safetyEl.classList.remove("safety-ok", "safety-warn", "safety-crit");
    if (state.safety > 60) safetyEl.classList.add("safety-ok");
    else if (state.safety > 30) safetyEl.classList.add("safety-warn");
    else safetyEl.classList.add("safety-crit");
  }

  function update(dt) {
    if (!state.running) return;

    const paceMult = difficultySelect.value === "rush" ? 1.35 : 1;
    const beltSpeed = (48 + (state.level - 1) * 10) * paceMult;
    state.beltOffset = (state.beltOffset + beltSpeed * dt) % 32;

    const spawnInterval = Math.max(1.1, 2.6 - (state.level - 1) * 0.18);
    state.spawnTimer += dt;
    if (state.spawnTimer >= spawnInterval && state.packages.length < 8) {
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
    const vx = r.x + r.w / 2 - 26;
    const vy = r.y + r.h - 62;
    if (vy < r.y + 52) return;

    // Cargo body
    ctx.fillStyle = r.type.color;
    ctx.beginPath();
    ctx.roundRect(vx, vy, 36, 22, 4);
    ctx.fill();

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
  }

  function draw() {
    ctx.clearRect(0, 0, state.width, state.height);
    drawWarehouseEnvironment();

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
      let bg = "rgba(30, 41, 59, 0.85)";
      if (r.flash > 0) bg = "rgba(74, 222, 128, 0.25)";
      else if (r.flash < 0) bg = "rgba(251, 113, 133, 0.3)";

      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 14);
      ctx.fill();

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = r.type.color;
      ctx.stroke();

      // Route Header
      ctx.fillStyle = r.type.color;
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`ROUTE ${r.key}: ${r.type.name.toUpperCase()}`, r.x + r.w / 2, r.y + 26);

      // Accepted Package Tag
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "600 12px system-ui, sans-serif";
      ctx.fillText(`Accepts: ${r.type.id}`, r.x + r.w / 2, r.y + 46);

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

      ctx.lineWidth = isSelected ? 3.5 : 2;
      ctx.strokeStyle = isSelected ? "#ffffff" : "#0f172a";
      ctx.stroke();

      ctx.fillStyle = "#0f172a";
      ctx.font = "bold 12px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(pkg.type.id, pkg.x + pkg.size / 2, pkg.y + pkg.size / 2);

      // Urgency bar
      const lifeRatio = Math.max(0, 1 - pkg.age / pkg.type.maxAge);
      ctx.fillStyle = "rgba(15, 23, 42, 0.5)";
      ctx.fillRect(pkg.x + 4, pkg.y + pkg.size - 7, pkg.size - 8, 4);
      ctx.fillStyle = lifeRatio < 0.3 ? "#fb7185" : "#f8fafc";
      ctx.fillRect(pkg.x + 4, pkg.y + pkg.size - 7, (pkg.size - 8) * lifeRatio, 4);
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

  window.addEventListener("keydown", (e) => {
    if (!state.running) return;
    const keyNum = Number(e.key);
    if (keyNum >= 1 && keyNum <= 4) {
      const targetPkg = state.selectedPkg || state.packages[0];
      const route = state.routes[keyNum - 1];
      if (targetPkg && route) {
        assignPackageToRoute(targetPkg, route);
      }
    }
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
  window.addEventListener("resize", resizeCanvas);

  resizeCanvas();
  requestAnimationFrame(loop);
})();
