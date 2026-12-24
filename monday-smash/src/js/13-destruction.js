/* ==========================================================================
   破坏与修复：体素 DDA 射线、局部球形挖掘、原始结构恢复
   ========================================================================== */
DM.destruction = (() => {
  const world = DM.world;
  const tmpSamples = [];

  const raycast = (origin, dir, maxDist) => {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    const stepX = dir.x > 0 ? 1 : dir.x < 0 ? -1 : 0;
    const stepY = dir.y > 0 ? 1 : dir.y < 0 ? -1 : 0;
    const stepZ = dir.z > 0 ? 1 : dir.z < 0 ? -1 : 0;
    const tDeltaX = stepX === 0 ? Infinity : Math.abs(1 / dir.x);
    const tDeltaY = stepY === 0 ? Infinity : Math.abs(1 / dir.y);
    const tDeltaZ = stepZ === 0 ? Infinity : Math.abs(1 / dir.z);
    const nextX = stepX > 0 ? x + 1 : x;
    const nextY = stepY > 0 ? y + 1 : y;
    const nextZ = stepZ > 0 ? z + 1 : z;
    let tMaxX = stepX === 0 ? Infinity : (nextX - origin.x) / dir.x;
    let tMaxY = stepY === 0 ? Infinity : (nextY - origin.y) / dir.y;
    let tMaxZ = stepZ === 0 ? Infinity : (nextZ - origin.z) / dir.z;
    let normal = { x: 0, y: 0, z: 0 };
    let t = 0;
    let guard = 0;
    while (t <= maxDist && guard++ < 512) {
      if (world.isSolid(x, y, z)) {
        return { x, y, z, nx: normal.x, ny: normal.y, nz: normal.z, dist: t, block: world.blockAt(x, y, z) };
      }
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        normal = { x: -stepX, y: 0, z: 0 };
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        normal = { x: 0, y: -stepY, z: 0 };
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        normal = { x: 0, y: 0, z: -stepZ };
      }
      if (y < 0 || y > world.size.y || x < -2 || z < -2 || x > world.size.x + 2 || z > world.size.z + 2) break;
    }
    return null;
  };

  const collectAround = (center, radius, predicate) => {
    const out = [];
    const minX = Math.floor(center.x - radius);
    const maxX = Math.ceil(center.x + radius);
    const minY = Math.floor(center.y - radius);
    const maxY = Math.ceil(center.y + radius);
    const minZ = Math.floor(center.z - radius);
    const maxZ = Math.ceil(center.z + radius);
    for (let y = minY; y <= maxY; y++) {
      if (y < 0 || y >= world.size.y) continue;
      for (let z = minZ; z <= maxZ; z++) {
        if (z < 0 || z >= world.size.z) continue;
        for (let x = minX; x <= maxX; x++) {
          if (x < 0 || x >= world.size.x) continue;
          if (!predicate) continue;
          const id = world.get(x, y, z);
          if (!predicate(x, y, z, id)) continue;
          const dx = x + 0.5 - center.x;
          const dy = y + 0.5 - center.y;
          const dz = z + 0.5 - center.z;
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (dist > radius + 0.5) continue;
          out.push({ x, y, z, id, dist });
        }
      }
    }
    out.sort((a, b) => a.dist - b.dist);
    return out;
  };

  const dustColorFor = (block) => {
    if (!block) return 0xdddddd;
    if (block.cat === "glass") return 0xd8f6ff;
    if (block.cat === "metal") return 0xd7dde6;
    if (block.cat === "wood") return 0xd8b184;
    if (block.cat === "leaf") return 0x9fe08a;
    return DM.util.mixHex(block.color, 0xffffff, 0.42);
  };

  const carve = (center, radius, maxVoxels, options = {}) => {
    const hits = collectAround(center, radius, (x, y, z, id) => id !== 0 && DM.BLOCKS[id].solid);
    if (!hits.length) return { removed: 0, samples: [], block: null };
    const limit = Math.min(hits.length, maxVoxels || 24);
    tmpSamples.length = 0;
    let removed = 0;
    let primary = null;
    const cats = {};
    for (let i = 0; i < limit; i++) {
      const hit = hits[i];
      const block = DM.BLOCKS[hit.id];
      if (!block || !block.solid) continue;
      if (world.set(hit.x, hit.y, hit.z, 0)) {
        removed++;
        cats[block.cat] = (cats[block.cat] || 0) + 1;
        primary = block;
        if (tmpSamples.length < 64) {
          tmpSamples.push({
            x: hit.x + 0.5,
            y: hit.y + 0.5,
            z: hit.z + 0.5,
            color: block.color,
            cat: block.cat,
            id: hit.id
          });
        }
      }
    }
    if (!removed) return { removed: 0, samples: [], block: null };

    let dominant = primary;
    let best = 0;
    for (const cat in cats) {
      if (cats[cat] > best) {
        best = cats[cat];
        dominant = DM.BLOCKS.find((b) => b.cat === cat) || primary;
      }
    }
    const dustColor = dustColorFor(dominant);
    const debrisCount = Math.min(options.debris || 14, 50, tmpSamples.length);
    const debrisScale = options.debrisSize || (dominant.cat === "glass" ? 0.16 : dominant.cat === "leaf" ? 0.15 : 0.27);
    DM.effects.spawnDebris(tmpSamples, center, {
      count: debrisCount,
      size: debrisScale,
      power: options.power || 3.4
    });
    DM.effects.spawnDust(center, Math.min(26, 7 + Math.round(removed * 0.22)), dustColor, radius * 0.85, {
      size: dominant.cat === "leaf" ? 0.28 : 0.36,
      life: 0.55 + Math.min(0.6, removed * 0.01)
    });
    const soundKey = cats.glass ? "glass" : cats.metal ? "metal" : cats.wood ? "wood" : "break";
    DM.audio.play(soundKey, { pitch: 0.9 + Math.random() * 0.25 });
    return { removed, samples: tmpSamples.slice(), block: dominant, dustColor };
  };

  const restore = (center, radius, maxVoxels, options = {}) => {
    const hits = collectAround(center, radius, (x, y, z, id) => {
      const orig = world.original[world.index(x, y, z)];
      return id !== orig;
    });
    if (!hits.length) return { restored: 0 };
    const limit = Math.min(hits.length, maxVoxels || 60);
    let restored = 0;
    let block = null;
    for (let i = 0; i < limit; i++) {
      const hit = hits[i];
      const index = world.index(hit.x, hit.y, hit.z);
      const original = world.original[index];
      if (world.get(hit.x, hit.y, hit.z) === original) continue;
      if (world.set(hit.x, hit.y, hit.z, original)) {
        restored++;
        if (original !== 0) block = DM.BLOCKS[original];
      }
    }
    if (restored) {
      DM.effects.spawnDust(center, 12, 0x8dffc2, radius * 0.8, { size: 0.3, life: 0.8, vy: 1.2 });
      DM.audio.play("repair", { pitch: 1 + Math.random() * 0.15 });
    }
    return { restored, block };
  };

  /* 破坏点：射线命中后向内部偏移一点，避免只削掉表面一层 */
  const impactPoint = (hit, tool) => {
    const inset = Math.min(0.55, tool.radius * 0.35);
    return {
      x: hit.x + 0.5 + (hit.nx || 0) * -inset,
      y: hit.y + 0.5 + (hit.ny || 0) * -inset,
      z: hit.z + 0.5 + (hit.nz || 0) * -inset
    };
  };

  return { raycast, carve, restore, impactPoint, collectAround, dustColorFor };
})();
