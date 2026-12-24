/* ==========================================================================
   打击感：镜头震动、短暂顿帧、命中标记（准星反馈由 UI 处理）
   ========================================================================== */
DM.fx = (() => {
  let shake = 0;
  let shakeDecay = 5.5;
  let hitstop = 0;
  let flash = 0;

  const triggerShake = (amount, decay) => {
    shake = Math.max(shake, amount);
    shakeDecay = decay || 5.5;
  };

  const triggerHitstop = (seconds) => {
    hitstop = Math.max(hitstop, seconds);
  };

  const triggerFlash = (amount) => {
    flash = Math.max(flash, amount);
  };

  const update = (dt) => {
    shake = Math.max(0, shake - shakeDecay * dt);
    hitstop = Math.max(0, hitstop - dt);
    flash = Math.max(0, flash - dt * 3.6);
  };

  const applyShake = (camera, time) => {
    if (shake <= 0.0005) return;
    const falloff = shake;
    const t = time * 42;
    const ox = Math.sin(t * 1.7) * falloff * 0.16;
    const oy = Math.cos(t * 2.3) * falloff * 0.13;
    const oz = Math.sin(t * 1.1) * falloff * 0.06;
    camera.position.x += ox;
    camera.position.y += oy;
    camera.position.z += oz;
    camera.rotateZ(Math.sin(t * 1.9) * falloff * 0.012);
    camera.rotateX(Math.cos(t * 2.7) * falloff * 0.008);
  };

  return {
    triggerShake,
    triggerHitstop,
    triggerFlash,
    update,
    applyShake,
    get shake() { return shake; },
    get hitstop() { return hitstop; },
    get flash() { return flash; },
    get timeScale() { return hitstop > 0 ? 0.08 : 1; }
  };
})();
