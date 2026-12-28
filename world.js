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
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.crates = [];
    this.colliders = [];
    this.vehicles = [];
    this.buildWorld();
  }

  mat(color, roughness = 0.78, metalness = 0.05) {
    return new THREE.MeshStandardMaterial({ color, roughness, metalness });
  }

  mesh(geometry, material, position, cast = true, receive = true) {
    const object = new THREE.Mesh(geometry, material);
    if (position) object.position.copy(position);
    object.castShadow = cast;
    object.receiveShadow = receive;
    this.scene.add(object);
    return object;
  }

  box(size, position, color) {
    return this.mesh(new THREE.BoxGeometry(size.x, size.y, size.z), this.mat(color), position);
  }

  buildWorld() {
    this.createSky();
    this.scene.add(new THREE.HemisphereLight(0xbfcbd3, 0x3d4934, 1.15));
    const sun = new THREE.DirectionalLight(0xffe7c2, 3.2);
    sun.position.set(-90, 120, 50);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = sun.shadow.camera.bottom = -120;
    sun.shadow.camera.right = sun.shadow.camera.top = 120;
    sun.shadow.camera.far = 300;
    this.scene.add(sun);
    const ground = this.mesh(new THREE.PlaneGeometry(260, 260, 32, 32), this.mat(0x596148, 1),
      new THREE.Vector3(0, -0.02, 0), false, true);
    ground.rotation.x = -Math.PI / 2;
    const position = ground.geometry.attributes.position;
    for (let i = 0; i < position.count; i++) {
      position.setZ(i, Math.sin(position.getX(i) * 0.035) * 0.9 + Math.cos(position.getY(i) * 0.04) * 0.7);
    }
    ground.geometry.computeVertexNormals();
    this.createMountains();
    this.createOutpost();
    this.createZone();
    this.createVehicles();
  }

  createSky() {
    const sky = new THREE.Mesh(new THREE.SphereGeometry(280, 24, 12),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 p; void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader: 'varying vec3 p; void main(){float h=max(normalize(p).y,0.0);gl_FragColor=vec4(mix(vec3(.72,.68,.58),vec3(.38,.52,.61),h),1.0);}'
      }));
    this.scene.add(sky);
  }

  createMountains() {
    for (let i = 0; i < 12; i++) {
      const angle = i / 12 * Math.PI * 2;
      const radius = 155;
      const height = 38 + i % 5 * 6;
      const mountain = this.mesh(new THREE.ConeGeometry(32, height, 7), this.mat(0x6a7068, 1),
        new THREE.Vector3(Math.cos(angle) * radius, height / 2 - 5, Math.sin(angle) * radius), false, true);
      mountain.rotation.y = i;
    }
  }

  createOutpost() {
    const buildings = [[-28,-22,18,13,9],[28,-31,15,12,7],[43,25,20,14,11],[-38,38,16,15,8]];
    buildings.forEach(([x,z,w,d,h]) => {
      this.box(new THREE.Vector3(w,h,d), new THREE.Vector3(x,h/2,z), 0x77766c);
      this.colliders.push({ cx:x, cz:z, hx:w/2+0.5, hz:d/2+0.5 });
      this.box(new THREE.Vector3(w+1,.5,d+1), new THREE.Vector3(x,h+.25,z), 0x50534e);
    });
    for (let i = 0; i < 16; i++) {
      const angle = i / 16 * Math.PI * 2;
      const radius = 55;
      const position = new THREE.Vector3(Math.cos(angle)*radius, 0, Math.sin(angle)*radius);
      if (Math.abs(position.x) < 14 && Math.abs(position.z) < 14) continue;
      const width = i % 2 ? 4 : 6;
      const height = i % 3 ? 1.1 : 1.4;
      this.box(new THREE.Vector3(width,height,1.2), new THREE.Vector3(position.x,height/2,position.z), 0x777967);
      this.colliders.push({ cx:position.x, cz:position.z, hx:width/2+.35, hz:.95 });
    }
    for (let i = 0; i < 8; i++) {
      const angle = i * 2.399;
      const crate = this.box(new THREE.Vector3(2.2,1.8,2.2),
        new THREE.Vector3(Math.cos(angle)*22, .9, Math.sin(angle)*22), 0x59613f);
      crate.userData.health = 60;
      crate.userData.destroyable = true;
      this.crates.push(crate);
    }
    this.box(new THREE.Vector3(6,12,6), new THREE.Vector3(-48,6,-5), 0x5e6258);
  }

  createZone() {
    const ring = new THREE.Mesh(new THREE.RingGeometry(7.2,8.2,48),
      new THREE.MeshBasicMaterial({ color:0x61d4ad, transparent:true, opacity:.75, side:THREE.DoubleSide }));
    ring.rotation.x = -Math.PI/2;
    ring.position.y = .08;
    this.scene.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(7.2,7.2,24,24,1,true),
      new THREE.MeshBasicMaterial({ color:0x56d9b5, transparent:true, opacity:.07, side:THREE.DoubleSide, depthWrite:false }));
    beam.position.y = 12;
    this.scene.add(beam);
    const light = new THREE.PointLight(0x67ffcf,5,18);
    light.position.y = 5;
    this.scene.add(light);
    this.zone = { ring, beam, light };
  }

  createVehicles() {
    for (let i=0;i<4;i++) {
      const vehicle = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.4,1.1,6.2), this.mat(i%2?0x3f4640:0x4b5842,.72,.12));
      body.position.y = 1.15;
      vehicle.add(body);
      for (const x of [-1.7,1.7]) for (const z of [-1.8,1.8]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(.65,.65,.38,12), this.mat(0x202320,.58,.35));
        wheel.rotation.z = Math.PI/2;
        wheel.position.set(x,.72,z);
        vehicle.add(wheel);
      }
      vehicle.position.set(-48+i*8,0,18+(i%2)*6);
      vehicle.rotation.y = i%2 ? 1.25 : -.15;
      this.scene.add(vehicle);
      this.vehicles.push(vehicle);
    }
  }

  loadCustomEnvironment(object) {
    if (this.customEnvironment) this.scene.remove(this.customEnvironment);
    this.customEnvironment = object;
    this.scene.add(object);
  }

  loadCustomVehicles(template) {
    for (const vehicle of this.vehicles) this.scene.remove(vehicle);
    this.vehicles = [];
    for (let i=0;i<4;i++) {
      const vehicle = template.clone(true);
      vehicle.position.set(-48+i*8,0,18+(i%2)*6);
      vehicle.rotation.y = i%2 ? 1.25 : -.15;
      vehicle.traverse(child => { if (child.isMesh) { child.castShadow=true; child.receiveShadow=true; } });
      this.scene.add(vehicle);
      this.vehicles.push(vehicle);
    }
  }

  isBlocked(position, radius=.55) {
    return this.colliders.some(c => Math.abs(position.x-c.cx)<c.hx+radius && Math.abs(position.z-c.cz)<c.hz+radius);
  }

  update(delta) {
    if (this.zone) {
      this.zone.ring.rotation.z += delta*.12;
      this.zone.beam.material.opacity = .055+Math.sin(performance.now()*.002)*.018;
      this.zone.light.intensity = 4+Math.sin(performance.now()*.004)*1.5;
    }
  }

  resize() {
    this.camera.aspect = innerWidth/innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(innerWidth, innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio,1.5));
  }

  render() { this.renderer.render(this.scene,this.camera); }
}
