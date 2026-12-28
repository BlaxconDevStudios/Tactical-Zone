import { World } from './world.js';
import { Combat } from './combat.js';
import { UI } from './ui.js';
import { AssetsLoader } from './assetsLoader.js';
import { installAdReward } from './adReward.js';

const canvas = document.querySelector('#game-canvas');
const world = new World(canvas);
const ui = new UI(null);
const combat = new Combat(world, ui);
window.__tacticalCombat = combat;
installAdReward(() => combat);
ui.combat = combat;
ui.load();
world.scene.add(world.camera);
new AssetsLoader().autoLoad(world, combat);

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
