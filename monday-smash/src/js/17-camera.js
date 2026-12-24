/* ==========================================================================
   相机：第一人称 / 第三人称平滑切换，第三人称防穿墙
   ========================================================================== */
DM.cameraRig = (() => {
  let camera = null;
  let blend = 0;
  let targetBlend = 0;
  let fov = 78;
  let time = 0;
  const eye = new THREE.Vector3();
  const fpPos = new THREE.Vector3();
  const tpPos = new THREE.Vector3();
  const pivot = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const back = new THREE.Vector3();
  const euler = new THREE.Euler(0, 0, 0, "YXZ");
  const quat = new THREE.Quaternion();
  let resolveDist = 5.4;

  const init = () => {
    camera = new THREE.PerspectiveCamera(DM.state.settings.fov || 78, window.innerWidth / window.innerHeight, 0.05, 900);
    camera.rotation.order = "YXZ";
    return camera;
  };

  const update = (dt) => {
    if (!camera) return;
    time += dt;
    const player = DM.player.state;
    const cfg = DM.CONFIG.camera;
    targetBlend = DM.state.view === "tp" ? 1 : 0;
    blend = DM.util.damp(blend, targetBlend, 1 / Math.max(0.08, cfg.transition * 0.55), dt);
    if (Math.abs(blend - targetBlend) < 0.002) blend = targetBlend;

    const bob = player.bobAmount;
    const phase = player.bobPhase;
    const bobY = Math.abs(Math.sin(phase)) * 0.055 * bob * (1 - blend);
    const bobX = Math.cos(phase * 0.5) * 0.03 * bob * (1 - blend);
    const landDip = player.landed * -0.12;

    eye.set(player.pos.x, player.pos.y + DM.CONFIG.player.eye + bobY + landDip, player.pos.z);
    fpPos.set(eye.x + bobX, eye.y, eye.z);

    // 朝向
    euler.set(player.pitch, player.yaw, 0, "YXZ");
    quat.setFromEuler(euler);
    forward.set(0, 0, -1).applyQuaternion(quat);

    // 第三人称：从头部后方拉出，遇到方块就贴墙
    pivot.set(player.pos.x, player.pos.y + cfg.tpPivot + 0.2, player.pos.z);
    back.copy(forward).multiplyScalar(-1);
    let desiredDist = cfg.tpDist;
    const hit = DM.destruction.raycast(pivot, back, desiredDist + 0.4);
    if (hit) desiredDist = Math.max(0.85, hit.dist - 0.35);
    resolveDist = DM.util.damp(resolveDist, desiredDist, 18, dt);
    tpPos.copy(pivot).addScaledVector(back, resolveDist);
    if (tpPos.y < player.pos.y + 0.35) tpPos.y = player.pos.y + 0.35;

    // 平滑过渡（位置插值，朝向一致，保证两种视角瞄准一致）
    camera.position.lerpVectors(fpPos, tpPos, DM.util.smoothstep(blend));
    camera.quaternion.copy(quat);
    if (blend < 0.5) {
      camera.rotateZ(-player.lastYawDelta * 1.6);
    }

    const baseFov = DM.state.settings.fov || 78;
    const targetFov = DM.util.lerp(baseFov, baseFov * 0.93, blend);
    fov = DM.util.damp(fov, targetFov, 8, dt);
    if (Math.abs(camera.fov - fov) > 0.05) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    DM.fx.applyShake(camera, time);

    const showCharacter = blend > 0.12 && resolveDist > 1.35;
    DM.character.setVisible(showCharacter);
    DM.viewmodel.setVisible(blend < 0.45 && !DM.state.buildMode);
    player.landed = Math.max(0, player.landed - dt * 4);
  };

  const resize = (width, height) => {
    if (!camera) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  return {
    init,
    update,
    resize,
    get camera() { return camera; },
    get blend() { return blend; },
    get isFirstPerson() { return blend < 0.5; },
    get distance() { return resolveDist; }
  };
})();
