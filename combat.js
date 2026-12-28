import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { createSoldier } from './soldier.js';
import { ParticlePool } from './particlePool.js';
import { updatePlayer, fireWeapon, damageAgent } from './combatActions.js';
import { updateAgents, damagePlayer } from './combatAgents.js';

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
    this.move = new THREE.Vector2();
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
    this.raycaster = new THREE.Raycaster();
    this.agents = [];
    this.scores = [0, 0, 0];
    this.zoneOwner = null;
    this.zoneCapture = 0;
    this.spawnProtectionUntil = 0;
    this.player = { position: new THREE.Vector3(-12, 1.7, 38), hp: 100, armor: 50, stamina: 100, cash: 0, eliminated: false };
    this.inventory = {
      'M4 CARBINE': { name: 'M4 CARBINE', damage: 24, fireRate: 95, spread: 0.012, ammo: 30, reserve: 120 },
      'AK-74M': { name: 'AK-74M', damage: 29, fireRate: 115, spread: 0.018, ammo: 30, reserve: 90 },
      'MK18 HOLO': { name: 'MK18 HOLO', damage: 27, fireRate: 88, spread: 0.009, ammo: 30, reserve: 150 },
      'SNIPER': { name: 'SNIPER', damage: 82, fireRate: 850, spread: 0.002, ammo: 5, reserve: 20 }
    };
    this.weaponKey = 'M4 CARBINE';
    this.weapon = { ...this.inventory[this.weaponKey] };
    this.audio = this.createAudio();
    this.particles = new ParticlePool(this.scene);
    this.createWeaponView();
    this.createAgents();
    this.bindInput();
  }

  createAudio() {
    try { return new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return null; }
  }

  tone(frequency, duration, volume = 0.04) {
    if (!this.audio) return;
    if (this.audio.state === 'suspended') this.audio.resume();
    const oscillator = this.audio.createOscillator();
    const gain = this.audio.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, this.audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.audio.currentTime + duration);
    oscillator.connect(gain).connect(this.audio.destination);
    oscillator.start();
    oscillator.stop(this.audio.currentTime + duration);
  }

  createWeaponView() {
    this.weaponView = new THREE.Group();
    this.weaponView.position.set(0.42, -0.38, -0.72);
    this.camera.add(this.weaponView);
    const dark = new THREE.MeshStandardMaterial({ color: 0x171a18, roughness: 0.45, metalness: 0.55 });
    const frame = new THREE.MeshStandardMaterial({ color: 0x353d35, roughness: 0.68, metalness: 0.25 });
    this.weaponView.add(new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.22, 0.78), frame));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.55, 12), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 0.02, -0.72);
    this.weaponView.add(barrel);
  }

  bindInput() {
    addEventListener('keydown', event => {
      this.keys[event.code] = true;
      if (event.code === 'KeyC') this.toggleCrouch();
      if (event.code === 'KeyR') this.reload();
      if (event.code === 'Escape') this.ui.togglePause(true);
    });
    addEventListener('keyup', event => { this.keys[event.code] = false; });
  }

  createAgents() {
    const spawns = [[0,-18,42],[0,-24,34],[1,38,-38],[1,48,-28],[2,-42,-30],[2,-48,-20]];
    spawns.forEach((spawn, index) => {
      const group = createSoldier(spawn[0]);
      group.position.set(spawn[1], 0, spawn[2]);
      group.userData.agent = true;
      this.scene.add(group);
      this.agents.push({ team: spawn[0], name: `S-${index}`, group, hp: 80, alive: true,
        speed: 2 + Math.random(), state: 'patrol', target: this.randomPoint(), fireCooldown: 0, thinkCooldown: 0 });
    });
  }

  randomPoint() {
    const radius = 18 + Math.random() * 48;
    const angle = Math.random() * Math.PI * 2;
    return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  }

  deploy() {
    this.active = true;
    this.paused = false;
    this.player.eliminated = false;
    this.player.hp = 100;
    this.player.armor = 50;
    this.player.position.set(-12, 1.7, 38);
  }

  setPaused(value) { this.paused = value; }
  setMoveInput(x, y) { this.move.set(x, y); }
  setADS(value) { this.ads = value; }
  setSprint(value) { this.sprinting = value && this.player.stamina > 5; }
  setFire(value) { this.firing = value; }
  toggleCrouch() { this.stance = this.stance === 'crouch' ? 'stand' : 'crouch'; }
  pointerLook(x, y) {
    this.yaw -= x * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch - y * 0.0022, -1.45, 1.45);
  }
  jump() {
    if (this.grounded && this.active && !this.paused) {
      this.velocityY = 6.2;
      this.grounded = false;
    }
  }

  setWeapon(name) {
    if (!this.inventory[name]) return false;
    this.weaponKey = name;
    this.weapon = { ...this.inventory[name] };
    this.ui.updateWeapon(name, this.weapon.ammo, this.weapon.reserve);
    return true;
  }

  setCustomWeapon(template) {
    this.weaponView.clear();
    const clone = template.clone(true);
    clone.scale.setScalar(0.9);
    this.weaponView.add(clone);
  }

  setSoldierTemplate(template, animations) {
    for (const agent of this.agents) {
      if (!agent.alive) continue;
      const clone = template.clone(true);
      clone.position.copy(agent.group.position);
      this.scene.remove(agent.group);
      agent.group = clone;
      agent.group.userData.agent = true;
      this.scene.add(clone);
      agent.mixer = animations.length ? new THREE.AnimationMixer(clone) : null;
      if (agent.mixer) agent.mixer.clipAction(animations[0]).play();
    }
  }

  reload() {
    if (this.reloading || this.weapon.reserve <= 0 || this.weapon.ammo === this.inventory[this.weaponKey].ammo) return;
    this.reloading = true;
    setTimeout(() => {
      const loaded = Math.min(this.inventory[this.weaponKey].ammo - this.weapon.ammo, this.weapon.reserve);
      this.weapon.ammo += loaded;
      this.weapon.reserve -= loaded;
      this.reloading = false;
      this.ui.updateWeapon(this.weapon.name, this.weapon.ammo, this.weapon.reserve);
    }, 1800);
  }

  updatePlayer(delta) { updatePlayer(this, delta); }
  fireWeapon() { fireWeapon(this); }
  damageAgent(agent, point) { damageAgent(this, agent, point); }
  updateAgents(delta) { updateAgents(this, delta); }
  damagePlayer(damage) { damagePlayer(this, damage); }

    revive() {
      this.player.eliminated = false;
      this.player.hp = 100;
      this.player.armor = 50;
      this.player.position.set(-12, 1.7, 38);
      this.spawnProtectionUntil = performance.now() + 5000;
      document.querySelector('#defeat-screen').classList.remove('active');
      this.ui.updateVitals(100, 50, 100);
      this.setPaused(false);
    }

    armoryPurchase(name, price) {
      if (this.player.cash < price) {
        this.ui.showContext('ARMORY', 'INSUFFICIENT CASH', 'Watch a rewarded ad for +$500 cash.', () => this.applyReward('cash'), null);
        return false;
      }
      this.player.cash -= price;
      this.setWeapon(name);
      this.ui.updateCash(this.player.cash);
      return true;
    }

    applyReward(type) {
      if (type === 'cash') this.player.cash += 500;
      if (type === 'medkit') { this.player.hp = 100; this.player.armor = 50; }
      if (type === 'resupply') {
        this.weapon.ammo = this.inventory[this.weaponKey].ammo;
        this.weapon.reserve = this.inventory[this.weaponKey].reserve;
        this.ui.updateWeapon(this.weapon.name, this.weapon.ammo, this.weapon.reserve);
      }
      this.ui.updateCash(this.player.cash);
      this.ui.updateVitals(this.player.hp, this.player.armor, this.player.stamina);
    }

    updateZone(delta) {
      const center = new THREE.Vector3(0, 0, 0);
      const counts = [0, 0, 0];
      for (const agent of this.agents) if (agent.alive && agent.group.position.distanceTo(center) < 8) counts[agent.team]++;
      if (this.player.position.distanceTo(center) < 8) counts[0]++;
      const largest = Math.max(...counts);
      const owners = counts.map((value, index) => value === largest && value > 0 ? index : null).filter(value => value !== null);
      if (owners.length === 1) {
        if (this.zoneOwner === owners[0]) this.zoneCapture = Math.min(1, this.zoneCapture + delta * 0.08);
        else { this.zoneOwner = owners[0]; this.zoneCapture = 0; }
        this.ui.updateZone(['WARDOGS','RAZORS','BLACKCELL'][owners[0]], this.zoneCapture);
      } else {
        this.zoneOwner = null;
        this.zoneCapture = Math.max(0, this.zoneCapture - delta * 0.2);
        this.ui.updateZone('CONTESTED', this.zoneCapture);
      }
    }

    update(delta) {
      if (!this.active || this.paused) return;
      this.fireTimer = Math.max(0, this.fireTimer - delta);
      this.updatePlayer(delta);
      this.updateAgents(delta);
      this.updateZone(delta);
      this.particles.update(delta);
    }
  }
