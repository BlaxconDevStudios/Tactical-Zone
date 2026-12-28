import { World } from './world.js';
import { Combat } from './combat.js';
import { UI } from './ui.js';

class AdRewardManager {
  constructor() {
    this.modal = document.querySelector('#ad-modal');
    this.countdown = document.querySelector('#ad-countdown');
    this.status = document.querySelector('#ad-status');
  }

  show(rewardType, onComplete) {
    const externalSdk = window.TacticalZoneAds;
    if (externalSdk && typeof externalSdk.showRewarded === 'function') {
      try {
        externalSdk.showRewarded(rewardType).then(() => onComplete()).catch(() => this.fallback(rewardType, onComplete));
        return;
      } catch (_) {
        this.fallback(rewardType, onComplete);
        return;
      }
    }
    this.fallback(rewardType, onComplete);
  }

  fallback(rewardType, onComplete) {
    let seconds = 5;
    this.status.textContent = `Local test reward: ${rewardType}`;
    this.countdown.textContent = seconds;
    this.modal.classList.add('active');
    const timer = setInterval(() => {
      seconds--;
      this.countdown.textContent = seconds;
      if (seconds <= 0) {
        clearInterval(timer);
        this.modal.classList.remove('active');
        onComplete();
      }
    }, 1000);
  }
}

const adManager = new AdRewardManager();
window.showRewardedAd = (rewardType, onComplete) => adManager.show(rewardType, onComplete);

const canvas = document.querySelector('#game-canvas');
const world = new World(canvas);
const ui = new UI(null);
const combat = new Combat(world, ui);
ui.combat = combat;
ui.load();
world.scene.add(world.camera);

const isTouchDevice = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;

function onResize() {
  world.resize();
}
addEventListener('resize', onResize);

canvas.addEventListener('click', () => {
  if (combat.active && !combat.paused && !isTouchDevice && document.pointerLockElement !== canvas) {
    canvas.requestPointerLock?.();
  }
});

document.addEventListener('pointerlockchange', () => {
  if (!isTouchDevice && combat.active && document.pointerLockElement !== canvas && !combat.paused) {
    ui.togglePause(true);
  }
});

document.addEventListener('mousemove', event => {
  if (document.pointerLockElement === canvas) combat.pointerLook(event.movementX, event.movementY);
});

document.addEventListener('mousedown', event => {
  if (document.pointerLockElement !== canvas || combat.paused) return;
  if (event.button === 0) combat.setFire(true);
  if (event.button === 2) combat.setADS(true);
});
document.addEventListener('mouseup', event => {
  if (event.button === 0) combat.setFire(false);
  if (event.button === 2) combat.setADS(false);
});
addEventListener('contextmenu', event => event.preventDefault());

const mobileControls = document.querySelector('#mobile-controls');
if (isTouchDevice) mobileControls.classList.remove('hidden');

function setupMoveStick() {
  const stick = document.querySelector('#move-stick');
  const knob = document.querySelector('#move-knob');
  let pointerId = null;
  const move = event => {
    if (event.pointerId !== pointerId) return;
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = event.clientX - cx;
    let dy = event.clientY - cy;
    const max = rect.width * 0.34;
    const length = Math.hypot(dx, dy);
    if (length > max) {
      dx = dx / length * max;
      dy = dy / length * max;
    }
    knob.style.transform = `translate(${dx}px,${dy}px)`;
    combat.setMoveInput(dx / max, dy / max);
  };
  stick.addEventListener('pointerdown', event => {
    pointerId = event.pointerId;
    stick.setPointerCapture(pointerId);
  });
  stick.addEventListener('pointermove', move);
  const stop = event => {
    if (event.pointerId !== pointerId) return;
    pointerId = null;
    knob.style.transform = '';
    combat.setMoveInput(0, 0);
  };
  stick.addEventListener('pointerup', stop);
  stick.addEventListener('pointercancel', stop);
}

function setupLookZone() {
  const zone = document.querySelector('#look-zone');
  let pointerId = null;
  let lastX = 0;
  let lastY = 0;
  zone.addEventListener('pointerdown', event => {
    pointerId = event.pointerId;
    lastX = event.clientX;
    lastY = event.clientY;
    zone.setPointerCapture(pointerId);
  });
  zone.addEventListener('pointermove', event => {
    if (event.pointerId !== pointerId) return;
    const dx = event.clientX - lastX;
    const dy = event.clientY - lastY;
    combat.pointerLook(dx, dy);
    lastX = event.clientX;
    lastY = event.clientY;
  });
  const stop = event => { if (event.pointerId === pointerId) pointerId = null; };
  zone.addEventListener('pointerup', stop);
  zone.addEventListener('pointercancel', stop);
}

function holdButton(selector, onDown, onUp = null) {
  const button = document.querySelector(selector);
  button.addEventListener('pointerdown', event => {
    event.preventPropagation();
    button.setPointerCapture(event.pointerId);
    onDown();
  });
  button.addEventListener('pointerup', () => { if (onUp) onUp(); });
  button.addEventListener('pointercancel', () => { if (onUp) onUp(); });
}

if (isTouchDevice) {
  setupMoveStick();
  setupLookZone();
  holdButton('#mobile-fire', () => combat.setFire(true), () => combat.setFire(false));
  holdButton('#mobile-ads', () => combat.setADS(true), () => combat.setADS(false));
  holdButton('#mobile-crouch', () => combat.toggleCrouch());
  holdButton('#mobile-sprint', () => combat.setSprint(true), () => combat.setSprint(false));
  holdButton('#mobile-jump', () => combat.jump());
}

async function handleModelUpload(file) {
  if (!file) return;
  try {
    const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js'),
      import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/DRACOLoader.js')
    ]);
    const draco = new DRACOLoader();
    draco.setDecoderPath('https://www.gstatic.com/draco/v1/decoders/');
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    const buffer = await file.arrayBuffer();
    loader.parse(buffer, '', gltf => {
      gltf.scene.scale.setScalar(0.9);
      combat.weaponView.clear();
      combat.weaponView.add(gltf.scene);
      ui.toast('CUSTOM MODEL EQUIPPED');
    }, error => ui.toast('MODEL LOAD FAILED'));
  } catch (_) {
    ui.toast('3D LOADER UNAVAILABLE');
  }
}

document.querySelector('#model-upload').addEventListener('change', event => handleModelUpload(event.target.files[0]));

const clock = new THREEClockShim();
function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  world.update(delta);
  combat.update(delta);
  world.render();
}

function THREEClockShim() {
  let last = performance.now();
  this.getDelta = () => {
    const now = performance.now();
    const delta = (now - last) / 1000;
    last = now;
    return delta;
  };
}

animate();
