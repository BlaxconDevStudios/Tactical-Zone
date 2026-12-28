import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

const TEAM = { ALLY: 0, ENEMY: 1, RIVAL: 2 };

export class Combat {
  constructor(world, ui) {
    this.world = world;
    this.ui = ui;
    this.scene = world.scene;
    this.camera = world.camera;
    this.paused = true;
    this.active = false;
    this.keys = {};
    this.moveInput = new THREE.Vector2();
    this.yaw = 0;
    this.pitch = 0;
    this.velocityY = 0;
    this.grounded = true;
    this.stance = 'stand';
    this.ads = false;
    this.sprinting = false;
    this.firing = false;
    this.fireTimer = 0;
    this.reloading = false;
    this.zoneCapture = 0;
    this.zoneOwner = null;
    this.cashMultiplierUntil = 0;
    this.airstrikeCharge = false;

    this.player = {
      position: new THREE.Vector3(-12, 1.7, 38),
      hp: 100,
      armor: 50,
      stamina: 100,
      cash: 0,
      eliminated: false,
      score: 0
    };

    this.inventory = {
      'M4 CARBINE': { name: 'M4 CARBINE', damage: 24, fireRate: 95, spread: 0.012, ammo: 30, reserve: 120, color: 0x3a4038 },
      'AK-74M': { name: 'AK-74M', damage: 29, fireRate: 115, spread: 0.018, ammo: 30, reserve: 90, color: 0x5a4937 },
      'MK18 HOLO': { name: 'MK18 HOLO', damage: 27, fireRate: 88, spread: 0.009, ammo: 30, reserve: 150, color: 0x343936 },
      'SNIPER': { name: 'SNIPER', damage: 82, fireRate: 850, spread: 0.002, ammo: 5, reserve: 20, color: 0x4b4b42 }
    };
    for (const key of Object.keys(this.inventory)) this.inventory[key].ammoMax = this.inventory[key].ammo;
    this.weaponKey = 'M4 CARBINE';
    this.weapon = { ...this.inventory[this.weaponKey] };

    this.scores = [0, 0, 0];
    this.agents = [];
    this.raycaster = new THREE.Raycaster();
    this.audio = this.createAudio();
    this.weaponView = null;
    this.muzzleLight = null;
    this.createWeaponView();
    this.createAgents();
    this.bindInput();
  }

  createAudio() {
    let context = null;
    try { context = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {}
    return context;
  }

  tone(frequency, duration, type = 'sawtooth', volume = 0.04) {
    if (!this.audio) return;
    if (this.audio.state === 'suspended') this.audio.resume();
    const osc = this.audio.createOscillator();
    const gain = this.audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, this.audio.currentTime);
    gain.gain.setValueAtTime(volume, this.audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.audio.currentTime + duration);
    osc.connect(gain).connect(this.audio.destination);
    osc.start();
    osc.stop(this.audio.currentTime + duration);
  }

  gunshot() {
    this.tone(82, 0.09, 'sawtooth', 0.055);
    this.tone(155, 0.055, 'square', 0.025);
  }

  explosion(position) {
    this.tone(48, 0.55, 'sawtooth', 0.12);
    for (let i = 0; i < 38; i++) {
      const particle = this.spark(position, 0xffa33a, 0.28);
      particle.velocity = new THREE.Vector3((Math.random() - 0.5) * 18, Math.random() * 12, (Math.random() - 0.5) * 18);
    }
  }

  createWeaponView() {
    this.weaponView = new THREE.Group();
    this.weaponView.position.set(0.42, -0.38, -0.72);
    this.weaponView.rotation.set(-0.03, -0.05, 0);
    this.camera.add(this.weaponView);

    const black = new THREE.MeshStandardMaterial({ color: 0x171a18, roughness: 0.45, metalness: 0.55 });
    const frame = new THREE.MeshStandardMaterial({ color: 0x353d35, roughness: 0.68, metalness: 0.25 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.22, 0.78), frame);
    body.position.z = -0.08;
    body.castShadow = false;
    this.weaponView.add(body);

    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 12), black);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.72);
    this.weaponView.add(barrel);

    const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.42), frame);
    handguard.position.z = -0.55;
    this.weaponView.add(handguard);

    const magazine = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, 0.22), black);
    magazine.position.set(0, -0.25, -0.12);
    magazine.rotation.x = -0.12;
    this.weaponView.add(magazine);

    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.17, 0.48), black);
    stock.position.set(0, -0.02, 0.47);
    this.weaponView.add(stock);

    const optic = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.24), black);
    optic.position.set(0, 0.18, -0.12);
    this.weaponView.add(optic);

    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.068, 24),
      new THREE.MeshBasicMaterial({ color: 0xd44b43, transparent: true, opacity: 0.78 })
    );
    lens.position.set(0, 0.18, -0.245);
    lens.rotation.y = Math.PI;
    this.weaponView.add(lens);

    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.012, 12), new THREE.MeshBasicMaterial({ color: 0xff0000 }));
    dot.position.set(0, 0.18, -0.248);
    dot.rotation.y = Math.PI;
    this.weaponView.add(dot);

    this.muzzleLight = new THREE.PointLight(0xffa25a, 0, 5);
    this.muzzleLight.position.set(0, 0.02, -1.02);
    this.weaponView.add(this.muzzleLight);
  }

  setWeapon(name) {
    if (!this.inventory[name]) return false;
    this.weaponKey = name;
    const config = this.inventory[name];
    this.weapon = { ...config };
    this.ui.updateWeapon(name, this.weapon.ammo, this.weapon.reserve);
    return true;
  }

  getAmmo() { return this.weapon.ammo; }

  createAgent(team, position, name) {
    const colors = [0x6f8b55, 0x9b4b3d, 0x9a8951];
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: colors[team], roughness: 0.72 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x20241f, roughness: 0.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.9, 5, 8), bodyMat);
    body.position.y = 1.05;
    body.castShadow = true;
    group.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), dark);
    head.position.y = 1.85;
    head.castShadow = true;
    group.add(head);
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.9), dark);
    rifle.position.set(0.34, 1.15, -0.45);
    rifle.rotation.x = -0.12;
    group.add(rifle);
    group.position.copy(position);
    group.userData.agent = true;
    this.scene.add(group);

    const agent = {
      team,
      name,
      group,
      hp: team === TEAM.ALLY ? 100 : 80,
      alive: true,
      speed: 2 + Math.random(),
      state: 'patrol',
      target: new THREE.Vector3(),
      fireCooldown: Math.random() * 1,
      thinkCooldown: 0,
      hitFlash: 0
    };
    agent.target = this.randomPatrolPoint();
    this.agents.push(agent);
  }

  createAgents() {
    const spawns = [
      [TEAM.ALLY, -18, 42], [TEAM.ALLY, -24, 34], [TEAM.ALLY, -10, 44],
      [TEAM.ENEMY, 38, -38], [TEAM.ENEMY, 48, -28], [TEAM.ENEMY, 32, -45],
      [TEAM.RIVAL, -42, -30], [TEAM.RIVAL, -48, -20], [TEAM.RIVAL, -35, -38]
    ];
    spawns.forEach((s, i) => {
      this.createAgent(s[0], new THREE.Vector3(s[1], 0, s[2]), ['Wardog', 'Razor', 'Blackcell'][s[0]] + '-' + (i % 3 + 1));
    });
  }

  randomPatrolPoint() {
    const r = 18 + Math.random() * 50;
    const a = Math.random() * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r);
  }

  bindInput() {
    addEventListener('keydown', e => {
      this.keys[e.code] = true;
      if (e.code === 'KeyC') this.toggleCrouch();
      if (e.code === 'KeyR') this.reload();
      if (e.code === 'Escape') this.ui.togglePause(true);
    });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
  }

  deploy() {
    this.active = true;
    this.paused = false;
    this.player.eliminated = false;
    this.player.hp = 100;
    this.player.armor = 50;
    this.player.position.set(-12, 1.7, 38);
    this.yaw = 0;
    this.pitch = 0;
    this.camera.position.copy(this.player.position);
  }

  setPaused(value) { this.paused = value; }

  pointerLook(movementX, movementY) {
    const sensitivity = 0.0022;
    this.yaw -= movementX * sensitivity;
    this.pitch -= movementY * sensitivity;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
  }

  setMoveInput(x, y) { this.moveInput.set(x, y); }
  setADS(value) { this.ads = value; }
  setSprint(value) { this.sprinting = value && this.player.stamina > 5; }
  setFire(value) { this.firing = value; }
  toggleCrouch() {
    if (!this.active) return;
    this.stance = this.stance === 'crouch' ? 'stand' : 'crouch';
  }
  setCrouch(value) { this.stance = value ? 'crouch' : 'stand'; }
  jump() {
    if (this.grounded && this.active && !this.paused) {
      this.velocityY = 6.2;
      this.grounded = false;
    }
  }

  reload() {
    if (this.reloading || this.weapon.ammo === this.inventory[this.weaponKey].ammoMax) return;
    if (this.weapon.reserve <= 0) return;
    this.reloading = true;
    this.ui.toast('RELOADING');
    setTimeout(() => {
      const needed = this.inventory[this.weaponKey].ammo - this.weapon.ammo;
      const loaded = Math.min(needed, this.weapon.reserve);
      this.weapon.ammo += loaded;
      this.weapon.reserve -= loaded;
      this.reloading = false;
      this.ui.updateWeapon(this.weapon.name, this.weapon.ammo, this.weapon.reserve);
    }, 1800);
  }

  fireWeapon() {
    if (this.reloading || this.fireTimer > 0) return;
    if (this.weapon.ammo <= 0) {
      this.reload();
      return;
    }
    this.weapon.ammo--;
    this.fireTimer = this.weapon.fireRate / 1000;
    this.gunshot();

    this.muzzleLight.intensity = 8;
    setTimeout(() => { if (this.muzzleLight) this.muzzleLight.intensity = 0; }, 38);

    const spread = this.weapon.spread * (this.stance === 'crouch' ? 0.55 : 1) * (this.sprinting ? 1.8 : 1) * (this.ads ? 0.35 : 1);
    this.camera.updateMatrixWorld();
    this.raycaster.setFromCamera(new THREE.Vector2((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread), this.camera);
    const targets = [];
    for (const agent of this.agents) if (agent.alive) targets.push(agent.group);
    for (const crate of this.world.crates) if (crate.userData.health > 0) targets.push(crate);
    this.raycaster.intersectObjects([...targets, ...this.world.colliders.map(() => null)].filter(Boolean), true);
    const directTargets = targets.flatMap(t => t.children.length ? [t, ...t.children] : [t]);
    const hits = this.raycaster.intersectObjects(directTargets, false);

    if (hits.length) {
      const hit = hits[0];
      let agent = null;
      let crate = hit.object;
      while (crate && !crate.userData.agent && !crate.userData.destroyable) crate = crate.parent;
      if (crate && crate.userData.agent) agent = this.agents.find(a => a.group === crate);
      if (!agent) {
        for (const a of this.agents) {
          if (hit.object === a.group || a.group.children.includes(hit.object) || a.group.children.some(c => c.children.includes(hit.object))) {
            agent = a;
            break;
          }
        }
      }
      if (agent && agent.alive) {
        const teamHit = agent.team === TEAM.ALLY;
        if (!teamHit) {
          this.damageAgent(agent, this.weapon.damage, hit.point);
          this.ui.hitMarker();
        } else {
          this.damageAgent(agent, this.weapon.damage * 0.35, hit.point);
          this.ui.toast('FRATRICIDE WARNING');
        }
      } else if (hit.object.parent && hit.object.parent.userData.destroyable) {
        this.damageCrate(hit.object.parent, this.weapon.damage, hit.point);
      }
    }

    this.ui.updateWeapon(this.weapon.name, this.weapon.ammo, this.weapon.reserve);
  }

  damageCrate(crate, damage, point) {
    crate.userData.health -= damage;
    this.hitEffect(point);
    if (crate.userData.health <= 0) {
      this.world.scene.remove(crate);
      this.world.crates = this.world.crates.filter(c => c !== crate);
      this.explosion(crate.position.clone());
    }
  }

  damageAgent(agent, damage, point) {
    agent.hp -= damage;
    this.hitEffect(point);
    agent.hitFlash = 0.12;
    if (agent.hp <= 0) this.eliminateAgent(agent);
  }

  hitEffect(point) {
    for (let i = 0; i < 5; i++) {
      const p = this.spark(point, 0xc94a3d, 0.65);
      p.velocity = new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2.5, (Math.random() - 0.5) * 3);
    }
  }

  spark(point, color, size) {
    const particle = new THREE.Mesh(new THREE.SphereGeometry(size * 0.035, 4, 3), new THREE.MeshBasicMaterial({ color }));
    particle.position.copy(point);
    particle.life = 0.55;
    particle.velocity = new THREE.Vector3();
    this.scene.add(particle);
    if (!this.particles) this.particles = [];
    this.particles.push(particle);
    return particle;
  }

  eliminateAgent(agent) {
    agent.alive = false;
    agent.group.visible = false;
    if (agent.team !== TEAM.ALLY) {
      this.addCash(agent.team === TEAM.ENEMY ? 180 : 150);
      this.player.score++;
      this.ui.feed('ELIMINATION  +' + (this.cashMultiplier() ? '$360' : '$180'));
    }
  }

  damagePlayer(damage, sourceName) {
    if (this.player.eliminated) return;
    if (this.player.armor > 0) {
      const absorbed = Math.min(this.player.armor, damage * 0.65);
      this.player.armor -= absorbed;
      damage -= absorbed;
    }
    this.player.hp -= damage;
    this.ui.updateVitals(this.player.hp, this.player.armor, this.player.stamina);
    if (this.player.hp <= 0) this.eliminatePlayer(sourceName);
  }

  eliminatePlayer(sourceName) {
    this.player.eliminated = true;
    this.player.hp = 0;
    this.ui.updateVitals(0, this.player.armor, this.player.stamina);
    this.ui.showContext(
      'UNIT DOWN',
      'WATCH AD TO REVIVE',
      'Respawn at the forward line with full health and armor.',
      () => this.revive(),
      () => this.respawn()
    );
  }

  revive() {
    this.player.eliminated = false;
    this.player.hp = 100;
    this.player.armor = 50;
    this.player.position.set(-12, 1.7, 38);
    this.ui.updateVitals(100, 50, 100);
  }

  respawn() {
    this.revive();
  }

  cashMultiplier() {
    return performance.now() < this.cashMultiplierUntil;
  }

  addCash(base) {
    const amount = base * (this.cashMultiplier() ? 2 : 1);
    this.player.cash += amount;
    this.ui.updateCash(this.player.cash);
  }

  armoryPurchase(name, price) {
    if (this.player.cash >= price) {
      this.player.cash -= price;
      this.setWeapon(name);
      this.weapon.ammo = this.inventory[name].ammo;
      this.weapon.reserve = this.inventory[name].reserve;
      this.ui.updateCash(this.player.cash);
      this.ui.updateWeapon(name, this.weapon.ammo, this.weapon.reserve);
      this.ui.toast(name + ' ISSUED');
      return true;
    }
    this.ui.showContext(
      'ARMORY',
      'INSUFFICIENT CASH',
      'Watch a rewarded ad for an Emergency Cash Drop.',
      () => this.ui.requestReward('cash', () => { this.addCash(500); }),
      null
    );
    return false;
  }

  applyReward(type) {
    if (type === 'cash') this.addCash(500);
    if (type === 'medkit') {
      this.player.hp = 100;
      this.player.armor = 50;
      this.ui.updateVitals(100, 50, this.player.stamina);
    }
    if (type === 'multiplier') this.cashMultiplierUntil = performance.now() + 3 * 60 * 1000;
    if (type === 'weapon') {
      this.weapon.damage *= 1.8;
      this.weapon.ammo = 12;
      this.weapon.reserve = 24;
      this.airstrikeCharge = true;
      this.ui.updateWeapon('AIRSTRIKE READY', this.weapon.ammo, this.weapon.reserve);
      setTimeout(() => this.ui.updateWeapon(this.weapon.name, this.weapon.ammo, this.weapon.reserve), 3000);
    }
  }

  callAirstrike() {
    if (!this.airstrikeCharge) return;
    this.airstrikeCharge = false;
    const position = new THREE.Vector3(0, 0.5, 0);
    this.explosion(position);
    for (const agent of this.agents) {
      if (agent.alive && agent.group.position.distanceTo(position) < 9) this.eliminateAgent(agent);
    }
  }

  updatePlayer(delta) {
    const standHeight = 1.7;
    const crouchHeight = 1.05;
    const targetHeight = this.stance === 'crouch' ? crouchHeight : standHeight;
    this.player.position.y = THREE.MathUtils.lerp(this.player.position.y, targetHeight, 1 - Math.pow(0.001, delta));

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    let inputX = this.moveInput.x;
    let inputY = this.moveInput.y;
    if (this.keys.KeyA) inputX -= 1;
    if (this.keys.KeyD) inputX += 1;
    if (this.keys.KeyW) inputY -= 1;
    if (this.keys.KeyS) inputY += 1;
    inputX = THREE.MathUtils.clamp(inputX, -1, 1);
    inputY = THREE.MathUtils.clamp(inputY, -1, 1);

    this.sprinting = (this.keys.ShiftLeft || this.keys.ShiftRight) && inputY < 0.1 && this.player.stamina > 1;
    if (this.stance === 'crouch') this.sprinting = false;

    let speed = this.stance === 'crouch' ? 2.7 : 5.2;
    if (this.sprinting) {
      speed = 9;
      this.player.stamina = Math.max(0, this.player.stamina - 20 * delta);
    } else {
      this.player.stamina = Math.min(100, this.player.stamina + 12 * delta);
    }
    if (this.sprinting && this.player.stamina <= 0) this.sprinting = false;

    const move = forward.multiplyScalar(-inputY).add(right.multiplyScalar(inputX));
    if (move.lengthSq() > 1) move.normalize();
    if (move.lengthSq() > 0.01) {
      const next = this.player.position.clone().add(move.multiplyScalar(speed * delta));
      if (!this.world.isBlocked(next, 0.55)) this.player.position.copy(next);
      this.player.position.x = THREE.MathUtils.clamp(this.player.position.x, -125, 125);
      this.player.position.z = THREE.MathUtils.clamp(this.player.position.z, -125, 125);
    }

    this.velocityY -= 16 * delta;
    this.player.position.y += this.velocityY * delta;
    if (this.player.position.y <= targetHeight) {
      this.player.position.y = targetHeight;
      this.velocityY = 0;
      this.grounded = true;
    }

    this.camera.position.copy(this.player.position);
    this.camera.rotation.set(this.pitch, this.yaw, 0);

    const targetFov = this.ads ? 42 : (this.sprinting ? 74 : 70);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.pow(0.0001, delta));
    this.camera.updateProjectionMatrix();

    const adsPos = new THREE.Vector3(-0.01, -0.245, -0.4);
    const standPos = this.sprinting
      ? new THREE.Vector3(0.55, -0.55, -0.58)
      : new THREE.Vector3(0.42, -0.38, -0.72);
    const targetWeaponPos = this.ads ? adsPos : standPos;
    this.weaponView.position.lerp(targetWeaponPos, 1 - Math.pow(0.0008, delta));
    this.weaponView.visible = !this.sprinting;
    this.ui.updateVitals(this.player.hp, this.player.armor, this.player.stamina);
    this.ui.updateStance(this.sprinting ? 'SPRINTING' : (this.ads ? 'ADS' : (this.stance === 'crouch' ? 'CROUCHING' : 'STANDING')));

    if (this.firing) this.fireWeapon();
  }

  updateAgents(delta) {
    for (const agent of this.agents) {
      if (!agent.alive) continue;
      agent.hitFlash = Math.max(0, agent.hitFlash - delta);
      agent.thinkCooldown -= delta;
      agent.fireCooldown -= delta;

      if (agent.thinkCooldown <= 0) {
        agent.thinkCooldown = 1 + Math.random() * 2;
        const zoneDistance = agent.group.position.distanceTo(new THREE.Vector3(0, 0, 0));
        let nearestEnemy = null;
        let nearestDistance = 32;
        for (const target of this.agents) {
          if (!target.alive || target.team === agent.team) continue;
          const d = target.group.position.distanceTo(agent.group.position);
          if (d < nearestDistance) { nearestDistance = d; nearestEnemy = target; }
        }
        const playerDistance = agent.group.position.distanceTo(this.player.position);
        if (playerDistance < nearestDistance) { nearestDistance = playerDistance; nearestEnemy = { team: TEAM.ALLY, player: true }; }

        if (nearestEnemy) agent.state = 'fight';
        else if (zoneDistance > 10) agent.state = 'capture';
        else agent.state = 'cover';
      }

      let destination = agent.target;
      if (agent.state === 'capture') destination = new THREE.Vector3(0, 0, 0);
      if (agent.state === 'cover') destination = agent.target;

      if (agent.state === 'fight') {
        let targetPos = this.player.position;
        let targetAlive = true;
        let targetTeam = TEAM.ALLY;
        let nearest = Infinity;
        for (const target of this.agents) {
          if (!target.alive || target.team === agent.team) continue;
          const d = target.group.position.distanceTo(agent.group.position);
          if (d < nearest) { nearest = d; targetPos = target.group.position; targetAlive = true; targetTeam = target.team; }
        }
        if (this.player.position.distanceTo(agent.group.position) < nearest) {
          nearest = this.player.position.distanceTo(agent.group.position);
          targetPos = this.player.position;
          targetTeam = TEAM.ALLY;
        }
        if (nearest > 14) destination = targetPos;
        else if (nearest < 7) destination = agent.group.position.clone().add(agent.group.position.clone().sub(targetPos).normalize().multiplyScalar(8));

        agent.group.lookAt(targetPos.x, 1, targetPos.z);
        if (nearest < 38 && agent.fireCooldown <= 0) {
          agent.fireCooldown = 0.35 + Math.random() * 0.7;
          this.agentFire(agent, targetTeam, targetPos, nearest);
        }
      } else {
        if (agent.group.position.distanceTo(destination) < 3) agent.target = this.randomPatrolPoint();
        agent.group.lookAt(destination.x, 1, destination.z);
      }

      const to = destination.clone().sub(agent.group.position);
      to.y = 0;
      if (to.length() > 1.3 && agent.state !== 'fight') {
        to.normalize();
        const next = agent.group.position.clone().add(to.multiplyScalar(agent.speed * delta));
        if (!this.world.isBlocked(next, 0.45)) agent.group.position.copy(next);
      } else if (agent.state === 'fight' && destination && agent.group.position.distanceTo(destination) > 1.3) {
        to.normalize();
        const next = agent.group.position.clone().add(to.multiplyScalar(agent.speed * 0.6 * delta));
        if (!this.world.isBlocked(next, 0.45)) agent.group.position.copy(next);
      }
    }
  }

  agentFire(agent, targetTeam, targetPos, distance) {
    const accuracy = Math.max(0.08, 0.48 - distance * 0.009);
    if (targetTeam === TEAM.ALLY && Math.random() < accuracy) {
      this.damagePlayer(5 + Math.random() * 7, agent.name);
    }
  }

  updateZone(delta) {
    const inside = this.agents.filter(a => a.alive && a.group.position.distanceTo(new THREE.Vector3(0, 0, 0)) < 8);
    const playerInside = this.player.position.distanceTo(new THREE.Vector3(0, 0, 0)) < 8;
    if (playerInside) inside.push({ team: TEAM.ALLY });

    const counts = [0, 0, 0];
    inside.forEach(a => counts[a.team]++);
    const largest = Math.max(...counts);
    const owners = counts.map((v, i) => v === largest && v > 0 ? i : null).filter(v => v !== null);

    if (owners.length === 1) {
      const owner = owners[0];
      if (this.zoneOwner === owner) this.zoneCapture = Math.min(1, this.zoneCapture + delta * 0.08);
      else {
        this.zoneOwner = owner;
        this.zoneCapture = Math.max(0, this.zoneCapture - delta * 0.35);
      }
      if (this.zoneOwner === 0 && this.zoneCapture > 0.99) {
        this.zoneCapture = 0;
        this.scores[0] += 1;
        this.addCash(350);
        this.ui.feed('ZONE SECURED  +$350');
      }
    } else {
      this.zoneOwner = null;
      this.zoneCapture = Math.max(0, this.zoneCapture - delta * 0.2);
    }

    if (owners.length === 1) {
      const ownerNames = ['WARDOGS', 'RAZORS', 'BLACKCELL'];
      this.ui.updateZone(ownerNames[owners[0]], this.zoneCapture);
    } else {
      this.ui.updateZone('CONTESTED', this.zoneCapture);
    }
  }

  updateParticles(delta) {
    if (!this.particles) return;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= delta;
      p.velocity.y -= 7 * delta;
      p.position.addScaledVector(p.velocity, delta);
      if (p.life <= 0) {
        this.scene.remove(p);
        this.particles.splice(i, 1);
      }
    }
  }

  respawnAgent(agent) {
    const spawn = agent.team === TEAM.ALLY ? new THREE.Vector3(-18, 0, 42)
      : agent.team === TEAM.ENEMY ? new THREE.Vector3(38, 0, -38)
      : new THREE.Vector3(-42, 0, -30);
    agent.group.position.copy(spawn);
    agent.group.visible = true;
    agent.alive = true;
    agent.hp = 80;
  }

  update(delta) {
    if (!this.active || this.paused) return;
    this.fireTimer = Math.max(0, this.fireTimer - delta);
    this.updatePlayer(delta);
    this.updateAgents(delta);
    this.updateZone(delta);
    this.updateParticles(delta);
    this.ui.updateScores(this.scores);

    for (const agent of this.agents) {
      if (!agent.alive && Math.random() < delta * 0.035) this.respawnAgent(agent);
    }
  }
}
