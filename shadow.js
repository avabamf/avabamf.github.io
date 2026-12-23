// The neon name lights up the page, and the cursor casts a shadow in that light.
(() => {
  // Settings to play with
  // Light colors (red, green, blue) and strength (0 to 1). Equal pink and green
  // mix to gray, so pink is kept stronger.
  const LIGHTS = {
    pink: { color: '255,0,140', strength: 0.08 },
    green: { color: '0,255,110', strength: 0.08 },
  };
  const CURSOR_SIZE = 13; // half the width of the shadow where it starts, in pixels
  const SOFTNESS = 26;    // how blurry the shadow's edges are

  const sign = document.querySelector('.sign');
  const canvas = document.createElement('canvas');
  const page = canvas.getContext('2d');
  const layer = document.createElement('canvas');
  const light = layer.getContext('2d');
  if (!sign || !page || !light) return;

  canvas.className = 'light';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  // Middle of each letter, in the drawing's own coordinates
  const letters = [
    { x: 40, y: 60, glow: 'green' },
    { x: 106, y: 70, glow: 'pink' },
    { x: 172, y: 60, glow: 'green' },
  ];
  const tubes = sign.querySelectorAll('g');
  for (const letter of letters) letter.level = 1; // 1 is fully lit

  // Ways a tube can catch as it turns on: [milliseconds, brightness]
  const OFF = 0.08;
  const STRIKES = [
    [[260, OFF], [275, 0.8], [330, 0.15], [560, OFF], [575, 0.55], [610, OFF], [900, OFF], [915, 0.9], [990, 0.45], [1080, 0.75], [1700, 1]],
    [[380, OFF], [395, 0.5], [430, OFF], [780, OFF], [795, 0.95], [880, 0.3], [1020, 0.35], [1040, 0.8], [1750, 1]],
    [[200, OFF], [215, 0.6], [260, 0.12], [700, OFF], [715, 0.4], [750, OFF], [1180, OFF], [1195, 0.9], [1270, 0.55], [1900, 1]],
  ];

  const SAMPLES = 9;
  const SCALE = 0.5; // draw at half size: faster, and slightly softer
  const glows = {};
  let width, height, reach;
  let cursor = null;
  let queued = false;

  function makeGlow({ color, strength }) {
    const glow = document.createElement('canvas');
    const size = Math.ceil(reach * SCALE);
    glow.width = glow.height = size * 2;
    const ctx = glow.getContext('2d');
    const gradient = ctx.createRadialGradient(size, size, 0, size, size, size);
    for (let i = 0; i <= 24; i++) {
      const t = (i / 24) ** 2;
      const alpha = strength * (1 - t) / (1 + (t * reach) / 150);
      gradient.addColorStop(t, `rgba(${color},${alpha})`);
    }
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size * 2, size * 2);
    return glow;
  }

  function resize() {
    width = innerWidth;
    height = innerHeight;
    reach = Math.max(700, Math.hypot(width, height) * 0.8);
    canvas.width = layer.width = Math.ceil(width * SCALE);
    canvas.height = layer.height = Math.ceil(height * SCALE);
    glows.pink = makeGlow(LIGHTS.pink);
    glows.green = makeGlow(LIGHTS.green);
    queue();
  }

  // Remove the light that the cursor blocks, as seen from one letter
  function castShadow(x, y) {
    const distance = Math.hypot(cursor.x - x, cursor.y - y);
    // Fade out when the cursor is on top of the letter itself
    const strength = Math.min(1, Math.max(0, (distance - 20) / 90));
    if (!strength) return;

    const acrossX = -(cursor.y - y) / distance;
    const acrossY = (cursor.x - x) / distance;
    const far = (width + height) * 2;

    light.globalCompositeOperation = 'destination-out';
    light.fillStyle = `rgba(0,0,0,${0.32 * strength})`;
    for (let i = 0; i < SAMPLES; i++) {
      const offset = (i / (SAMPLES - 1) - 0.5) * SOFTNESS;
      const fromX = x + acrossX * offset;
      const fromY = y + acrossY * offset;
      const corners = [-CURSOR_SIZE, CURSOR_SIZE].map((side) => {
        const nearX = cursor.x + acrossX * side;
        const nearY = cursor.y + acrossY * side;
        const length = Math.hypot(nearX - fromX, nearY - fromY) || 1;
        return {
          nearX,
          nearY,
          farX: nearX + ((nearX - fromX) / length) * far,
          farY: nearY + ((nearY - fromY) / length) * far,
        };
      });
      light.beginPath();
      light.moveTo(corners[0].nearX, corners[0].nearY);
      light.lineTo(corners[0].farX, corners[0].farY);
      light.lineTo(corners[1].farX, corners[1].farY);
      light.lineTo(corners[1].nearX, corners[1].nearY);
      light.fill();
    }
    light.globalCompositeOperation = 'source-over';
  }

  function draw() {
    queued = false;
    const box = sign.getBoundingClientRect();
    const view = sign.viewBox.baseVal;
    page.globalCompositeOperation = 'source-over';
    page.clearRect(0, 0, canvas.width, canvas.height);
    page.globalCompositeOperation = 'lighter';
    light.setTransform(SCALE, 0, 0, SCALE, 0, 0);

    for (const letter of letters) {
      const x = box.left + ((letter.x - view.x) / view.width) * box.width;
      const y = box.top + ((letter.y - view.y) / view.height) * box.height;
      light.clearRect(0, 0, width + 2, height + 2);
      light.drawImage(glows[letter.glow], x - reach, y - reach, reach * 2, reach * 2);
      if (cursor) castShadow(x, y);
      page.globalAlpha = letter.level;
      page.drawImage(layer, 0, 0);
    }
    page.globalAlpha = 1;
  }

  function queue() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  }

  function follow(event) {
    // The pointer's position is the arrow's tip, so shift to the arrow's middle
    const mouse = event.pointerType === 'mouse';
    cursor = { x: event.clientX + (mouse ? 5 : 0), y: event.clientY + (mouse ? 8 : 0) };
    queue();
  }

  function forget() {
    cursor = null;
    queue();
  }

  function brightnessAt(steps, time) {
    const next = steps.findIndex(([at]) => at > time);
    if (next === 0) return steps[0][1];
    if (next === -1) return steps[steps.length - 1][1];
    const [fromTime, from] = steps[next - 1];
    const [toTime, to] = steps[next];
    return from + ((to - from) * (time - fromTime)) / (toTime - fromTime);
  }

  // Turn the name on like a real neon sign: each letter stutters, then catches
  let striking = false;
  function strike(wasLit) {
    if (striking || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    striking = true;
    const start = performance.now();
    const runs = letters.map(() => ({
      steps: STRIKES[Math.floor(Math.random() * STRIKES.length)],
      delay: Math.random() * 250,
    }));

    function frame() {
      const time = performance.now() - start;
      const dying = wasLit ? 1 - time / 90 : 0; // the power cutting out
      let busy = false;
      letters.forEach((letter, i) => {
        const { steps, delay } = runs[i];
        letter.level = Math.max(dying, brightnessAt(steps, time - delay));
        tubes[i].style.opacity = letter.level;
        if (letter.level < 1 || time < 90) busy = true;
      });
      draw();
      if (busy) requestAnimationFrame(frame);
      else striking = false;
    }
    frame();
  }

  sign.addEventListener('click', () => strike(true));

  addEventListener('pointermove', follow, { passive: true });
  addEventListener('pointerdown', follow, { passive: true });
  addEventListener('pointerup', (event) => {
    if (event.pointerType !== 'mouse') forget();
  });
  addEventListener('pointercancel', forget);
  document.documentElement.addEventListener('pointerleave', forget);
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', resize);
  resize();
  strike(false);
})();
