/* ==========================================================================
   输入：键鼠、指针锁定、滚轮、动作分发
   ========================================================================== */
DM.input = (() => {
  const keys = new Set();
  const moveVector = { forward: 0, right: 0 };
  const touchMove = { forward: 0, right: 0, active: false };
  let touchSprint = false;
  let jumpQueued = false;
  let firing = false;
  let canvas = null;
  let enabled = false;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;

  const isDown = (code) => {
    if (code === "ShiftLeft" || code === "ShiftRight") return keys.has(code) || touchSprint;
    return keys.has(code);
  };

  const consumeJump = () => {
    if (!jumpQueued) return false;
    jumpQueued = false;
    return true;
  };

  const updateMove = () => {
    if (touchMove.active) {
      moveVector.forward = touchMove.forward;
      moveVector.right = touchMove.right;
      return;
    }
    let forward = 0;
    let right = 0;
    if (keys.has("KeyW") || keys.has("ArrowUp")) forward += 1;
    if (keys.has("KeyS") || keys.has("ArrowDown")) forward -= 1;
    if (keys.has("KeyD") || keys.has("ArrowRight")) right += 1;
    if (keys.has("KeyA") || keys.has("ArrowLeft")) right -= 1;
    moveVector.forward = forward;
    moveVector.right = right;
  };

  /* 触屏入口：摇杆向量、跳跃、奔跑开关 */
  const setMove = (forward, right) => {
    touchMove.forward = forward;
    touchMove.right = right;
    touchMove.active = Math.hypot(forward, right) > 0.001;
  };

  const setSprint = (value) => {
    touchSprint = !!value;
  };

  const queueJump = () => {
    jumpQueued = true;
  };

  const lockPointer = () => {
    if (!canvas) return;
    if (DM.touch && DM.touch.active) return;
    if (document.pointerLockElement === canvas) return;
    try {
      const promise = canvas.requestPointerLock();
      if (promise && promise.catch) promise.catch(() => {});
    } catch (error) {
      // 无指针锁环境（例如自动化测试）下仍可运行
    }
  };

  const unlockPointer = () => {
    if (document.pointerLockElement) document.exitPointerLock();
  };

  const toggleView = () => {
    DM.state.view = DM.state.view === "fp" ? "tp" : "fp";
    DM.ui && DM.ui.refreshView();
    DM.audio.play("ui", { pitch: DM.state.view === "tp" ? 0.95 : 1.2 });
    DM.ui && DM.ui.toast(DM.state.view === "tp" ? "第三人称视角" : "第一人称视角");
  };

  const onKeyDown = (event) => {
    if (event.repeat) {
      if (["Space", "Tab", "KeyV"].includes(event.code)) event.preventDefault();
      return;
    }
    keys.add(event.code);
    const code = event.code;
    if (["Space", "Tab", "KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) {
      event.preventDefault();
    }
    if (DM.state.phase === "loading") return;

    if (code === "Escape") {
      if (DM.ui && DM.ui.isModalOpen()) {
        DM.ui.closeModal();
        return;
      }
      if (DM.state.phase === "playing") {
        DM.game.pause();
        unlockPointer();
      }
      return;
    }

    if (DM.state.phase !== "playing") return;

    if (code === "KeyV") {
      toggleView();
      return;
    }
    if (code === "Tab" || code === "KeyB") {
      DM.buildmode.toggle();
      return;
    }
    if (code === "Space") {
      jumpQueued = true;
      return;
    }
    if (code === "KeyZ" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      if (event.shiftKey) DM.buildmode.redo();
      else DM.buildmode.undo();
      return;
    }
    if (code === "KeyY" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      DM.buildmode.redo();
      return;
    }
    if (code === "KeyF") {
      DM.ui && DM.ui.toggleFpsPanel();
      return;
    }
    if (code === "F5") {
      event.preventDefault();
      DM.game.save(1);
      return;
    }

    if (code.startsWith("Digit")) {
      const num = Number(code.slice(5));
      const index = num === 0 ? 9 : num - 1;
      if (DM.state.buildMode) {
        if (index < DM.BUILD_PALETTE.length) DM.buildmode.select(index);
      } else if (index < DM.TOOLS.length) {
        DM.tools.setTool(index);
      }
      return;
    }
  };

  const onKeyUp = (event) => {
    keys.delete(event.code);
  };

  const onMouseMove = (event) => {
    if (DM.state.phase !== "playing") return;
    if (!enabled) return;
    const locked = document.pointerLockElement === canvas;
    if (!locked && !dragging) return;
    const dx = event.movementX || 0;
    const dy = event.movementY || 0;
    if (!dx && !dy) {
      lastX = event.clientX;
      lastY = event.clientY;
      return;
    }
    DM.player.look(dx, dy, DM.state.settings.sensitivity, DM.state.settings.invertY);
  };

  const onMouseDown = (event) => {
    if (DM.state.phase !== "playing") return;
    if (!document.pointerLockElement && event.target !== canvas) return;
    if (event.button === 0) {
      if (!document.pointerLockElement) {
        lockPointer();
        if (!enabled) return;
      }
      if (DM.state.buildMode) {
        DM.buildmode.place();
      } else {
        firing = true;
        DM.tools.fire();
      }
    } else if (event.button === 2) {
      if (DM.state.buildMode) {
        DM.buildmode.remove();
      } else if (!document.pointerLockElement) {
        // 指针锁不可用时的备用视角控制：按住右键拖动
        dragging = true;
        if (canvas) canvas.style.cursor = "none";
      }
    }
  };

  const onMouseUp = (event) => {
    if (event.button === 0) firing = false;
    if (event.button === 2 && dragging) {
      dragging = false;
      if (canvas) canvas.style.cursor = "";
    }
  };

  const onWheel = (event) => {
    if (DM.state.phase !== "playing") return;
    event.preventDefault();
    const dir = event.deltaY > 0 ? 1 : -1;
    if (DM.state.buildMode) {
      DM.buildmode.select(DM.state.paletteIndex + dir);
    } else {
      DM.tools.cycle(dir);
    }
  };

  const onPointerLockChange = () => {
    DM.state.pointerLocked = document.pointerLockElement === canvas;
    if (!DM.state.pointerLocked && DM.state.phase === "playing" && enabled) {
      DM.game.pause();
    }
  };

  const attach = (targetCanvas) => {
    canvas = targetCanvas;
    window.addEventListener("keydown", onKeyDown, { passive: false });
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("blur", () => {
      keys.clear();
      firing = false;
    });
    window.addEventListener("contextmenu", (event) => event.preventDefault());
    document.addEventListener("pointerlockchange", onPointerLockChange);
    document.addEventListener("pointerlockerror", () => {
      DM.ui && DM.ui.toast("鼠标锁定不可用：按住右键拖动也能转视角", 3000);
    });
  };

  const enable = (value) => {
    enabled = value;
    if (!value) {
      keys.clear();
      firing = false;
      touchMove.forward = 0;
      touchMove.right = 0;
      touchMove.active = false;
    }
  };

  const clear = () => {
    keys.clear();
    jumpQueued = false;
    firing = false;
    moveVector.forward = 0;
    moveVector.right = 0;
    touchMove.forward = 0;
    touchMove.right = 0;
    touchMove.active = false;
  };

  const look = (dx, dy) => {
    DM.player.look(dx, dy, DM.state.settings.sensitivity, DM.state.settings.invertY);
  };

  return {
    attach,
    enable,
    clear,
    lockPointer,
    unlockPointer,
    updateMove,
    isDown,
    consumeJump,
    queueJump,
    setMove,
    setSprint,
    toggleView,
    get moveVector() { return moveVector; },
    get firing() { return firing; },
    set firing(value) { firing = value; },
    look
  };
})();
