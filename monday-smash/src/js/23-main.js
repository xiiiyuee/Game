/* ==========================================================================
   启动入口
   ========================================================================== */
(() => {
  const boot = () => {
    DM.game.boot().catch((error) => {
      console.error("[拆掉星期一] 启动失败", error);
      const text = document.getElementById("loadText");
      if (text) text.textContent = "启动失败：浏览器可能不支持 WebGL";
    });
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
