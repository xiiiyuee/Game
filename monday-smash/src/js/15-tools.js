/* ==========================================================================
   道具系统：五种道具的冷却、攻击行为、火箭弹与激光束
   ========================================================================== */
DM.tools = (() => {
  let scene = null;
  const cooldowns = [0, 0, 0, 0, 0];
  const rockets = [];
  const beams = [];
  const aimOrigin = new THREE.Vector3();
  const aimDir = new THREE.Vector3();
  const vec = new THREE.Vector3();
  let lastNoRepair = 0;

  const buildRocketMesh = () => {
    const group = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.62, 10), DM.materials.flat(0xf2f4f8));
    body.rotation.x = Math.PI / 2;
    group.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.34, 10), DM.materials.flat(0xff7a59));
    nose.rotation.x = Math.PI / 2;
    nose.position.z = 0.47;
    group.add(nose);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.1, 10), DM.materials.flat(0xffc94d));
    band.rotation.x = Math.PI / 2;
    band.position.z = -0.12;
    group.add(band);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.24), DM.materials.flat(0x4f9e3a));
      fin.position.z = -0.28;
      fin.rotation.z = (i / 3) * Math.PI * 2;
      fin.position.x = Math.cos((i / 3) * Math.PI * 2) * 0.14;
      fin.position.y = Math.sin((i / 3) * Math.PI * 2) * 0.14;
      group.add(fin);
    }
    const glow = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.85 })
    );
    glow.position.z = -0.36;
    group.add(glow);
    group.traverse((child) => {
      if (child.isMesh) child.castShadow = true;
    });
    return group;
  };

  const init = (targetScene) => {
    scene = targetScene;
    for (let i = 0; i < 4; i++) {
      const mesh = buildRocketMesh();
      mesh.visible = false;
      scene.add(mesh);
      rockets.push({ mesh, active: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, trail: 0 });
    }
    const beamGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 6, 1, true);
    for (let i = 0; i < 5; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0x6fe6ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(beamGeo, material);
      mesh.visible = false;
      mesh.renderOrder = 2;
      scene.add(mesh);
      beams.push({ mesh, life: 0, maxLife: 0.14 });
    }
  };

  const current = () => DM.TOOLS[DM.state.toolIndex];

  const cooldownRatio = () => {
    const tool = current();
    const left = cooldowns[DM.state.toolIndex] || 0;
    return tool ? DM.util.clamp(left / tool.cooldown, 0, 1) : 0;
  };

  const setTool = (index, silent) => {
    const next = ((index % DM.TOOLS.length) + DM.TOOLS.length) % DM.TOOLS.length;
    DM.state.toolIndex = next;
    DM.viewmodel.setTool(DM.TOOLS[next].id);
    DM.character.setTool(DM.TOOLS[next].id);
    DM.ui && DM.ui.refreshToolbar();
    if (!silent) DM.audio.play("ui", { pitch: 1.1 });
  };

  const cycle = (dir) => {
    setTool(DM.state.toolIndex + dir);
  };

  const getAim = (range) => {
    DM.player.eyePosition(aimOrigin);
    DM.player.forward(aimDir);
    const hit = DM.destruction.raycast(aimOrigin, aimDir, range);
    return { origin: aimOrigin, dir: aimDir, hit };
  };

  const showBeam = (from, to, color) => {
    let slot = null;
    for (const beam of beams) if (beam.life <= 0) { slot = beam; break; }
    if (!slot) slot = beams[0];
    const length = from.distanceTo(to);
    if (length < 0.01) return;
    slot.mesh.visible = true;
    slot.mesh.position.copy(from).add(to).multiplyScalar(0.5);
    vec.copy(to).sub(from).normalize();
    slot.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vec);
    slot.mesh.scale.set(1, length, 1);
    slot.mesh.material.color.setHex(color);
    slot.mesh.material.opacity = 0.9;
    slot.life = slot.maxLife;
  };

  const muzzle = (out) => {
    DM.player.eyePosition(out);
    DM.player.forward(vec);
    out.addScaledVector(vec, 0.75);
    out.x += Math.cos(DM.player.yaw) * 0.16;
    out.z -= Math.sin(DM.player.yaw) * 0.16;
    out.y -= 0.12;
    return out;
  };

  const explodeRocket = (rocket, point) => {
    rocket.active = false;
    rocket.mesh.visible = false;
    const tool = DM.TOOLS[1];
    const result = DM.destruction.carve(point, tool.radius, tool.voxelCap, {
      debris: tool.debris,
      debrisSize: 0.3,
      power: 6.2
    });
    DM.effects.spawnDust(point, 26, result.dustColor || 0xffd8a8, 2.4, { size: 0.7, life: 1.1, vy: 1.4 });
    DM.effects.shockwave(point, 0xffb347, 5.2, { life: 0.5 });
    DM.effects.shockwave(point, 0xffffff, 3.2, { life: 0.34, opacity: 0.7 });
    DM.fx.triggerShake(result.removed ? 0.95 : 0.55, 4.2);
    DM.fx.triggerHitstop(result.removed ? 0.09 : 0.03);
    DM.ui && DM.ui.flashScreen("rgba(255,190,90,0.28)");
    if (result.removed) DM.ui && DM.ui.hitmarker();
    DM.audio.play("rocket", { gain: 1 });
    return result;
  };

  const launchRocket = () => {
    const aim = getAim(80);
    let rocket = rockets.find((r) => !r.active);
    if (!rocket) rocket = rockets[0];
    rocket.active = true;
    rocket.life = 3.2;
    rocket.trail = 0;
    muzzle(rocket.pos);
    rocket.vel.copy(aimDir).multiplyScalar(46);
    rocket.mesh.visible = true;
    rocket.mesh.position.copy(rocket.pos);
    rocket.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), aimDir);
    DM.audio.play("rocket", { pitch: 1.25, gain: 0.45 });
    return { launched: true };
  };

  const fire = () => {
    const tool = current();
    if (!tool) return null;
    if (DM.state.buildMode || DM.state.phase !== "playing") return null;
    if ((cooldowns[DM.state.toolIndex] || 0) > 0) return null;
    cooldowns[DM.state.toolIndex] = tool.cooldown;
    DM.player.attack(tool.id, Math.min(0.6, Math.max(0.22, tool.cooldown * 0.85)));
    DM.viewmodel.trigger(tool.id);

    if (tool.id === "rocket") {
      DM.fx.triggerShake(0.1, 8);
      return launchRocket();
    }

    const aim = getAim(tool.range);
    const origin = muzzle(new THREE.Vector3());

    if (tool.id === "repair") {
      if (!aim.hit) {
        DM.audio.play("error", { pitch: 1.2, gain: 0.4 });
        return { restored: 0 };
      }
      const point = DM.destruction.impactPoint(aim.hit, tool);
      const result = DM.destruction.restore(point, tool.radius, tool.voxelCap);
      DM.effects.shockwave(point, 0x8dffc2, 2.4, { life: 0.3, opacity: 0.6 });
      DM.fx.triggerShake(0.08, 8);
      if (result.restored) {
        DM.ui && DM.ui.hitmarker();
        DM.fx.triggerFlash(0.2);
      } else {
        const now = performance.now();
        if (now - lastNoRepair > 1400) {
          lastNoRepair = now;
          DM.ui && DM.ui.toast("这一片结构已经完好");
        }
      }
      return result;
    }

    if (!aim.hit) {
      DM.audio.play(tool.id === "laser" ? "laser" : tool.id === "hammer" ? "hammer" : "punch", { gain: 0.5, pitch: 1.1 });
      return { removed: 0 };
    }

    const point = DM.destruction.impactPoint(aim.hit, tool);
    const result = DM.destruction.carve(point, tool.radius, tool.voxelCap, {
      debris: tool.debris,
      debrisSize: tool.id === "laser" ? 0.18 : tool.id === "hammer" ? 0.3 : 0.24,
      power: tool.id === "hammer" ? 5.2 : tool.id === "laser" ? 4.6 : 3.6
    });

    if (tool.id === "laser") {
      const endPoint = aim.hit
        ? new THREE.Vector3(aim.hit.x + 0.5 + aim.hit.nx * 0.2, aim.hit.y + 0.5 + aim.hit.ny * 0.2, aim.hit.z + 0.5 + aim.hit.nz * 0.2)
        : origin.clone().addScaledVector(aimDir, tool.range);
      showBeam(origin, endPoint, 0x6fe6ff);
      DM.effects.spawnDust(endPoint, 6, 0x9ff1ff, 0.4, { size: 0.2, life: 0.4 });
      DM.audio.play("laser", { gain: 0.9 });
      DM.fx.triggerShake(0.14, 9);
      DM.ui && DM.ui.flashScreen("rgba(110,230,255,0.16)");
    } else if (tool.id === "hammer") {
      DM.effects.shockwave(point, 0xffd166, 3.6, { life: 0.4 });
      DM.effects.spawnDust(point, 16, result.dustColor || 0xd8d2c4, 1.6, { size: 0.5, life: 0.8 });
      DM.audio.play("hammer", { gain: 1 });
      DM.fx.triggerShake(0.55, 5);
    } else {
      DM.effects.shockwave(point, 0xffd166, 1.8, { life: 0.28, opacity: 0.5 });
      DM.audio.play("punch", { gain: 0.9 });
      DM.fx.triggerShake(0.24, 7);
    }

    if (result.removed) {
      DM.fx.triggerHitstop(tool.hitstop);
      DM.ui && DM.ui.hitmarker();
      DM.fx.triggerFlash(tool.id === "hammer" ? 0.35 : 0.15);
    }
    return result;
  };

  const update = (dt) => {
    for (let i = 0; i < cooldowns.length; i++) {
      if (cooldowns[i] > 0) cooldowns[i] = Math.max(0, cooldowns[i] - dt);
    }
    for (const rocket of rockets) {
      if (!rocket.active) continue;
      rocket.life -= dt;
      if (rocket.life <= 0) {
        rocket.active = false;
        rocket.mesh.visible = false;
        continue;
      }
      const speed = rocket.vel.length();
      const step = Math.min(speed * dt, 2.2);
      vec.copy(rocket.vel).normalize();
      const prev = rocket.pos.clone();
      const hit = DM.destruction.raycast(prev, vec, step + 0.2);
      if (hit) {
        const point = {
          x: prev.x + vec.x * Math.max(0, hit.dist - 0.3) + hit.nx * 0.2,
          y: prev.y + vec.y * Math.max(0, hit.dist - 0.3) + hit.ny * 0.2,
          z: prev.z + vec.z * Math.max(0, hit.dist - 0.3) + hit.nz * 0.2
        };
        explodeRocket(rocket, point);
        continue;
      }
      rocket.pos.addScaledVector(vec, step);
      rocket.mesh.position.copy(rocket.pos);
      rocket.trail -= dt;
      if (rocket.trail <= 0) {
        rocket.trail = 0.03;
        DM.effects.spawnDust(rocket.pos, 1, 0xd9dee5, 0.12, { size: 0.24, life: 0.45, vy: 0.1 });
      }
      if (rocket.pos.y < 0 || Math.abs(rocket.pos.x - 64) > 100 || Math.abs(rocket.pos.z - 64) > 100) {
        rocket.active = false;
        rocket.mesh.visible = false;
      }
    }
    for (const beam of beams) {
      if (beam.life <= 0) continue;
      beam.life -= dt;
      beam.mesh.material.opacity = Math.max(0, beam.life / beam.maxLife) * 0.9;
      if (beam.life <= 0) beam.mesh.visible = false;
    }
  };

  const reset = () => {
    for (let i = 0; i < cooldowns.length; i++) cooldowns[i] = 0;
    for (const rocket of rockets) {
      rocket.active = false;
      rocket.mesh.visible = false;
    }
    for (const beam of beams) {
      beam.life = 0;
      beam.mesh.visible = false;
    }
  };

  return {
    init,
    fire,
    update,
    setTool,
    cycle,
    current,
    reset,
    get cooldownRatio() { return cooldownRatio(); },
    get cooldowns() { return cooldowns; },
    getAim,
    explodeRocket
  };
})();
