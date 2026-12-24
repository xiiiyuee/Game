/* ==========================================================================
   通用工具：数学、随机数、颜色、DOM
   ========================================================================== */
DM.util = (() => {
  const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const invLerp = (a, b, v) => (v - a) / (b - a || 1);
  const smoothstep = (t) => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInCubic = (t) => Math.pow(clamp(t, 0, 1), 3);
  const easeOutBack = (t) => {
    t = clamp(t, 0, 1);
    const c = 1.7;
    return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
  };
  /* 与帧率无关的指数趋近 */
  const damp = (current, target, lambda, dt) => lerp(current, target, 1 - Math.exp(-lambda * dt));
  const wrapAngle = (a) => {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  };
  const dampAngle = (current, target, lambda, dt) => {
    const delta = wrapAngle(target - current);
    return current + delta * (1 - Math.exp(-lambda * dt));
  };

  const mulberry32 = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  let rand = mulberry32(1337);
  const seedRandom = (seed) => {
    rand = mulberry32(seed >>> 0);
  };
  const random = () => rand();
  const randRange = (min, max) => min + rand() * (max - min);
  const randInt = (min, max) => Math.floor(min + rand() * (max - min + 1));
  const pick = (list) => list[Math.floor(rand() * list.length)];

  const hash = (x, y, z) => {
    let h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  const hexToRgb = (hex) => ({
    r: ((hex >> 16) & 255) / 255,
    g: ((hex >> 8) & 255) / 255,
    b: (hex & 255) / 255
  });

  const shade = (hex, factor) => {
    const r = clamp(Math.round(((hex >> 16) & 255) * factor), 0, 255);
    const g = clamp(Math.round(((hex >> 8) & 255) * factor), 0, 255);
    const b = clamp(Math.round((hex & 255) * factor), 0, 255);
    return (r << 16) | (g << 8) | b;
  };

  const mixHex = (a, b, t) => {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return (Math.round(lerp(ar, br, t)) << 16) | (Math.round(lerp(ag, bg, t)) << 8) | Math.round(lerp(ab, bb, t));
  };

  const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const time = (seconds) => {
    const s = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  };

  const el = (id) => document.getElementById(id);
  const on = (target, type, handler, options) => target.addEventListener(type, handler, options);
  const setText = (target, text) => {
    if (target && target.textContent !== text) target.textContent = text;
  };

  return {
    clamp, lerp, invLerp, smoothstep, easeOutCubic, easeInCubic, easeOutBack, damp, wrapAngle, dampAngle,
    mulberry32, seedRandom, random, randRange, randInt, pick,
    hash, hexToRgb, shade, mixHex, fmt, time, el, on, setText
  };
})();
