/* ==========================================================================
   建造模式：网格吸附预览、放置 / 拆除、材质选择、撤销与重做
   ========================================================================== */
DM.buildmode = (() => {
  let scene = null;
  let ghost = null;
  let ghostMat = null;
  let edges = null;
  let visible = false;
  let valid = false;
  let restoreView = null;
  const target = { x: 0, y: 0, z: 0, hit: null, block: null };
  const undoStack = [];
  const redoStack = [];
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();

  const init = (targetScene) => {
    scene = targetScene;
    const geometry = new THREE.BoxGeometry(1.001, 1.001, 1.001);
    ghostMat = new THREE.MeshBasicMaterial({
      color: 0x9fe8ff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false
    });
    ghost = new THREE.Mesh(geometry, ghostMat);
    ghost.visible = false;
    ghost.renderOrder = 5;
    scene.add(ghost);
    const edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    edges = new THREE.LineSegments(new THREE.EdgesGeometry(geometry), edgeMat);
    ghost.add(edges);
  };

  const currentBlock = () => DM.BUILD_PALETTE[DM.state.paletteIndex] || DM.BUILD_PALETTE[0];

  const wouldHitPlayer = (x, y, z) => {
    const p = DM.player.state.pos;
    const r = DM.player.radius;
    const height = DM.player.height;
    return (
      x + 1 > p.x - r && x < p.x + r &&
      y + 1 > p.y && y < p.y + height &&
      z + 1 > p.z - r && z < p.z + r
    );
  };

  const refreshGhost = () => {
    if (!DM.state.buildMode || DM.state.phase !== "playing") {
      ghost.visible = false;
      return;
    }
    DM.player.eyePosition(origin);
    DM.player.forward(dir);
    const hit = DM.destruction.raycast(origin, dir, DM.CONFIG.build.reach);
    target.hit = hit;
    if (!hit) {
      ghost.visible = false;
      valid = false;
      return;
    }
    const x = hit.x + hit.nx;
    const y = hit.y + hit.ny;
    const z = hit.z + hit.nz;
    target.x = x;
    target.y = y;
    target.z = z;
    target.block = currentBlock();
    const inside = DM.world.inBounds(x, y, z);
    const empty = inside && DM.world.get(x, y, z) === 0;
    valid = empty && !wouldHitPlayer(x, y, z);
    ghost.visible = true;
    ghost.position.set(x + 0.5, y + 0.5, z + 0.5);
    ghostMat.color.setHex(valid ? target.block.color : 0xff5f5f);
    ghostMat.opacity = 0.36 + Math.sin(performance.now() * 0.006) * 0.08;
    edges.material.color.setHex(valid ? 0xffffff : 0xffb3b3);
  };

  const update = () => {
    refreshGhost();
  };

  const pushUndo = (x, y, z, from, to) => {
    undoStack.push({ x, y, z, from, to });
    if (undoStack.length > DM.CONFIG.build.undoLimit) undoStack.shift();
    redoStack.length = 0;
  };

  const canPlace = (x, y, z) => {
    if (!DM.world.inBounds(x, y, z)) return false;
    if (DM.world.get(x, y, z) !== 0) return false;
    return !wouldHitPlayer(x, y, z);
  };

  const place = () => {
    if (!DM.state.buildMode) return null;
    refreshGhost();
    if (!target.hit || !valid) {
      if (target.hit && !valid && wouldHitPlayer(target.x, target.y, target.z)) {
        DM.ui && DM.ui.toast("这里会卡住自己");
      }
      return null;
    }
    const block = currentBlock();
    const { x, y, z } = target;
    if (!canPlace(x, y, z)) return null;
    if (DM.world.set(x, y, z, block.id)) {
      pushUndo(x, y, z, 0, block.id);
      DM.audio.play("place", { pitch: 0.9 + Math.random() * 0.2 });
      DM.effects.spawnDust({ x: x + 0.5, y: y + 0.5, z: z + 0.5 }, 5, DM.util.mixHex(block.color, 0xffffff, 0.45), 0.7, {
        size: 0.22,
        life: 0.4
      });
      DM.ui && DM.ui.refreshBuildPalette();
      return { placed: true, x, y, z, id: block.id };
    }
    return null;
  };

  const remove = () => {
    if (!DM.state.buildMode) return null;
    refreshGhost();
    if (!target.hit) return null;
    const { x, y, z } = target.hit;
    const id = DM.world.get(x, y, z);
    if (!id) return null;
    const center = { x: x + 0.5, y: y + 0.5, z: z + 0.5 };
    if (DM.world.set(x, y, z, 0)) {
      pushUndo(x, y, z, id, 0);
      DM.effects.spawnDebris([{ x: center.x, y: center.y, z: center.z, color: DM.BLOCKS[id].color }], center, {
        count: 5,
        size: 0.22,
        power: 3
      });
      DM.effects.spawnDust(center, 5, DM.util.mixHex(DM.BLOCKS[id].color, 0xffffff, 0.4), 0.5, { size: 0.25, life: 0.4 });
      DM.audio.play("remove", { pitch: 0.9 + Math.random() * 0.2 });
      return { removed: true, x, y, z, id };
    }
    return null;
  };

  const applyEntry = (entry, useTo) => {
    const id = useTo ? entry.to : entry.from;
    if (DM.world.set(entry.x, entry.y, entry.z, id)) {
      DM.audio.play(useTo ? "place" : "remove", { gain: 0.6 });
      return true;
    }
    return false;
  };

  const undo = () => {
    const entry = undoStack.pop();
    if (!entry) {
      DM.ui && DM.ui.toast("没有可撤销的操作");
      return false;
    }
    if (applyEntry(entry, false)) {
      redoStack.push(entry);
      return true;
    }
    return false;
  };

  const redo = () => {
    const entry = redoStack.pop();
    if (!entry) {
      DM.ui && DM.ui.toast("没有可重做的操作");
      return false;
    }
    if (applyEntry(entry, true)) {
      undoStack.push(entry);
      return true;
    }
    return false;
  };

  const select = (index) => {
    const count = DM.BUILD_PALETTE.length;
    DM.state.paletteIndex = ((index % count) + count) % count;
    DM.ui && DM.ui.refreshBuildPalette();
    DM.audio.play("ui", { pitch: 1.2 });
    return currentBlock();
  };

  const toggle = (force) => {
    const next = force === undefined ? !DM.state.buildMode : force;
    if (next === DM.state.buildMode) return next;
    if (next) {
      if (DM.state.view !== "fp") {
        restoreView = DM.state.view;
        DM.state.view = "fp";
      }
    } else if (restoreView) {
      DM.state.view = restoreView;
      restoreView = null;
    }
    DM.state.buildMode = next;
    ghost.visible = false;
    if (next) DM.viewmodel.setVisible(false);
    DM.ui && DM.ui.refreshMode();
    DM.ui && DM.ui.refreshView();
    DM.audio.play("ui", { pitch: next ? 1.35 : 0.9 });
    return next;
  };

  const clearHistory = () => {
    undoStack.length = 0;
    redoStack.length = 0;
  };

  const reset = () => {
    DM.state.buildMode = false;
    restoreView = null;
    ghost.visible = false;
    clearHistory();
  };

  return {
    init,
    update,
    place,
    remove,
    undo,
    redo,
    select,
    toggle,
    reset,
    clearHistory,
    refreshGhost,
    currentBlock,
    get ghost() { return ghost; },
    get undoCount() { return undoStack.length; },
    get redoCount() { return redoStack.length; }
  };
})();
