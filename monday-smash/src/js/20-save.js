/* ==========================================================================
   本地存档：地图修改记录、玩家位置、设置。localStorage 持久化。
   ========================================================================== */
DM.save = (() => {
  const SAVE_KEY = "demolish_monday_saves_v1";
  const SETTINGS_KEY = "demolish_monday_settings_v1";
  const SLOTS = 3;
  let cache = null;

  const readAll = () => {
    if (cache) return cache;
    cache = { version: 1, slots: new Array(SLOTS).fill(null) };
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.slots)) {
          for (let i = 0; i < SLOTS; i++) cache.slots[i] = parsed.slots[i] || null;
        }
      }
    } catch (error) {
      cache = { version: 1, slots: new Array(SLOTS).fill(null) };
    }
    return cache;
  };

  const persist = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(readAll()));
      return true;
    } catch (error) {
      DM.ui && DM.ui.toast("本地存储空间不足，保存失败");
      return false;
    }
  };

  const list = () => {
    const data = readAll();
    return data.slots.map((entry, slot) => ({ slot, data: entry }));
  };

  const write = (slot, payload) => {
    if (slot < 0 || slot >= SLOTS) return false;
    const data = readAll();
    data.slots[slot] = payload;
    return persist();
  };

  const read = (slot) => {
    const data = readAll();
    return data.slots[slot] || null;
  };

  const remove = (slot) => {
    if (slot < 0 || slot >= SLOTS) return false;
    const data = readAll();
    data.slots[slot] = null;
    return persist();
  };

  const latest = () => {
    const entries = list().filter((entry) => entry.data);
    if (!entries.length) return null;
    entries.sort((a, b) => (b.data.savedAt || 0) - (a.data.savedAt || 0));
    return entries[0];
  };

  const loadSettings = () => {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return Object.assign({}, DM.DEFAULT_SETTINGS);
      const parsed = JSON.parse(raw);
      return Object.assign({}, DM.DEFAULT_SETTINGS, parsed || {});
    } catch (error) {
      return Object.assign({}, DM.DEFAULT_SETTINGS);
    }
  };

  const saveSettings = (settings) => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      return true;
    } catch (error) {
      return false;
    }
  };

  return { list, write, read, remove, latest, loadSettings, saveSettings, SLOTS };
})();
