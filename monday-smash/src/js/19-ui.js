/* ==========================================================================
   界面：主菜单、HUD、暂停、设置、存档、帮助、提示与反馈
   ========================================================================== */
DM.ui = (() => {
  const $ = (id) => document.getElementById(id);
  let els = {};
  let toastTimer = 0;
  let fpsPanelOpen = false;
  let dialogOkHandler = null;
  let slotEls = [];
  let paletteEls = [];
  let flashEl = null;
  let lastRate = -1;
  let lastFps = -1;

  const ICONS = {
    punch: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M13 23v-8a3 3 0 0 1 6 0v7"/><path d="M19 21v-9a3 3 0 0 1 6 0v9"/><path d="M25 21v-8a3 3 0 0 1 6 0v10"/>
      <path d="M31 24v-4a3 3 0 0 1 6 0v12c0 7-5 12-12 12h-2c-5 0-9-4-9-9v-8a3 3 0 0 1 6 0v5"/>
      <path d="M12 31h7"/></svg>`,
    rocket: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M17 30 10 37l1-8 5-5"/><path d="M16 26c-3-8 4-17 15-20 2 11-3 20-11 23z"/>
      <circle cx="27" cy="19" r="3"/><path d="M16 26l6 6"/><path d="M13 33l4 4"/><path d="M31 34l6 3-6 3"/></svg>`,
    hammer: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 30 9 39"/><path d="M8 40l4-1-3-3z"/><path d="M20 14l8-8 16 16-8 8z"/><path d="M26 20l-8 12 6 6 12-8"/><path d="M18 12l6 6"/></svg>`,
    laser: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M9 22h18l7 5v6H20l-4-3H9z"/><path d="M34 27h6"/><path d="M40 24v6"/><path d="M16 33v6h6"/><path d="M23 22l3-6h7"/></svg>`,
    repair: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
      <path d="M10 20h16l8 6v6H20l-4-3h-6z"/><path d="M34 26h6v8h-6"/><path d="M16 32v7h6"/><path d="M26 16l3-7 4 3 5-3 2 6"/><path d="M25 10l-2 5"/></svg>`
  };

  const formatDate = (timestamp) => {
    if (!timestamp) return "空存档";
    const d = new Date(timestamp);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const buildToolbar = () => {
    const bar = $("toolbar");
    if (!bar) return;
    bar.innerHTML = "";
    slotEls = DM.TOOLS.map((tool, index) => {
      const slot = document.createElement("button");
      slot.className = "slot";
      slot.dataset.tool = String(index);
      slot.type = "button";
      slot.innerHTML = `
        <span class="slot-key">${tool.key}</span>
        <span class="slot-icon">${ICONS[tool.id] || ICONS.punch}</span>
        <span class="slot-name">${tool.name}</span>
        <span class="slot-cd"></span>`;
      slot.addEventListener("click", () => {
        if (DM.state.phase === "playing" && !DM.state.buildMode) DM.tools.setTool(index);
      });
      bar.appendChild(slot);
      return { root: slot, cd: slot.querySelector(".slot-cd") };
    });
    refreshToolbar();
  };

  const refreshToolbar = () => {
    slotEls.forEach((slot, index) => {
      slot.root.classList.toggle("active", index === DM.state.toolIndex && !DM.state.buildMode);
    });
    const tool = DM.TOOLS[DM.state.toolIndex];
    if (tool) DM.util.setText($("toolTip"), `${tool.name} · ${tool.desc}`);
    refreshMode();
  };

  const buildPalette = () => {
    const palette = $("palette");
    if (!palette) return;
    palette.innerHTML = "";
    paletteEls = DM.BUILD_PALETTE.map((block, index) => {
      const item = document.createElement("button");
      item.className = "swatch";
      item.type = "button";
      item.dataset.index = String(index);
      const hex = "#" + block.color.toString(16).padStart(6, "0");
      item.innerHTML = `<span class="chip" style="background:${hex}"></span><span>${index < 9 ? index + 1 : index === 9 ? 0 : ""} ${block.name}</span>`;
      item.style.background = "rgba(255,255,255,0.03)";
      item.addEventListener("click", () => {
        if (DM.state.phase === "playing") DM.buildmode.select(index);
      });
      palette.appendChild(item);
      return item;
    });
    refreshBuildPalette();
  };

  const refreshBuildPalette = () => {
    paletteEls.forEach((item, index) => item.classList.toggle("active", index === DM.state.paletteIndex));
  };

  const refreshMode = () => {
    const pill = $("modePill");
    const text = $("modeText");
    const icon = $("modeIcon");
    const crosshair = $("crosshair");
    if (!pill) return;
    const building = DM.state.buildMode;
    pill.classList.toggle("build", building);
    DM.util.setText(text, building ? "建造模式" : "破坏模式");
    DM.util.setText(icon, building ? "建" : "拆");
    crosshair.classList.toggle("build", building);
    $("toolbar").classList.toggle("hidden", building);
    $("palette").classList.toggle("hidden", !building);
    $("buildHint").classList.toggle("hidden", !building);
    $("hudHints").classList.toggle("hidden", building);
    if (DM.viewmodel) DM.viewmodel.setVisible(!building && DM.cameraRig.blend < 0.45);
    if (DM.buildmode) DM.buildmode.refreshGhost();
  };

  const refreshView = () => {
    const badge = $("viewBadge");
    if (badge) {
      badge.textContent = DM.state.view === "tp" ? "第三人称" : "第一人称";
      badge.style.opacity = "0.55";
      clearTimeout(badge._timer);
      badge._timer = setTimeout(() => { badge.style.opacity = "0"; }, 1600);
    }
  };

  const toast = (message, duration = 1900) => {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), duration);
  };

  const hitmarker = () => {
    const el = $("hitmarker");
    if (!el) return;
    el.classList.remove("show");
    void el.offsetWidth;
    el.classList.add("show");
    const crosshair = $("crosshair");
    crosshair.classList.add("hit");
    clearTimeout(crosshair._timer);
    crosshair._timer = setTimeout(() => crosshair.classList.remove("hit"), 120);
  };

  const flashScreen = (color) => {
    if (!flashEl) return;
    flashEl.style.background = color;
    flashEl.style.transition = "none";
    flashEl.style.opacity = "1";
    requestAnimationFrame(() => {
      flashEl.style.transition = "opacity 0.32s ease";
      flashEl.style.opacity = "0";
    });
  };

  const showLoading = (progress, text) => {
    const loading = $("loading");
    if (loading) loading.classList.remove("hidden");
    const fill = $("loadFill");
    if (fill) fill.style.width = `${Math.round(progress * 100)}%`;
    if (text) DM.util.setText($("loadText"), text);
  };

  const hideLoading = () => $("loading") && $("loading").classList.add("hidden");

  const showMenu = () => {
    $("menu").classList.remove("hidden");
    $("hud").classList.add("hidden");
    $("pause").classList.add("hidden");
    refreshMenu();
  };

  const hideMenu = () => $("menu") && $("menu").classList.add("hidden");

  const showHud = () => $("hud").classList.remove("hidden");
  const hideHud = () => $("hud").classList.add("hidden");

  const refreshMenu = () => {
    const list = DM.save.list();
    const hasAny = list.some((entry) => entry.data);
    const latest = list.filter((entry) => entry.data).sort((a, b) => b.data.savedAt - a.data.savedAt)[0];
    const continueBtn = $("btnContinue");
    if (continueBtn) {
      continueBtn.classList.toggle("hidden", !hasAny);
      if (latest) DM.util.setText($("continueInfo"), `存档 ${latest.slot + 1} · ${formatDate(latest.data.savedAt)}`);
    }
    const stats = $("menuStats");
    if (stats) {
      stats.textContent = hasAny
        ? `${list.filter((e) => e.data).length} 个本地存档 · 单文件离线版`
        : "校园体素世界 · 单文件离线版";
    }
  };

  const showPause = () => {
    $("pause").classList.remove("hidden");
    $("hud").classList.add("hidden");
    refreshPauseStats();
  };

  const hidePause = () => {
    $("pause").classList.add("hidden");
    $("hud").classList.remove("hidden");
  };

  const refreshPauseStats = () => {
    const stats = DM.world.stats;
    DM.util.setText($("pauseDestroyed"), DM.util.fmt(stats.removedTotal));
    DM.util.setText($("pauseRate"), `${DM.world.rate().toFixed(2)}%`);
    DM.util.setText($("pausePlaytime"), DM.util.time(DM.state.playTime));
  };

  const openModal = (html) => {
    $("modalBody").innerHTML = html;
    $("modal").classList.remove("hidden");
  };

  const closeModal = () => {
    $("modal").classList.add("hidden");
    $("dialog").classList.add("hidden");
  };

  const isModalOpen = () => !$("modal").classList.contains("hidden") || !$("dialog").classList.contains("hidden");

  const settingsHtml = () => {
    const s = DM.state.settings;
    return `
      <h2>设置</h2>
      <p class="modal-sub">画质、手感与音量，修改后立即生效并自动保存。</p>
      <div class="settings-list">
        <div class="setting-row">
          <div><div class="setting-name">画质预设</div><div class="setting-desc">影响阴影、像素比与可见距离</div></div>
          <div class="setting-control">
            <div class="segmented" id="qualitySeg">
              ${Object.keys(DM.QUALITY).map((key) => `<button data-quality="${key}" class="${s.quality === key ? "active" : ""}">${DM.QUALITY[key].label}</button>`).join("")}
            </div>
          </div>
        </div>
        <div class="setting-row">
          <div><div class="setting-name">视野范围</div><div class="setting-desc">第一人称视角的视场角</div></div>
          <div class="setting-control">
            <input type="range" id="setFov" min="60" max="105" step="1" value="${s.fov}">
            <span class="range-value" id="fovValue">${s.fov}°</span>
          </div>
        </div>
        <div class="setting-row">
          <div><div class="setting-name">鼠标灵敏度</div><div class="setting-desc">调整视角转动速度</div></div>
          <div class="setting-control">
            <input type="range" id="setSens" min="0.2" max="2" step="0.05" value="${s.sensitivity}">
            <span class="range-value" id="sensValue">${s.sensitivity.toFixed(2)}×</span>
          </div>
        </div>
        <div class="setting-row">
          <div><div class="setting-name">音量</div><div class="setting-desc">合成音效与打击反馈</div></div>
          <div class="setting-control">
            <input type="range" id="setVolume" min="0" max="1" step="0.05" value="${s.volume}">
            <span class="range-value" id="volumeValue">${Math.round(s.volume * 100)}%</span>
          </div>
        </div>
        <div class="setting-row">
          <div><div class="setting-name">阴影</div><div class="setting-desc">关闭可明显提升帧率</div></div>
          <div class="setting-control"><button class="switch ${s.shadows ? "on" : ""}" id="setShadows"></button></div>
        </div>
        <div class="setting-row">
          <div><div class="setting-name">显示帧率</div><div class="setting-desc">右上角实时 FPS</div></div>
          <div class="setting-control"><button class="switch ${s.showFps ? "on" : ""}" id="setShowFps"></button></div>
        </div>
        <div class="setting-row">
          <div><div class="setting-name">反转 Y 轴</div><div class="setting-desc">适合习惯反向鼠标的玩家</div></div>
          <div class="setting-control"><button class="switch ${s.invertY ? "on" : ""}" id="setInvert"></button></div>
        </div>
      </div>
      <div class="settings-foot">
        <span>提示：按 F 可查看渲染统计</span>
        <button class="ghost-link" id="resetSettings">恢复默认设置</button>
      </div>`;
  };

  const bindSettings = () => {
    const seg = $("qualitySeg");
    if (seg) {
      seg.querySelectorAll("button").forEach((button) => {
        button.addEventListener("click", () => {
          DM.game.applySettings({ quality: button.dataset.quality });
          seg.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === button));
          DM.audio.play("ui");
        });
      });
    }
    const fov = $("setFov");
    if (fov) {
      fov.addEventListener("input", () => {
        const value = Number(fov.value);
        DM.util.setText($("fovValue"), `${value}°`);
        DM.game.applySettings({ fov: value });
      });
    }
    const sens = $("setSens");
    if (sens) {
      sens.addEventListener("input", () => {
        const value = Number(sens.value);
        DM.util.setText($("sensValue"), `${value.toFixed(2)}×`);
        DM.game.applySettings({ sensitivity: value });
      });
    }
    const volume = $("setVolume");
    if (volume) {
      volume.addEventListener("input", () => {
        const value = Number(volume.value);
        DM.util.setText($("volumeValue"), `${Math.round(value * 100)}%`);
        DM.game.applySettings({ volume: value });
      });
    }
    const bindSwitch = (id, key, after) => {
      const el = $(id);
      if (!el) return;
      el.addEventListener("click", () => {
        const next = !DM.state.settings[key];
        DM.game.applySettings({ [key]: next });
        el.classList.toggle("on", next);
        if (after) after(next);
        DM.audio.play("ui");
      });
    };
    bindSwitch("setShadows", "shadows");
    bindSwitch("setShowFps", "showFps", (value) => {
      $("fpsValue").style.visibility = value ? "visible" : "hidden";
    });
    bindSwitch("setInvert", "invertY");
    const reset = $("resetSettings");
    if (reset) {
      reset.addEventListener("click", () => {
        DM.game.applySettings(Object.assign({}, DM.DEFAULT_SETTINGS));
        openSettings();
        toast("已恢复默认设置");
      });
    }
  };

  const openSettings = () => {
    openModal(settingsHtml());
    bindSettings();
  };

  const openHelp = () => {
    const rows = [
      { keys: ["W", "A", "S", "D"], text: "移动", sub: "在校园里跑动、探索室内" },
      { keys: ["Space"], text: "跳跃", sub: "可以跳上花坛与课桌" },
      { keys: ["Shift"], text: "奔跑", sub: "按住提高移动速度" },
      { keys: ["V"], text: "切换视角", sub: "第一人称 / 第三人称平滑过渡" },
      { keys: ["鼠标"], text: "转动视角", sub: "三视角均可精准瞄准" },
      { keys: ["左键"], text: "使用道具 / 放置方块", sub: "按住可连续攻击" },
      { keys: ["右键"], text: "建造模式拆除", sub: "删除准星指向的方块" },
      { keys: ["Tab"], text: "建造 / 破坏模式", sub: "建造模式有网格预览" },
      { keys: ["1", "2", "3", "4", "5"], text: "切换道具", sub: "拳套 / 火箭 / 巨锤 / 激光 / 修复" },
      { keys: ["滚轮"], text: "切换道具或材质", sub: "建造模式下切换材质" },
      { keys: ["Ctrl", "Z"], text: "撤销建造", sub: "Ctrl+Shift+Z 重做" },
      { keys: ["Esc"], text: "暂停 / 关闭界面", sub: "暂停后可保存与设置" }
    ];
    openModal(`
      <h2>操作说明</h2>
      <p class="modal-sub">拆掉星期一 · 校园体素沙盒</p>
      <div class="help-grid">
        ${rows.map((row) => `
          <div class="help-item">
            <div class="help-keys">${row.keys.map((k) => `<kbd>${k}</kbd>`).join("")}</div>
            <div class="help-text">${row.text}<small>${row.sub}</small></div>
          </div>`).join("")}
      </div>
      <div class="help-tips">
        <b>玩法提示：</b>修复枪可以把被拆掉的校园恢复原样；建造模式可以自由搭积木；
        破坏率达到 100% 时，你基本上已经把周一拆完了。所有进度仅保存在本机浏览器。
      </div>
      ${DM.touch && DM.touch.active ? `
      <div class="help-tips">
        <b>手机 / 平板：</b>左下摇杆移动，屏幕任意空白处滑动转视角；右下按钮负责拆 / 放、跳跃、奔跑、切换视角与建造；
        建造模式下顶部是材质栏，另有撤销、重做与拆除按钮；顶部中央可暂停。
      </div>` : ""}`);
  };

  const openSaveModal = () => {
    const list = DM.save.list();
    openModal(`
      <h2>本地存档</h2>
      <p class="modal-sub">存档包含地图修改、拆除进度与玩家位置。共 3 个槽位。</p>
      <div class="slot-list">
        ${list.map((entry) => {
          const data = entry.data;
          const modeText = data ? (data.mapType === "campus" ? "校园地图" : "空白世界") : "空存档";
          const info = data
            ? `${modeText} · 破坏率 ${(data.rate || 0).toFixed(2)}% · ${formatDate(data.savedAt)}`
            : "点击保存，把现在的工地留下来";
          return `
            <div class="save-slot ${data ? "" : "empty"}">
              <div class="save-index">${entry.slot + 1}</div>
              <div class="save-info"><b>${modeText}</b><span>${info}</span></div>
              <div class="save-actions">
                <button class="mini-btn primary" data-save="${entry.slot}" ${DM.state.phase === "playing" || DM.state.phase === "paused" ? "" : "disabled"}>保存</button>
                <button class="mini-btn" data-load="${entry.slot}" ${data ? "" : "disabled"}>读取</button>
                <button class="mini-btn danger" data-delete="${entry.slot}" ${data ? "" : "disabled"}>删除</button>
              </div>
            </div>`;
        }).join("")}
      </div>
      <div class="settings-foot"><span>提示：F5 快速保存到 1 号槽位</span><span>数据保存在浏览器 localStorage</span></div>`);
    $("modalBody").querySelectorAll("[data-save]").forEach((button) => {
      button.addEventListener("click", () => {
        const slot = Number(button.dataset.save);
        if (DM.game.save(slot)) {
          openSaveModal();
          toast(`已保存到存档 ${slot + 1}`);
        }
      });
    });
    $("modalBody").querySelectorAll("[data-load]").forEach((button) => {
      button.addEventListener("click", () => {
        const slot = Number(button.dataset.load);
        closeModal();
        if (DM.game.load(slot)) toast(`已读取存档 ${slot + 1}`);
      });
    });
    $("modalBody").querySelectorAll("[data-delete]").forEach((button) => {
      button.addEventListener("click", () => {
        const slot = Number(button.dataset.delete);
        if (DM.save.remove(slot)) {
          openSaveModal();
          refreshMenu();
          toast(`已删除存档 ${slot + 1}`);
        }
      });
    });
  };

  const confirmDialog = (title, text, okLabel, onOk) => {
    DM.util.setText($("dialogTitle"), title);
    DM.util.setText($("dialogText"), text);
    const ok = $("dialogOk");
    ok.textContent = okLabel || "确认";
    dialogOkHandler = onOk;
    $("dialog").classList.remove("hidden");
  };

  const toggleFpsPanel = () => {
    fpsPanelOpen = !fpsPanelOpen;
    $("fpsPanel").classList.toggle("hidden", !fpsPanelOpen);
  };

  const update = (dt) => {
    if (DM.state.phase !== "playing") return;
    const stats = DM.world.stats;
    const rate = DM.world.rate();
    if (Math.abs(rate - lastRate) > 0.001 || lastRate < 0) {
      lastRate = rate;
      DM.util.setText($("rateValue"), rate.toFixed(2));
      const fill = $("rateFill");
      if (fill) fill.style.width = `${Math.min(100, rate * 19)}%`;
    }
    const fps = Math.round(DM.game.fps);
    if (fps !== lastFps) {
      lastFps = fps;
      DM.util.setText($("fpsValue"), String(fps));
    }
    const chunkInfo = $("chunkInfo");
    if (chunkInfo) DM.util.setText(chunkInfo, `${DM.mesher.chunkMeshes} 区块 · ${DM.util.fmt(stats.removedTotal)} 块`);
    slotEls.forEach((slot, index) => {
      const tool = DM.TOOLS[index];
      const left = DM.tools.cooldowns[index] || 0;
      const ratio = tool.cooldown > 0 ? left / tool.cooldown : 0;
      slot.cd.style.height = `${(ratio * 100).toFixed(1)}%`;
      slot.root.classList.toggle("active", index === DM.state.toolIndex && !DM.state.buildMode);
    });
    if (fpsPanelOpen) {
      const info = DM.game.renderInfo();
      $("fpsPanel").innerHTML = `
        <div class="row"><span>FPS</span><b>${fps}</b></div>
        <div class="row"><span>Draw Call</span><b>${info.calls}</b></div>
        <div class="row"><span>三角面</span><b>${DM.util.fmt(info.triangles)}</b></div>
        <div class="row"><span>活动碎片</span><b>${DM.effects.active} / ${DM.CONFIG.debris.cap}</b></div>
        <div class="row"><span>区块</span><b>${DM.mesher.chunkMeshes}</b></div>
        <div class="row"><span>待重建</span><b>${DM.mesher.dirty}</b></div>
        <div class="row"><span>坐标</span><b>${DM.player.pos.x.toFixed(1)}, ${DM.player.pos.y.toFixed(1)}, ${DM.player.pos.z.toFixed(1)}</b></div>`;
    }
    if (!document.getElementById("pause").classList.contains("hidden")) refreshPauseStats();
  };

  const init = () => {
    flashEl = document.createElement("div");
    flashEl.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:11;opacity:0;background:transparent;";
    document.body.appendChild(flashEl);

    buildToolbar();
    buildPalette();
    refreshView();

    if (DM.touch && DM.touch.active) {
      const tags = document.querySelector(".brand-tags");
      if (tags && !tags.querySelector(".touch-tag")) {
        const tag = document.createElement("span");
        tag.className = "touch-tag";
        tag.textContent = "手机触屏";
        tags.appendChild(tag);
      }
    }

    $("btnStart").addEventListener("click", () => DM.game.start("campus"));
    $("btnBlank").addEventListener("click", () => DM.game.start("flat"));
    $("btnContinue").addEventListener("click", () => DM.game.continueGame());
    $("btnMenuLoad").addEventListener("click", openSaveModal);
    $("btnHelp").addEventListener("click", openHelp);
    $("btnSettings").addEventListener("click", openSettings);
    $("btnResume").addEventListener("click", () => DM.game.resume());
    $("btnSave").addEventListener("click", openSaveModal);
    $("btnPauseLoad").addEventListener("click", openSaveModal);
    $("btnPauseSettings").addEventListener("click", openSettings);
    $("btnReset").addEventListener("click", () => {
      confirmDialog("重置世界", "会清除当前地图的所有建造与破坏，恢复成最初完整的校园。此操作不可撤销。", "确认重置", () => {
        DM.game.resetWorld();
        closeModal();
      });
    });
    $("btnQuit").addEventListener("click", () => DM.game.quitToMenu());
    $("modalClose").addEventListener("click", closeModal);
    $("modal").addEventListener("click", (event) => {
      if (event.target === $("modal")) closeModal();
    });
    $("dialogCancel").addEventListener("click", () => {
      $("dialog").classList.add("hidden");
      dialogOkHandler = null;
    });
    $("dialogOk").addEventListener("click", () => {
      const handler = dialogOkHandler;
      dialogOkHandler = null;
      $("dialog").classList.add("hidden");
      if (handler) handler();
    });
    $("fpsValue").style.visibility = DM.state.settings.showFps ? "visible" : "hidden";
  };

  return {
    init,
    update,
    showLoading,
    hideLoading,
    showMenu,
    hideMenu,
    showHud,
    hideHud,
    showPause,
    hidePause,
    refreshMenu,
    refreshToolbar,
    refreshBuildPalette,
    refreshMode,
    refreshView,
    toast,
    hitmarker,
    flashScreen,
    openSettings,
    openHelp,
    openSaveModal,
    closeModal,
    isModalOpen,
    toggleFpsPanel,
    confirmDialog
  };
})();
