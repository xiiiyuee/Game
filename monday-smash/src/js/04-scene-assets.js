/* ==========================================================================
   场景资源：材质、天空、远景、云、尘埃着色器
   ========================================================================== */
DM.materials = (() => {
  const cache = new Map();
  let sky = null;
  let outerGround = null;
  let clouds = null;
  let dust = null;
  let dustData = null;

  const flat = (color, options = {}) => {
    const key = `${color}-${options.emissive || 0}-${options.transparent ? options.opacity : 1}-${options.side || 0}`;
    if (cache.has(key)) return cache.get(key);
    const params = Object.assign({ color, flatShading: true }, options);
    const material = options.emissive !== undefined
      ? new THREE.MeshLambertMaterial({ color, emissive: options.emissive, emissiveIntensity: 1, flatShading: true })
      : new THREE.MeshLambertMaterial(params);
    if (options.transparent) {
      material.transparent = true;
      material.opacity = options.opacity ?? 0.7;
    }
    if (options.basic) {
      const basic = new THREE.MeshBasicMaterial({ color, transparent: material.transparent, opacity: material.opacity });
      cache.set(key, basic);
      return basic;
    }
    cache.set(key, material);
    return material;
  };

  const buildSky = () => {
    const geometry = new THREE.SphereGeometry(760, 24, 16);
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color(0x5aa9f2) },
        midColor: { value: new THREE.Color(0xbfe3ff) },
        horizonColor: { value: new THREE.Color(0xf3f7e6) },
        sunColor: { value: new THREE.Color(0xfff3c4) },
        sunDir: { value: new THREE.Vector3(0.42, 0.55, 0.32).normalize() }
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunColor;
        uniform vec3 sunDir;
        void main() {
          float h = clamp(vDir.y, -1.0, 1.0);
          vec3 color = mix(horizonColor, midColor, smoothstep(-0.02, 0.35, h));
          color = mix(color, topColor, smoothstep(0.22, 0.9, h));
          float sun = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 220.0);
          float halo = pow(max(dot(normalize(vDir), normalize(sunDir)), 0.0), 8.0);
          color += sunColor * sun * 1.2 + sunColor * halo * 0.18;
          gl_FragColor = vec4(color, 1.0);
        }
      `
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = -10;
    return mesh;
  };

  const buildClouds = () => {
    const group = new THREE.Group();
    const material = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: 0xcfe2fa,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.92
    });
    const random = DM.util.mulberry32(991);
    for (let i = 0; i < 14; i++) {
      const cloud = new THREE.Group();
      const count = 3 + Math.floor(random() * 4);
      for (let j = 0; j < count; j++) {
        const w = 7 + random() * 9;
        const h = 1.9 + random() * 2.2;
        const d = 5 + random() * 6;
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
        box.position.set((random() - 0.5) * 14, (random() - 0.5) * 1.1, (random() - 0.5) * 9);
        cloud.add(box);
      }
      const angle = random() * Math.PI * 2;
      const radius = 90 + random() * 140;
      cloud.position.set(64 + Math.cos(angle) * radius, 56 + random() * 26, 64 + Math.sin(angle) * radius);
      cloud.rotation.y = random() * Math.PI;
      group.add(cloud);
    }
    group.matrixAutoUpdate = false;
    group.updateMatrix();
    group.traverse((child) => {
      if (child.isMesh) {
        child.matrixAutoUpdate = false;
        child.updateMatrix();
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });
    return group;
  };

  const buildOuterGround = () => {
    const material = new THREE.MeshLambertMaterial({ color: 0x86cf57 });
    const group = new THREE.Group();
    const addPlane = (width, depth, x, z) => {
      const geometry = new THREE.PlaneGeometry(width, depth);
      const plane = new THREE.Mesh(geometry, material);
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(x, 9, z);
      plane.matrixAutoUpdate = false;
      plane.updateMatrix();
      group.add(plane);
    };
    // 只在体素世界外侧铺草地，避免地面被破坏后看到一层绿色平面
    addPlane(1600, 700, 64, -350);
    addPlane(1600, 700, 64, 478);
    addPlane(700, 128, -350, 64);
    addPlane(700, 128, 478, 64);
    return group;
  };

  const buildDust = (cap) => {
    const positions = new Float32Array(cap * 3);
    const colors = new Float32Array(cap * 3);
    const sizes = new Float32Array(cap);
    const alphas = new Float32Array(cap);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setAttribute("alpha", new THREE.BufferAttribute(alphas, 1).setUsage(THREE.DynamicDrawUsage));
    geometry.setDrawRange(0, 0);
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexColors: false,
      uniforms: { uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) } },
      vertexShader: `
        attribute float size;
        attribute float alpha;
        attribute vec3 color;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * uPixelRatio * (320.0 / max(1.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec2 p = gl_PointCoord - vec2(0.5);
          float d = length(p);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.06, d) * vAlpha;
          gl_FragColor = vec4(vColor, a);
        }
      `
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 4;
    return { points, geometry, positions, colors, sizes, alphas, cap };
  };

  const init = (scene, qualityCap) => {
    sky = buildSky();
    scene.add(sky);
    outerGround = buildOuterGround();
    scene.add(outerGround);
    clouds = buildClouds();
    scene.add(clouds);
    dust = buildDust(qualityCap || DM.CONFIG.dust.cap);
    scene.add(dust.points);
    dustData = { next: 0, active: 0, list: [] };
    return {
      sky,
      outerGround,
      clouds,
      dust
    };
  };

  const emplaceDust = () => dust;

  return {
    init,
    flat,
    get sky() { return sky; },
    get dust() { return dust; },
    get clouds() { return clouds; },
    get outerGround() { return outerGround; },
    emplaceDust
  };
})();
