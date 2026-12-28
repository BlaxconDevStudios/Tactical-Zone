import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

export function updatePlayer(combat, delta) {
  const targetHeight = combat.stance === 'crouch' ? 1.05 : 1.7;
  combat.player.position.y = THREE.MathUtils.lerp(combat.player.position.y, targetHeight, 1 - Math.pow(0.001, delta));
  const forward = new THREE.Vector3(-Math.sin(combat.yaw), 0, -Math.cos(combat.yaw));
  const right = new THREE.Vector3(Math.cos(combat.yaw), 0, -Math.sin(combat.yaw));
  let x = combat.move.x;
  let y = combat.move.y;
  if (combat.keys.KeyA) x -= 1;
  if (combat.keys.KeyD) x += 1;
  if (combat.keys.KeyW) y -= 1;
  if (combat.keys.KeyS) y += 1;
  combat.sprinting = (combat.keys.ShiftLeft || combat.keys.ShiftRight) && y < 0.1 && combat.stance !== 'crouch' && combat.player.stamina > 1;
  const speed = combat.stance === 'crouch' ? 2.7 : combat.sprinting ? 9 : 5.2;
  if (combat.sprinting) combat.player.stamina = Math.max(0, combat.player.stamina - 20 * delta);
  else combat.player.stamina = Math.min(100, combat.player.stamina + 12 * delta);
  const move = forward.multiplyScalar(-y).add(right.multiplyScalar(x));
  if (move.lengthSq() > 1) move.normalize();
  if (move.lengthSq() > 0.01) {
    const next = combat.player.position.clone().addScaledVector(move, speed * delta);
    if (!combat.world.isBlocked(next, 0.55)) combat.player.position.copy(next);
  }
  combat.velocityY -= 16 * delta;
  combat.player.position.y += combat.velocityY * delta;
  if (combat.player.position.y <= targetHeight) {
    combat.player.position.y = targetHeight;
    combat.velocityY = 0;
    combat.grounded = true;
  }
  combat.camera.position.copy(combat.player.position);
  combat.camera.rotation.set(combat.pitch, combat.yaw, 0);
  combat.camera.fov = THREE.MathUtils.lerp(combat.camera.fov, combat.ads ? 42 : combat.sprinting ? 74 : 70, 1 - Math.pow(0.0001, delta));
  combat.camera.updateProjectionMatrix();
  combat.weaponView.position.lerp(combat.ads ? new THREE.Vector3(-0.01,-0.245,-0.4) :
    combat.sprinting ? new THREE.Vector3(0.55,-0.55,-0.58) : new THREE.Vector3(0.42,-0.38,-0.72), 0.16);
  combat.weaponView.visible = !combat.sprinting;
  combat.ui.updateVitals(combat.player.hp, combat.player.armor, combat.player.stamina);
  combat.ui.updateStance(combat.sprinting ? 'SPRINTING' : combat.ads ? 'ADS' : combat.stance === 'crouch' ? 'CROUCHING' : 'STANDING');
  if (combat.firing) fireWeapon(combat);
}

export function fireWeapon(combat) {
  if (combat.reloading || combat.fireTimer > 0) return;
  if (combat.weapon.ammo <= 0) { combat.reload(); return; }
  combat.weapon.ammo--;
  combat.fireTimer = combat.weapon.fireRate / 1000;
  combat.tone(82, 0.09, 0.055);
  const spread = combat.weapon.spread * (combat.stance === 'crouch' ? 0.55 : 1) * (combat.ads ? 0.35 : 1);
  combat.camera.updateMatrixWorld();
  combat.raycaster.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread), combat.camera);
  const targets = combat.agents.filter(agent => agent.alive).map(agent => agent.group);
  const hit = combat.raycaster.intersectObjects([...targets, ...combat.world.crates], true)[0];
  if (hit) {
    let root = hit.object;
    while (root.parent && !root.userData.agent && !root.userData.destroyable) root = root.parent;
    const agent = combat.agents.find(item => item.group === root);
    if (agent?.alive && agent.team !== 0) damageAgent(combat, agent, hit.point);
    else if (root.userData.destroyable) {
      root.userData.health -= combat.weapon.damage;
      combat.particles.emit(hit.point, 0xffa33a, 5);
      if (root.userData.health <= 0) combat.world.scene.remove(root);
    }
  }
  combat.ui.updateWeapon(combat.weapon.name, combat.weapon.ammo, combat.weapon.reserve);
}

export function damageAgent(combat, agent, point) {
  agent.hp -= combat.weapon.damage;
  combat.particles.emit(point);
  combat.ui.hitMarker();
  if (agent.hp <= 0) {
    agent.alive = false;
    agent.group.rotation.z = 1.25;
    combat.player.cash += 180;
    combat.ui.updateCash(combat.player.cash);
    setTimeout(() => {
      const spawns = [new THREE.Vector3(-18,0,42), new THREE.Vector3(38,0,-38), new THREE.Vector3(-42,0,-30)];
      agent.group.position.copy(spawns[agent.team]);
      agent.group.rotation.set(0,0,0);
      agent.group.visible = true;
      agent.alive = true;
      agent.hp = 80;
    }, 3500);
  }
}
