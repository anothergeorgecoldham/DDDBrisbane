(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const scenes = $$(".act").map((element) => ({
    element,
    name: element.dataset.name,
    light: Number(element.dataset.light),
    energy: Number(element.dataset.energy),
  }));
  const chapterLinks = $$(".chapter-nav a");
  let activeIndex = 0;
  let motionPaused = motionPreference.matches;
  let light = scenes[0].light;
  let energy = scenes[0].energy;
  let targetLight = light;
  let targetEnergy = energy;

  const motionButton = document.createElement("button");
  motionButton.id = "motion";
  motionButton.type = "button";
  motionButton.textContent = "Pause motion";
  motionButton.setAttribute("aria-pressed", String(motionPaused));
  $(".hud-actions").prepend(motionButton);

  const canvas = $("#embers");
  const context = canvas.getContext("2d");
  const particles = Array.from({ length: 1500 }, () => ({
    x: Math.random(),
    y: Math.random(),
    depth: Math.floor(Math.random() * 3),
    phase: Math.random() * Math.PI * 2,
    glow: Math.random(),
  }));
  let width = innerWidth;
  let height = innerHeight;
  let worldFrame = 0;
  let lastFrame = 0;

  function resizeCanvas() {
    width = innerWidth;
    height = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    updateScroll();
  }

  function drawWorld(now) {
    worldFrame = 0;
    if (motionPaused || document.hidden) return;
    const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
    lastFrame = now;
    light += (targetLight - light) * dt * 2;
    energy += (targetEnergy - energy) * dt * 2;
    context.clearRect(0, 0, width, height);

    context.save();
    context.globalCompositeOperation = "screen";
    for (let layer = 0; layer < 3; layer++) {
      const drift = Math.sin(now / (8500 + layer * 1800) + layer * 2.4 + activeIndex * 0.4);
      const x = width * (0.5 + drift * 0.34);
      const y = height * (0.32 + Math.sin(now / 12000 + layer) * 0.22);
      const radius = Math.max(width, height) * (0.52 + layer * 0.12);
      const glow = context.createRadialGradient(x, y, 0, x, y, radius);
      glow.addColorStop(0, `hsla(${light + layer * 5} 78% 58% / ${0.08 + energy * 0.035})`);
      glow.addColorStop(0.55, `hsla(${light + layer * 5} 70% 48% / 0.035)`);
      glow.addColorStop(1, `hsla(${light + layer * 5} 70% 42% / 0)`);
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height);
    }
    context.restore();

    const count = width < 700 ? 600 : 1500;
    for (let i = 0; i < count; i++) {
      const particle = particles[i];
      const depth = (particle.depth + 1) / 3;
      particle.y = (particle.y - dt * 0.012 * depth * energy + 1) % 1;
      const x = particle.x * width + Math.sin(now / 2700 + particle.phase) * 15 * depth;
      const y = ((particle.y * height - scrollY * depth * 0.035) % height + height) % height;
      const wake = Math.max(0, Math.sin(now / 2300 + particle.phase + activeIndex));
      context.globalAlpha = (0.035 + depth * 0.14) * (0.3 + energy * 0.45) * (0.4 + wake * 0.6);
      context.fillStyle = `hsl(${light} 72% ${57 + depth * 20}%)`;
      context.fillRect(x, y, depth * 1.7, depth * 1.7);
      if (particle.glow > 0.97 && wake > 0.75) {
        context.globalAlpha *= 0.2;
        const lantern = context.createRadialGradient(x, y, 0, x, y, 15 * depth);
        lantern.addColorStop(0, `hsl(${light} 85% 70%)`);
        lantern.addColorStop(1, `hsl(${light} 85% 70% / 0)`);
        context.fillStyle = lantern;
        context.fillRect(x - 15 * depth, y - 15 * depth, 30 * depth, 30 * depth);
      }
    }
    worldFrame = requestAnimationFrame(drawWorld);
  }

  function requestWorld() {
    if (!worldFrame && !motionPaused && !document.hidden) worldFrame = requestAnimationFrame(drawWorld);
  }

  let scrollRequested = false;
  function updateScroll() {
    scrollRequested = false;
    const midpoint = innerHeight * 0.5;
    const rects = scenes.map(({ element }) => element.getBoundingClientRect());
    let index = 0;
    rects.forEach((rect, i) => {
      if (rect.top <= midpoint) index = i;
      const visible = rect.bottom > 0 && rect.top < innerHeight;
      const element = scenes[i].element;
      element.classList.toggle("is-active", visible);
      if (visible) {
        const progress = clamp((innerHeight - rect.top) / (innerHeight + rect.height));
        element.style.setProperty("--local", progress);
        element.style.setProperty("--light-x", `${30 + progress * 50}%`);
        element.style.setProperty("--light-opacity", Math.sin(progress * Math.PI) * 0.9);
        element.style.setProperty("--camera-y", motionPaused ? "0px" : `${(progress - 0.5) * 55}px`);
        element.style.setProperty("--camera-scale", motionPaused ? "1" : String(1.02 + progress * 0.055));
      }
    });

    const scene = scenes[index];
    const rect = rects[index];
    const progress = clamp((midpoint - rect.top) / rect.height);
    const next = scenes[Math.min(index + 1, scenes.length - 1)];
    targetLight = scene.light + (next.light - scene.light) * progress;
    targetEnergy = scene.energy + (next.energy - scene.energy) * progress;
    $("#story-light").value = targetLight;
    $("#journey-progress").style.transform = `scaleX(${clamp((scrollY + innerHeight) / document.documentElement.scrollHeight)})`;

    if (index !== activeIndex) {
      activeIndex = index;
      chapterLinks.forEach((link, i) => i === index ? link.setAttribute("aria-current", "location") : link.removeAttribute("aria-current"));
      $("#chapter-number").textContent = `${String(index + 1).padStart(2, "0")} / ${String(scenes.length).padStart(2, "0")}`;
      $("#chapter-name").textContent = scene.name;
      $("#world-label").textContent = index === scenes.length - 1 ? "Daylight / moving on" : index < 3 ? "Dusk / approaching" : index === 11 ? "Low light / the way back" : "Lamplight / finding proof";
    }
    requestWorld();
  }

  function queueScroll() {
    if (!scrollRequested) {
      scrollRequested = true;
      requestAnimationFrame(updateScroll);
    }
  }

  addEventListener("scroll", queueScroll, { passive: true });
  addEventListener("resize", resizeCanvas);
  const sceneObserver = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) target.classList.add("is-in");
    });
  }, { threshold: 0.06 });
  scenes.forEach(({ element }) => sceneObserver.observe(element));

  function applyMotion() {
    document.body.classList.toggle("paused", motionPaused);
    motionButton.textContent = motionPaused ? "Resume motion" : "Pause motion";
    motionButton.setAttribute("aria-pressed", String(motionPaused));
    canvas.hidden = motionPaused;
    if (motionPaused) {
      cancelAnimationFrame(worldFrame);
      worldFrame = 0;
      lastFrame = 0;
    }
    updateScroll();
  }

  motionButton.addEventListener("click", () => {
    motionPaused = !motionPaused;
    applyMotion();
  });
  motionPreference.addEventListener("change", (event) => {
    motionPaused = event.matches;
    applyMotion();
  });

  const outcomes = {
    "real-password": ["verified", "The real service checks the secret.", "The password is submitted to accounts.example.com and checked against its protected verifier. In this simplified illustration, it matches. The same secret could still be disclosed to a convincing imitation."],
    "imitation-password": ["exposed", "The imitation can take the secret.", "A fake page at accounts.example.net can capture the submitted reusable password. A familiar appearance does not make the destination trustworthy. This is a simulation: nothing was entered or sent."],
    "real-passkey": ["verified", "The right place can verify the proof.", "The browser permits accounts.example.com to request its example.com credential. The authenticator signs fresh ceremony data. The service must verify the expected origin, RP ID, signature, fresh challenge and required flags before creating a session."],
    "imitation-passkey": ["blocked", "This key does not belong to that place.", "accounts.example.net cannot request the example.com credential: the browser rejects the unrelated RP ID. No reusable secret is handed over. Passkeys resist credential phishing, not every form of account or device compromise."],
  };
  $("#lab-controls").hidden = false;
  function resetResult() {
    delete $("#doors").dataset.outcome;
    $("#result-title").textContent = "Ready to try a different proof.";
    $("#result-copy").textContent = "Selection changed. Choose Try this door to see the new illustrative outcome.";
  }
  $$("#lab-controls input").forEach((input) => input.addEventListener("change", resetResult));
  $("#try-door").addEventListener("click", () => {
    const door = $('input[name="door"]:checked').value;
    const method = $('input[name="method"]:checked').value;
    const [state, title, copy] = outcomes[`${door}-${method}`];
    $("#doors").dataset.outcome = state;
    $("#result-title").textContent = title;
    $("#result-copy").textContent = copy;
  });

  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("paused", document.hidden || motionPaused);
    if (document.hidden) {
      cancelAnimationFrame(worldFrame);
      worldFrame = 0;
      lastFrame = 0;
    } else {
      requestWorld();
    }
  });

  document.documentElement.classList.add("enhanced");
  resizeCanvas();
  applyMotion();
})();
