/* ==========================================================================
   程序化校园生成：教学楼、食堂、宿舍、操场、校门、树木与室内家具
   ========================================================================== */
DM.worldgen = (() => {
  const W = DM.world;
  const size = DM.CONFIG.world;
  const G = size.ground;
  const ID = (key) => DM.BLOCK_BY_KEY[key].id;
  let rng = Math.random;
  let putCount = 0;

  const put = (x, y, z, key) => {
    if (typeof key === "string") key = ID(key);
    if (key === 0) {
      W.put(Math.floor(x), Math.floor(y), Math.floor(z), 0);
      return;
    }
    W.put(Math.floor(x), Math.floor(y), Math.floor(z), key);
    putCount++;
  };

  const box = (x1, y1, z1, x2, y2, z2, key) => {
    const ax = Math.min(x1, x2), bx = Math.max(x1, x2);
    const ay = Math.min(y1, y2), by = Math.max(y1, y2);
    const az = Math.min(z1, z2), bz = Math.max(z1, z2);
    for (let y = ay; y <= by; y++) {
      for (let z = az; z <= bz; z++) {
        for (let x = ax; x <= bx; x++) put(x, y, z, key);
      }
    }
  };

  const hollow = (x1, y1, z1, x2, y2, z2, key) => {
    const ax = Math.min(x1, x2), bx = Math.max(x1, x2);
    const ay = Math.min(y1, y2), by = Math.max(y1, y2);
    const az = Math.min(z1, z2), bz = Math.max(z1, z2);
    for (let y = ay; y <= by; y++) {
      for (let z = az; z <= bz; z++) {
        for (let x = ax; x <= bx; x++) {
          if (x === ax || x === bx || y === ay || y === by || z === az || z === bz) put(x, y, z, key);
        }
      }
    }
  };

  const path = (x1, z1, x2, z2, key) => {
    for (let z = Math.min(z1, z2); z <= Math.max(z1, z2); z++) {
      for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) put(x, G, z, key);
    }
  };

  const tree = (x, z, variant = 0) => {
    const height = 4 + Math.floor(rng() * 3);
    for (let i = 0; i < height; i++) put(x, 9 + i, z, "trunk");
    const cy = 9 + height;
    const radius = 2.1 + rng() * 0.9;
    const leafKey = variant === 2 ? "leaf" : variant === 1 ? "hedge" : "leaf";
    for (let dy = -2; dy <= 3; dy++) {
      for (let dz = -3; dz <= 3; dz++) {
        for (let dx = -3; dx <= 3; dx++) {
          const dist = (dx * dx) / (radius * radius) + (dy * dy) / (radius * radius * 0.72) + (dz * dz) / (radius * radius);
          if (dist > 1) continue;
          if (rng() < 0.16) continue;
          const px = x + dx, py = cy + dy, pz = z + dz;
          if (W.get(px, py, pz) !== 0) continue;
          put(px, py, pz, leafKey);
          if (variant === 0 && dy > 1 && rng() < 0.16) {
            put(px, py, pz, rng() < 0.5 ? "flowerPink" : "flowerYellow");
          }
        }
      }
    }
    // 树下草丛
    for (let i = 0; i < 5; i++) {
      const px = x + Math.round((rng() - 0.5) * 4);
      const pz = z + Math.round((rng() - 0.5) * 4);
      if (W.get(px, G, pz) === ID("grass")) put(px, G, pz, rng() < 0.4 ? "flowerYellow" : "grass");
    }
  };

  const lampPost = (x, z) => {
    put(x, 9, z, "iron");
    for (let y = 10; y <= 14; y++) put(x, y, z, "iron");
    put(x, 15, z, "lamp");
    put(x - 1, 15, z, "iron");
    put(x + 1, 15, z, "iron");
  };

  const bench = (x, z, alongX = true) => {
    if (alongX) {
      for (let i = 0; i < 4; i++) {
        put(x + i, 10, z, "plank");
        put(x + i, 10, z + 1, "plank");
      }
      put(x, 9, z, "iron");
      put(x + 3, 9, z, "iron");
      put(x, 9, z + 1, "iron");
      put(x + 3, 9, z + 1, "iron");
    } else {
      for (let i = 0; i < 4; i++) {
        put(x, 10, z + i, "plank");
        put(x + 1, 10, z + i, "plank");
      }
      put(x, 9, z, "iron");
      put(x, 9, z + 3, "iron");
      put(x + 1, 9, z, "iron");
      put(x + 1, 9, z + 3, "iron");
    }
  };

  const flowerBed = (x1, z1, x2, z2) => {
    for (let z = z1; z <= z2; z++) {
      for (let x = x1; x <= x2; x++) {
        const edge = x === x1 || x === x2 || z === z1 || z === z2;
        put(x, G, z, edge ? "hedge" : "dirt");
        if (!edge) put(x, G + 1, z, rng() < 0.5 ? "flowerPink" : "flowerYellow");
      }
    }
  };

  /* ---------------- 地面与道路 ---------------- */
  const buildGround = () => {
    for (let z = 0; z < size.z; z++) {
      for (let x = 0; x < size.x; x++) {
        for (let y = 0; y <= 5; y++) put(x, y, z, "stone");
        put(x, 6, z, "dirt");
        put(x, 7, z, "dirt");
        put(x, G, z, "grass");
      }
    }
  };

  const buildPaths = () => {
    // 主干道
    for (let z = 44; z <= 122; z++) {
      for (let x = 57; x <= 69; x++) {
        put(x, G, z, x === 57 || x === 69 ? "concrete" : "stone");
      }
    }
    // 校门前广场
    path(50, 108, 76, 122, "concrete");
    // 通往食堂
    path(69, 60, 95, 66, "stone");
    // 通往宿舍
    path(42, 66, 57, 72, "stone");
    // 操场入口
    path(38, 22, 48, 28, "stone");
    // 教学楼前广场
    for (let z = 48; z <= 54; z++) {
      for (let x = 48; x <= 80; x++) {
        put(x, G, z, (x + z) % 4 === 0 ? "concrete" : "stone");
      }
    }
  };

  /* ---------------- 操场 ---------------- */
  const buildPlayground = () => {
    const cx = 23, cz = 23, rx = 13.2, rz = 11;
    for (let z = 8; z <= 38; z++) {
      for (let x = 8; x <= 38; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dz = (z + 0.5 - cz) / rz;
        const e = Math.sqrt(dx * dx + dz * dz);
        if (e <= 0.74) {
          put(x, G, z, "field");
        } else if (e <= 1) {
          const lane = Math.abs(e - 0.78) < 0.012 || Math.abs(e - 0.86) < 0.012 || Math.abs(e - 0.94) < 0.012 || Math.abs(e - 0.995) < 0.012;
          put(x, G, z, lane ? "line" : "track");
        }
      }
    }
    // 场地中线与中圈
    for (let z = 14; z <= 32; z++) put(23, G, z, "line");
    for (let z = 15; z <= 31; z++) {
      for (let x = 15; x <= 31; x++) {
        const d = Math.sqrt((x - 23) ** 2 + (z - 23) ** 2);
        if (Math.abs(d - 3.2) < 0.55) put(x, G, z, "line");
      }
    }
    // 球门
    for (const gx of [14, 32]) {
      for (let y = 9; y <= 11; y++) {
        put(gx, y, 20, "metal");
        put(gx, y, 26, "metal");
      }
      for (let z = 20; z <= 26; z++) put(gx, 12, z, "metal");
    }
    // 看台
    for (let i = 0; i < 4; i++) {
      for (let z = 12; z <= 34; z++) {
        for (let y = 9; y <= 9 + i; y++) put(36 + i, y, z, i % 2 === 0 ? "concrete" : "stone");
      }
    }
    for (let z = 12; z <= 34; z += 5) put(40, 14, z, "metal");
    // 器材室
    hollow(9, 9, 36, 15, 13, 41, "wall");
    box(9, 8, 36, 15, 8, 41, "concrete");
    box(9, 14, 36, 15, 14, 41, "roof");
    put(12, 9, 41, "air");
    put(12, 10, 41, "air");
    put(10, 9, 38, "wood");
    put(14, 9, 38, "iron");
  };

  /* ---------------- 教学楼 ---------------- */
  const teaching = { x0: 40, x1: 88, z0: 26, z1: 47 };

  const buildTeaching = () => {
    const { x0, x1, z0, z1 } = teaching;
    const floors = 3;
    const floorH = 4;
    const base = G;
    // 地板与楼板
    for (let f = 0; f < floors; f++) {
      const F = base + f * floorH;
      box(x0, F, z0, x1, F, z1, "concrete");
    }
    // 屋顶
    const roofY = base + floors * floorH;
    box(x0, roofY, z0, x1, roofY, z1, "concrete");

    for (let f = 0; f < floors; f++) {
      const F = base + f * floorH;
      // 外墙
      box(x0, F + 1, z0, x1, F + 3, z0, "wall");
      box(x0, F + 1, z1, x1, F + 3, z1, "wall");
      box(x0, F + 1, z0, x0, F + 3, z1, "wall");
      box(x1, F + 1, z0, x1, F + 3, z1, "wall");
      // 蓝色立柱
      for (const px of [x0, x1]) {
        for (const pz of [z0, z1]) {
          for (let y = F + 1; y <= F + 3; y++) put(px, y, pz, "accent");
        }
      }
      // 南墙窗与入口
      for (let x = x0 + 4; x <= x1 - 4; x += 5) {
        if (f === 0 && x >= 58 && x <= 70) continue;
        for (let y = F + 1; y <= F + 2; y++) {
          put(x, y, z1, "glass");
          put(x + 1, y, z1, "glass");
        }
      }
      // 北墙窗
      for (let x = x0 + 4; x <= x1 - 4; x += 5) {
        for (let y = F + 1; y <= F + 2; y++) {
          put(x, y, z0, "glass");
          put(x + 1, y, z0, "glass");
        }
      }
      // 东西山墙窗
      for (let z = z0 + 3; z <= z1 - 3; z += 5) {
        for (let y = F + 1; y <= F + 2; y++) {
          put(x0, y, z, "glass");
          put(x0, y, z + 1, "glass");
          put(x1, y, z, "glass");
          put(x1, y, z + 1, "glass");
        }
      }
      if (f === 0) {
        // 入口门洞
        for (let x = 60; x <= 68; x++) {
          for (let y = F + 1; y <= F + 3; y++) put(x, y, z1, "air");
        }
      }
      // 室内隔墙：北侧教室 + 南侧走廊
      box(x0 + 1, F + 1, 42, x1 - 1, F + 3, 42, "wall");
      for (const doorX of [46, 58, 70, 82]) {
        for (let x = doorX; x <= doorX + 2; x++) {
          for (let y = F + 1; y <= F + 2; y++) put(x, y, 42, "air");
        }
      }
      for (const partX of [52, 64, 76]) {
        box(partX, F + 1, z0 + 1, partX, F + 3, 41, "wall");
        for (let y = F + 1; y <= F + 2; y++) put(partX, y, 40, "air");
      }
      // 教室家具 + 黑板
      const rooms = [[41, 51], [53, 63], [65, 75], [77, 87]];
      for (const [rx0, rx1] of rooms) {
        // 黑板
        for (let x = rx0 + 1; x <= Math.min(rx1 - 1, rx0 + 7); x++) {
          put(x, F + 1, z0 + 1, "blackboard");
          if (f === 0) put(x, F + 2, z0 + 1, "blackboard");
        }
        // 讲台与课桌
        put(rx0 + 3, F + 1, z0 + 3, "wood");
        put(rx0 + 4, F + 1, z0 + 3, "wood");
        for (let x = rx0 + 2; x <= rx1 - 2; x += 4) {
          for (let z = z0 + 6; z <= z0 + 13; z += 4) {
            put(x, F + 1, z, "plank");
            put(x + 1, F + 1, z, "plank");
            put(x, F + 1, z + 1, "fabric");
          }
        }
        // 窗台小花
        put(rx1 - 1, F + 1, z1 - 1, "flowerPink");
      }
      // 走廊地灯
      for (let x = x0 + 6; x <= x1 - 6; x += 12) put(x, F + 3, 44, "lamp");
      // 楼梯（通往上一层）
      if (f < floors - 1) buildStairs(80, 84, 46, F);
    }

    // 南立面装饰：竖向壁柱 + 楼层色带
    for (let f = 0; f < floors; f++) {
      const F = base + f * floorH;
      for (let x = x0; x <= x1; x++) {
        if (W.get(x, F + 3, z1) !== 0) put(x, F + 3, z1, "accent");
      }
    }
    for (const px of [46, 56, 76, 86]) {
      for (let y = 9; y <= 19; y++) {
        if (W.get(px, y, z1) !== 0) put(px, y, z1, "accent");
      }
    }

    // 屋顶围栏与设施
    box(x0, roofY + 1, z0, x1, roofY + 2, z0, "wall");
    box(x0, roofY + 1, z1, x1, roofY + 2, z1, "wall");
    box(x0, roofY + 1, z0, x0, roofY + 2, z1, "wall");
    box(x1, roofY + 1, z0, x1, roofY + 2, z1, "wall");
    for (let x = x0 + 4; x < x1; x += 8) put(x, roofY + 1, z0, "accent");
    // 楼梯间小屋
    hollow(58, roofY + 1, 30, 64, roofY + 4, 36, "wall");
    box(58, roofY + 5, 30, 64, roofY + 5, 36, "roof");
    for (let y = roofY + 1; y <= roofY + 3; y++) put(61, y, 36, "air");
    // 水箱与太阳能
    box(72, roofY + 1, 32, 76, roofY + 3, 36, "metal");
    box(42, roofY + 1, 30, 50, roofY + 1, 38, "iron");
    box(42, roofY + 2, 30, 50, roofY + 2, 36, "glass");
    for (let z = 30; z <= 38; z += 4) put(72, roofY + 1, z, "iron");

    // 入口雨棚
    box(56, 13, 48, 72, 13, 53, "concrete");
    for (const px of [57, 71]) {
      for (const pz of [49, 52]) {
        for (let y = 9; y <= 12; y++) put(px, y, pz, "accent");
      }
    }
    // 雨棚前檐装饰
    for (let x = 58; x <= 70; x += 3) put(x, 12, 52, "lamp");
    // 入口上方的校名牌
    for (let x = 58; x <= 70; x++) {
      put(x, 14, 52, "accent");
      put(x, 15, 52, "accent");
    }
    for (let x = 59; x <= 69; x += 2) put(x, 15, 52, "lamp");
    for (const x of [58, 64, 70]) put(x, 16, 52, "lamp");
  };

  const buildStairs = (x0, x1, zStart, F) => {
    for (let i = 0; i < 4; i++) {
      const z = zStart - i;
      for (let y = F + 1; y <= F + 1 + i; y++) {
        for (let x = x0; x <= x1; x++) put(x, y, z, "concrete");
      }
    }
    // 打通上层楼板
    for (let i = 1; i <= 2; i++) {
      const z = zStart - i;
      for (let x = x0; x <= x1; x++) put(x, F + 4, z, "air");
    }
    // 扶手
    for (let i = 0; i < 4; i++) {
      const z = zStart - i;
      put(x0 - 1, F + 2 + i, z, "iron");
    }
  };

  /* ---------------- 食堂 ---------------- */
  const buildCanteen = () => {
    const x0 = 94, x1 = 118, z0 = 56, z1 = 80;
    box(x0, G, z0, x1, G, z1, "concrete");
    hollow(x0, G + 1, z0, x1, G + 6, z1, "wall");
    box(x0, G + 7, z0, x1, G + 7, z1, "tile");
    // 屋顶脊与女儿墙
    box(x0, G + 8, z0, x1, G + 8, z0, "tile");
    box(x0, G + 8, z1, x1, G + 8, z1, "tile");
    // 南侧玻璃幕墙
    for (let x = x0 + 2; x <= x1 - 2; x++) {
      for (let y = G + 1; y <= G + 4; y++) put(x, y, z1, "glass");
      put(x, G + 5, z1, "wall");
    }
    for (let x = x0 + 2; x <= x1 - 2; x += 4) {
      for (let y = G + 1; y <= G + 5; y++) put(x, y, z1, "metal");
    }
    // 入口
    for (let x = 102; x <= 108; x++) {
      for (let y = G + 1; y <= G + 3; y++) put(x, y, z1, "air");
    }
    for (let y = G + 1; y <= G + 3; y++) {
      put(102, y, z1, "metal");
      put(108, y, z1, "metal");
    }
    // 西侧门（连主干道）
    for (let z = 64; z <= 68; z++) {
      for (let y = G + 1; y <= G + 3; y++) put(x0, y, z, "air");
    }
    // 室内：打饭窗口与餐桌
    for (let x = x0 + 3; x <= x1 - 4; x++) {
      put(x, G + 1, z0 + 2, "counter");
      put(x, G + 2, z0 + 2, "counter");
      if (x % 3 === 0) put(x, G + 3, z0 + 1, "lamp");
    }
    for (let x = x0 + 4; x <= x1 - 4; x += 2) {
      put(x, G + 3, z0 + 1, "glass");
    }
    // 后厨隔断
    box(x0 + 1, G + 1, z0 + 4, x1 - 1, G + 4, z0 + 4, "wall");
    for (let x = x0 + 4; x <= x0 + 12; x += 4) {
      for (let y = G + 1; y <= G + 3; y++) put(x, y, z0 + 4, "air");
    }
    // 桌椅
    for (let z = z0 + 8; z <= z1 - 4; z += 6) {
      for (let x = x0 + 4; x <= x1 - 6; x += 8) {
        for (let i = 0; i < 3; i++) {
          put(x + i, G + 2, z, "plank");
          put(x + i, G + 2, z + 1, "plank");
          put(x + i, G + 1, z, "wood");
        }
        put(x + 1, G + 1, z - 1, "fabric");
        put(x + 2, G + 1, z + 2, "fabric");
        put(x + 1, G + 3, z, "counter");
      }
    }
    // 打饭窗口外的招牌
    for (let x = x0 + 4; x <= x0 + 20; x += 4) put(x, G + 6, z1 - 1, "accent");
    // 屋顶设备
    box(x0 + 4, G + 8, z0 + 4, x0 + 10, G + 9, z0 + 9, "metal");
    box(x1 - 10, G + 8, z0 + 4, x1 - 4, G + 9, z0 + 8, "iron");
  };

  /* ---------------- 宿舍楼 ---------------- */
  const buildDorm = () => {
    const x0 = 20, x1 = 44, z0 = 60, z1 = 84;
    const floors = 3;
    const floorH = 4;
    for (let f = 0; f < floors; f++) {
      const F = G + f * floorH;
      box(x0, F, z0, x1, F, z1, f === 0 ? "concrete" : "plank");
    }
    const roofY = G + floors * floorH;
    box(x0, roofY, z0, x1, roofY, z1, "concrete");
    for (let f = 0; f < floors; f++) {
      const F = G + f * floorH;
      box(x0, F + 1, z0, x1, F + 3, z0, "wall");
      box(x0, F + 1, z1, x1, F + 3, z1, "wall");
      box(x0, F + 1, z0, x0, F + 3, z1, "wall");
      box(x1, F + 1, z0, x1, F + 3, z1, "wall");
      box(x0, F + 3, z0, x1, F + 3, z0, "brick");
      box(x0, F + 3, z1, x1, F + 3, z1, "brick");
      box(x0, F + 3, z0, x0, F + 3, z1, "brick");
      box(x1, F + 3, z0, x1, F + 3, z1, "brick");
      // 窗户
      for (let z = z0 + 3; z <= z1 - 3; z += 4) {
        for (let y = F + 1; y <= F + 2; y++) {
          put(x0, y, z, "glass");
          put(x0, y, z + 1, "glass");
          put(x1, y, z, "glass");
          put(x1, y, z + 1, "glass");
        }
      }
      for (let x = x0 + 4; x <= x1 - 4; x += 4) {
        for (let y = F + 1; y <= F + 2; y++) {
          put(x, y, z0, "glass");
          put(x + 1, y, z0, "glass");
          put(x, y, z1, "glass");
          put(x + 1, y, z1, "glass");
        }
      }
      // 入口
      if (f === 0) {
        for (let z = 70; z <= 74; z++) {
          for (let y = F + 1; y <= F + 3; y++) put(x1, y, z, "air");
        }
      }
      // 阳台（南侧）
      if (f > 0) {
        box(x0 + 6, F, z1 + 1, x0 + 16, F, z1 + 2, "concrete");
        for (let x = x0 + 6; x <= x0 + 16; x++) put(x, F + 1, z1 + 2, "metal");
        for (let x = x0 + 6; x <= x0 + 16; x += 3) put(x, F + 2, z1 + 2, "metal");
      }
      // 室内：床位、书桌、衣柜
      for (let room = 0; room < 3; room++) {
        const rz = z0 + 2 + room * 8;
        for (const side of [x0 + 2, x1 - 4]) {
          put(side, F + 1, rz, "bed");
          put(side, F + 1, rz + 1, "bed");
          put(side, F + 1, rz + 2, "fabric");
          put(side, F + 2, rz, "bed");
        }
        put(x0 + 8 + room * 5, F + 1, rz + 2, "plank");
        put(x0 + 8 + room * 5, F + 1, rz + 3, "fabric");
        put(x0 + 9 + room * 5, F + 1, rz + 2, "plank");
        put(x1 - 3, F + 1, rz + 4, "wood");
        put(x1 - 3, F + 2, rz + 4, "wood");
        // 隔墙
        if (room < 2) {
          box(x0 + 1, F + 1, rz + 5, x1 - 1, F + 3, rz + 5, "wall");
          for (let x = x0 + 3; x <= x0 + 4; x++) {
            for (let y = F + 1; y <= F + 2; y++) put(x, y, rz + 5, "air");
          }
        }
      }
      // 走廊灯
      for (let z = z0 + 4; z <= z1 - 4; z += 8) put(x0 + 12, F + 3, z, "lamp");
      // 楼梯
      if (f < floors - 1) buildStairs(38, 42, 83, F);
    }
    // 屋顶
    box(x0, roofY + 1, z0, x1, roofY + 1, z0, "brick");
    box(x0, roofY + 1, z1, x1, roofY + 1, z1, "brick");
    box(x0, roofY + 1, z0, x0, roofY + 1, z1, "brick");
    box(x1, roofY + 1, z0, x1, roofY + 1, z1, "brick");
    box(x0 + 4, roofY + 1, z0 + 4, x0 + 10, roofY + 3, z0 + 10, "metal");
    // 门口自行车棚
    box(x1 + 1, 13, 68, x1 + 4, 13, 76, "roof");
    for (const z of [68, 76]) {
      for (let y = 9; y <= 12; y++) put(x1 + 4, y, z, "iron");
    }
    bench(x1 + 1, 78, false);
  };

  /* ---------------- 校门与围墙 ---------------- */
  const buildGate = () => {
    const z = 117;
    // 门柱
    for (const x of [50, 74]) {
      box(x, 9, z, x + 3, 16, z + 3, "brick");
      box(x, 17, z, x + 3, 17, z + 3, "concrete");
      put(x + 1, 18, z + 1, "lamp");
      put(x + 2, 18, z + 1, "lamp");
    }
    // 横梁与校名牌
    box(50, 16, z + 1, 77, 17, z + 1, "accent");
    box(54, 13, z + 1, 73, 15, z + 1, "accent");
    for (let x = 55; x <= 72; x += 2) {
      put(x, 14, z + 1, "lamp");
    }
    // 门禁杆
    for (let x = 54; x <= 73; x++) put(x, 10, z + 2, "metal");
    // 南侧围栏
    for (let x = 2; x <= 124; x++) {
      if (x >= 48 && x <= 78) continue;
      put(x, 9, 121, "concrete");
      if (x % 3 === 0) {
        put(x, 10, 121, "iron");
        put(x, 11, 121, "iron");
        put(x, 12, 121, "iron");
      } else {
        put(x, 11, 121, "iron");
      }
    }
    // 其余三侧绿篱
    for (let x = 2; x <= 124; x++) {
      put(x, 9, 2, "hedge");
      put(x, 10, 2, "hedge");
    }
    for (let z = 2; z <= 121; z++) {
      put(2, 9, z, "hedge");
      put(2, 10, z, "hedge");
      put(124, 9, z, "hedge");
      put(124, 10, z, "hedge");
    }
    // 保安亭
    hollow(80, 9, 113, 87, 14, 120, "wall");
    box(80, 8, 113, 87, 8, 120, "concrete");
    box(80, 15, 113, 87, 15, 120, "roof");
    for (let x = 81; x <= 86; x++) {
      for (let y = 11; y <= 12; y++) put(x, y, 113, "glass");
    }
    for (let z = 114; z <= 119; z++) {
      for (let y = 11; y <= 12; y++) put(87, y, z, "glass");
    }
    for (let y = 9; y <= 12; y++) put(83, y, 120, "air");
    put(84, 9, 116, "plank");
    put(83, 9, 116, "fabric");
    put(85, 10, 116, "lamp");
  };

  /* ---------------- 装饰与树木 ---------------- */
  const buildProps = () => {
    // 主路灯
    for (let z = 52; z <= 112; z += 15) {
      lampPost(54, z);
      lampPost(72, z);
    }
    // 长椅
    bench(48, 56, true);
    bench(48, 62, true);
    bench(72, 52, true);
    bench(72, 58, true);
    bench(7, 44, false);
    bench(30, 44, false);
    // 花坛
    flowerBed(46, 50, 55, 53);
    flowerBed(71, 50, 80, 53);
    flowerBed(90, 58, 93, 64);
    flowerBed(45, 58, 48, 64);
    // 自行车
    for (let i = 0; i < 5; i++) {
      const x = 46 + i * 2;
      put(x, 9, 67, "iron");
      put(x, 10, 67, "metal");
      put(x + 1, 10, 67, "iron");
    }
    // 公告栏
    box(74, 10, 100, 78, 12, 100, "wood");
    box(75, 11, 100, 77, 11, 100, "plank");
    for (const x of [74, 78]) {
      for (let y = 9; y <= 12; y++) put(x, y, 100, "iron");
    }
    // 垃圾桶
    for (const [x, z] of [[50, 45], [76, 45], [95, 74], [17, 87]]) {
      put(x, 9, z, "iron");
      put(x, 10, z, "iron");
      put(x, 11, z, "hedge");
    }
    // 树木
    const blocked = [
      [36, 92, 22, 54], // 教学楼
      [90, 122, 52, 84], // 食堂
      [16, 48, 56, 88], // 宿舍
      [5, 42, 5, 42], // 操场
      [46, 82, 106, 126], // 校门
      [54, 72, 42, 124], // 主干道
      [68, 97, 56, 68],
      [40, 59, 64, 74],
      [78, 90, 111, 122]
    ];
    const free = (x, z) => {
      for (const [ax, bx, az, bz] of blocked) {
        if (x >= ax && x <= bx && z >= az && z <= bz) return false;
      }
      return true;
    };
    for (let gz = 6; gz <= 118; gz += 10) {
      for (let gx = 6; gx <= 118; gx += 10) {
        const x = gx + Math.floor(rng() * 7) - 3;
        const z = gz + Math.floor(rng() * 7) - 3;
        if (!free(x, z)) continue;
        if (rng() < 0.34) continue;
        tree(x, z, Math.floor(rng() * 3));
      }
    }
    // 主干道两侧的行道树
    for (let z = 52; z <= 108; z += 14) {
      tree(52, z, 0);
      tree(74, z, 1);
    }
    // 花丛
    for (let i = 0; i < 120; i++) {
      const x = 4 + Math.floor(rng() * 120);
      const z = 4 + Math.floor(rng() * 116);
      if (!free(x, z)) continue;
      if (W.get(x, G, z) !== ID("grass")) continue;
      if (W.get(x, G + 1, z) !== 0) continue;
      if (rng() < 0.55) {
        put(x, G + 1, z, rng() < 0.5 ? "flowerPink" : "flowerYellow");
      }
    }
  };

  const generate = (mapType, seed) => {
    putCount = 0;
    rng = DM.util.mulberry32(seed || 20261224);
    buildGround();
    if (mapType === "campus") {
      buildPaths();
      buildPlayground();
      buildTeaching();
      buildCanteen();
      buildDorm();
      buildGate();
      buildProps();
    } else {
      // 空白世界：只保留草地与一小块石台
      for (let z = 58; z <= 70; z++) {
        for (let x = 57; x <= 69; x++) {
          put(x, G, z, "concrete");
        }
      }
      const center = 64;
      for (let z = center - 2; z <= center + 2; z++) {
        for (let x = center - 2; x <= center + 2; x++) put(x, G + 1, z, "concrete");
      }
    }
    return putCount;
  };

  return { generate, tree, lampPost, bench, flowerBed };
})();
