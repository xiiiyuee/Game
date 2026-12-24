/* ==========================================================================
   道具模型：用基础几何体拼出五种卡通道具（第一人称与角色手部共用）
   ========================================================================== */
DM.toolmodels = (() => {
  const mat = (color, emissive) => DM.materials.flat(color, emissive ? { emissive } : {});

  const box = (w, h, d, color, x = 0, y = 0, z = 0, options = {}) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, options.emissive));
    mesh.position.set(x, y, z);
    if (options.rx) mesh.rotation.x = options.rx;
    if (options.ry) mesh.rotation.y = options.ry;
    if (options.rz) mesh.rotation.z = options.rz;
    mesh.castShadow = true;
    return mesh;
  };

  const cyl = (rTop, rBottom, height, color, x = 0, y = 0, z = 0, options = {}) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, height, options.segments || 10), mat(color, options.emissive));
    mesh.position.set(x, y, z);
    if (options.rx) mesh.rotation.x = options.rx;
    if (options.ry) mesh.rotation.y = options.ry;
    if (options.rz) mesh.rotation.z = options.rz;
    mesh.castShadow = true;
    return mesh;
  };

  const buildPunch = () => {
    const group = new THREE.Group();
    group.add(box(0.36, 0.32, 0.34, 0xffc94d, 0, 0, -0.16));
    group.add(box(0.4, 0.36, 0.12, 0xffd97a, 0, 0.01, -0.32));
    group.add(box(0.3, 0.14, 0.18, 0xe0483e, 0, -0.02, 0.06));
    group.add(box(0.34, 0.1, 0.16, 0xbf3a33, 0, 0.17, -0.14));
    group.add(box(0.08, 0.08, 0.06, 0xffffff, 0, -0.05, -0.4));
    // 指节
    for (let i = 0; i < 4; i++) {
      group.add(box(0.07, 0.06, 0.09, 0xffe29a, -0.12 + i * 0.08, 0.16, -0.3));
    }
    // 拇指
    group.add(box(0.1, 0.16, 0.2, 0xffd97a, -0.21, -0.01, -0.16));
    // 手背星标
    const star1 = box(0.14, 0.02, 0.05, 0xfff6da, 0, 0.165, -0.13);
    star1.rotation.y = Math.PI / 4;
    const star2 = box(0.14, 0.02, 0.05, 0xfff6da, 0, 0.165, -0.13);
    star2.rotation.y = -Math.PI / 4;
    group.add(star1, star2);
    for (let i = 0; i < 3; i++) {
      const spike = cyl(0.005, 0.05, 0.12, 0xd9dde4, -0.11 + i * 0.11, 0.12, -0.4, { rx: Math.PI / 2, segments: 5 });
      group.add(spike);
    }
    group.add(box(0.1, 0.06, 0.28, 0xffffff, -0.2, 0.1, -0.16));
    return group;
  };

  const buildRocket = () => {
    const group = new THREE.Group();
    group.add(cyl(0.12, 0.12, 0.9, 0x7ed957, 0, 0.02, -0.32, { rx: Math.PI / 2, segments: 12 }));
    group.add(cyl(0.15, 0.15, 0.14, 0x4f9e3a, 0, 0.02, 0.11, { rx: Math.PI / 2, segments: 12 }));
    group.add(cyl(0.15, 0.13, 0.1, 0xff7a59, 0, 0.02, -0.72, { rx: Math.PI / 2, segments: 12 }));
    group.add(cyl(0.09, 0.09, 0.03, 0x2a3442, 0, 0.02, -0.78, { rx: Math.PI / 2, segments: 12 }));
    group.add(box(0.16, 0.22, 0.16, 0x3c4553, 0, -0.16, 0.02));
    group.add(box(0.08, 0.16, 0.08, 0x2a3442, 0, -0.24, -0.08));
    group.add(box(0.1, 0.1, 0.26, 0x4f9e3a, 0, 0.16, -0.3));
    group.add(box(0.06, 0.06, 0.06, 0x6fe6ff, 0, 0.2, -0.42, { emissive: 0x2a8fa8 }));
    group.add(box(0.22, 0.06, 0.3, 0xffd166, 0, -0.05, -0.42));
    return group;
  };

  const buildHammer = () => {
    const group = new THREE.Group();
    group.add(cyl(0.05, 0.06, 1.0, 0x9c6b3c, 0, 0, -0.3, { rx: Math.PI / 2, segments: 8 }));
    group.add(cyl(0.065, 0.065, 0.16, 0x5b3a20, 0, 0, 0.16, { rx: Math.PI / 2, segments: 8 }));
    group.add(box(0.52, 0.44, 0.34, 0xaab3bd, 0, 0, -0.85));
    group.add(box(0.54, 0.16, 0.36, 0xd9dee5, 0, 0.2, -0.85));
    group.add(box(0.54, 0.1, 0.36, 0x6a7684, 0, -0.2, -0.85));
    group.add(box(0.56, 0.1, 0.1, 0xff7a59, 0, 0, -0.85));
    group.add(box(0.14, 0.14, 0.14, 0xdfe5ec, 0.28, 0.12, -0.85));
    group.add(box(0.14, 0.14, 0.14, 0xdfe5ec, -0.28, 0.12, -0.85));
    return group;
  };

  const buildLaser = () => {
    const group = new THREE.Group();
    group.add(box(0.18, 0.18, 0.56, 0xe9edff, 0, 0.02, -0.24));
    group.add(box(0.2, 0.08, 0.3, 0x8f7bff, 0, 0.13, -0.2));
    group.add(box(0.06, 0.06, 0.5, 0x6fe6ff, 0, 0.02, -0.34, { emissive: 0x1f6f80 }));
    group.add(cyl(0.07, 0.09, 0.16, 0xbfc7ff, 0, 0.02, -0.56, { rx: Math.PI / 2, segments: 12 }));
    group.add(cyl(0.045, 0.045, 0.06, 0x6fe6ff, 0, 0.02, -0.66, { rx: Math.PI / 2, segments: 12, emissive: 0x2c93a8 }));
    group.add(box(0.1, 0.24, 0.14, 0x3a4254, 0, -0.18, -0.08));
    group.add(box(0.04, 0.1, 0.22, 0xff7a59, 0.12, 0.08, -0.3));
    group.add(box(0.04, 0.1, 0.22, 0xff7a59, -0.12, 0.08, -0.3));
    group.add(box(0.12, 0.06, 0.18, 0x8f7bff, 0, -0.03, 0.06));
    return group;
  };

  const buildRepair = () => {
    const group = new THREE.Group();
    group.add(box(0.2, 0.22, 0.5, 0x2f4858, 0, 0.02, -0.22));
    group.add(box(0.1, 0.1, 0.2, 0xf4a259, 0, 0.15, -0.26));
    group.add(cyl(0.1, 0.13, 0.22, 0x8dffc2, 0, 0.02, -0.56, { rx: Math.PI / 2, segments: 12, emissive: 0x1f7a4d }));
    group.add(cyl(0.045, 0.045, 0.06, 0xffffff, 0, 0.02, -0.68, { rx: Math.PI / 2, segments: 12, emissive: 0x6a9e8a }));
    group.add(cyl(0.06, 0.06, 0.26, 0x59c7a8, 0.13, -0.02, -0.1, { segments: 8 }));
    group.add(box(0.1, 0.24, 0.14, 0x22323d, 0, -0.18, 0.02));
    group.add(box(0.16, 0.06, 0.2, 0x8dffc2, 0, -0.02, 0.04, { emissive: 0x2f6b52 }));
    group.add(cyl(0.012, 0.012, 0.2, 0xdfe5ec, -0.09, 0.2, -0.1, { segments: 5 }));
    return group;
  };

  const builders = {
    punch: buildPunch,
    rocket: buildRocket,
    hammer: buildHammer,
    laser: buildLaser,
    repair: buildRepair
  };

  return {
    build(id) {
      const builder = builders[id] || builders.punch;
      const group = builder();
      group.traverse((child) => {
        if (child.isMesh) {
          child.castShadow = true;
          child.receiveShadow = false;
        }
      });
      return group;
    }
  };
})();
