/* ==========================================================================
   Chunk 网格化：隐藏面剔除 + 顶点 AO + 顶点色 + 每区块单网格
   ========================================================================== */
DM.mesher = (() => {
  const CS = DM.CONFIG.world.chunk;
  const world = DM.world;
  let group = null;
  let opaqueMat = null;
  let glassMat = null;
  let dirtyCount = 0;
  let triangles = 0;
  let chunkMeshes = 0;
  const blockColors = [];

  const FACES = [
    { n: [1, 0, 0], o: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1], shade: 0.9 },
    { n: [-1, 0, 0], o: [0, 0, 0], u: [0, 0, 1], v: [0, 1, 0], shade: 0.82 },
    { n: [0, 1, 0], o: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0], shade: 1.0 },
    { n: [0, -1, 0], o: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1], shade: 0.62 },
    { n: [0, 0, 1], o: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0], shade: 0.94 },
    { n: [0, 0, -1], o: [0, 0, 0], u: [0, 1, 0], v: [1, 0, 0], shade: 0.86 }
  ];

  const toLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

  const prepareColors = () => {
    blockColors.length = 0;
    for (const block of DM.BLOCKS) {
      const base = DM.util.hexToRgb(block.color);
      const top = DM.util.hexToRgb(block.top !== undefined ? block.top : block.color);
      blockColors.push({
        r: toLinear(base.r), g: toLinear(base.g), b: toLinear(base.b),
        tr: toLinear(top.r), tg: toLinear(top.g), tb: toLinear(top.b)
      });
    }
  };

  const init = (scene) => {
    prepareColors();
    opaqueMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.FrontSide
    });
    glassMat = new THREE.MeshLambertMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    group = new THREE.Group();
    group.name = "voxel-world";
    scene.add(group);
    return group;
  };

  const AO_FACTORS = [0.48, 0.66, 0.84, 1.0];

  const buildChunk = (chunk) => {
    const positions = [];
    const normals = [];
    const colors = [];
    const indices = [];
    const gPositions = [];
    const gNormals = [];
    const gColors = [];
    const gIndices = [];

    const startX = chunk.cx * CS;
    const startY = chunk.cy * CS;
    const startZ = chunk.cz * CS;
    let solidCount = 0;

    for (let ly = 0; ly < CS; ly++) {
      const y = startY + ly;
      if (y >= world.size.y) break;
      for (let lz = 0; lz < CS; lz++) {
        const z = startZ + lz;
        if (z >= world.size.z) break;
        for (let lx = 0; lx < CS; lx++) {
          const x = startX + lx;
          if (x >= world.size.x) break;
          const id = world.get(x, y, z);
          if (!id) continue;
          const block = DM.BLOCKS[id];
          if (!block.solid) continue;
          solidCount++;
          const col = blockColors[id];
          const tint = 0.95 + DM.util.hash(x, y, z) * 0.09;
          const transparent = block.transparent;
          const P = transparent ? gPositions : positions;
          const N = transparent ? gNormals : normals;
          const C = transparent ? gColors : colors;
          const I = transparent ? gIndices : indices;

          for (const face of FACES) {
            const nx = x + face.n[0], ny = y + face.n[1], nz = z + face.n[2];
            const neighbor = world.get(nx, ny, nz);
            if (neighbor !== 0) {
              const nb = DM.BLOCKS[neighbor];
              if (!nb.transparent) continue;
              if (transparent) continue;
            }
            const isTop = face.n[1] === 1;
            const baseR = (isTop ? col.tr : col.r) * face.shade * tint;
            const baseG = (isTop ? col.tg : col.g) * face.shade * tint;
            const baseB = (isTop ? col.tb : col.b) * face.shade * tint;
            const vertexStart = P.length / 3;

            for (let c = 0; c < 4; c++) {
              const cu = c === 1 || c === 2 ? 1 : 0;
              const cv = c === 2 || c === 3 ? 1 : 0;
              const px = x + face.o[0] + face.u[0] * cu + face.v[0] * cv;
              const py = y + face.o[1] + face.u[1] * cu + face.v[1] * cv;
              const pz = z + face.o[2] + face.u[2] * cu + face.v[2] * cv;
              P.push(px, py, pz);
              N.push(face.n[0], face.n[1], face.n[2]);

              let ao = 1;
              if (!transparent) {
                const du = cu ? 1 : -1;
                const dv = cv ? 1 : -1;
                const s1x = nx + face.u[0] * du, s1y = ny + face.u[1] * du, s1z = nz + face.u[2] * du;
                const s2x = nx + face.v[0] * dv, s2y = ny + face.v[1] * dv, s2z = nz + face.v[2] * dv;
                const cxx = s1x + face.v[0] * dv, cyy = s1y + face.v[1] * dv, czz = s1z + face.v[2] * dv;
                const s1 = world.isOpaque(s1x, s1y, s1z) ? 1 : 0;
                const s2 = world.isOpaque(s2x, s2y, s2z) ? 1 : 0;
                const cr = world.isOpaque(cxx, cyy, czz) ? 1 : 0;
                const level = s1 && s2 ? 0 : 3 - (s1 + s2 + cr);
                ao = AO_FACTORS[level];
              }
              C.push(baseR * ao, baseG * ao, baseB * ao);
            }
            I.push(vertexStart, vertexStart + 1, vertexStart + 2, vertexStart, vertexStart + 2, vertexStart + 3);
          }
        }
      }
    }

    chunk.solid = solidCount;

    // 释放旧网格
    if (chunk.mesh) {
      group.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
      chunk.mesh = null;
    }
    if (chunk.glassMesh) {
      group.remove(chunk.glassMesh);
      chunk.glassMesh.geometry.dispose();
      chunk.glassMesh = null;
    }

    const makeMesh = (pos, norm, colr, ind, material, castShadow) => {
      if (!ind.length) return null;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(pos), 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(norm), 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(new Float32Array(colr), 3));
      geometry.setIndex(ind);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      group.add(mesh);
      return mesh;
    };

    chunk.mesh = makeMesh(positions, normals, colors, indices, opaqueMat, true);
    chunk.glassMesh = makeMesh(gPositions, gNormals, gColors, gIndices, glassMat, false);
    chunk.dirty = false;
    world.clearDirty(chunk);
    return chunk;
  };

  const rebuildAllAsync = (onProgress) => new Promise((resolve) => {
    const chunks = world.getChunks();
    let index = 0;
    const step = () => {
      const start = performance.now();
      while (index < chunks.length && performance.now() - start < 14) {
        buildChunk(chunks[index]);
        index++;
      }
      onProgress && onProgress(index / chunks.length);
      if (index < chunks.length) requestAnimationFrame(step);
      else {
        recount();
        resolve();
      }
    };
    step();
  });

  const processQueue = (maxMs) => {
    let list = world.getDirty();
    if (!list.length) return 0;
    // 距离近的区块优先重建
    const cx = DM.player ? DM.player.pos.x : 64;
    const cz = DM.player ? DM.player.pos.z : 64;
    if (list.length > 6) {
      list.sort((a, b) => {
        const da = (a.cx * CS - cx) ** 2 + (a.cz * CS - cz) ** 2;
        const db = (b.cx * CS - cx) ** 2 + (b.cz * CS - cz) ** 2;
        return da - db;
      });
    }
    const start = performance.now();
    let rebuilt = 0;
    for (const chunk of list) {
      if (performance.now() - start > maxMs) break;
      buildChunk(chunk);
      rebuilt++;
    }
    if (rebuilt) recount();
    return rebuilt;
  };

  const recount = () => {
    let count = 0;
    let tris = 0;
    for (const chunk of world.getChunks()) {
      if (chunk.mesh) {
        count++;
        tris += chunk.mesh.geometry.index.count / 3;
      }
      if (chunk.glassMesh) {
        count++;
        tris += chunk.glassMesh.geometry.index.count / 3;
      }
    }
    chunkMeshes = count;
    triangles = tris;
    dirtyCount = world.getDirty().length;
  };

  const rebuildAllSync = () => {
    for (const chunk of world.getChunks()) buildChunk(chunk);
    recount();
  };

  return {
    init,
    buildChunk,
    rebuildAllAsync,
    rebuildAllSync,
    processQueue,
    recount,
    get dirty() { return world.getDirty().length; },
    get triangles() { return triangles; },
    get chunkMeshes() { return chunkMeshes; },
    get group() { return group; }
  };
})();
