/* ==========================================================================
   触屏操作：左下虚拟摇杆、滑动转视角、右下动作按钮与移动端 HUD 布局
   仅在粗指针设备或 ?touch=1 时启用，桌面键鼠路径不受影响。
   ========================================================================== */
DM.touch = (() => {
  const coarse = (() => {
    try {
      return window.matchMedia("(pointer: coarse)").matches && window.matchMedia("(hover: none)").matches;
    } catch (error) {
      return "ontouchstart" in window;
    }
  })();
  const forced = (() => {
    const query = location.search || "";
    if (/(?:\?|&)touch=1/.test(query)) return true;
    if (/(?:\?|&)touch=0/.test(query)) return false;
    return null;
  })();
  const active = forced === null
    ? coarse && (navigator.maxTouchPoints || 0) > 0
    : forced;

  let root = null;
  let canvas = null;
  let knob = null;
  let fireBtn = null;
  let fireLabel = null;
  let cdEl = null;
  let toolName = null;
  let sprintBtn = null;
  let lastBuild = null;
  let lastTool = null;

  let stickId = null;
  let originX = 0;
  let originY = 0;
  const stickRadius = 46;

  let lookId = null;
  let lookX = 0;
  let lookY = 0;
  let fireId = null;

  let sprint = false;

  const playing = () => DM.state.phase === "playing";

  const bindButton = (el, onDown, onUp) => {
    el.addEventListener("pointerdown", (event) => {
      if (!playing()) return;
      event.preventDefault();
      event.stopPropagation();
      try {
        el.setPointerCapture(event.pointerId);
      } catch (error) {
        /* 部分浏览器不支持对合成指针捕获 */
      }
      el.classList.add("pressed");
      if (onDown) onDown(event, el);
    });
    const release = (event) => {
      el.classList.remove("pressed");
      if (onUp) onUp(event, el);
    };
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", release);
  };

  const resetStick = () => {
    stickId = null;
    if (knob) knob.style.transform = "translate(0px, 0px)";
    if (DM.input) DM.input.setMove(0, 0);
  };

  const updateStick = (x, y) => {
    let dx = x - originX;
    let dy = y - originY;
    const length = Math.hypot(dx, dy);
    if (length > stickRadius) {
      dx = (dx / length) * stickRadius;
      dy = (dy / length) * stickRadius;
    }
    if (knob) knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    DM.input.setMove(-dy / stickRadius, dx / stickRadius);
  };

  const onStickDown = (event) => {
    if (!playing() || stickId !== null) return;
    event.preventDefault();
    event.stopPropagation();
    stickId = event.pointerId;
    const rect = root.querySelector(".touch-stick").getBoundingClientRect();
    originX = rect.left + rect.width / 2;
    originY = rect.top + rect.height / 2;
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch (error) {
      /* ignore */
    }
    updateStick(event.clientX, event.clientY);
  };

  const onStickMove = (event) => {
    if (event.pointerId !== stickId) return;
    event.preventDefault();
    updateStick(event.clientX, event.clientY);
  };

  const onStickEnd = (event) => {
    if (event.pointerId !== stickId) return;
    resetStick();
  };

  const onLookDown = (event) => {
    if (!playing() || event.pointerType === "mouse" || lookId !== null) return;
    event.preventDefault();
    lookId = event.pointerId;
    lookX = event.clientX;
    lookY = event.clientY;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      /* ignore */
    }
  };

  const onLookMove = (event) => {
    if (event.pointerId !== lookId) return;
    const dx = event.clientX - lookX;
    const dy = event.clientY - lookY;
    lookX = event.clientX;
    lookY = event.clientY;
    // 手指滑动比鼠标移动更粗糙，给一个固定倍率
    DM.input.look(dx * 1.9, dy * 1.9);
  };

  const onLookEnd = (event) => {
    if (event.pointerId === lookId) lookId = null;
  };

  const toggleSprint = () => {
    sprint = !sprint;
    DM.input.setSprint(sprint);
    if (sprintBtn) sprintBtn.classList.toggle("on", sprint);
  };

  const buildDom = () => {
    const hud = document.getElementById("hud");
    if (!hud) return;
    root = document.createElement("div");
    root.className = "touch-ui";
    root.innerHTML = `
      <button class="touch-pause" data-act="pause" type="button" aria-label="暂停">❙❙</button>
      <div class="touch-stick">
        <div class="stick-base"></div>
        <div class="stick-knob"></div>
      </div>
      <button class="touch-tool" data-act="tool" type="button">
        <span class="tt-key">换</span><span class="tt-name">超级拳套</span>
      </button>
      <div class="touch-actions">
        <div class="touch-row">
          <button class="touch-btn mini build-only" data-act="undo" type="button">撤销</button>
          <button class="touch-btn mini build-only" data-act="redo" type="button">重做</button>
          <button class="touch-btn mini build-only" data-act="remove" type="button">拆除</button>
          <button class="touch-btn mini" data-act="build" type="button">建造</button>
          <button class="touch-btn mini" data-act="view" type="button">视角</button>
          <button class="touch-btn mini" data-act="sprint" type="button">奔跑</button>
        </div>
        <div class="touch-row main">
          <button class="touch-btn jump" data-act="jump" type="button">跳跃</button>
          <button class="touch-btn fire" data-act="fire" type="button">
            <span class="fire-label">拆</span><i class="fire-cd"></i>
          </button>
        </div>
      </div>`;
    hud.appendChild(root);

    knob = root.querySelector(".stick-knob");
    fireBtn = root.querySelector('[data-act="fire"]');
    fireLabel = root.querySelector(".fire-label");
    cdEl = root.querySelector(".fire-cd");
    toolName = root.querySelector(".tt-name");
    sprintBtn = root.querySelector('[data-act="sprint"]');

    bindButton(root.querySelector('[data-act="pause"]'), () => DM.game.pause());
    bindButton(root.querySelector('[data-act="tool"]'), () => {
      if (!DM.state.buildMode) DM.tools.cycle(1);
    });
    bindButton(root.querySelector('[data-act="jump"]'), () => DM.input.queueJump());
    bindButton(root.querySelector('[data-act="build"]'), () => DM.buildmode.toggle());
    bindButton(root.querySelector('[data-act="view"]'), () => DM.input.toggleView());
    bindButton(root.querySelector('[data-act="sprint"]'), toggleSprint);
    bindButton(root.querySelector('[data-act="undo"]'), () => DM.buildmode.undo());
    bindButton(root.querySelector('[data-act="redo"]'), () => DM.buildmode.redo());
    bindButton(root.querySelector('[data-act="remove"]'), () => DM.buildmode.remove());
    bindButton(
      fireBtn,
      (event) => {
        fireId = event.pointerId;
        if (DM.state.buildMode) DM.buildmode.place();
        else DM.input.firing = true;
      },
      (event) => {
        if (event.pointerId === fireId) fireId = null;
        DM.input.firing = false;
      }
    );

    // 手指滑出按钮或被系统手势打断时，避免持续开火
    window.addEventListener("pointerup", (event) => {
      if (event.pointerId === fireId) {
        fireId = null;
        DM.input.firing = false;
      }
    });
    window.addEventListener("pointercancel", (event) => {
      if (event.pointerId === fireId) {
        fireId = null;
        DM.input.firing = false;
      }
    });

    const stickEl = root.querySelector(".touch-stick");
    stickEl.addEventListener("pointerdown", onStickDown);
    stickEl.addEventListener("pointermove", onStickMove);
    stickEl.addEventListener("pointerup", onStickEnd);
    stickEl.addEventListener("pointercancel", onStickEnd);
    stickEl.addEventListener("lostpointercapture", resetStick);

    canvas = document.getElementById("game");
    if (canvas) {
      canvas.addEventListener("pointerdown", onLookDown);
      canvas.addEventListener("pointermove", onLookMove);
      canvas.addEventListener("pointerup", onLookEnd);
      canvas.addEventListener("pointercancel", onLookEnd);
      canvas.addEventListener("lostpointercapture", onLookEnd);
    }
  };

  const init = () => {
    if (!active) return;
    document.body.classList.add("touch");
    buildDom();
    // 触屏设备默认走流畅档，避免手机发热掉帧；已有设置则尊重玩家选择
    let stored = false;
    try {
      stored = !!localStorage.getItem("demolish_monday_settings_v1");
    } catch (error) {
      stored = false;
    }
    if (!stored) {
      DM.state.settings.quality = "low";
      DM.state.settings.shadows = false;
    }
  };

  const update = () => {
    if (!active || !root) return;
    const building = DM.state.buildMode;
    if (building !== lastBuild) {
      lastBuild = building;
      root.classList.toggle("building", building);
      if (fireLabel) fireLabel.textContent = building ? "放置" : "拆";
    }
    const tool = DM.TOOLS[DM.state.toolIndex];
    if (tool && tool !== lastTool) {
      lastTool = tool;
      if (toolName) toolName.textContent = tool.name;
    }
    if (cdEl) {
      const ratio = DM.tools.cooldownRatio;
      cdEl.style.height = `${(ratio * 100).toFixed(0)}%`;
    }
  };

  return {
    active,
    init,
    update,
    resetStick,
    get sprint() { return sprint; }
  };
})();
