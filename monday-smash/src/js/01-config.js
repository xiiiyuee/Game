/* ==========================================================================
   拆掉星期一 · 配置与数据表
   世界坐标：x 向东，y 向上，z 向南。方块 (x,y,z) 占据 [x,x+1] × [y,y+1]。
   ========================================================================== */
const DM = {};

DM.VERSION = "1.0.0";

DM.CONFIG = {
  world: { x: 128, y: 64, z: 128, chunk: 16, ground: 8 },
  player: {
    radius: 0.33,
    height: 1.8,
    eye: 1.62,
    walk: 4.9,
    run: 7.8,
    accel: 52,
    airAccel: 16,
    friction: 16,
    gravity: 30,
    jump: 9.7,
    step: 1.02,
    maxFall: 52
  },
  camera: {
    fovFp: 78,
    fovTp: 72,
    sensitivity: 0.0022,
    tpDist: 5.4,
    tpHeight: 0.4,
    tpPivot: 1.5,
    transition: 0.34
  },
  build: {
    reach: 9,
    undoLimit: 260
  },
  debris: { cap: 300 },
  dust: { cap: 420 },
  fog: 210,
  spawn: { x: 63.5, y: 9.25, z: 88, yaw: 0 }
};

/* 方块表：id 与数组下标一致 */
DM.BLOCKS = [
  { key: "air", name: "空气", color: 0x000000, solid: false, transparent: true, cat: "air", hardness: 0 }
];
DM.registerBlock = (def) => {
  def.id = DM.BLOCKS.length;
  def.solid = def.solid !== false;
  DM.BLOCKS.push(def);
  DM.BLOCK_BY_KEY[def.key] = def;
  return def;
};
DM.BLOCK_BY_KEY = {};

[
  { key: "grass", name: "草坪", color: 0x86cf57, top: 0x9adb68, cat: "soil", hardness: 1 },
  { key: "dirt", name: "泥土", color: 0x9a6a44, cat: "soil", hardness: 1 },
  { key: "stone", name: "石材", color: 0x9aa2ad, cat: "stone", hardness: 2.4 },
  { key: "concrete", name: "混凝土", color: 0xd8d2c4, cat: "concrete", hardness: 2.2 },
  { key: "wall", name: "教学楼墙", color: 0xf2e9d5, cat: "concrete", hardness: 2 },
  { key: "accent", name: "蓝灰饰面", color: 0x5f8fd8, cat: "concrete", hardness: 2 },
  { key: "roof", name: "红瓦", color: 0xc65a4f, cat: "stone", hardness: 2.2 },
  { key: "tile", name: "蓝瓦", color: 0x4f7fbd, cat: "stone", hardness: 2.2 },
  { key: "wood", name: "原木", color: 0xaa7542, cat: "wood", hardness: 1.4 },
  { key: "plank", name: "木板", color: 0xd9a45f, cat: "wood", hardness: 1.1 },
  { key: "glass", name: "玻璃", color: 0xa9e3f3, cat: "glass", hardness: 0.5, transparent: true },
  { key: "metal", name: "金属", color: 0xc4ccd6, cat: "metal", hardness: 2.6 },
  { key: "iron", name: "深色铁", color: 0x5b6674, cat: "metal", hardness: 2.8 },
  { key: "brick", name: "红砖", color: 0xc9785f, cat: "concrete", hardness: 2 },
  { key: "leaf", name: "树叶", color: 0x62c264, top: 0x76d06f, cat: "leaf", hardness: 0.6 },
  { key: "trunk", name: "树干", color: 0x8a5b34, cat: "wood", hardness: 1.6 },
  { key: "fabric", name: "布艺", color: 0x3f7fbf, cat: "fabric", hardness: 0.7 },
  { key: "bed", name: "床垫", color: 0xf4f0e4, cat: "fabric", hardness: 0.6 },
  { key: "blackboard", name: "黑板", color: 0x2f4a3e, cat: "stone", hardness: 1.8 },
  { key: "track", name: "塑胶跑道", color: 0xce5a48, cat: "concrete", hardness: 1.6 },
  { key: "field", name: "操场草地", color: 0x5cb56a, cat: "soil", hardness: 1 },
  { key: "line", name: "白线", color: 0xf7f6ee, cat: "concrete", hardness: 1 },
  { key: "counter", name: "料理台", color: 0xe3b175, cat: "wood", hardness: 1.2 },
  { key: "lamp", name: "灯罩", color: 0xffe38f, cat: "glass", hardness: 0.4, glow: true },
  { key: "flowerPink", name: "粉花", color: 0xf07ba0, cat: "leaf", hardness: 0.4 },
  { key: "flowerYellow", name: "黄花", color: 0xf5cf55, cat: "leaf", hardness: 0.4 },
  { key: "asphalt", name: "沥青", color: 0x6f7684, cat: "stone", hardness: 3 },
  { key: "hedge", name: "绿篱", color: 0x3f9a52, top: 0x4fae5f, cat: "leaf", hardness: 0.8 }
].forEach(DM.registerBlock);

DM.BLOCK_BY_KEY.air = DM.BLOCKS[0];

DM.BLOCK_NAMES = DM.BLOCKS.map((b) => b.name);
DM.id = (key) => DM.BLOCK_BY_KEY[key].id;

/* 建造模式材质栏 */
DM.BUILD_PALETTE = [
  "concrete", "wall", "stone", "brick", "wood", "plank",
  "glass", "metal", "accent", "leaf", "track", "lamp"
].map((key) => DM.BLOCK_BY_KEY[key]);

/* 道具表 */
DM.TOOLS = [
  {
    id: "punch",
    name: "超级拳套",
    short: "拳套",
    key: "1",
    desc: "近距离重拳 · 拆出小洞",
    cooldown: 0.3,
    range: 3.2,
    radius: 0.95,
    voxelCap: 10,
    debris: 10,
    shake: 0.2,
    hitstop: 0.03,
    kick: 0.55,
    color: 0xffc94d
  },
  {
    id: "rocket",
    name: "卡通火箭筒",
    short: "火箭",
    key: "2",
    desc: "范围爆炸 · 一发一个大洞",
    cooldown: 1.25,
    range: 80,
    radius: 3.2,
    voxelCap: 78,
    debris: 42,
    shake: 0.72,
    hitstop: 0.085,
    kick: 1,
    color: 0x7ed957
  },
  {
    id: "hammer",
    name: "巨型锤子",
    short: "巨锤",
    key: "3",
    desc: "大范围重击 · 灰尘最多",
    cooldown: 0.92,
    range: 4.4,
    radius: 2.2,
    voxelCap: 34,
    debris: 28,
    shake: 0.46,
    hitstop: 0.07,
    kick: 0.9,
    color: 0xff8a5b
  },
  {
    id: "laser",
    name: "激光枪",
    short: "激光",
    key: "4",
    desc: "高速穿透 · 切开一条缝",
    cooldown: 0.15,
    range: 44,
    radius: 0.8,
    voxelCap: 9,
    debris: 5,
    shake: 0.09,
    hitstop: 0.016,
    kick: 0.22,
    color: 0x6fe6ff
  },
  {
    id: "repair",
    name: "修复枪",
    short: "修复",
    key: "5",
    desc: "恢复被拆掉的校园建筑",
    cooldown: 0.2,
    range: 17,
    radius: 2.4,
    voxelCap: 90,
    debris: 0,
    shake: 0.05,
    hitstop: 0.01,
    kick: 0.16,
    heal: true,
    color: 0x8dffc2
  }
];

/* 画质预设 */
DM.QUALITY = {
  low: { label: "流畅", pixelRatio: 1, shadows: false, shadowSize: 512, antialias: false, dust: 160, fog: 150 },
  medium: { label: "均衡", pixelRatio: 1.5, shadows: true, shadowSize: 1024, antialias: true, dust: 300, fog: 195 },
  high: { label: "精致", pixelRatio: 2, shadows: true, shadowSize: 2048, antialias: true, dust: 420, fog: 235 }
};

DM.DEFAULT_SETTINGS = {
  quality: "medium",
  fov: 78,
  sensitivity: 1,
  volume: 0.7,
  showFps: true,
  showTips: true,
  invertY: false,
  shadows: true
};

/* 运行时状态 */
DM.state = {
  phase: "loading", // loading | menu | playing | paused
  mapType: "campus",
  seed: 20261224,
  view: "fp",
  buildMode: false,
  toolIndex: 0,
  paletteIndex: 0,
  pointerLocked: false,
  settings: Object.assign({}, DM.DEFAULT_SETTINGS),
  playStart: 0,
  playTime: 0,
  started: false
};

/* 音效键 → 合成参数（音效接口，后续可替换为采样文件） */
DM.SOUNDS = {
  click: { type: "click", freq: 620, dur: 0.06, gain: 0.18 },
  ui: { type: "click", freq: 880, dur: 0.05, gain: 0.12 },
  punch: { type: "thud", freq: 120, dur: 0.16, gain: 0.5 },
  hammer: { type: "thud", freq: 70, dur: 0.3, gain: 0.7 },
  rocket: { type: "boom", freq: 90, dur: 0.75, gain: 0.85 },
  laser: { type: "zap", freq: 1400, dur: 0.12, gain: 0.3 },
  repair: { type: "sparkle", freq: 900, dur: 0.18, gain: 0.3 },
  break: { type: "crack", freq: 240, dur: 0.16, gain: 0.36 },
  glass: { type: "crack", freq: 1500, dur: 0.22, gain: 0.32 },
  metal: { type: "clang", freq: 720, dur: 0.26, gain: 0.35 },
  wood: { type: "crack", freq: 320, dur: 0.14, gain: 0.3 },
  place: { type: "click", freq: 440, dur: 0.08, gain: 0.3 },
  remove: { type: "click", freq: 260, dur: 0.08, gain: 0.28 },
  jump: { type: "jump", freq: 320, dur: 0.12, gain: 0.16 },
  land: { type: "thud", freq: 90, dur: 0.12, gain: 0.2 },
  step: { type: "step", freq: 140, dur: 0.05, gain: 0.08 },
  error: { type: "click", freq: 180, dur: 0.16, gain: 0.2 }
};
