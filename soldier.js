import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

export function createSoldier(team) {
  const colors = [0x728b58, 0x9b4b3d, 0x9a8951];
  const cloth = new THREE.MeshStandardMaterial({ color: colors[team], roughness: 0.72 });
  const armor = new THREE.MeshStandardMaterial({ color: 0x30352d, roughness: 0.58, metalness: 0.18 });
  const skin = new THREE.MeshStandardMaterial({ color: 0x9d7d64, roughness: 0.9 });
  const weapon = new THREE.MeshStandardMaterial({ color: 0x151815, roughness: 0.38, metalness: 0.48 });
  const rig = new THREE.Group();

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.38, 0.82, 5, 8), cloth);
  torso.position.y = 1.15;
  torso.castShadow = true;
  rig.add(torso);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.72, 0.32), armor);
  vest.position.set(0, 1.28, -0.05);
  vest.castShadow = true;
  rig.add(vest);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 8), skin);
  head.scale.set(0.92, 1.12, 0.96);
  head.position.y = 2.05;
  head.castShadow = true;
  rig.add(head);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.285, 12, 6, 0, Math.PI * 2, 0, Math.PI * 0.58), armor);
  helmet.position.y = 2.12;
  helmet.castShadow = true;
  rig.add(helmet);
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.07), new THREE.MeshStandardMaterial({
    color: 0x263b3d, roughness: 0.15, metalness: 0.7
  }));
  visor.position.set(0, 2.04, -0.215);
  rig.add(visor);

  const limbs = {};
  for (const side of [-1, 1]) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.48, 1.55, 0);
    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.52, 4, 8), cloth);
    upper.position.y = -0.28;
    arm.add(upper);
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.42, 4, 8), armor);
    forearm.position.set(side * 0.04, -0.72, -0.12);
    forearm.rotation.x = -0.72;
    arm.add(forearm);
    rig.add(arm);
    limbs[side < 0 ? 'leftArm' : 'rightArm'] = arm;

    const leg = new THREE.Group();
    leg.position.set(side * 0.19, 0.82, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.58, 4, 8), cloth);
    thigh.position.y = -0.34;
    leg.add(thigh);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.18, 0.42), armor);
    boot.position.set(0, -0.78, -0.1);
    leg.add(boot);
    rig.add(leg);
    limbs[side < 0 ? 'leftLeg' : 'rightLeg'] = leg;
  }

  const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.11, 0.95), weapon);
  rifle.position.set(0.28, 1.18, -0.5);
  rifle.rotation.x = -0.12;
  rig.add(rifle);
  limbs.rifle = rifle;
  rig.userData.rig = limbs;
  return rig;
}

export function animateSoldier(agent, delta) {
  if (!agent.alive) return;
  if (agent.mixer) agent.mixer.update(delta);
  const rig = agent.group.userData.rig;
  if (!rig) return;
  const stride = Math.sin(performance.now() * 0.006 * agent.speed) * 0.28;
  rig.leftLeg.rotation.x = stride;
  rig.rightLeg.rotation.x = -stride;
  rig.leftArm.rotation.x = -stride * 0.45 - 0.42;
  rig.rightArm.rotation.x = stride * 0.45 - 0.42;
}

export function ragdollSoldier(agent) {
  const rig = agent.group.userData.rig;
  if (rig) {
    rig.leftLeg.rotation.z = -0.5;
    rig.rightLeg.rotation.z = 0.5;
  }
  agent.group.rotation.z = 1.25;
  agent.group.position.y = 0.15;
}
