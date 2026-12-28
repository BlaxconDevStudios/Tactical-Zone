import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x82909a);
    this.scene.fog = new THREE.FogExp2(0x7e8990, 0.0042);

    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 700);
    this.camera.rotation.order = 'YXZ';

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.clock = new THREE.Clock();
    this.crates = [];
    this.colliders = [];
    this.cover = [];
    this.zone = null;
    this.coverMeshes = [];
    this.buildWorld();
  }

  mat(color, roughness = 0.78, metalness = 0.05) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
  }

  mesh(geometry, material, position, rotation = null, cast = true, receive = true) {
    const object = new THREE.Mesh(geometry, material);
    if (position) object.position.set(position.x, position.y, position.z);
    if (rotation) object.rotation.set(rotation.x, rotation.y, rotation.z);
    object.castShadow = cast;
    object.receiveShadow = receive;
    this.scene.add(object);
    return object;
  }

  box(size, position, color, roughness = 0.8, metalness = 0.05) {
    return this.mesh(new THREE.BoxGeometry(size.x, size.y, size.z), this.mat(color, roughness, metalness), position);
  }

  buildWorld() {
    const hemi = new THREE.HemisphereLight(0xbfcbd3, 0x3d4934, 1.15);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe7c2, 3.2);
    sun.position.set(-90, 120, 50);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -120;
    sun.shadow.camera.right = 120;
    sun.shadow.camera.top = 120;
    sun.shadow.camera.bottom = -120;
    sun.shadow.camera.far = 300;
    sun.shadow.bias = -0.00025;
    this.scene.add(sun);

    const ground = this.mesh(
      new THREE.PlaneGeometry(260, 260, 40, 40),
      this.mat(0x596148, 1),
      new THREE.Vector3(0, -0.02, 0),
      new THREE.Vector3(-Math.PI / 2, 0, 0),
      false,
      true
    );
    const pos = ground.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      pos.setZ(i, Math.sin(x * 0.035) * 0.9 + Math.cos(y * 0.04) * 0.7);
    }
    ground.geometry.computeVertexNormals();

    this.createMountainRange();
    this.createOutpost();
    this.createZone();
    this.createRoad();
  }

  createMountainRange() {
    const mountainMat = this.mat(0x6a7068, 1);
    for (let i = 0; i < 15; i++) {
      const angle = (i / 15) * Math.PI * 2;
      const radius = 155 + (i % 3) * 12;
      const height = 35 + (i % 5) * 7;
      const mountain = this.mesh(
        new THREE.ConeGeometry(28 + (i % 4) * 5, height, 7),
        mountainMat,
        new THREE.Vector3(Math.cos(angle) * radius, height / 2 - 5, Math.sin(angle) * radius),
        null,
        false,
        true
      );
      mountain.rotation.y = i;
    }
  }

  createRoad() {
    const roadMat = this.mat(0x494b44, 0.95);
    const road = this.mesh(new THREE.PlaneGeometry(18, 180), roadMat, new THREE.Vector3(-42, 0.02, 0), new THREE.Vector3(-Math.PI / 2, 0, 0), false, true);
    for (let i = -80; i < 80; i += 12) {
      this.box(new THREE.Vector3(0.15, 0.03, 5), new THREE.Vector3(-42, 0.06, i), 0xa19a78, 1);
    }
  }

  addBuilding(x, z, w, d, h) {
    const building = this.box(new THREE.Vector3(w, h, d), new THREE.Vector3(x, h / 2, z), 0x77766c, 0.88);
    this.colliders.push({ type: 'box', cx: x, cz: z, hx: w / 2 + 0.5, hz: d / 2 + 0.5, y: h });

    const roof = this.box(new THREE.Vector3(w + 1, 0.5, d + 1), new THREE.Vector3(x, h + 0.25, z), 0x50534e, 0.95);
    for (let i = -w / 2 + 2; i < w / 2; i += 4) {
      this.box(new THREE.Vector3(2.2, 1.8, 0.12), new THREE.Vector3(x + i, h * 0.65, z + d / 2 + 0.07), 0x242d2e, 0.25, 0.2);
    }
    return building;
  }

  createOutpost() {
    this.addBuilding(-28, -22, 18, 13, 9);
    this.addBuilding(28, -31, 15, 12, 7);
    this.addBuilding(43, 25, 20, 14, 11);
    this.addBuilding(-38, 38, 16, 15, 8);

    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const radius = 55 + (i % 3) * 4;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (Math.abs(x) < 14 && Math.abs(z) < 14) continue;
      this.createCover(new THREE.Vector3(x, 0, z), i % 2 ? 4 : 6, i % 3 === 0 ? 1.4 : 1.1);
    }

    for (let i = 0; i < 10; i++) {
      const angle = i * 2.399;
      this.createCrate(new THREE.Vector3(Math.cos(angle) * (18 + i % 3 * 5), 0, Math.sin(angle) * (18 + i % 3 * 5)));
    }

    const tower = this.box(new THREE.Vector3(6, 12, 6), new THREE.Vector3(-48, 6, -5), 0x5e6258);
    this.box(new THREE.Vector3(9, 1, 9), new THREE.Vector3(-48, 12.5, -5), 0x4b4f48);
  }

  createCover(position, width = 4, height = 1.2) {
    const barricade = this.box(new THREE.Vector3(width, height, 1.2), new THREE.Vector3(position.x, height / 2, position.z), 0x777967, 0.82);
    barricade.rotation.y = position.x > 0 ? 0.2 : -0.2;
    this.colliders.push({ type: 'box', cx: position.x, cz: position.z, hx: width / 2 + 0.35, hz: 0.95, y: height });
    this.cover.push(barricade);
  }

  createCrate(position) {
    const group = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 2.2), this.mat(0x59613f, 0.72, 0.12));
    base.castShadow = base.receiveShadow = true;
    group.add(base);
    for (const y of [-0.7, 0.7]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.12, 2.35), this.mat(0x30352c, 0.6, 0.3));
      brace.position.y = y;
      group.add(brace);
    }
    group.position.set(position.x, 0.9, position.z);
    group.userData.health = 60;
    group.userData.destroyable = true;
    this.scene.add(group);
    this.crates.push(group);
  }

  createZone() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(7.2, 8.2, 64),
      new THREE.MeshBasicMaterial({ color: 0x61d4ad, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    ring.renderOrder = 3;
    this.scene.add(ring);

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(7.2, 64),
      new THREE.MeshBasicMaterial({ color: 0x49a98e, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.09;
    this.scene.add(disc);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 24, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x56d9b5, transparent: true, opacity: 0.07, side: THREE.DoubleSide, depthWrite: false })
    );
    beam.position.y = 12;
    this.scene.add(beam);

    const beacon = this.box(new THREE.Vector3(1.5, 4, 1.5), new THREE.Vector3(0, 2, 0), 0x343936, 0.4, 0.7);
    const beaconLight = new THREE.PointLight(0x67ffcf, 5, 18);
    beaconLight.position.set(0, 5, 0);
    this.scene.add(beaconLight);
    this.zone = { ring, disc, beam, beacon, light: beaconLight, position: new THREE.Vector3(0, 0, 0) };
  }

  isBlocked(position, radius = 0.55) {
    for (const c of this.colliders) {
      if (Math.abs(position.x - c.cx) < c.hx + radius && Math.abs(position.z - c.cz) < c.hz + radius) {
        return true;
      }
    }
    return false;
  }

  update(delta) {
    if (this.zone) {
      this.zone.ring.rotation.z += delta * 0.12;
      this.zone.beam.material.opacity = 0.055 + Math.sin(performance.now() * 0.002) * 0.018;
      this.zone.light.intensity = 4 + Math.sin(performance.now() * 0.004) * 1.5;
    }
  }

  resize() {
    this.camera.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
