/* ==========================================================================
   体素学生角色：模型、行走/奔跑/跳跃/攻击动画
   ========================================================================== */
DM.character = (() => {
  const M = (color) => DM.materials.flat(color);
  let root = null;
  let body = null;
  let head = null;
  let armL = null;
  let armR = null;
  let legL = null;
  let legR = null;
  let scarf = null;
  let toolGroup = null;
  let currentTool = "";
  let phase = 0;
  let landPulse = 0;

  const part = (w, h, d, color, x, y, z, parent) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(color));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };

  const build = (scene) => {
    root = new THREE.Group();
    root.name = "student";
    const skin = 0xf6cfa7;
    const hair = 0x3b2b24;
    const shirt = 0xf7f8fb;
    const vest = 0x4a7fd0;
    const pants = 0x2c3e63;
    const shoe = 0xf2f4f8;
    const scarfColor = 0xff8a5b;

    body = new THREE.Group();
    root.add(body);
    part(0.56, 0.66, 0.32, shirt, 0, 1.05, 0, body);
    part(0.58, 0.3, 0.34, vest, 0, 1.16, 0.005, body);
    part(0.5, 0.1, 0.35, vest, 0, 0.88, 0.005, body);
    for (let i = 0; i < 3; i++) part(0.05, 0.05, 0.01, 0xffd166, 0.12, 1.06 + i * 0.09, -0.165, body);
    // 背包
    part(0.4, 0.46, 0.2, 0xd85a4a, 0, 1.06, 0.25, body);
    part(0.34, 0.16, 0.06, 0xb6453a, 0, 1.16, 0.36, body);
    part(0.06, 0.24, 0.04, 0x9e3a31, 0, 0.92, 0.36, body);
    // 围巾
    scarf = part(0.5, 0.1, 0.36, scarfColor, 0, 1.39, 0.02, body);
    const tail = part(0.14, 0.36, 0.06, scarfColor, 0.16, 1.24, 0.22, body);
    tail.rotation.z = 0.16;
    // 头
    head = new THREE.Group();
    head.position.set(0, 1.44, 0);
    body.add(head);
    part(0.44, 0.42, 0.42, skin, 0, 0.21, 0, head);
    part(0.46, 0.14, 0.44, hair, 0, 0.41, 0.01, head);
    part(0.46, 0.1, 0.12, hair, 0, 0.33, 0.19, head);
    part(0.44, 0.09, 0.42, 0xffd166, 0, 0.47, 0, head);
    part(0.3, 0.05, 0.14, 0xffc94d, 0, 0.44, -0.24, head);
    part(0.07, 0.07, 0.02, 0x24303f, -0.1, 0.24, -0.215, head);
    part(0.07, 0.07, 0.02, 0x24303f, 0.1, 0.24, -0.215, head);
    part(0.12, 0.03, 0.02, 0xc98a72, 0, 0.12, -0.215, head);
    // 手臂
    armL = new THREE.Group();
    armL.position.set(-0.36, 1.32, 0);
    body.add(armL);
    part(0.18, 0.4, 0.2, shirt, 0, -0.18, 0, armL);
    part(0.17, 0.26, 0.18, skin, 0, -0.5, 0, armL);
    armR = new THREE.Group();
    armR.position.set(0.36, 1.32, 0);
    body.add(armR);
    part(0.18, 0.4, 0.2, shirt, 0, -0.18, 0, armR);
    part(0.17, 0.26, 0.18, skin, 0, -0.5, 0, armR);
    // 腿
    legL = new THREE.Group();
    legL.position.set(-0.15, 0.74, 0);
    root.add(legL);
    part(0.22, 0.6, 0.24, pants, 0, -0.3, 0, legL);
    part(0.24, 0.14, 0.34, shoe, 0, -0.67, -0.04, legL);
    legR = new THREE.Group();
    legR.position.set(0.15, 0.74, 0);
    root.add(legR);
    part(0.22, 0.6, 0.24, pants, 0, -0.3, 0, legR);
    part(0.24, 0.14, 0.34, shoe, 0, -0.67, -0.04, legR);

    scene.add(root);
    return root;
  };

  const setTool = (id) => {
    if (!armR || currentTool === id) return;
    currentTool = id;
    if (toolGroup) {
      armR.remove(toolGroup);
      toolGroup = null;
    }
    toolGroup = DM.toolmodels.build(id);
    toolGroup.position.set(0, -0.62, -0.04);
    toolGroup.rotation.set(-1.2, 0, 0);
    toolGroup.scale.setScalar(0.92);
    armR.add(toolGroup);
  };

  const setVisible = (visible) => {
    if (root) root.visible = visible;
  };

  const update = (dt) => {
    if (!root || !root.visible) return;
    const p = DM.player.state;
    root.position.set(p.pos.x, p.pos.y, p.pos.z);
    root.rotation.y = p.yaw;

    const run = DM.util.clamp(p.speed / DM.player.cfg.run, 0, 1.15);
    const walking = p.speed > 0.3;
    phase += dt * (4.2 + p.speed * 0.95);
    const swing = Math.sin(phase) * (walking ? 0.75 : 0);
    const amp = DM.util.clamp(p.speed / DM.player.cfg.walk, 0, 1.25);
    landPulse = Math.max(0, landPulse - dt * 4);

    let legSwing = swing * amp;
    let armSwing = -swing * amp * 0.75;
    let lean = run * 0.1;
    let bodyY = 0;

    if (!p.onGround) {
      const rise = DM.util.clamp(p.vel.y / 10, -1, 1);
      legSwing = p.vel.y > 0 ? -0.5 : 0.3;
      armSwing = p.vel.y > 0 ? 1.1 : 0.5;
      lean = 0.06;
      if (p.vel.y < -8) armSwing = 1.4;
    }

    // 攻击动画
    let attackP = -1;
    let tool = null;
    if (p.attack > 0 && p.attackDuration > 0) {
      attackP = 1 - p.attack / p.attackDuration;
      tool = p.attackTool;
    }

    let rightArmX = armSwing;
    let leftArmX = -armSwing;
    let rightArmZ = 0;
    let torsoTwist = 0;

    if (attackP >= 0) {
      if (tool === "punch") {
        const swingP = Math.sin(Math.PI * Math.min(1, attackP * 1.25));
        rightArmX = armSwing + swingP * 2.05;
        rightArmZ = -swingP * 0.18;
        torsoTwist = -swingP * 0.22;
      } else if (tool === "hammer") {
        if (attackP < 0.38) {
          const wind = attackP / 0.38;
          rightArmX = -0.9 - wind * 0.5;
          leftArmX = -0.9 - wind * 0.4;
          torsoTwist = wind * 0.18;
        } else {
          const slam = (attackP - 0.38) / 0.62;
          const eased = Math.pow(slam, 0.6);
          rightArmX = -1.4 + eased * 3.1;
          leftArmX = -1.3 + eased * 2.8;
          torsoTwist = 0.18 - eased * 0.3;
        }
      } else if (tool === "rocket") {
        const kick = Math.sin(Math.PI * Math.min(1, attackP * 1.1));
        rightArmX = 1.15 - kick * 0.55;
        leftArmX = 1.05 - kick * 0.45;
        lean = -0.16 * kick;
      } else if (tool === "laser" || tool === "repair") {
        const aim = Math.sin(Math.PI * Math.min(1, attackP * 1.05));
        rightArmX = 1.45 + aim * 0.1;
        leftArmX = 1.25;
        torsoTwist = -0.12;
      }
    } else if (walking) {
      rightArmZ = 0.03;
    }

    armR.rotation.x = DM.util.damp(armR.rotation.x, rightArmX, 22, dt);
    armR.rotation.z = DM.util.damp(armR.rotation.z, rightArmZ, 18, dt);
    armL.rotation.x = DM.util.damp(armL.rotation.x, leftArmX, 22, dt);
    legL.rotation.x = DM.util.damp(legL.rotation.x, legSwing, 24, dt);
    legR.rotation.x = DM.util.damp(legR.rotation.x, -legSwing, 24, dt);
    body.rotation.x = DM.util.damp(body.rotation.x, lean, 10, dt);
    body.rotation.y = DM.util.damp(body.rotation.y, torsoTwist, 14, dt);
    head.rotation.x = DM.util.damp(head.rotation.x, DM.util.clamp(p.pitch * 0.55, -0.5, 0.5) - lean * 0.5, 12, dt);
    head.rotation.y = DM.util.damp(head.rotation.y, DM.util.clamp(p.lastYawDelta * 6, -0.4, 0.4), 8, dt);

    if (p.onGround && walking) {
      bodyY = Math.abs(Math.sin(phase)) * 0.035 * amp;
      body.position.y = bodyY;
    } else {
      body.position.y = DM.util.damp(body.position.y, 0, 12, dt);
    }
    scarf.rotation.x = DM.util.damp(scarf.rotation.x, -0.08 + run * 0.3 + Math.sin(phase * 2) * 0.05 * amp, 8, dt);
  };

  return {
    build,
    setTool,
    setVisible,
    update,
    get root() { return root; },
    get visible() { return !!(root && root.visible); }
  };
})();
