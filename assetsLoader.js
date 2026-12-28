import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/DRACOLoader.js';

export class AssetsLoader {
  constructor() {
    this.loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/v1/decoders/');
    this.loader.setDRACOLoader(draco);
    this.paths = {
      environment: './assets/environment/map.glb',
      soldiers: './assets/soldiers/soldier.glb',
      weapons: './assets/weapons/rifle.glb',
      vehicles: './assets/vehicles/vehicle.glb'
    };
  }

  async exists(path) {
    try {
      const response = await fetch(path, { method: 'HEAD', cache: 'no-store' });
      return response.ok;
    } catch (_) {
      return false;
    }
  }

  async load(path) {
    return new Promise((resolve, reject) => {
      this.loader.load(path, gltf => resolve(gltf), undefined, reject);
    });
  }

  async autoLoad(world, combat) {
    let manifest = null;
    try {
      const response = await fetch('./assets/manifest.json', { cache: 'no-store' });
      if (response.ok) manifest = await response.json();
    } catch (_) {}

    for (const key of Object.keys(this.paths)) {
      if (manifest?.[key]) this.paths[key] = Array.isArray(manifest[key]) ? manifest[key][0] : manifest[key];
    }

    const jobs = [];
    for (const [type, path] of Object.entries(this.paths)) {
      jobs.push((async () => {
        if (!await this.exists(path)) return;
        try {
          const gltf = await this.load(path);
          const object = gltf.scene || gltf.scenes?.[0];
          if (!object) return;
          object.traverse(child => {
            if (child.isMesh) {
              child.castShadow = true;
              child.receiveShadow = true;
            }
          });
          if (type === 'environment') world.loadCustomEnvironment(object);
          if (type === 'soldiers') combat.setSoldierTemplate(object, gltf.animations || []);
          if (type === 'weapons') combat.setCustomWeapon(object);
          if (type === 'vehicles') world.loadCustomVehicles(object);
        } catch (_) {}
      })());
    }
    await Promise.allSettled(jobs);
  }
}
