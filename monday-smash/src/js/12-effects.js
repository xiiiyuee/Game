/* ==========================================================================
   特效：实例化碎片（上限 300）、尘埃粒子、卡通冲击波
   ========================================================================== */
DM.effects = (() => {
  const CAP = DM.CONFIG.debris.cap;
  let scene = null;
  let debrisMesh = null;
  let debris = [];
  let dummy = null;
  let spawnCounter = 0;

  let dust = null;
  let dustParticles = [];
  const dustDummyColor = new THREE.Color();

  let waves = [];
  let debrisActive = 0;

  const init = (targetScene) => {
    scene = targetScene;
    dummy = new THREE.Object3D();
    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshLambertMaterial({ flatShading: true });
    debrisMesh = new THREE.InstancedMesh(geometry, material, CAP);
    debrisMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    debrisMesh.castShadow = true;
    debrisMesh.receiveShadow = true;
    debrisMesh.frustumCulled = false;
    debrisMesh.count = CAP;
    const color = new THREE.Color(0xffffff);
    for (let i = 0; i < CAP; i++) {
      debrisMesh.setColorAt(i, color);
      dummy.position.set(0, -1000, 0);
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      debrisMesh.setMatrixAt(i, dummy.matrix);
      debris.push({
        active: false, settled: false, life: 0, maxLife: 0,
        pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        rot: new THREE.Euler(), spin: new THREE.Vector3(),
        size: 0.2, gravity: 26, index: i
      });
    }
    debrisMesh.instanceMatrix.needsUpdate = true;
    if (debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate = true;
    scene.add(debrisMesh);

    dust = DM.materials.dust;
    waves = [];
    const waveGeo = new THREE.RingGeometry(0.55, 1, 32);
    for (let i = 0; i < 8; i++) {
      const material = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide
      });
      const mesh = new THREE.Mesh(waveGeo, material);
      mesh.visible = false;
      mesh.renderOrder = 3;
      scene.add(mesh);
      waves.push({ mesh, life: 0, maxLife: 0.4, from: 0.3, to: 2 });
    }
  };

  const acquire = () => {
    let oldest = null;
    for (const item of debris) {
      if (!item.active) return item;
      if (!oldest || item.life < oldest.life) oldest = item;
    }
    return oldest || debris[0];
  };

  const spawnDebris = (samples, center, options = {}) => {
    if (!debrisMesh) return 0;
    const count = Math.min(options.count || samples.length, samples.length);
    const power = options.power || 3.4;
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const sample = samples[(Math.random() * samples.length) | 0];
      if (!sample) continue;
      const item = acquire();
      if (!item) break;
      const color = DM.util.shade(sample.color, 0.85 + Math.random() * 0.3);
      const size = (options.size || 0.26) * (0.55 + Math.random() * 0.85);
      item.active = true;
      item.settled = false;
      item.maxLife = 6 + Math.random() * 5;
      item.life = item.maxLife;
      item.size = size;
      item.gravity = 26;
      item.pos.set(
        sample.x + (Math.random() - 0.5) * 0.5,
        sample.y + (Math.random() - 0.5) * 0.5,
        sample.z + (Math.random() - 0.5) * 0.5
      );
      const dirX = item.pos.x - center.x;
      const dirY = item.pos.y - center.y;
      const dirZ = item.pos.z - center.z;
      const len = Math.hypot(dirX, dirY, dirZ) || 1;
      const spread = 0.7 + Math.random() * 0.9;
      item.vel.set(
        (dirX / len) * power * spread + (Math.random() - 0.5) * 3,
        Math.max(1.4, (dirY / len) * power * 0.7 + 2.6 + Math.random() * 2.4),
        (dirZ / len) * power * spread + (Math.random() - 0.5) * 3
      );
      item.rot.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      item.spin.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      debrisMesh.setColorAt(item.index, dustDummyColor.setHex(color));
      dummy.position.copy(item.pos);
      dummy.rotation.copy(item.rot);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      debrisMesh.setMatrixAt(item.index, dummy.matrix);
      spawned++;
      spawnCounter++;
    }
    if (debrisMesh.instanceColor) debrisMesh.instanceColor.needsUpdate = true;
    debrisMesh.instanceMatrix.needsUpdate = true;
    return spawned;
  };

  const spawnDust = (pos, count, color, spread = 0.9, options = {}) => {
    if (!dust) return;
    const cap = dust.cap;
    const baseColor = DM.util.hexToRgb(color);
    for (let i = 0; i < count; i++) {
      if (dustParticles.length >= cap) dustParticles.shift();
      const life = (options.life || 0.7) * (0.6 + Math.random() * 0.8);
      dustParticles.push({
        x: pos.x + (Math.random() - 0.5) * spread,
        y: pos.y + (Math.random() - 0.5) * spread,
        z: pos.z + (Math.random() - 0.5) * spread,
        vx: (Math.random() - 0.5) * spread * 1.6 + (options.vx || 0),
        vy: Math.random() * spread * 1.4 + (options.vy || 0.5),
        vz: (Math.random() - 0.5) * spread * 1.6 + (options.vz || 0),
        life,
        maxLife: life,
        size: (options.size || 0.34) * (0.55 + Math.random() * 0.8),
        r: baseColor.r * (0.9 + Math.random() * 0.2),
        g: baseColor.g * (0.9 + Math.random() * 0.2),
        b: baseColor.b * (0.9 + Math.random() * 0.2)
      });
    }
  };

  const shockwave = (pos, color, radius = 2.6, options = {}) => {
    let slot = null;
    for (const wave of waves) {
      if (wave.life <= 0) { slot = wave; break; }
    }
    if (!slot) slot = waves[0];
    slot.mesh.visible = true;
    slot.mesh.position.copy(pos);
    slot.mesh.material.color.setHex(color);
    slot.mesh.material.opacity = options.opacity !== undefined ? options.opacity : 0.85;
    slot.mesh.scale.setScalar(0.3);
    slot.life = options.life || 0.42;
    slot.maxLife = slot.life;
    slot.to = radius;
    slot.from = 0.3;
  };

  const update = (dt, camera) => {
    let active = 0;
    const tmp = dummy;
    for (const item of debris) {
      if (!item.active) continue;
      active++;
      item.life -= dt;
      if (item.life <= 0) {
        item.active = false;
        tmp.position.set(0, -1000, 0);
        tmp.scale.setScalar(0);
        tmp.updateMatrix();
        debrisMesh.setMatrixAt(item.index, tmp.matrix);
        continue;
      }
      if (!item.settled) {
        item.vel.y -= item.gravity * dt;
        const nx = item.pos.x + item.vel.x * dt;
        const ny = item.pos.y + item.vel.y * dt;
        const nz = item.pos.z + item.vel.z * dt;
        if (DM.world.isSolid(Math.floor(nx), Math.floor(ny), Math.floor(nz))) {
          const bx = Math.floor(item.pos.x);
          const by = Math.floor(item.pos.y);
          const bz = Math.floor(item.pos.z);
          if (DM.world.isSolid(Math.floor(nx), by, bz)) item.vel.x *= -0.35;
          if (DM.world.isSolid(bx, Math.floor(ny), bz)) {
            item.vel.y *= -0.32;
            if (Math.abs(item.vel.y) < 1.4) item.vel.y = 0;
          } else {
            item.pos.y = ny;
          }
          if (DM.world.isSolid(bx, by, Math.floor(nz))) item.vel.z *= -0.35;
          item.vel.x *= 0.82;
          item.vel.z *= 0.82;
          item.spin.multiplyScalar(0.7);
          item.pos.x += item.vel.x * dt;
          item.pos.z += item.vel.z * dt;
        } else {
          item.pos.set(nx, ny, nz);
        }
        item.rot.x += item.spin.x * dt;
        item.rot.y += item.spin.y * dt;
        item.rot.z += item.spin.z * dt;
        if (Math.abs(item.vel.y) < 0.4 && Math.abs(item.vel.x) < 0.4 && Math.abs(item.vel.z) < 0.4) {
          if (DM.world.isSolid(Math.floor(item.pos.x), Math.floor(item.pos.y - 0.3), Math.floor(item.pos.z))) {
            item.settled = true;
            item.vel.set(0, 0, 0);
            item.spin.set(0, 0, 0);
          }
        }
      }
      const fade = Math.min(1, item.life / 0.8);
      tmp.position.copy(item.pos);
      tmp.rotation.copy(item.rot);
      tmp.scale.setScalar(item.size * fade);
      tmp.updateMatrix();
      debrisMesh.setMatrixAt(item.index, tmp.matrix);
    }
    debrisActive = active;
    debrisMesh.instanceMatrix.needsUpdate = true;

    // 尘埃
    if (dust) {
      const { positions, colors, sizes, alphas, geometry } = dust;
      let n = 0;
      for (let i = dustParticles.length - 1; i >= 0; i--) {
        const p = dustParticles[i];
        p.life -= dt;
        if (p.life <= 0) {
          dustParticles.splice(i, 1);
          continue;
        }
        p.vy -= 1.8 * dt;
        p.vx *= Math.exp(-1.4 * dt);
        p.vz *= Math.exp(-1.4 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = p.life / p.maxLife;
        const idx = n * 3;
        positions[idx] = p.x;
        positions[idx + 1] = p.y;
        positions[idx + 2] = p.z;
        const fade = Math.min(1, t * 1.6);
        colors[idx] = p.r;
        colors[idx + 1] = p.g;
        colors[idx + 2] = p.b;
        sizes[n] = p.size * (1.6 - t * 0.6);
        alphas[n] = fade * 0.72;
        n++;
        if (n >= dust.cap) break;
      }
      geometry.setDrawRange(0, n);
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.color.needsUpdate = true;
      geometry.attributes.size.needsUpdate = true;
      geometry.attributes.alpha.needsUpdate = true;
    }

    // 冲击波
    if (camera) {
      for (const wave of waves) {
        if (wave.life <= 0) continue;
        wave.life -= dt;
        const t = 1 - wave.life / wave.maxLife;
        if (wave.life <= 0) {
          wave.mesh.visible = false;
          continue;
        }
        const scale = DM.util.lerp(wave.from, wave.to, DM.util.easeOutCubic(t));
        wave.mesh.scale.set(scale, scale, scale);
        wave.mesh.material.opacity = (1 - t) * 0.8;
        wave.mesh.quaternion.copy(camera.quaternion);
      }
    }
  };

  const clear = () => {
    for (const item of debris) {
      item.active = false;
      dummy.position.set(0, -1000, 0);
      dummy.scale.setScalar(0);
      dummy.updateMatrix();
      debrisMesh.setMatrixAt(item.index, dummy.matrix);
    }
    debrisMesh.instanceMatrix.needsUpdate = true;
    dustParticles.length = 0;
    if (dust) dust.geometry.setDrawRange(0, 0);
    for (const wave of waves) {
      wave.life = 0;
      wave.mesh.visible = false;
    }
  };

  return {
    init,
    spawnDebris,
    spawnDust,
    shockwave,
    update,
    clear,
    get active() { return debrisActive; },
    get totalSpawned() { return spawnCounter; }
  };
})();
