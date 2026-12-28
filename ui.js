export class UI {
  constructor(combatRef) {
    this.combat = combatRef;
    this.cooldowns = { medkit: 0, resupply: 0 };
    this.bind();
  }

  bind() {
    const qs = selector => document.querySelector(selector);
    qs('#deploy-button').addEventListener('click', () => this.startGame());
    qs('#resume-button').addEventListener('click', () => this.togglePause(false));
    qs('#exit-button').addEventListener('click', () => this.exitToMenu());
    qs('#supply-button').addEventListener('click', () => this.requestReward('cash'));
    qs('#medkit-button').addEventListener('click', () => this.fieldSupply('medkit'));
    qs('#resupply-button').addEventListener('click', () => this.fieldSupply('resupply'));
    qs('#menu-armory-button').addEventListener('click', () => this.openArmory());
    qs('#pause-armory-button').addEventListener('click', () => this.openArmory());
    qs('#tactical-revive').addEventListener('click', () => this.requestRevive());
    qs('#pause-button').addEventListener('click', () => this.togglePause(true));
    document.querySelectorAll('.close-panel').forEach(button =>
      button.addEventListener('click', () => this.closePanels()));
  }

  startGame() {
    document.querySelector('#main-menu').classList.remove('active');
    document.querySelector('#hud').classList.remove('hidden');
    this.combat.deploy();
  }

  exitToMenu() {
    document.querySelector('#pause-menu').classList.remove('active');
    document.querySelector('#main-menu').classList.add('active');
    document.querySelector('#hud').classList.add('hidden');
    this.combat.active = false;
    this.combat.setPaused(true);
  }

  togglePause(value) {
    if (!this.combat.active) return;
    document.querySelector('#pause-menu').classList.toggle('active', value);
    this.combat.setPaused(value);
  }

  closePanels() {
    document.querySelectorAll('.side-panel').forEach(panel => panel.classList.remove('open'));
    if (this.combat.active) this.combat.setPaused(false);
  }

  openArmory() {
    const grid = document.querySelector('#weapon-options');
    const weapons = [
      ['M4 CARBINE',0,'Standard 5.56 NATO carbine'],
      ['AK-74M',750,'High damage 5.45 platform'],
      ['MK18 HOLO',1250,'Fast red-dot platform'],
      ['SNIPER',2200,'Heavy precision rifle']
    ];
    grid.innerHTML = '';
    weapons.forEach(([name, price, text]) => {
      const owned = name === this.combat.weaponKey;
      const card = document.createElement('article');
      card.className = 'shop-card';
      card.innerHTML = `<div><h3>${name}</h3><p>${text}</p></div><button ${owned?'class="disabled"':''}>${owned?'ISSUED':price?'$'+price:'ISSUED'}</button>`;
      if (!owned) card.querySelector('button').addEventListener('click', () => this.combat.armoryPurchase(name, price));
      grid.appendChild(card);
    });
    document.querySelector('#armory').classList.add('open');
    if (this.combat.active) this.combat.setPaused(true);
  }

  requestReward(type) {
    window.triggerAdReward(type, () => {
      this.combat.applyReward(type);
      this.closePanels();
      this.toast('SUPPLY AUTHORIZED');
    });
  }

  fieldSupply(type) {
    const now = performance.now();
    if (now < this.cooldowns[type]) {
      this.toast(`${type.toUpperCase()} READY IN ${Math.ceil((this.cooldowns[type]-now)/1000)}s`);
      return;
    }
    this.cooldowns[type] = now + 60000;
    window.triggerAdReward(type, () => {
      this.combat.applyReward(type);
      this.toast(type === 'medkit' ? 'MEDKIT APPLIED' : 'AMMUNITION RESUPPLIED');
    });
  }

  requestRevive() {
    document.querySelector('#defeat-screen').classList.remove('active');
    window.triggerAdReward('revive', () => this.combat.revive());
  }

  showContext(eyebrow, title, copy, onConfirm) {
    const modal = document.querySelector('#context-modal');
    document.querySelector('#context-eyebrow').textContent = eyebrow;
    document.querySelector('#context-title').textContent = title;
    document.querySelector('#context-copy').textContent = copy;
    modal.classList.add('active');
    const confirm = document.querySelector('#context-confirm');
    const cancel = document.querySelector('#context-cancel');
    confirm.onclick = () => {
      modal.classList.remove('active');
      window.triggerAdReward('cash', onConfirm);
    };
    cancel.onclick = () => modal.classList.remove('active');
  }

  load() {
    try {
      const save = JSON.parse(localStorage.getItem('tactical_zone_save'));
      if (!save) return;
      this.combat.player.cash = Number(save.cash) || 0;
      this.combat.weaponKey = save.weapon || 'M4 CARBINE';
      this.combat.setWeapon(this.combat.weaponKey);
      this.updateCash(this.combat.player.cash);
    } catch (_) {}
  }

  save(slot) {
    localStorage.setItem('tactical_zone_save', JSON.stringify({
      slot, cash:this.combat.player.cash, weapon:this.combat.weaponKey,
      hp:this.combat.player.hp, armor:this.combat.player.armor, savedAt:Date.now()
    }));
    this.toast('PROGRESS SAVED');
  }

  updateCash(cash) {
    const element = document.querySelector('#cash-value');
    if (element) element.textContent = '$' + cash;
  }

  updateVitals(hp, armor, stamina) {
    document.querySelector('#hp-bar').style.width = Math.max(0,Math.min(100,hp)) + '%';
    document.querySelector('#armor-bar').style.width = Math.max(0,Math.min(100,armor)) + '%';
    document.querySelector('#stamina-bar').style.width = Math.max(0,Math.min(100,stamina)) + '%';
    document.querySelector('#hp-value').textContent = Math.ceil(hp);
  }

  updateWeapon(name, ammo, reserve) {
    document.querySelector('#weapon-name').textContent = name;
    document.querySelector('#ammo-count').textContent = ammo;
    document.querySelector('#reserve-count').textContent = '/' + reserve;
  }

  updateStance(label) { document.querySelector('#stance-label').textContent = label; }
  updateScores() {}
  updateZone(owner, progress) {
    document.querySelector('#zone-owner').textContent = owner;
    document.querySelector('#zone-progress').style.width = Math.max(4,progress*100) + '%';
  }

  hitMarker() {
    const marker = document.querySelector('#hit-marker');
    marker.classList.remove('active');
    void marker.offsetWidth;
    marker.classList.add('active');
    setTimeout(() => marker.classList.remove('active'),90);
  }

  feed(text) {
    const feed = document.querySelector('#score-feed');
    const item = document.createElement('div');
    item.className = 'feed-item';
    item.textContent = text;
    feed.appendChild(item);
    setTimeout(() => item.remove(), 4000);
  }

  toast(text) {
    const toast = document.querySelector('#toast');
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.classList.remove('show'),2200);
  }
}
