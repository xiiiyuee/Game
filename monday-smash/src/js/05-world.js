/* ==========================================================================
   体素世界：分块存储、编辑记录、原始快照与统计
   ========================================================================== */
DM.world = (() => {
  const size = DM.CONFIG.world;
  const cs = size.chunk;
  const cxCount = Math.ceil(size.x / cs);
  const cyCount = Math.ceil(size.y / cs);
  const czCount = Math.ceil(size.z / cs);
  const total = size.x * size.y * size.z;

  let data = null;
  let original = null;
  let edits = new Map();
  const chunks = new Map();
  const dirty = new Set();

  const stats = {
    initialAbove: 0,
    initialSolid: 0,
    netRemovedAbove: 0,
    removedTotal: 0,
    placedTotal: 0
  };

  const info = { mapType: "campus", seed: 0 };

  const idx = (x, y, z) => (y * size.z + z) * size.x + x;
  const inBounds = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < size.x && y < size.y && z < size.z;
  const chunkKey = (cx, cy, cz) => cx + "|" + cy + "|" + cz;

  const allocate = () => {
    if (!data) {
      data = new Uint8Array(total);
      original = new Uint8Array(total);
      for (let cy = 0; cy < cyCount; cy++) {
        for (let cz = 0; cz < czCount; cz++) {
          for (let cx = 0; cx < cxCount; cx++) {
            chunks.set(chunkKey(cx, cy, cz), { cx, cy, cz, mesh: null, glassMesh: null, dirty: true, solid: 0, faces: 0 });
          }
        }
      }
    }
    data.fill(0);
    original.fill(0);
    edits.clear();
    dirty.clear();
    for (const chunk of chunks.values()) {
      chunk.dirty = true;
      chunk.solid = 0;
      chunk.faces = 0;
    }
    stats.initialAbove = 0;
    stats.initialSolid = 0;
    stats.netRemovedAbove = 0;
    stats.removedTotal = 0;
    stats.placedTotal = 0;
  };

  const get = (x, y, z) => {
    if (!inBounds(x, y, z)) return 0;
    return data[idx(x, y, z)];
  };

  const isSolid = (x, y, z) => {
    if (x < 0 || z < 0 || x >= size.x || z >= size.z || y < 0) return y <= 8;
    if (y >= size.y) return false;
    return DM.BLOCKS[data[idx(x, y, z)]].solid;
  };

  const isOpaque = (x, y, z) => {
    if (!inBounds(x, y, z)) return false;
    const block = DM.BLOCKS[data[idx(x, y, z)]];
    return block.solid && !block.transparent;
  };

  const blockAt = (x, y, z) => DM.BLOCKS[get(x, y, z)];

  /* 生成期写入：不记录编辑、不刷新统计 */
  const put = (x, y, z, id) => {
    if (!inBounds(x, y, z)) return;
    data[idx(x, y, z)] = id;
  };

  const markChunk = (x, y, z) => {
    const cx = Math.floor(x / cs);
    const cy = Math.floor(y / cs);
    const cz = Math.floor(z / cs);
    const chunk = chunks.get(chunkKey(cx, cy, cz));
    if (chunk) {
      chunk.dirty = true;
      dirty.add(chunk);
    }
    const lx = x % cs, ly = y % cs, lz = z % cs;
    const neighbors = [];
    if (lx === 0) neighbors.push([cx - 1, cy, cz]);
    if (lx === cs - 1) neighbors.push([cx + 1, cy, cz]);
    if (ly === 0) neighbors.push([cx, cy - 1, cz]);
    if (ly === cs - 1) neighbors.push([cx, cy + 1, cz]);
    if (lz === 0) neighbors.push([cx, cy, cz - 1]);
    if (lz === cs - 1) neighbors.push([cx, cy, cz + 1]);
    for (const [nx, ny, nz] of neighbors) {
      const neighbor = chunks.get(chunkKey(nx, ny, nz));
      if (neighbor) {
        neighbor.dirty = true;
        dirty.add(neighbor);
      }
    }
  };

  /* 运行期写入：记录编辑与统计 */
  const set = (x, y, z, id, options = {}) => {
    if (!inBounds(x, y, z)) return false;
    const index = idx(x, y, z);
    const prev = data[index];
    if (prev === id) return false;
    const orig = original[index];
    const origAbove = orig !== 0 && y > DM.CONFIG.world.ground;
    const wasSolid = prev !== 0 && DM.BLOCKS[prev].solid;
    const nowSolid = id !== 0 && DM.BLOCKS[id].solid;

    if (wasSolid && !nowSolid) {
      stats.removedTotal++;
      if (origAbove) stats.netRemovedAbove++;
    }
    if (!wasSolid && nowSolid) {
      stats.placedTotal++;
      if (origAbove) stats.netRemovedAbove = Math.max(0, stats.netRemovedAbove - 1);
    }

    data[index] = id;

    if (options.record !== false) {
      if (id === orig) edits.delete(index);
      else edits.set(index, id);
    }
    if (options.dirty !== false) markChunk(x, y, z);
    return true;
  };

  const finalizeGeneration = () => {
    original.set(data);
    edits.clear();
    let above = 0;
    let solid = 0;
    const ground = DM.CONFIG.world.ground;
    for (let y = 0; y < size.y; y++) {
      const rowStart = y * size.z * size.x;
      for (let i = 0; i < size.z * size.x; i++) {
        const id = data[rowStart + i];
        if (!id) continue;
        if (DM.BLOCKS[id].solid) {
          solid++;
          if (y > ground) above++;
        }
      }
    }
    stats.initialAbove = above;
    stats.initialSolid = solid;
    stats.netRemovedAbove = 0;
    stats.removedTotal = 0;
    stats.placedTotal = 0;
    for (const chunk of chunks.values()) {
      chunk.dirty = true;
      dirty.add(chunk);
    }
  };

  const recomputeStats = () => {
    let netRemoved = 0;
    const ground = DM.CONFIG.world.ground;
    for (let y = ground + 1; y < size.y; y++) {
      const rowStart = y * size.z * size.x;
      for (let i = 0; i < size.z * size.x; i++) {
        const index = rowStart + i;
        if (original[index] !== 0 && data[index] === 0) netRemoved++;
      }
    }
    stats.netRemovedAbove = netRemoved;
    stats.removedTotal = netRemoved;
  };

  const applyEdits = (entries) => {
    data.set(original);
    edits.clear();
    if (Array.isArray(entries)) {
      for (const entry of entries) {
        if (!entry || entry.length < 2) continue;
        const [index, id] = entry;
        if (index < 0 || index >= total) continue;
        data[index] = id;
        if (id !== original[index]) edits.set(index, id);
      }
    }
    recomputeStats();
    for (const chunk of chunks.values()) {
      chunk.dirty = true;
      dirty.add(chunk);
    }
  };

  const serializeEdits = () => {
    const list = [];
    for (const [index, id] of edits) list.push([index, id]);
    return list;
  };

  const getChunks = () => Array.from(chunks.values());
  const getDirty = () => Array.from(dirty);
  const clearDirty = (chunk) => dirty.delete(chunk);

  const chunkAt = (x, y, z) => chunks.get(chunkKey(Math.floor(x / cs), Math.floor(y / cs), Math.floor(z / cs)));

  const rate = () => (stats.initialAbove > 0 ? (stats.netRemovedAbove / stats.initialAbove) * 100 : 0);

  const reset = (mapType, seed) => {
    allocate();
    info.mapType = mapType;
    info.seed = seed;
    DM.worldgen.generate(mapType, seed);
    finalizeGeneration();
  };

  const load = (mapType, seed, entries) => {
    allocate();
    info.mapType = mapType;
    info.seed = seed;
    DM.worldgen.generate(mapType, seed);
    finalizeGeneration();
    applyEdits(entries);
  };

  return {
    size,
    chunkSize: cs,
    info,
    stats,
    reset,
    load,
    put,
    get,
    set,
    isSolid,
    isOpaque,
    blockAt,
    getChunks,
    getDirty,
    clearDirty,
    chunkAt,
    markChunk,
    finalizeGeneration,
    serializeEdits,
    applyEdits,
    recomputeStats,
    rate,
    index: idx,
    inBounds,
    get data() { return data; },
    get original() { return original; },
    get edits() { return edits; }
  };
})();
