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
  const soundButton = $("#sound");
  const audioStatus = $("#audio-status");
  let activeIndex = 0;
  let motionPaused = motionPreference.matches;
  let light = scenes[0].light;
  let energy = scenes[0].energy;
  let targetLight = light;
  let targetEnergy = energy;

  const sound = {
    context: null,
    enabled: false,
    pulse: null,
    async setEnabled(enabled) {
      if (enabled && !this.context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) {
          syncSound(false, "Sound is unavailable in this browser. The full story is available silently.");
          return;
        }
        try {
          const context = this.context = new Audio();
          this.master = context.createGain();
          this.master.gain.value = 0.4;
          const compressor = context.createDynamicsCompressor();
          this.master.connect(compressor).connect(context.destination);
          const reverb = context.createConvolver();
          const length = Math.floor(context.sampleRate * 2.4);
          const impulse = context.createBuffer(2, length, context.sampleRate);
          for (let channel = 0; channel < 2; channel++) {
            const data = impulse.getChannelData(channel);
            for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
          }
          reverb.buffer = impulse;
          this.wet = context.createGain();
          this.wet.gain.value = 0.35;
          this.wet.connect(reverb).connect(this.master);
          this.bed = context.createGain();
          this.bed.gain.value = 0.025;
          const filter = context.createBiquadFilter();
          filter.frequency.value = 320;
          filter.type = "lowpass";
          filter.connect(this.bed).connect(this.master);
          [55, 82.4, 110.3].forEach((frequency) => {
            const oscillator = context.createOscillator();
            oscillator.type = "triangle";
            oscillator.frequency.value = frequency;
            oscillator.connect(filter);
            oscillator.start();
          });
        } catch (error) {
          console.error("Sound setup failed:", error);
          if (this.context) await this.context.close();
          this.context = null;
          syncSound(false, "Sound could not start. Continue silently or try Sound again.");
          return;
        }
      }

      let startupTimer;
      try {
        if (this.context && enabled) {
          await Promise.race([
            this.context.resume(),
            new Promise((_, reject) => {
              startupTimer = setTimeout(() => reject(new Error("Audio startup timed out")), 1500);
            }),
          ]);
        } else if (this.context) {
          await this.context.suspend();
        }
      } catch (error) {
        console.error("Sound playback failed:", error);
        if (this.context) this.context.suspend().catch((suspendError) => console.error("Could not suspend unavailable audio:", suspendError));
        this.enabled = false;
        clearInterval(this.pulse);
        syncSound(false, "Sound playback is unavailable. Continue silently or try Sound again.");
        return;
      } finally {
        clearTimeout(startupTimer);
      }

      this.enabled = enabled;
      clearInterval(this.pulse);
      if (enabled) this.pulse = setInterval(() => {
        if (!document.hidden) this.tone(55, 0.7, 0.035, "sine", 0, 42);
      }, 2600);
      syncSound(enabled, enabled ? "Soundscape on. Use Sound to mute at any time." : "Soundscape off.");
    },
    tone(frequency, duration = 1, volume = 0.09, type = "sine", delay = 0, glide = 0) {
      if (!this.enabled || document.hidden) return;
      const context = this.context;
      const at = context.currentTime + delay;
      const oscillator = context.createOscillator();
      const envelope = context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(frequency, at);
      if (glide) oscillator.frequency.exponentialRampToValueAtTime(glide, at + duration);
      envelope.gain.setValueAtTime(0.0001, at);
      envelope.gain.exponentialRampToValueAtTime(volume, at + Math.min(0.08, duration / 4));
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      oscillator.connect(envelope);
      envelope.connect(this.master);
      envelope.connect(this.wet);
      oscillator.start(at);
      oscillator.stop(at + duration + 0.05);
      oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect(); };
    },
    cue(kind) {
      if (kind === "opening") [164.8, 220, 246.94].forEach((f, i) => this.tone(f, 1.6, 0.1, "triangle", i * 0.28));
      if (kind === "turn") this.tone(170, 1.6, 0.12, "sawtooth", 0, 47);
      if (kind === "scene") this.tone(329.6, 1.1, 0.045, "triangle");
      if (kind === "verified") [220, 329.6, 440].forEach((f, i) => this.tone(f, 0.8, 0.08, "triangle", i * 0.12));
      if (kind === "blocked") this.tone(146.8, 0.8, 0.09, "triangle", 0, 110);
      if (kind === "finale") [164.8, 220, 277.18, 329.6, 440].forEach((f, i) => this.tone(f, 4, 0.09, "sine", i * 0.2));
    },
  };

  function syncSound(enabled, message) {
    soundButton.setAttribute("aria-pressed", String(enabled));
    $("span", soundButton).textContent = enabled ? "on" : "off";
    audioStatus.textContent = message;
  }

  soundButton.hidden = false;
  soundButton.addEventListener("click", () => sound.setEnabled(!sound.enabled));

  const motionButton = document.createElement("button");
  motionButton.id = "motion";
  motionButton.type = "button";
  motionButton.textContent = "Pause motion";
  motionButton.setAttribute("aria-pressed", String(motionPaused));
  soundButton.before(motionButton);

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
      sound.cue(index === scenes.length - 1 ? "finale" : index === 2 || index === 11 ? "turn" : "scene");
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
      if (introRunning) finishIntro();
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
    sound.cue(state === "verified" ? "verified" : state === "blocked" ? "blocked" : "turn");
  });

  const entrance = $("#entrance");
  [entrance].forEach((dialog) => dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const controls = $$('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]', dialog).filter((control) => control.getClientRects().length);
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (!first) return;
    if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }));

  let introRunning = false;
  let introFrame = 0;
  let introStart = 0;
  let introElapsed = 0;
  let cueIndex = 0;
  const cues = [
    [0, "A city of doors.", "We only wanted to get on with our day.", "opening"],
    [2.7, "Which place can we trust?", "A familiar face. A different place.", "turn"],
    [5.4, "A different kind of key.", "What if the proof knew where it belonged?", "verified"],
  ];

  function finishIntro() {
    introRunning = false;
    cancelAnimationFrame(introFrame);
    if (entrance.open) entrance.close();
    $("#title").focus({ preventScroll: true });
  }

  function drawIntro(now) {
    if (!introRunning || document.hidden) return;
    const elapsed = introElapsed + (now - introStart) / 1000;
    while (cueIndex < cues.length && elapsed >= cues[cueIndex][0]) {
      const [, title, caption, cue] = cues[cueIndex++];
      $("#entrance-title").textContent = title;
      $("#entrance-caption").textContent = caption;
      entrance.classList.toggle("arriving", cueIndex === 2);
      sound.cue(cue);
    }

    const introCanvas = $("#intro-light");
    const introContext = introCanvas.getContext("2d");
    if (introContext) {
      const progress = clamp(elapsed / 8);
      const x = innerWidth * (progress * 1.55 - 0.25);
      const spread = innerWidth * 0.72;
      const wash = introContext.createLinearGradient(x - spread, 0, x + spread, 0);
      wash.addColorStop(0, "rgba(239,185,116,0)");
      wash.addColorStop(0.42, "rgba(239,185,116,0.015)");
      wash.addColorStop(0.5, "rgba(239,185,116,0.16)");
      wash.addColorStop(0.58, "rgba(239,185,116,0.015)");
      wash.addColorStop(1, "rgba(239,185,116,0)");
      introContext.clearRect(0, 0, innerWidth, innerHeight);
      introContext.fillStyle = wash;
      introContext.fillRect(0, 0, innerWidth, innerHeight);
      introContext.strokeStyle = "rgba(239,185,116,0.16)";
      introContext.lineWidth = innerHeight * 0.12;
      introContext.beginPath();
      introContext.moveTo(0, innerHeight * (0.35 + Math.sin(elapsed) * 0.04));
      introContext.bezierCurveTo(innerWidth * 0.3, innerHeight * 0.24, innerWidth * 0.68, innerHeight * 0.48, innerWidth, innerHeight * 0.34);
      introContext.stroke();
    }

    if (elapsed >= 8) {
      finishIntro();
      return;
    }
    introFrame = requestAnimationFrame(drawIntro);
  }

  async function beginIntro(withSound) {
    $("#entry-options").hidden = true;
    $("#skip-intro").focus();
    if (withSound) await sound.setEnabled(true);
    if (!entrance.open) return;
    $("#intro-mute").hidden = !sound.enabled;
    entrance.classList.add("running");
    const introCanvas = $("#intro-light");
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    introCanvas.width = innerWidth * ratio;
    introCanvas.height = innerHeight * ratio;
    introCanvas.getContext("2d").setTransform(ratio, 0, 0, ratio, 0, 0);
    introRunning = true;
    introStart = performance.now();
    introFrame = requestAnimationFrame(drawIntro);
  }

  $("#enter-silently").addEventListener("click", () => beginIntro(false));
  $("#enter-sound").addEventListener("click", () => beginIntro(true));
  $("#intro-mute").addEventListener("click", async () => {
    await sound.setEnabled(!sound.enabled);
    $("#intro-mute").textContent = sound.enabled ? "Mute sound" : "Enable sound";
  });
  $("#skip-intro").addEventListener("click", finishIntro);
  entrance.addEventListener("cancel", (event) => {
    event.preventDefault();
    finishIntro();
  });

  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("paused", document.hidden || motionPaused);
    if (document.hidden) {
      cancelAnimationFrame(worldFrame);
      worldFrame = 0;
      lastFrame = 0;
      if (introRunning) {
        introElapsed += (performance.now() - introStart) / 1000;
        cancelAnimationFrame(introFrame);
      }
      if (sound.context) sound.context.suspend().catch((error) => {
        console.error(error);
        audioStatus.textContent = "Could not suspend audio. Use Sound to mute.";
      });
    } else {
      requestWorld();
      if (introRunning) {
        introStart = performance.now();
        introFrame = requestAnimationFrame(drawIntro);
      }
      if (sound.enabled) sound.context.resume().catch((error) => {
        console.error(error);
        audioStatus.textContent = "Audio paused by your browser. Toggle Sound to resume.";
      });
    }
  });

  document.documentElement.classList.add("enhanced");
  resizeCanvas();
  applyMotion();
  if (!motionPreference.matches && !location.hash && typeof entrance.showModal === "function") entrance.showModal();
})();
