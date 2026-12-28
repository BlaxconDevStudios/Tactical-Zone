import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { animateSoldier } from './soldier.js';

export function updateAgents(combat, delta) {
  for (const agent of combat.agents) {
    if (!agent.alive) continue;
    animateSoldier(agent, delta);
    if (agent.mixer) agent.mixer.update(delta);
    agent.thinkCooldown -= delta;
    agent.fireCooldown -= delta;
    if (agent.thinkCooldown <= 0) {
      agent.thinkCooldown = 1.5 + Math.random() * 2;
      let nearest = Infinity;
      let target = null;
      for (const enemy of combat.agents) {
        if (!enemy.alive || enemy.team === agent.team) continue;
        const distance = enemy.group.position.distanceTo(agent.group.position);
        if (distance < nearest) { nearest = distance; target = enemy.group.position; }
      }
      const playerDistance = agent.group.position.distanceTo(combat.player.position);
      if (playerDistance < nearest) { nearest = playerDistance; target = combat.player.position; }
      if (nearest < 32) { agent.state = 'fight'; agent.target = target; }
      else { agent.state = 'patrol'; if (!agent.target || agent.group.position.distanceTo(agent.target) < 3) agent.target = combat.randomPoint(); }
    }
    if (agent.state === 'fight') {
      agent.group.lookAt(agent.target.x, 1, agent.target.z);
      if (agent.group.position.distanceTo(agent.target) > 12) {
        const direction = agent.target.clone().sub(agent.group.position).setY(0).normalize();
        agent.group.position.addScaledVector(direction, agent.speed * delta);
      }
      if (agent.target === combat.player.position && agent.group.position.distanceTo(agent.target) < 38 && agent.fireCooldown <= 0) {
        agent.fireCooldown = 0.45 + Math.random() * 0.65;
        if (Math.random() < 0.36) damagePlayer(combat, 5 + Math.random() * 7);
      }
    } else {
      const direction = agent.target.clone().sub(agent.group.position).setY(0).normalize();
      agent.group.position.addScaledVector(direction, agent.speed * delta);
    }
  }
}

export function damagePlayer(combat, damage) {
  if (combat.player.eliminated || performance.now() < combat.spawnProtectionUntil) return;
  if (combat.player.armor > 0) {
    const absorbed = Math.min(combat.player.armor, damage * 0.65);
    combat.player.armor -= absorbed;
    damage -= absorbed;
  }
  combat.player.hp -= damage;
  combat.ui.updateVitals(combat.player.hp, combat.player.armor, combat.player.stamina);
  if (combat.player.hp <= 0) {
    combat.player.eliminated = true;
    document.querySelector('#defeat-screen').classList.add('active');
    combat.setPaused(true);
  }
}
