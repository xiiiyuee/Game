/* ==========================================================================
   玩家：AABB 体素碰撞、重力、跳跃、自动上台阶、脚步与镜头晃动数据
   ========================================================================== */
DM.player = (() => {
  const cfg = DM.CONFIG.player;
  const r = cfg.radius;
  const h = cfg.height;
  const EPS = 0.0015;

  const state = {
    pos: new THREE.Vector3(0, 10, 0),
    vel: new THREE.Vector3(0, 0, 0),
    yaw: 0,
    pitch: 0,
    onGround: false,
    sprint: false,
    moving: false,
    speed: 0,
    bobPhase: 0,
    bobAmount: 0,
    stepTimer: 0,
    jumpCooldown: 0,
    coyote: 0,
    lastYawDelta: 0,
    attack: 0,
    attackTool: "",
    landed: 0,
    airTime: 0
  };

  const hits = [];
  const collectHits = (x, y, z) => {
    hits.length = 0;
    const minX = Math.floor(x - r + EPS);
    const maxX = Math.floor(x + r - EPS);
    const minY = Math.floor(y + EPS);
    const maxY = Math.floor(y + h - EPS);
    const minZ = Math.floor(z - r + EPS);
    const maxZ = Math.floor(z + r - EPS);
    for (let by = minY; by <= maxY; by++) {
      for (let bz = minZ; bz <= maxZ; bz++) {
        for (let bx = minX; bx <= maxX; bx++) {
          if (DM.world.isSolid(bx, by, bz)) {
            hits.push({ x: bx, y: by, z: bz });
          }
        }
      }
    }
    return hits.length > 0;
  };

  const collides = () => collectHits(state.pos.x, state.pos.y, state.pos.z);

  const groundCheck = () => {
    const x = state.pos.x, y = state.pos.y, z = state.pos.z;
    const minX = Math.floor(x - r + EPS);
    const maxX = Math.floor(x + r - EPS);
    const minZ = Math.floor(z - r + EPS);
    const maxZ = Math.floor(z + r - EPS);
    const by = Math.floor(y - 0.12);
    for (let bz = minZ; bz <= maxZ; bz++) {
      for (let bx = minX; bx <= maxX; bx++) {
        if (DM.world.isSolid(bx, by, bz)) return true;
      }
    }
    return false;
  };

  const resolveAxis = (axis, delta) => {
    if (!collectHits(state.pos.x, state.pos.y, state.pos.z)) return false;
    let resolved = false;
    if (axis === "y") {
      if (delta < 0) {
        let top = -Infinity;
        for (const block of hits) top = Math.max(top, block.y + 1);
        if (top > -Infinity && state.pos.y < top) {
          state.pos.y = top + EPS;
          resolved = true;
        }
        if (state.vel.y < 0) state.vel.y = 0;
        if (resolved) state.onGround = true;
      } else {
        let bottom = Infinity;
        for (const block of hits) bottom = Math.min(bottom, block.y);
        if (bottom < Infinity) {
          state.pos.y = bottom - h - EPS;
          resolved = true;
        }
        if (state.vel.y > 0) state.vel.y = 0;
      }
    } else if (axis === "x") {
      if (delta > 0) {
        let min = Infinity;
        for (const block of hits) min = Math.min(min, block.x);
        if (min < Infinity) {
          state.pos.x = min - r - EPS;
          resolved = true;
        }
      } else {
        let max = -Infinity;
        for (const block of hits) max = Math.max(max, block.x + 1);
        if (max > -Infinity) {
          state.pos.x = max + r + EPS;
          resolved = true;
        }
      }
      state.vel.x = 0;
    } else {
      if (delta > 0) {
        let min = Infinity;
        for (const block of hits) min = Math.min(min, block.z);
        if (min < Infinity) {
          state.pos.z = min - r - EPS;
          resolved = true;
        }
      } else {
        let max = -Infinity;
        for (const block of hits) max = Math.max(max, block.z + 1);
        if (max > -Infinity) {
          state.pos.z = max + r + EPS;
          resolved = true;
        }
      }
      state.vel.z = 0;
    }
    return resolved;
  };

  const moveHorizontalAxis = (axis, amount) => {
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.22));
    const step = amount / steps;
    let blocked = false;
    for (let i = 0; i < steps; i++) {
      state.pos[axis] += step;
      if (collectHits(state.pos.x, state.pos.y, state.pos.z)) {
        if (resolveAxis(axis, step)) blocked = true;
        else {
          state.pos[axis] -= step;
          state.vel[axis] = 0;
          blocked = true;
        }
      }
    }
    return blocked;
  };

  const moveVertical = (amount) => {
    const steps = Math.max(1, Math.ceil(Math.abs(amount) / 0.3));
    const step = amount / steps;
    for (let i = 0; i < steps; i++) {
      state.pos.y += step;
      if (collectHits(state.pos.x, state.pos.y, state.pos.z)) {
        resolveAxis("y", step);
      }
    }
  };

  /* 自动上台阶：在水平受阻且在地面时，抬高一步再重试 */
  const tryStepUp = (dx, dz) => {
    const x0 = state.pos.x, z0 = state.pos.z, y0 = state.pos.y;
    const vx = state.vel.x, vz = state.vel.z;
    state.pos.y += cfg.step;
    if (collides()) {
      state.pos.set(x0, y0, z0);
      return false;
    }
    state.pos.x = x0;
    state.pos.z = z0;
    const blockedX = moveHorizontalAxis("x", dx);
    const blockedZ = moveHorizontalAxis("z", dz);
    if (blockedX || blockedZ || collides()) {
      state.pos.set(x0, y0, z0);
      state.vel.x = vx;
      state.vel.z = vz;
      return false;
    }
    return true;
  };

  const look = (dx, dy, sensitivity, invert) => {
    const s = DM.CONFIG.camera.sensitivity * sensitivity;
    state.yaw -= dx * s;
    state.pitch -= (invert ? -dy : dy) * s;
    state.pitch = DM.util.clamp(state.pitch, -1.48, 1.48);
    state.lastYawDelta = -dx * s;
  };

  const reset = (spawn) => {
    const point = spawn || DM.CONFIG.spawn;
    state.pos.set(point.x, point.y, point.z);
    state.vel.set(0, 0, 0);
    state.yaw = point.yaw || 0;
    state.pitch = point.pitch || 0;
    state.onGround = false;
    state.speed = 0;
    state.bobPhase = 0;
    state.bobAmount = 0;
    state.attack = 0;
    state.attackTool = "";
    state.stepTimer = 0;
    state.coyote = 0;
    state.airTime = 0;
    state.landed = 0;
    state.jumpBuffer = 0;
  };

  const update = (dt, move) => {
    const input = move || (DM.input ? DM.input.moveVector : { forward: 0, right: 0 });
    const settings = DM.state.settings;
    const wantJump = DM.input ? DM.input.consumeJump() : false;
    const wantSprint = DM.input ? DM.input.isDown("ShiftLeft") || DM.input.isDown("ShiftRight") : false;

    state.sprint = wantSprint && (input.forward !== 0 || input.right !== 0);
    const maxSpeed = state.sprint ? cfg.run : cfg.walk;
    const rawLen = Math.hypot(input.right, input.forward);
    const sin = Math.sin(state.yaw);
    const cos = Math.cos(state.yaw);
    let targetX = 0;
    let targetZ = 0;
    if (rawLen > 0.01) {
      const wishX = (input.right * cos - input.forward * sin) / rawLen;
      const wishZ = (-input.forward * cos - input.right * sin) / rawLen;
      const mag = Math.min(1, rawLen);
      targetX = wishX * maxSpeed * mag;
      targetZ = wishZ * maxSpeed * mag;
    }

    const accel = state.onGround ? cfg.accel : cfg.airAccel;
    state.vel.x = DM.util.damp(state.vel.x, targetX, accel / Math.max(maxSpeed, 1), dt);
    state.vel.z = DM.util.damp(state.vel.z, targetZ, accel / Math.max(maxSpeed, 1), dt);
    if (state.onGround && rawLen < 0.01) {
      const friction = Math.exp(-cfg.friction * dt);
      state.vel.x *= friction;
      state.vel.z *= friction;
      if (Math.abs(state.vel.x) < 0.02) state.vel.x = 0;
      if (Math.abs(state.vel.z) < 0.02) state.vel.z = 0;
    }

    // 跳跃缓冲 + 土狼时间
    state.jumpCooldown = Math.max(0, state.jumpCooldown - dt);
    if (wantJump) state.jumpBuffer = 0.14;
    if (state.jumpBuffer > 0) state.jumpBuffer -= dt;
    if (state.onGround) state.coyote = 0.1;
    else state.coyote = Math.max(0, state.coyote - dt);

    if (state.jumpBuffer > 0 && state.coyote > 0 && state.jumpCooldown <= 0) {
      state.vel.y = cfg.jump;
      state.jumpBuffer = 0;
      state.coyote = 0;
      state.onGround = false;
      state.jumpCooldown = 0.18;
      DM.audio.play("jump");
    }

    state.vel.y -= cfg.gravity * dt;
    if (state.vel.y < -cfg.maxFall) state.vel.y = -cfg.maxFall;

    const wasGround = state.onGround;
    state.onGround = false;

    // 垂直移动
    moveVertical(state.vel.y * dt);
    // 水平移动
    const dx = state.vel.x * dt;
    const dz = state.vel.z * dt;
    const beforeX = state.pos.x, beforeZ = state.pos.z;
    const blockedX = moveHorizontalAxis("x", dx);
    const blockedZ = moveHorizontalAxis("z", dz);
    const movedSq = (state.pos.x - beforeX) ** 2 + (state.pos.z - beforeZ) ** 2;

    if (wasGround && (blockedX || blockedZ) && movedSq < (Math.abs(dx) + Math.abs(dz)) ** 2 * 0.25) {
      tryStepUp(dx, dz);
    }

    const grounded = groundCheck();
    state.onGround = grounded;

    if (state.onGround) {
      if (!wasGround) {
        if (state.airTime > 0.12) DM.audio.play("land", { gain: Math.min(1, state.airTime) });
        state.landed = Math.min(1, state.airTime * 2);
      }
      state.airTime = 0;
    } else {
      state.airTime += dt;
    }

    const horizontal = Math.hypot(state.vel.x, state.vel.z);
    state.speed = horizontal;
    state.moving = horizontal > 0.6;
    if (state.onGround) {
      state.bobPhase += horizontal * dt * 1.85;
      state.bobAmount = DM.util.damp(state.bobAmount, state.moving ? Math.min(1, horizontal / cfg.run) : 0, 8, dt);
      if (state.moving) {
        state.stepTimer -= dt * (state.sprint ? 1.55 : 1);
        if (state.stepTimer <= 0) {
          state.stepTimer = 0.42;
          DM.audio.play("step", { pitch: 0.9 + Math.random() * 0.3 });
        }
      }
    } else {
      state.bobAmount = DM.util.damp(state.bobAmount, 0, 6, dt);
    }

    // 攻击动画进度
    if (state.attack > 0) {
      state.attack = Math.max(0, state.attack - dt);
    }

    state.lastYawDelta *= Math.exp(-10 * dt);
    if (state.pos.y < -20) {
      reset();
      DM.ui && DM.ui.toast("掉出世界了，已送回校门");
    }
  };

  const eyePosition = (out) => {
    out = out || new THREE.Vector3();
    out.set(state.pos.x, state.pos.y + cfg.eye, state.pos.z);
    return out;
  };

  const forward = (out) => {
    out = out || new THREE.Vector3();
    const cp = Math.cos(state.pitch);
    out.set(-Math.sin(state.yaw) * cp, Math.sin(state.pitch), -Math.cos(state.yaw) * cp);
    return out;
  };

  const horizontalForward = (out) => {
    out = out || new THREE.Vector3();
    out.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
    return out;
  };

  return {
    state,
    get pos() { return state.pos; },
    get vel() { return state.vel; },
    get yaw() { return state.yaw; },
    get pitch() { return state.pitch; },
    get onGround() { return state.onGround; },
    get speed() { return state.speed; },
    cfg,
    radius: r,
    height: h,
    reset,
    update,
    look,
    eyePosition,
    forward,
    horizontalForward,
    collides: () => collides(),
    attack: (toolId, duration) => {
      state.attack = duration;
      state.attackDuration = duration;
      state.attackTool = toolId;
    }
  };
})();
