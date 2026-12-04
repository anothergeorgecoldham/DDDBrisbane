(() => {
  "use strict";
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const clamp = (n, low = 0, high = 1) => Math.min(high, Math.max(low, n));
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  let motionPaused = motionPreference.matches;
  const readableText = (element) => {
    const clone = element.cloneNode(true);
    $$("br", clone).forEach((br) => br.replaceWith(" "));
    return clone.textContent.trim();
  };
  const scenes = $$(".act").map((element) => ({
    element,
    name: element.dataset.name,
    light: Number(element.dataset.light),
    energy: Number(element.dataset.energy),
    seconds: Number(element.dataset.seconds),
    title: readableText($("h1,h2", element)),
    recap: readableText($(".recap", element)),
    direction: element.dataset.direction,
    image: $(".replay-art", element) || $("img", element),
    script: $$("p:not(.recap):not(.edition), figcaption", element).map(readableText),
  }));
  const soundButton = $("#sound");
  const audioStatus = $("#audio-status");
  function syncSound(enabled, message) {
    soundButton.setAttribute("aria-pressed", String(enabled));
    $("span", soundButton).textContent = enabled ? "on" : "off";
    $("#replay-sound").setAttribute("aria-pressed", String(enabled));
    $("#replay-sound").textContent = enabled ? "Sound on" : "Sound off";
    audioStatus.textContent = message;
    $("#replay-audio-status").textContent = message;
  }
  let activeIndex = 0;
  let light = scenes[0].light;
  let energy = scenes[0].energy;
  let targetLight = light;
  let targetEnergy = energy;

  // All six cues share a compressed dry bus and a stereo reverb send.
  const sound = {
    context: null, enabled: false, pulse: null,
    async setEnabled(enabled) {
      if (enabled && !this.context) {
        const Audio = window.AudioContext || window.webkitAudioContext;
        if (!Audio) {
          syncSound(false, "Sound is unavailable in this browser. The full story is available silently.");
          return;
        }
        try {
          const c = this.context = new Audio();
          this.master = c.createGain();
          this.master.gain.value = 0.4;
          const compressor = c.createDynamicsCompressor();
          this.master.connect(compressor).connect(c.destination);
          const reverb = c.createConvolver();
          const length = Math.floor(c.sampleRate * 2.4);
          const impulse = c.createBuffer(2, length, c.sampleRate);
          for (let channel = 0; channel < 2; channel++) {
            const data = impulse.getChannelData(channel);
            for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
          }
          reverb.buffer = impulse;
          this.wet = c.createGain();
          this.wet.gain.value = 0.35;
          this.wet.connect(reverb).connect(this.master);
          this.bed = c.createGain();
          this.bed.gain.value = 0.025;
          const filter = c.createBiquadFilter();
          filter.frequency.value = 320;
          filter.type = "lowpass";
          filter.connect(this.bed).connect(this.master);
          [55, 82.4, 110.3].forEach((frequency) => {
            const oscillator = c.createOscillator();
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
        } else if (this.context) await this.context.suspend();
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
      const c = this.context;
      const at = c.currentTime + delay;
      const oscillator = c.createOscillator();
      const envelope = c.createGain();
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
    duck(ducked) {
      if (this.context) this.bed.gain.setTargetAtTime(ducked ? 0.007 : 0.025, this.context.currentTime, 0.2);
    },
  };
  soundButton.hidden = false;
  soundButton.addEventListener("click", () => sound.setEnabled(!sound.enabled));
  $("#replay-sound").addEventListener("click", () => sound.setEnabled(!sound.enabled));

  scenes.forEach(({ element }, index) => {
    if (index === 9) return;
    const motif = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const threshold = [1, 2, 4, 7, 8].includes(index);
    motif.setAttribute("class", threshold ? "threshold" : "proof-path");
    motif.setAttribute("viewBox", threshold ? "0 0 120 170" : "0 0 1200 120");
    motif.setAttribute("aria-hidden", "true");
    motif.innerHTML = threshold
      ? '<path d="M20 160V60a40 40 0 0 1 80 0v100M60 26v134M10 160h100"/>'
      : '<path d="M0 95C220 95 240 15 430 25S720 110 900 60 1080 25 1200 25"/>';
    element.append(motif);
  });
  const sceneObserver = new IntersectionObserver((entries) => {
    entries.forEach(({ target, isIntersecting }) => {
      if (isIntersecting) target.classList.add("is-in");
    });
  }, { threshold: 0.06 });
  scenes.forEach(({ element }) => sceneObserver.observe(element));

  const motionButton = document.createElement("button");
  motionButton.id = "motion";
  motionButton.type = "button";
  motionButton.textContent = "Pause motion";
  motionButton.setAttribute("aria-pressed", String(motionPaused));
  soundButton.before(motionButton);
  function applyMotion() {
    document.body.classList.toggle("paused", motionPaused);
    motionButton.textContent = motionPaused ? "Resume motion" : "Pause motion";
    motionButton.setAttribute("aria-pressed", String(motionPaused));
    $("#embers").hidden = motionPaused;
    if (motionPaused && introRunning) finishIntro();
    readScroll();
    requestWorld();
  }
  motionButton.addEventListener("click", () => { motionPaused = !motionPaused; applyMotion(); });
  motionPreference.addEventListener("change", (event) => { motionPaused = event.matches; applyMotion(); });

  const chapterLinks = $$(".chapter-nav a");
  let scrollRequested = false;
  function readScroll() {
    scrollRequested = false;
    const midpoint = innerHeight * 0.5;
    let index = 0;
    const rects = scenes.map((scene) => scene.element.getBoundingClientRect());
    scenes.forEach((scene, i) => {
      const rect = rects[i];
      if (rect.top <= midpoint) index = i;
      const visible = rect.bottom > 0 && rect.top < innerHeight;
      scene.element.classList.toggle("is-active", visible);
      if (visible) {
        const progress = clamp((innerHeight - rect.top) / (innerHeight + rect.height));
        scene.element.style.setProperty("--local", progress);
        scene.element.style.setProperty("--light-x", `${30 + progress * 50}%`);
        scene.element.style.setProperty("--light-opacity", Math.sin(progress * Math.PI) * .9);
        scene.element.style.setProperty("--camera-y", motionPaused ? "0px" : `${(progress - 0.5) * 55}px`);
        scene.element.style.setProperty("--camera-scale", motionPaused ? "1" : String(1.02 + progress * 0.055));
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
      $("#chapter-number").textContent = `${String(index + 1).padStart(2, "0")} / 10`;
      $("#chapter-name").textContent = scene.name;
      $("#world-label").textContent = index === 9 ? "Daylight / moving on" : index < 3 ? "Dusk / approaching" : index === 8 ? "Low light / the way back" : "Lamplight / finding proof";
      sound.cue(index === 9 ? "finale" : index === 2 || index === 8 ? "turn" : "scene");
    }
  }
  addEventListener("scroll", () => {
    if (!scrollRequested) { scrollRequested = true; requestAnimationFrame(readScroll); }
  }, { passive: true });

  const canvas = $("#embers");
  const context = canvas.getContext("2d");
  let width = innerWidth, height = innerHeight;
  const particles = Array.from({ length: 1500 }, () => ({
    x: Math.random(), y: Math.random(), depth: Math.floor(Math.random() * 3), phase: Math.random() * Math.PI * 2, glow: Math.random(),
  }));
  let worldFrame = 0, lastFrame = 0;
  function resize() {
    width = innerWidth; height = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = width * ratio; canvas.height = height * ratio;
    context?.setTransform(ratio, 0, 0, ratio, 0, 0);
    readScroll();
  }
  function drawWorld(now) {
    worldFrame = 0;
    if (!context || motionPaused || document.hidden || $("#replay-dialog").open) return;
    const dt = Math.min(0.05, (now - (lastFrame || now)) / 1000);
    lastFrame = now;
    light += (targetLight - light) * dt * 2;
    energy += (targetEnergy - energy) * dt * 2;
    context.clearRect(0, 0, width, height);
    const count = width < 700 ? 600 : 1500;
    for (let i = 0; i < count; i++) {
      const p = particles[i];
      const depth = (p.depth + 1) / 3;
      p.y = (p.y - dt * 0.012 * depth * energy + 1) % 1;
      const x = p.x * width + Math.sin(now / 2700 + p.phase) * 15 * depth;
      const y = ((p.y * height - scrollY * depth * 0.035) % height + height) % height;
      const wake = Math.max(0, Math.sin(now / 2300 + p.phase + activeIndex));
      context.globalAlpha = (0.035 + depth * 0.14) * (0.3 + energy * .45) * (.4 + wake * .6);
      context.fillStyle = `hsl(${light} 72% ${57 + depth * 20}%)`;
      context.fillRect(x, y, depth * 1.7, depth * 1.7);
      if (p.glow > .97 && wake > .75) {
        context.globalAlpha *= .2;
        const lantern = context.createRadialGradient(x, y, 0, x, y, 15 * depth);
        lantern.addColorStop(0, `hsl(${light} 85% 70%)`);
        lantern.addColorStop(1, `hsl(${light} 85% 70% / 0)`);
        context.fillStyle = lantern;
        context.fillRect(x - 15 * depth, y - 15 * depth, 30 * depth, 30 * depth);
      }
    }
    requestWorld();
  }
  function requestWorld() {
    if (!worldFrame && !motionPaused && !document.hidden && !$("#replay-dialog").open) worldFrame = requestAnimationFrame(drawWorld);
  }
  addEventListener("resize", resize);
  resize();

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

  const replay = $("#replay-dialog");
  const replayButton = $("#replay");
  let replayIndex = 0;
  const replayDuration = scenes.reduce((total, scene) => total + scene.seconds, 0);
  let sceneElapsed = 0, playbackTimer = 0, playbackLast = 0, playing = false;
  let narrationVersion = 0;
  let speechStartupTimer = 0, speechEndTimer = 0;
  let speaking = false;
  const speechAvailable = typeof window.speechSynthesis?.speak === "function" && typeof window.SpeechSynthesisUtterance === "function";
  const speechStatus = $("#speech-status");
  const keyboardHelp = "Play is optional. Arrow keys: previous / next. Home / End: first / last. Space: play / pause. Escape: close.";
  $("#replay-progress").max = replayDuration;
  function updatePlayback() {
    const elapsed = scenes.slice(0, replayIndex).reduce((total, scene) => total + scene.seconds, 0) + sceneElapsed;
    const format = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
    $("#replay-time").textContent = `${format(elapsed)} / ${format(replayDuration)}`;
    $("#replay-progress").value = elapsed;
    $("#replay-progress").textContent = `${Math.floor(elapsed)} of ${replayDuration} seconds`;
    $("#replay-play").textContent = playing ? "Pause replay" : elapsed >= replayDuration ? "Play again" : elapsed ? "Resume replay" : "Play 10-minute replay";
    $("#replay-play").setAttribute("aria-pressed", String(playing));
  }
  function pausePlayback() {
    clearInterval(playbackTimer);
    playing = false;
    stopNarration();
    updatePlayback();
  }
  function playbackTick() {
    const now = performance.now();
    sceneElapsed += (now - playbackLast) / 1000;
    playbackLast = now;
    while (sceneElapsed >= scenes[replayIndex].seconds) {
      const overflow = sceneElapsed - scenes[replayIndex].seconds;
      sceneElapsed = scenes[replayIndex].seconds;
      if (speaking) { updatePlayback(); return; }
      if (replayIndex === scenes.length - 1) {
        pausePlayback();
        speechStatus.textContent = "Replay complete. Return to the city, or play again.";
        return;
      }
      showScene(replayIndex + 1);
      sceneElapsed = $("#narrate-playback").checked ? 0 : overflow;
      sound.cue(replayIndex === 9 ? "finale" : "scene");
      if ($("#narrate-playback").checked) narrateScene();
    }
    updatePlayback();
  }
  function startPlayback() {
    if (replayIndex === scenes.length - 1 && sceneElapsed >= scenes[replayIndex].seconds) showScene(0);
    playing = true;
    playbackLast = performance.now();
    clearInterval(playbackTimer);
    playbackTimer = setInterval(playbackTick, 250);
    if ($("#narrate-playback").checked) narrateScene();
    else speechStatus.textContent = "Ten-minute replay playing. Pause to read longer; navigation switches to manual mode.";
    updatePlayback();
  }
  function navigateScene(index) {
    pausePlayback();
    showScene(index);
  }
  function stopNarration() {
    narrationVersion++;
    clearTimeout(speechStartupTimer);
    clearTimeout(speechEndTimer);
    if (speechAvailable) speechSynthesis.cancel();
    speaking = false;
    sound.duck(false);
    $("#narrate").textContent = "Read this act";
    $("#narrate").setAttribute("aria-pressed", "false");
  }
  function showScene(index) {
    stopNarration();
    sceneElapsed = 0;
    replayIndex = clamp(index, 0, scenes.length - 1);
    const scene = scenes[replayIndex];
    $("#replay-image").src = scene.image.getAttribute("src");
    $("#replay-image").alt = scene.image.alt;
    $("#replay-chapter").textContent = scene.name;
    $("#replay-title").textContent = scene.title;
    $("#replay-recap").textContent = scene.recap;
    $("#replay-direction").textContent = scene.direction;
    $("#replay-script").replaceChildren(...scene.script.map((text) => {
      const p = document.createElement("p"); p.textContent = text; return p;
    }));
    $("#replay-count").textContent = `Act ${replayIndex + 1} of ${scenes.length}`;
    $("#replay-position").textContent = `${replayIndex + 1} / ${scenes.length}`;
    updatePlayback();
    $("#replay-select").value = String(replayIndex);
    $("#replay-prev").disabled = replayIndex === 0;
    $("#replay-next").disabled = replayIndex === scenes.length - 1;
    $(".replay-copy").scrollTop = 0;
    $(".replay-layout").scrollTop = 0;
    replay.scrollTop = 0;
    const picture = $(".replay-picture");
    picture.classList.remove("entering");
    requestAnimationFrame(() => picture.classList.add("entering"));
    speechStatus.textContent = speechAvailable ? keyboardHelp : "Device narration is unavailable. The full recap and script are shown. " + keyboardHelp;
  }
  scenes.forEach((scene, index) => {
    const option = document.createElement("option");
    option.value = String(index); option.textContent = `${index + 1}. ${scene.name}`;
    $("#replay-select").append(option);
  });
  replayButton.hidden = false;
  replayButton.addEventListener("click", () => {
    pausePlayback(); showScene(0); replay.showModal(); $("#replay-title").focus();
    cancelAnimationFrame(worldFrame); worldFrame = 0; lastFrame = 0;
  });
  $("#close-replay").addEventListener("click", () => replay.close());
  replay.addEventListener("close", () => { pausePlayback(); requestWorld(); replayButton.focus({ preventScroll: true }); });
  $("#replay-prev").addEventListener("click", () => navigateScene(replayIndex - 1));
  $("#replay-next").addEventListener("click", () => navigateScene(replayIndex + 1));
  $("#replay-select").addEventListener("change", (event) => navigateScene(Number(event.target.value)));
  $("#replay-play").addEventListener("click", () => playing ? pausePlayback() : startPlayback());
  $("#narrate-playback").addEventListener("change", (event) => {
    stopNarration();
    if (playing && event.target.checked) narrateScene();
  });
  replay.addEventListener("keydown", (event) => {
    if (event.target.matches("select,input") || event.altKey || event.ctrlKey || event.metaKey) return;
    const moves = { ArrowRight: replayIndex + 1, PageDown: replayIndex + 1, ArrowLeft: replayIndex - 1, PageUp: replayIndex - 1, Home: 0, End: scenes.length - 1 };
    if (Object.hasOwn(moves, event.key)) { event.preventDefault(); navigateScene(moves[event.key]); }
    if (event.code === "Space" && !event.target.matches("button,a")) {
      event.preventDefault(); playing ? pausePlayback() : startPlayback();
    }
  });
  function loadVoices() {
    const selected = $("#voice").value;
    $("#voice").replaceChildren(new Option("Device default", ""));
    speechSynthesis.getVoices().forEach((voice) => $("#voice").append(new Option(`${voice.name} (${voice.lang})`, voice.voiceURI)));
    if ([...$("#voice").options].some((option) => option.value === selected)) $("#voice").value = selected;
  }
  if (speechAvailable) {
    loadVoices();
    speechSynthesis.addEventListener("voiceschanged", loadVoices);
  } else {
    $("#narrate").disabled = true;
    $("#voice").disabled = true;
    $("#narrate-playback").disabled = true;
  }
  $("#voice").addEventListener("change", () => {
    stopNarration();
    speechStatus.textContent = "Voice changed. Choose Read this act to hear it, or continue with automatic narration on the next act.";
  });
  function narrateScene() {
    stopNarration();
    const scene = scenes[replayIndex];
    const text = [scene.title, scene.recap, ...scene.script].join(". ").replace(/\([^)]*\)/g, "");
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-AU";
    utterance.rate = 0.94;
    const voice = speechSynthesis.getVoices().find((item) => item.voiceURI === $("#voice").value);
    if (voice) utterance.voice = voice;
    const version = ++narrationVersion;
    speaking = true;
    $("#narrate").textContent = "Stop reading";
    $("#narrate").setAttribute("aria-pressed", "true");
    sound.duck(true);
    speechStatus.textContent = "Reading this act. You can stop, change act or close at any time.";
    const speechFailed = (reason) => {
      if (version !== narrationVersion) return;
      stopNarration();
      $("#narrate-playback").checked = false;
      speechStatus.textContent = `Narration unavailable (${reason}). Read the text or choose another voice. Timed replay can continue silently.`;
    };
    speechStartupTimer = setTimeout(() => speechFailed("voice did not start"), 8000);
    utterance.onstart = () => {
      if (version !== narrationVersion) return;
      clearTimeout(speechStartupTimer);
      speechEndTimer = setTimeout(() => speechFailed("voice did not finish"), Math.max(90000, text.length * 140));
    };
    utterance.onend = () => { if (version === narrationVersion) { stopNarration(); speechStatus.textContent = "Reading finished. " + keyboardHelp; } };
    utterance.onerror = (event) => speechFailed(event.error);
    try {
      speechSynthesis.speak(utterance);
    } catch (error) {
      console.error("Narration playback failed:", error);
      speechFailed(error.message);
    }
  }
  $("#narrate").addEventListener("click", () => {
    if (speaking) { stopNarration(); speechStatus.textContent = "Narration stopped. " + keyboardHelp; return; }
    pausePlayback();
    narrateScene();
  });

  const entrance = $("#entrance");
  [entrance, replay].forEach((dialog) => dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Tab") return;
    const controls = $$('button:not(:disabled),a[href],input:not(:disabled),select:not(:disabled),[tabindex="0"]', dialog).filter((control) => control.getClientRects().length);
    const first = controls[0], last = controls[controls.length - 1];
    if (!first) return;
    if (event.shiftKey && (document.activeElement === first || !controls.includes(document.activeElement))) {
      event.preventDefault(); last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !controls.includes(document.activeElement))) {
      event.preventDefault(); first.focus();
    }
  }));
  let introRunning = false, introFrame = 0, introStart = 0, introElapsed = 0, cueIndex = 0;
  const cues = [
    [0, "A city of doors.", "We only wanted to get on with our day.", "opening"],
    [2.7, "Which door do we trust?", "A familiar face. A different place.", "turn"],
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
    const t = introElapsed + (now - introStart) / 1000;
    while (cueIndex < cues.length && t >= cues[cueIndex][0]) {
      const [, title, caption, cue] = cues[cueIndex++];
      $("#entrance-title").textContent = title;
      $("#entrance-caption").textContent = caption;
      entrance.classList.toggle("turning", cueIndex === 2);
      sound.cue(cue);
    }
    const lineCanvas = $("#intro-line"), ctx = lineCanvas.getContext("2d");
    if (ctx) {
      lineCanvas.width = innerWidth; lineCanvas.height = innerHeight;
      const size = Math.min(innerWidth * 0.2, 100);
      const morph = clamp((t - 5.4) / 2.4);
      const x = innerWidth / 2 + morph * innerWidth * 0.18;
      const y = innerHeight * 0.22;
      ctx.strokeStyle = "#efb974"; ctx.lineWidth = 1.4; ctx.shadowColor = "#e7a14b"; ctx.shadowBlur = 16;
      ctx.setLineDash([450]); ctx.lineDashOffset = 450 * (1 - clamp(t / 2.2));
      ctx.beginPath(); ctx.moveTo(x - size / 2, y + size);
      ctx.lineTo(x - size / 2, y); ctx.bezierCurveTo(x - size / 2, y - size * 0.7, x + size / 2, y - size * 0.7, x + size / 2, y);
      ctx.lineTo(x + size / 2, y + size); ctx.stroke();
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x, y - size * 0.45); ctx.lineTo(x + morph * size * 0.35, y + size * 0.05); ctx.lineTo(x + morph * size * 0.35, y + size * 0.9); ctx.lineTo(x, y + size); ctx.stroke();
    }
    if (t >= 8) { finishIntro(); return; }
    introFrame = requestAnimationFrame(drawIntro);
  }
  async function beginIntro(withSound) {
    $("#entry-options").hidden = true;
    $("#skip-intro").focus();
    if (withSound) await sound.setEnabled(true);
    if (!entrance.open) return;
    $("#intro-mute").hidden = !sound.enabled;
    entrance.classList.add("running");
    introRunning = true; introStart = performance.now();
    introFrame = requestAnimationFrame(drawIntro);
  }
  $("#enter-silently").addEventListener("click", () => beginIntro(false));
  $("#enter-sound").addEventListener("click", () => beginIntro(true));
  $("#intro-mute").addEventListener("click", async () => {
    await sound.setEnabled(!sound.enabled);
    $("#intro-mute").textContent = sound.enabled ? "Mute sound" : "Enable sound";
  });
  $("#skip-intro").addEventListener("click", finishIntro);
  entrance.addEventListener("cancel", (event) => { event.preventDefault(); finishIntro(); });
  document.addEventListener("visibilitychange", () => {
    document.body.classList.toggle("paused", document.hidden || motionPaused);
    if (document.hidden) {
      cancelAnimationFrame(worldFrame); worldFrame = 0; lastFrame = 0;
      if (introRunning) { introElapsed += (performance.now() - introStart) / 1000; cancelAnimationFrame(introFrame); }
      if (sound.context) sound.context.suspend().catch((error) => { console.error(error); audioStatus.textContent = "Could not suspend audio. Use Sound to mute."; });
      pausePlayback();
      if (replay.open) speechStatus.textContent = "Replay paused while this tab was hidden. Choose Resume replay when ready.";
    } else {
      requestWorld();
      if (introRunning) { introStart = performance.now(); introFrame = requestAnimationFrame(drawIntro); }
      if (sound.enabled) sound.context.resume().catch((error) => { console.error(error); audioStatus.textContent = "Audio paused by your browser. Toggle Sound to resume."; });
    }
  });
  document.documentElement.classList.add("enhanced");
  applyMotion();
  if (!motionPreference.matches && !location.hash && typeof entrance.showModal === "function") entrance.showModal();
})();
