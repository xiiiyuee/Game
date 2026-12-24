/* ==========================================================================
   游戏主流程：渲染器、灯光、加载、状态机、主循环、存档入口与调试接口
   ========================================================================== */
DM.game = (() => {
  let renderer = null;
  let scene = null;
  let sun = null;
  let hemi = null;
  let fill = null;
  let canvas = null;
  let lastTime = 0;
  let fps = 60;
  let fpsFrames = 0;
  let fpsTime = 0;
  let orbitTime = 0;
  let starting = false;
  let menuCamera = null;
  let lastPitch = 0;
  let shadowTick = 0;

  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

  const initRenderer = () => {
    canvas = document.getElementById("game");
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
      alpha: false,
      stencil: false
    });
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.16;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.autoClear = false;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xbfe3ff);
    scene.fog = new THREE.Fog(0xdcefff, 55, 195);

    hemi = new THREE.HemisphereLight(0xe8f6ff, 0x7a9664, 1.15);
    scene.add(hemi);
    sun = new THREE.DirectionalLight(0xfff0cf, 2.85);
    sun.position.set(-6, 165, 24);
    sun.target.position.set(64, 10, 66);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -85;
    sun.shadow.camera.right = 85;
    sun.shadow.camera.top = 85;
    sun.shadow.camera.bottom = -85;
    sun.shadow.camera.near = 20;
    sun.shadow.camera.far = 420;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.035;
    sun.shadow.camera.updateProjectionMatrix();
    scene.add(sun);
    scene.add(sun.target);
    fill = new THREE.DirectionalLight(0xbcdcff, 0.55);
    fill.position.set(-80, 40, -60);
    scene.add(fill);
  };

  const initModules = () => {
    DM.materials.init(scene, DM.CONFIG.dust.cap);
    DM.mesher.init(scene);
    DM.effects.init(scene);
    DM.character.build(scene);
    DM.character.setVisible(false);
    DM.viewmodel.init();
    DM.tools.init(scene);
    DM.buildmode.init(scene);
    menuCamera = DM.cameraRig.init();
    DM.player.reset(DM.CONFIG.spawn);
    DM.input.attach(canvas);
    DM.ui.init();
    DM.touch.init();
    DM.tools.setTool(0, true);
    DM.character.setTool("punch");
    applySettings(Object.assign({}, DM.state.settings), false);
    DM.audio.setVolume(DM.state.settings.volume);
    resize();
    window.addEventListener("resize", resize);
  };

  const applySettings = (patch, persist = true) => {
    Object.assign(DM.state.settings, patch);
    const settings = DM.state.settings;
    const quality = DM.QUALITY[settings.quality] || DM.QUALITY.medium;
    if (renderer) {
      const dpr = Math.min(window.devicePixelRatio || 1, quality.pixelRatio);
      renderer.setPixelRatio(dpr);
      renderer.setSize(window.innerWidth, window.innerHeight, false);
      const shadows = settings.shadows && quality.shadows;
      renderer.shadowMap.enabled = shadows;
      renderer.shadowMap.needsUpdate = true;
      if (sun) {
        sun.castShadow = shadows;
        const size = quality.shadowSize;
        if (sun.shadow.mapSize.x !== size) {
          sun.shadow.mapSize.set(size, size);
          if (sun.shadow.map) {
            sun.shadow.map.dispose();
            sun.shadow.map = null;
          }
        }
      }
      if (scene && scene.fog) {
        scene.fog.near = quality.fog * 0.32;
        scene.fog.far = quality.fog;
      }
      const dust = DM.materials.dust;
      if (dust && dust.points.material.uniforms) {
        dust.points.material.uniforms.uPixelRatio.value = dpr;
      }
      const f = document.getElementById("fpsValue");
      if (f) f.style.visibility = settings.showFps ? "visible" : "hidden";
    }
    if (persist) DM.save.saveSettings(settings);
  };

  const resize = () => {
    const width = window.innerWidth;
    const height = window.innerHeight;
    if (renderer) renderer.setSize(width, height, false);
    DM.cameraRig.resize(width, height);
    DM.viewmodel.resize(width / height);
  };

  const generateWorld = async (mapType, seed, edits) => {
    DM.state.phase = "loading";
    DM.input.enable(false);
    DM.ui.hideHud();
    DM.ui.hideMenu();
    DM.ui.hidePause();
    DM.ui.showLoading(0.03, "正在打开校门…");
    await nextFrame();
    const t0 = performance.now();
    if (edits) DM.world.load(mapType, seed, edits);
    else DM.world.reset(mapType, seed);
    DM.state.mapType = mapType;
    DM.state.seed = seed;
    DM.ui.showLoading(0.16, `正在浇筑 ${DM.util.fmt(DM.world.stats.initialSolid)} 个方块…`);
    await nextFrame();
    await DM.mesher.rebuildAllAsync((progress) => {
      const label = progress < 0.45 ? "正在搭建教学楼与操场…" : progress < 0.8 ? "正在摆放课桌和树木…" : "正在合并体素区块…";
      DM.ui.showLoading(0.16 + progress * 0.8, label);
    });
    DM.effects.clear();
    DM.ui.showLoading(1, "准备就绪");
    await new Promise((resolve) => setTimeout(resolve, 60));
    return performance.now() - t0;
  };

  const beginPlay = (loaded) => {
    DM.ui.hideLoading();
    DM.ui.hideMenu();
    DM.ui.hidePause();
    DM.ui.showHud();
    DM.state.phase = "playing";
    DM.state.view = "fp";
    DM.state.buildMode = false;
    DM.input.enable(true);
    DM.input.clear();
    DM.buildmode.reset();
    DM.tools.reset();
    DM.tools.setTool(0, true);
    DM.ui.refreshToolbar();
    DM.ui.refreshMode();
    DM.ui.refreshView();
    DM.ui.refreshMenu();
    lastPitch = DM.player.pitch;
    if (!loaded) {
      DM.state.playTime = 0;
      DM.ui.toast(
        DM.touch.active ? "左下摇杆移动 · 右侧按钮开拆 · 滑动转视角" : "左键开拆 · Tab 切建造 · V 换视角",
        2600
      );
    } else {
      DM.ui.toast("存档已载入 · 继续拆", 2200);
    }
    DM.input.lockPointer();
  };

  const start = async (mapType) => {
    if (starting || DM.state.phase === "loading") return false;
    starting = true;
    DM.audio.unlock();
    DM.input.lockPointer();
    try {
      await generateWorld(mapType, mapType === "campus" ? 20261224 : 20261225);
      DM.player.reset(mapType === "campus" ? DM.CONFIG.spawn : { x: 64, y: 10, z: 64, yaw: 0 });
      DM.state.playTime = 0;
      beginPlay(false);
      return true;
    } catch (error) {
      console.error(error);
      DM.ui.showLoading(1, "生成失败，请刷新页面");
      return false;
    } finally {
      starting = false;
    }
  };

  const load = async (slot) => {
    if (starting || DM.state.phase === "loading") return false;
    const data = DM.save.read(slot);
    if (!data) {
      DM.ui.toast("这个槽位还没有存档");
      return false;
    }
    starting = true;
    DM.audio.unlock();
    DM.input.lockPointer();
    try {
      await generateWorld(data.mapType || "campus", data.seed || 20261224, data.edits || []);
      const spawn = data.player || DM.CONFIG.spawn;
      DM.player.reset({
        x: spawn.x,
        y: spawn.y,
        z: spawn.z,
        yaw: spawn.yaw || 0,
        pitch: spawn.pitch || 0
      });
      if (DM.player.collides()) DM.player.reset(DM.CONFIG.spawn);
      DM.state.playTime = data.playTime || 0;
      DM.state.mapType = data.mapType || "campus";
      DM.state.seed = data.seed || 20261224;
      DM.ui.hideLoading();
      beginPlay(true);
      DM.state.playTime = data.playTime || 0;
      return true;
    } catch (error) {
      console.error(error);
      DM.ui.toast("读取存档失败");
      return false;
    } finally {
      starting = false;
    }
  };

  const continueGame = () => {
    const latest = DM.save.latest();
    if (!latest) {
      DM.ui.toast("还没有本地存档");
      return false;
    }
    return load(latest.slot);
  };

  const save = (slot) => {
    if (DM.state.phase !== "playing" && DM.state.phase !== "paused") return false;
    const payload = {
      version: 1,
      mapType: DM.state.mapType,
      seed: DM.state.seed,
      edits: DM.world.serializeEdits(),
      player: {
        x: DM.player.pos.x,
        y: DM.player.pos.y,
        z: DM.player.pos.z,
        yaw: DM.player.yaw,
        pitch: DM.player.pitch
      },
      rate: DM.world.rate(),
      removed: DM.world.stats.removedTotal,
      playTime: DM.state.playTime,
      savedAt: Date.now()
    };
    const ok = DM.save.write(slot, payload);
    if (ok) {
      DM.ui.refreshMenu();
      DM.audio.play("ui", { pitch: 1.3 });
    }
    return ok;
  };

  const pause = () => {
    if (DM.state.phase !== "playing") return;
    DM.state.phase = "paused";
    DM.input.enable(false);
    DM.input.clear();
    DM.touch.resetStick();
    DM.input.unlockPointer();
    DM.ui.showPause();
  };

  const resume = () => {
    if (DM.state.phase !== "paused") return;
    DM.state.phase = "playing";
    DM.input.enable(true);
    DM.input.clear();
    DM.ui.hidePause();
    DM.ui.showHud();
    DM.input.lockPointer();
    DM.audio.play("ui", { pitch: 1.1 });
  };

  const resetWorld = async () => {
    if (starting) return;
    starting = true;
    try {
      await generateWorld(DM.state.mapType, DM.state.seed);
      DM.player.reset(DM.state.mapType === "campus" ? DM.CONFIG.spawn : { x: 64, y: 10, z: 64, yaw: 0 });
      DM.state.playTime = 0;
      DM.effects.clear();
      beginPlay(false);
      DM.ui.toast("世界已重置，又是一座完整的校园");
    } catch (error) {
      console.error(error);
    } finally {
      starting = false;
    }
  };

  const quitToMenu = () => {
    DM.state.phase = "menu";
    DM.input.enable(false);
    DM.input.clear();
    DM.touch.resetStick();
    DM.input.unlockPointer();
    DM.character.setVisible(false);
    DM.viewmodel.setVisible(false);
    DM.ui.hidePause();
    DM.ui.hideHud();
    DM.ui.showMenu();
    orbitTime = 0;
    DM.tools.reset();
    DM.buildmode.reset();
    DM.ui.refreshMenu();
  };

  const updateMenuCamera = (dt) => {
    if (!menuCamera) return;
    orbitTime += dt;
    const angle = orbitTime * 0.055 + 0.9;
    const radius = 66;
    const cam = menuCamera;
    cam.position.set(64 + Math.cos(angle) * radius, 34 + Math.sin(orbitTime * 0.22) * 4, 64 + Math.sin(angle) * radius);
    cam.lookAt(62, 12, 56);
    if (Math.abs(cam.fov - 62) > 0.1) {
      cam.fov = 62;
      cam.updateProjectionMatrix();
    }
    DM.character.setVisible(false);
    DM.viewmodel.setVisible(false);
  };

  const renderInfo = () => ({
    calls: renderer ? renderer.info.render.calls : 0,
    triangles: renderer ? renderer.info.render.triangles : 0
  });

  const render = () => {
    if (!renderer) return;
    // 阴影贴图隔帧更新，静态场景下可显著降低绘制开销
    shadowTick++;
    if (shadowTick % 2 === 0) renderer.shadowMap.needsUpdate = true;
    renderer.clear();
    renderer.render(scene, DM.cameraRig.camera);
    if (DM.state.phase === "playing" && !DM.state.buildMode && DM.cameraRig.blend < 0.45) {
      DM.viewmodel.render(renderer);
    }
  };

  const simulate = (dt, cameraDt) => {
    DM.input.updateMove();
    DM.player.update(dt);
    if (DM.input.firing) DM.tools.fire();
    DM.tools.update(dt);
    DM.effects.update(dt, DM.cameraRig.camera);
    DM.buildmode.update();
    DM.touch.update();
    DM.cameraRig.update(cameraDt);
    DM.character.update(dt);
    DM.viewmodel.update(cameraDt, { lastPitch });
    lastPitch = DM.player.pitch;
    DM.mesher.processQueue(4.5);
    DM.ui.update(cameraDt);
    DM.state.playTime += cameraDt;
  };

  const step = (frames = 1, dt = 1 / 60, renderEach = false) => {
    for (let i = 0; i < frames; i++) {
      DM.fx.update(dt);
      if (DM.state.phase === "playing") simulate(dt, dt);
      if (renderEach) render();
    }
    render();
    return DM.state.playTime;
  };

  const animate = (now) => {
    requestAnimationFrame(animate);
    const rawDt = Math.min(0.05, Math.max(0.0001, (now - lastTime) / 1000));
    lastTime = now;
    fpsFrames++;
    fpsTime += rawDt;
    if (fpsTime >= 0.35) {
      fps = fpsFrames / fpsTime;
      fpsFrames = 0;
      fpsTime = 0;
    }

    DM.fx.update(rawDt);

    if (DM.state.phase === "playing") {
      simulate(rawDt * DM.fx.timeScale, rawDt);
    } else if (DM.state.phase === "menu") {
      DM.input.updateMove();
      updateMenuCamera(rawDt);
      DM.effects.update(rawDt * 0.5, menuCamera);
      DM.mesher.processQueue(3);
    }

    render();
  };

  const boot = async () => {
    DM.state.settings = DM.save.loadSettings();
    initRenderer();
    initModules();
    DM.ui.showLoading(0.02, "正在打开校门…");
    await nextFrame();
    await generateWorld("campus", 20261224);
    DM.state.phase = "menu";
    DM.ui.hideLoading();
    DM.ui.showMenu();
    DM.ui.refreshMenu();
    lastTime = performance.now();
    requestAnimationFrame(animate);
    exposeDebugApi();
  };

  const exposeDebugApi = () => {
    window.__DM__ = {
      ready: true,
      version: DM.VERSION,
      get phase() { return DM.state.phase; },
      get state() { return DM.state; },
      get player() { return DM.player; },
      get world() { return DM.world; },
      get tools() { return DM.tools; },
      get mesher() { return DM.mesher; },
      get effects() { return DM.effects; },
      get build() { return DM.buildmode; },
      get cameraRig() { return DM.cameraRig; },
      get touch() { return DM.touch; },
      get input() { return DM.input; },
      get light() { return sun; },
      get renderer() { return renderer; },
      get fps() { return fps; },
      start,
      load,
      save,
      pause,
      resume,
      resetWorld,
      quitToMenu,
      continueGame,
      step,
      applySettings,
      look: (dx, dy) => DM.input.look(dx, dy),
      fire: () => DM.tools.fire(),
      teleport: (x, y, z) => {
        DM.player.state.pos.set(x, y, z);
        DM.player.state.vel.set(0, 0, 0);
        DM.player.state.onGround = false;
        DM.cameraRig.update(0.016);
        return { x, y, z };
      },
      destroyAt: (x, y, z, radius = 2, cap = 40) => DM.destruction.carve(
        { x: x + 0.5, y: y + 0.5, z: z + 0.5 }, radius, cap, { debris: 30, debrisSize: 0.25 }
      ),
      aimAt: (x, y, z) => {
        const eye = DM.player.eyePosition();
        const dx = x - eye.x;
        const dy = y - eye.y;
        const dz = z - eye.z;
        const len = Math.hypot(dx, dy, dz) || 1;
        DM.player.state.yaw = Math.atan2(-dx, -dz);
        DM.player.state.pitch = DM.util.clamp(Math.asin(dy / len), -1.45, 1.45);
      },
      toggleView: () => {
        DM.state.view = DM.state.view === "fp" ? "tp" : "fp";
        DM.ui.refreshView();
      },
      toggleBuild: () => DM.buildmode.toggle(),
      setTool: (index) => DM.tools.setTool(index),
      selectPalette: (index) => DM.buildmode.select(index),
      buildPlace: () => DM.buildmode.place(),
      buildRemove: () => DM.buildmode.remove(),
      undo: () => DM.buildmode.undo(),
      redo: () => DM.buildmode.redo(),
      blockAt: (x, y, z) => DM.world.get(x, y, z),
      rate: () => DM.world.rate(),
      renderInfo,
      stats: () => ({
        phase: DM.state.phase,
        view: DM.state.view,
        buildMode: DM.state.buildMode,
        tool: DM.tools.current().id,
        destroyed: DM.world.stats.removedTotal,
        netRemoved: DM.world.stats.netRemovedAbove,
        rate: DM.world.rate(),
        debris: DM.effects.active,
        chunks: DM.mesher.chunkMeshes,
        triangles: DM.mesher.triangles,
        calls: renderer ? renderer.info.render.calls : 0,
        fps,
        blend: DM.cameraRig.blend,
        onGround: DM.player.onGround,
        speed: DM.player.speed,
        quality: DM.state.settings.quality,
        shadows: DM.state.settings.shadows,
        pos: { x: DM.player.pos.x, y: DM.player.pos.y, z: DM.player.pos.z },
        undo: DM.buildmode.undoCount,
        redo: DM.buildmode.redoCount
      })
    };
  };

  return {
    boot,
    start,
    load,
    save,
    pause,
    resume,
    resetWorld,
    quitToMenu,
    continueGame,
    applySettings,
    renderInfo,
    step,
    get fps() { return fps; },
    get renderer() { return renderer; },
    get scene() { return scene; }
  };
})();
