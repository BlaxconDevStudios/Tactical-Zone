import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

export class ParticlePool {
  constructor(scene, size = 40) {
    this.scene = scene;
    this.pool = [];
    for (let i = 0; i < size; i++) {
      const particle = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 4, 3),
        new THREE.MeshBasicMaterial({ color: 0xc94a3d })
      );
      particle.visible = false;
      particle.userData.life = 0;
      particle.userData.velocity = new THREE.Vector3();
      scene.add(particle);
      this.pool.push(particle);
    }
  }

  emit(point, color = 0xc94a3d, count = 5) {
    let emitted = 0;
    for (const particle of this.pool) {
      if (particle.visible) continue;
      particle.material.color.setHex(color);
      particle.position.copy(point);
      particle.visible = true;
      particle.userData.life = 0.55;
      particle.userData.velocity.set(
        (Math.random() - 0.5) * 3,
        Math.random() * 2.5,
        (Math.random() - 0.5) * 3
      );
      if (++emitted >= count) break;
    }
  }

  update(delta) {
    for (const particle of this.pool) {
      if (!particle.visible) continue;
      particle.userData.life -= delta;
      particle.userData.velocity.y -= 7 * delta;
      particle.position.addScaledVector(particle.userData.velocity, delta);
      if (particle.userData.life <= 0) particle.visible = false;
    }
  }
}
