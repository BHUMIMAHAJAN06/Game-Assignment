(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const elScore = document.getElementById("hud-score");
  const elLives = document.getElementById("hud-lives");
  const elCombo = document.getElementById("hud-combo");
  const elBest = document.getElementById("hud-best");
  const elStatus = document.getElementById("status-msg");
  const elOverlay = document.getElementById("overlay");
  const elOverlayTitle = document.getElementById("overlay-title");
  const elOverlayText = document.getElementById("overlay-text");
  const elLeaderboard = document.getElementById("leaderboard-list");

  const btnStart = document.getElementById("btn-start");
  const btnLeft = document.getElementById("btn-left");
  const btnRight = document.getElementById("btn-right");
  const btnPause = document.getElementById("btn-pause");
  const btnRefresh = document.getElementById("btn-refresh");
  const scoreForm = document.getElementById("score-form");
  const playerInput = document.getElementById("player-name");

  const BEST_KEY = "neon_catch_best_v1";

  const state = {
    running: false,
    paused: false,
    score: 0,
    lives: 3,
    combo: 1,
    streak: 0,
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    elapsed: 0,
    spawnTimer: 0,
    keys: { left: false, right: false },
    pointerActive: false,
    catcher: {
      x: canvas.width / 2,
      y: canvas.height - 46,
      w: 88,
      h: 18,
      speed: 390,
    },
    orbs: [],
    particles: [],
    lastTime: 0,
    audioCtx: null,
  };

  function playTone(freq, duration = 0.09, type = "sine", gainVal = 0.06) {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!state.audioCtx) state.audioCtx = new AudioContext();
      if (state.audioCtx.state === "suspended") state.audioCtx.resume();

      const osc = state.audioCtx.createOscillator();
      const gain = state.audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = gainVal;
      gain.gain.exponentialRampToValueAtTime(0.001, state.audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(state.audioCtx.destination);
      osc.start();
      osc.stop(state.audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors on restricted browsers
    }
  }

  function updateHud() {
    elScore.textContent = String(state.score);
    elLives.textContent = String(state.lives);
    elCombo.textContent = `${state.combo}x`;
    elBest.textContent = String(state.best);
  }

  function spawnParticles(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 60 + Math.random() * 140;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.35 + Math.random() * 0.25,
        color,
      });
    }
  }

  function spawnOrb() {
    const roll = Math.random();
    let kind = "energy";
    if (roll > 0.82) kind = "mine";
    else if (roll > 0.62) kind = "star";

    const radius = kind === "star" ? 13 : 14;
    const difficulty = 1 + Math.min(2.2, state.elapsed / 35);
    const baseSpeed = kind === "mine" ? 165 : kind === "star" ? 210 : 145;

    state.orbs.push({
      kind,
      x: radius + 16 + Math.random() * (canvas.width - (radius + 16) * 2),
      y: -radius - 10,
      r: radius,
      vy: (baseSpeed + Math.random() * 65) * difficulty,
    });
  }

  function startGame() {
    state.running = true;
    state.paused = false;
    state.score = 0;
    state.lives = 3;
    state.combo = 1;
    state.streak = 0;
    state.elapsed = 0;
    state.spawnTimer = 0.2;
    state.orbs = [];
    state.particles = [];
    state.catcher.x = canvas.width / 2;
    state.lastTime = performance.now();

    elOverlay.classList.add("hidden");
    elStatus.textContent = "Game active — catch Energy & Stars!";
    updateHud();
    playTone(520, 0.1, "triangle", 0.05);
  }

  function togglePause() {
    if (!state.running) return;
    state.paused = !state.paused;
    if (state.paused) {
      elOverlayTitle.textContent = "Paused";
      elOverlayText.textContent = "Press P or click Resume to continue.";
      btnStart.textContent = "Resume";
      elOverlay.classList.remove("hidden");
      elStatus.textContent = "Game paused.";
    } else {
      elOverlay.classList.add("hidden");
      state.lastTime = performance.now();
      elStatus.textContent = "Resumed.";
    }
  }

  function endGame() {
    state.running = false;
    state.paused = false;
    if (state.score > state.best) {
      state.best = state.score;
      localStorage.setItem(BEST_KEY, String(state.best));
    }
    updateHud();
    elOverlayTitle.textContent = "Game Over";
    elOverlayText.textContent = `Final Score: ${state.score}. Submit your tag or play again.`;
    btnStart.textContent = "Play Again";
    elOverlay.classList.remove("hidden");
    elStatus.textContent = `Game over! Score: ${state.score}`;
    playTone(180, 0.28, "sawtooth", 0.07);
  }

  function update(dt) {
    if (!state.running || state.paused) return;

    state.elapsed += dt;
    state.spawnTimer -= dt;
    const spawnInterval = Math.max(0.32, 0.85 - state.elapsed * 0.012);
    if (state.spawnTimer <= 0) {
      spawnOrb();
      state.spawnTimer = spawnInterval;
    }

    let moveDir = 0;
    if (state.keys.left) moveDir -= 1;
    if (state.keys.right) moveDir += 1;

    if (moveDir !== 0) {
      state.catcher.x += moveDir * state.catcher.speed * dt;
    }

    const halfW = state.catcher.w / 2;
    state.catcher.x = Math.max(halfW + 8, Math.min(canvas.width - halfW - 8, state.catcher.x));

    const catcherTop = state.catcher.y - state.catcher.h / 2;
    const catcherBottom = state.catcher.y + state.catcher.h / 2;
    const catcherLeft = state.catcher.x - halfW;
    const catcherRight = state.catcher.x + halfW;

    for (let i = state.orbs.length - 1; i >= 0; i--) {
      const orb = state.orbs[i];
      orb.y += orb.vy * dt;

      const hitX = orb.x + orb.r >= catcherLeft && orb.x - orb.r <= catcherRight;
      const hitY = orb.y + orb.r >= catcherTop && orb.y - orb.r <= catcherBottom;

      if (hitX && hitY) {
        state.orbs.splice(i, 1);
        if (orb.kind === "mine") {
          state.lives -= 1;
          state.streak = 0;
          state.combo = 1;
          spawnParticles(orb.x, orb.y, "#f43f5e", 14);
          playTone(150, 0.18, "sawtooth", 0.07);
          elStatus.textContent = "Hit a Mine! -1 life.";
          updateHud();
          if (state.lives <= 0) {
            endGame();
            return;
          }
        } else {
          const basePts = orb.kind === "star" ? 30 : 10;
          state.streak += 1;
          state.combo = Math.min(5, 1 + Math.floor(state.streak / 4));
          const gained = basePts * state.combo;
          state.score += gained;
          if (state.score > state.best) {
            state.best = state.score;
            localStorage.setItem(BEST_KEY, String(state.best));
          }
          const color = orb.kind === "star" ? "#fbbf24" : "#22d3ee";
          spawnParticles(orb.x, orb.y, color, 10);
          playTone(orb.kind === "star" ? 880 : 620, 0.09, "sine", 0.05);
          elStatus.textContent = `Caught ${orb.kind === "star" ? "Star" : "Energy"}! +${gained}`;
          updateHud();
        }
        continue;
      }

      if (orb.y - orb.r > canvas.height) {
        state.orbs.splice(i, 1);
        if (orb.kind !== "mine") {
          state.streak = 0;
          state.combo = 1;
          updateHud();
        }
      }
    }

    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
  }

  function render() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle grid lines
    ctx.strokeStyle = "rgba(148, 163, 184, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= canvas.width; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, canvas.height);
      ctx.stroke();
    }

    // Orbs
    for (const orb of state.orbs) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
      if (orb.kind === "mine") {
        ctx.fillStyle = "#f43f5e";
        ctx.shadowColor = "#f43f5e";
      } else if (orb.kind === "star") {
        ctx.fillStyle = "#fbbf24";
        ctx.shadowColor = "#fbbf24";
      } else {
        ctx.fillStyle = "#22d3ee";
        ctx.shadowColor = "#22d3ee";
      }
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.restore();
    }

    // Particles
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life * 2);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - 3, p.y - 3, 6, 6);
      ctx.restore();
    }

    // Catcher bar
    const c = state.catcher;
    ctx.save();
    const grad = ctx.createLinearGradient(c.x - c.w / 2, 0, c.x + c.w / 2, 0);
    grad.addColorStop(0, "#22d3ee");
    grad.addColorStop(1, "#a855f7");
    ctx.fillStyle = grad;
    ctx.shadowColor = "#22d3ee";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.roundRect(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h, 9);
    ctx.fill();
    ctx.restore();
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - state.lastTime) / 1000 || 0);
    state.lastTime = now;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  function setCatcherFromClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const ratio = (clientX - rect.left) / rect.width;
    state.catcher.x = ratio * canvas.width;
  }

  canvas.addEventListener("pointerdown", (e) => {
    state.pointerActive = true;
    setCatcherFromClientX(e.clientX);
  });

  window.addEventListener("pointermove", (e) => {
    if (!state.pointerActive) return;
    setCatcherFromClientX(e.clientX);
  });

  window.addEventListener("pointerup", () => {
    state.pointerActive = false;
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") state.keys.left = true;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") state.keys.right = true;
    if (e.key === "p" || e.key === "P") togglePause();
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") state.keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") state.keys.right = false;
  });

  btnStart.addEventListener("click", () => {
    if (state.paused) togglePause();
    else startGame();
  });

  btnPause.addEventListener("click", togglePause);

  btnLeft.addEventListener("pointerdown", () => { state.keys.left = true; });
  btnLeft.addEventListener("pointerup", () => { state.keys.left = false; });
  btnLeft.addEventListener("pointerleave", () => { state.keys.left = false; });

  btnRight.addEventListener("pointerdown", () => { state.keys.right = true; });
  btnRight.addEventListener("pointerup", () => { state.keys.right = false; });
  btnRight.addEventListener("pointerleave", () => { state.keys.right = false; });

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[ch]));
  }

  async function refreshLeaderboard() {
    try {
      const res = await fetch("api/leaderboard.php", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP error");
      const data = await res.json();
      const rows = Array.isArray(data.scores) ? data.scores : [];
      elLeaderboard.innerHTML = rows.length
        ? rows.map((row) => `<li><span>${escapeHtml(row.player)}</span><strong>${Number(row.score) || 0}</strong></li>`).join("")
        : "<li>No scores yet.</li>";
    } catch {
      elLeaderboard.innerHTML = "<li>PHP server off — run <code>php -S localhost:8000</code></li>";
    }
  }

  scoreForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const player = playerInput.value.trim() || "Anonymous";
    try {
      const res = await fetch("api/submit_score.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ player, score: state.score }),
      });
      const data = await res.json();
      if (data.ok) {
        elStatus.textContent = "Score saved to leaderboard!";
        refreshLeaderboard();
      } else {
        elStatus.textContent = data.error || "Could not save score.";
      }
    } catch {
      elStatus.textContent = "PHP API unreachable. Start local PHP server to save.";
    }
  });

  btnRefresh.addEventListener("click", refreshLeaderboard);

  updateHud();
  refreshLeaderboard();
  requestAnimationFrame((now) => {
    state.lastTime = now;
    loop(now);
  });
})();