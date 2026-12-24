/* ==========================================================================
   音效接口：全部由 WebAudio 实时合成，无需外部音频文件。
   后续若要换成采样音效，只需在 DM.audio.samples / play 中替换即可。
   ========================================================================== */
DM.audio = (() => {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let volume = DM.state.settings.volume;
  let muted = false;
  const samples = {}; // 预留：name -> AudioBuffer

  const ensure = () => {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return ctx;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = volume * 0.7;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.ratio.value = 6;
      master.connect(comp);
      comp.connect(ctx.destination);
      const length = Math.floor(ctx.sampleRate * 0.6);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    } catch (error) {
      ctx = null;
    }
    return ctx;
  };

  const noise = (duration, gainValue, filterType, freq, q, when = 0) => {
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, ctx.currentTime + when);
    filter.Q.value = q;
    gain.gain.setValueAtTime(gainValue, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(ctx.currentTime + when);
    src.stop(ctx.currentTime + when + duration + 0.02);
  };

  const tone = (type, freq, duration, gainValue, when = 0, slideTo = null) => {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + when);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), ctx.currentTime + when + duration);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(gainValue, ctx.currentTime + when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + when + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + duration + 0.02);
  };

  const play = (name, options = {}) => {
    const def = DM.SOUNDS[name];
    if (!def || muted || volume <= 0) return;
    if (!ensure()) return;
    if (!ctx || ctx.state !== "running") {
      if (ctx && ctx.state === "suspended") return;
    }
    const pitch = options.pitch || 1;
    const gain = (options.gain || 1) * def.gain;
    const delay = options.delay || 0;
    switch (def.type) {
      case "click":
        tone("sine", def.freq * pitch, def.dur, gain, delay, def.freq * pitch * 0.6);
        tone("triangle", def.freq * 1.5 * pitch, def.dur * 0.6, gain * 0.4, delay);
        break;
      case "thud":
        tone("sine", def.freq * pitch, def.dur, gain, delay, def.freq * 0.45);
        noise(def.dur * 0.55, gain * 0.35, "lowpass", 420, 0.8, delay);
        break;
      case "boom":
        tone("sine", def.freq * pitch, def.dur, gain, delay, 26);
        noise(def.dur, gain * 0.8, "lowpass", 1100, 0.4, delay);
        noise(def.dur * 0.35, gain * 0.5, "highpass", 1800, 0.2, delay);
        break;
      case "crack":
        noise(def.dur, gain, "bandpass", def.freq * pitch, 1.2, delay);
        tone("triangle", def.freq * 0.8 * pitch, def.dur * 0.4, gain * 0.3, delay, def.freq * 0.4);
        break;
      case "metal":
      case "clang":
        noise(def.dur, gain * 0.55, "highpass", def.freq * pitch, 2, delay);
        tone("square", def.freq * pitch, def.dur, gain * 0.16, delay, def.freq * 0.7);
        tone("triangle", def.freq * 2.2 * pitch, def.dur * 0.5, gain * 0.12, delay);
        break;
      case "zap":
        tone("sawtooth", def.freq * pitch, def.dur, gain * 0.6, delay, def.freq * 0.25);
        tone("square", def.freq * 0.5 * pitch, def.dur * 0.8, gain * 0.25, delay);
        noise(def.dur * 0.5, gain * 0.3, "highpass", 2200, 0.6, delay);
        break;
      case "sparkle":
        tone("triangle", def.freq * pitch, def.dur * 0.5, gain, delay, def.freq * 1.7);
        tone("sine", def.freq * 1.5 * pitch, def.dur * 0.7, gain * 0.6, delay + 0.04, def.freq * 2.2);
        break;
      case "jump":
        tone("sine", def.freq, def.dur, gain, delay, def.freq * 1.8);
        break;
      case "step":
        noise(def.dur, gain, "lowpass", def.freq * pitch, 0.7, delay);
        break;
      default:
        tone("sine", def.freq, def.dur, gain, delay);
    }
  };

  const setVolume = (v) => {
    volume = DM.util.clamp(v, 0, 1);
    DM.state.settings.volume = volume;
    if (master) master.gain.value = muted ? 0 : volume * 0.7;
  };

  const setMuted = (value) => {
    muted = value;
    if (master) master.gain.value = muted ? 0 : volume * 0.7;
  };

  const unlock = () => {
    const c = ensure();
    if (c && c.state === "suspended") c.resume().catch(() => {});
  };

  return { play, setVolume, setMuted, unlock, samples, get context() { return ctx; } };
})();
