/* ==========================================================================
   第一人称手持视图：独立场景叠加渲染，含手臂、道具、后坐与挥动动画
   ========================================================================== */
DM.viewmodel = (() => {
  let scene = null;
  let camera = null;
  let rig = null;
  let arm = null;
  let toolGroup = null;
  let toolId = "punch";
  let flash = null;
  let time = 0;
  let kick = 0;
  let anim = 0;
  let animTool = "";
  let visible = true;
  let swayX = 0;
  let swayY = 0;

  const base = {
    punch: { pos: [0.52, -0.38, -0.68], rot: [0.42, 0.46, -0.14], scale: 0.42 },
    rocket: { pos: [0.49, -0.47, -0.88], rot: [0.1, 0.32, 0], scale: 0.42 },
    hammer: { pos: [0.52, -0.5, -0.86], rot: [0.22, 0.36, -0.1], scale: 0.44 },
    laser: { pos: [0.46, -0.4, -0.74], rot: [0.1, 0.3, 0], scale: 0.42 },
    repair: { pos: [0.46, -0.4, -0.74], rot: [0.1, 0.3, 0], scale: 0.42 }
  };

  const init = () => {
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(70, 1, 0.01, 10);
    const hemi = new THREE.HemisphereLight(0xf7fbff, 0x5d6f88, 2.1);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xfff1d4, 2.4);
    key.position.set(1.2, 2.4, 1.4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fd8ff, 1.1);
    rim.position.set(-1.4, 0.6, -1);
    scene.add(rim);

    rig = new THREE.Group();
    scene.add(rig);

    arm = new THREE.Group();
    rig.add(arm);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 0.44), DM.materials.flat(0xf7f8fb));
    sleeve.position.set(-0.015, -0.05, 0.3);
    arm.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.14, 0.08), DM.materials.flat(0x4a7fd0));
    cuff.position.set(-0.015, -0.05, 0.11);
    arm.add(cuff);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.16), DM.materials.flat(0xf6cfa7));
    hand.position.set(-0.015, -0.045, 0.02);
    arm.add(hand);
    arm.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });

    flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.9 })
    );
    flash.visible = false;
    flash.position.set(0, 0, -0.75);
    rig.add(flash);

    setTool("punch");
    return { scene, camera };
  };

  const setTool = (id) => {
    if (!rig) return;
    toolId = id;
    if (toolGroup) {
      rig.remove(toolGroup);
      toolGroup = null;
    }
    toolGroup = DM.toolmodels.build(id);
    toolGroup.scale.setScalar(1);
    rig.add(toolGroup);
    const b = base[id] || base.punch;
    rig.position.set(b.pos[0], b.pos[1], b.pos[2]);
    rig.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
    rig.scale.setScalar(b.scale || 0.62);
    flash.material.color.setHex(id === "laser" ? 0x6fe6ff : id === "repair" ? 0x8dffc2 : id === "rocket" ? 0xffb347 : 0xffd166);
  };

  const trigger = (id) => {
    kick = 1;
    anim = 0.0001;
    animTool = id || toolId;
    flash.visible = true;
    flash.material.opacity = 0.95;
    flash.scale.setScalar(1);
  };

  const update = (dt, opts = {}) => {
    if (!scene) return;
    time += dt;
    const p = DM.player.state;
    const b = base[toolId] || base.punch;
    const bob = p.bobAmount;
    const swing = Math.sin(p.bobPhase) * bob;
    const idle = Math.sin(time * 1.6) * 0.006;

    swayX = DM.util.damp(swayX, DM.util.clamp(-p.lastYawDelta * 0.55, -0.05, 0.05), 9, dt);
    swayY = DM.util.damp(swayY, DM.util.clamp(p.pitch - (opts.lastPitch || p.pitch), -0.08, 0.08) * 0.5, 9, dt);

    let px = b.pos[0] + swayX + Math.cos(p.bobPhase) * 0.012 * bob;
    let py = b.pos[1] - Math.abs(swing) * 0.02 + idle + swayY;
    let pz = b.pos[2];
    let rx = b.rot[0] + Math.sin(p.bobPhase * 2) * 0.01 * bob;
    let ry = b.rot[1];
    let rz = b.rot[2] + swayX * 0.5;

    kick = Math.max(0, kick - dt * 4.6);
    const kickEase = DM.util.easeOutCubic(kick);

    if (anim > 0) {
      anim += dt;
      const dur = animTool === "punch" ? 0.26 : animTool === "hammer" ? 0.55 : animTool === "rocket" ? 0.4 : 0.22;
      const t = DM.util.clamp(anim / dur, 0, 1);
      if (animTool === "punch") {
        const env = Math.sin(Math.PI * Math.min(1, t * 1.1));
        pz -= env * 0.2;
        px -= env * 0.06;
        rx += env * 0.36;
        ry -= env * 0.2;
      } else if (animTool === "hammer") {
        if (t < 0.34) {
          const wind = t / 0.34;
          py += wind * 0.22;
          rz += wind * 0.5;
          rx -= wind * 0.5;
        } else {
          const slam = (t - 0.34) / 0.66;
          const e = Math.pow(slam, 0.5);
          py -= e * 0.24;
          rz -= e * 0.2;
          rx += e * 1.25;
          pz -= e * 0.12;
        }
      } else if (animTool === "rocket") {
        const env = Math.sin(Math.PI * Math.min(1, t * 1.2));
        pz += env * 0.16;
        py += env * 0.05;
        rx -= env * 0.5;
      } else if (animTool === "laser") {
        const env = Math.sin(Math.PI * Math.min(1, t * 1.4));
        pz += env * 0.05;
        rx -= env * 0.16;
        px += env * 0.01;
      } else if (animTool === "repair") {
        const env = Math.sin(Math.PI * Math.min(1, t * 1.2));
        rx -= env * 0.08;
        py += Math.sin(t * 30) * 0.006;
      }
      if (t >= 1) anim = 0;
    }

    // 换弹/冷却时的轻微下沉
    if (DM.tools && DM.tools.cooldownRatio > 0) {
      py -= DM.tools.cooldownRatio * 0.035;
      rx += DM.tools.cooldownRatio * 0.12;
    }

    rig.position.set(px, py, pz);
    rig.rotation.set(rx, ry, rz);
    flash.visible = kick > 0.55;
    if (flash.visible) {
      flash.material.opacity = kick * 0.9;
      flash.scale.setScalar(0.6 + (1 - kick) * 0.8);
    }
    rig.visible = visible;
  };

  const render = (renderer) => {
    if (!visible || !scene) return;
    renderer.clearDepth();
    renderer.render(scene, camera);
  };

  const resize = (aspect) => {
    if (!camera) return;
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  };

  const setVisible = (value) => {
    visible = value;
    if (rig) rig.visible = value;
  };

  return {
    init,
    setTool,
    trigger,
    update,
    render,
    resize,
    setVisible,
    get scene() { return scene; },
    get camera() { return camera; },
    get toolId() { return toolId; }
  };
})();
