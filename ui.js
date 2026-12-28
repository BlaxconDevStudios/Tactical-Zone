export class UI {
  constructor(combatRef) {
    this.combat = combatRef;
    this.activePanel = null;
    this.pausedFromContext = false;
    this.bind();
    this.populateShop();
  }

  bind() {
    const qs = s => document.querySelector(s);
    qs('#deploy-button').addEventListener('click', () => this.startGame());
    qs('#resume-button').addEventListener('click', () => this.togglePause(false));
    qs('#exit-button').addEventListener('click', () => this.exitToMenu());
    qs('#supply-button').addEventListener('click', () => this.openAdShop());
    qs('#menu-ad-button').addEventListener('click', () => this.openAdShop(true));
    qs('#pause-ad-button').addEventListener('click', () => this.openAdShop());
    qs('#menu-armory-button').addEventListener('click', () => this.openArmory(true));
    qs('#pause-armory-button').addEventListener('click', () => this.openArmory());

    document.querySelectorAll('.close-panel').forEach(button => button.addEventListener('click', () => this.closePanels()));
    document.querySelectorAll('.save-row button').forEach(button => {
      button.addEventListener('click', () => this.save(button.dataset.slot));
    });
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
    this.combat.setPaused(true);
    this.combat.active = false;
  }

  togglePause(value) {
    if (!this.combat.active) return;
    const menu = document.querySelector('#pause-menu');
    menu.classList.toggle('active', value);
    this.combat.setPaused(value);
    if (value) this.closePanels();
  }

  closePanels() {
    document.querySelectorAll('.side-panel').forEach(p => p.classList.remove('open'));
    this.activePanel = null;
    if (this.combat.active && !document.querySelector('#pause-menu').classList.contains('active')) {
      this.combat.setPaused(false);
    }
  }

  openAdShop(menuOnly = false) {
    this.activePanel = 'ad';
    document.querySelector('#ad-shop').classList.add('open');
    if (this.combat.active) this.combat.setPaused(true);
  }

  openArmory(menuOnly = false) {
    this.populateArmory();
    this.activePanel = 'armory';
    document.querySelector('#armory').classList.add('open');
    if (this.combat.active) this.combat.setPaused(true);
  }

  populateShop() {
    const options = [
      { type: 'cash', title: 'EMERGENCY CASH DROP', text: 'Instant quartermaster transfer. +$500 Cash.', label: 'WATCH AD' },
      { type: 'medkit', title: 'MEDKIT & ARMOR BOOST', text: 'Restore 100% HP and refill 50 Armor.', label: 'WATCH AD' },
      { type: 'multiplier', title: '2X CASH MULTIPLIER', text: 'Double eliminations and zone capture rewards for 3 minutes.', label: 'ACTIVATE' },
      { type: 'weapon', title: 'AIRSTRIKE / HEAVY TRIAL', text: 'Unlock high-damage weapon or call an instant orbital strike.', label: 'WATCH AD' }
    ];
    const grid = document.querySelector('#ad-options');
    grid.innerHTML = '';
    options.forEach(option => {
      const card = document.createElement('article');
      card.className = 'shop-card';
      card.innerHTML = `<div><h3>${option.title}</h3><p>${option.text}</p></div><button>${option.label}</button>`;
      card.querySelector('button').addEventListener('click', () => this.requestReward(option.type));
      grid.appendChild(card);
    });
  }

  populateArmory() {
    const weapons = [
      ['M4 CARBINE', 0, 'Standard 5.56 NATO carbine'],
      ['AK-74M', 750, 'High damage 5.45 platform'],
      ['MK18 HOLO', 1250, 'Fast fire rate red-dot platform'],
      ['SNIPER', 2200, 'Heavy precision anti-operator rifle']
    ];
    const grid = document.querySelector('#weapon-options');
    grid.innerHTML = '';
    weapons.forEach(([name, price, text]) => {
      const card = document.createElement('article');
      card.className = 'shop-card';
      const owned = name === this.combat.weaponKey;
      card.innerHTML = `<div><h3>${name}</h3><p>${text}</p></div><button ${owned ? 'class="disabled"' : ''}>${owned ? 'ISSUED' : price ? '$' + price : 'ISSUED'}</button>`;
      const button = card.querySelector('button');
      if (!owned) button.addEventListener('click', () => this.combat.armoryPurchase(name, price));
      grid.appendChild(card);
    });
  }

  requestReward(rewardType, onComplete = null) {
    const complete = () => {
      this.combat.applyReward(rewardType);
      if (onComplete) onComplete();
      if (rewardType === 'weapon') this.combat.callAirstrike();
      this.closePanels();
      this.toast('SUPPLY AUTHORIZED');
    };
    window.showRewardedAd(rewardType, complete);
  }

  showContext(eyebrow, title, copy, onConfirm, onCancel) {
    const modal = document.querySelector('#context-modal');
    document.querySelector('#context-eyebrow').textContent = eyebrow;
    document.querySelector('#context-title').textContent = title;
    document.querySelector('#context-copy').textContent = copy;
    modal.classList.add('active');
    if (this.combat.active) this.combat.setPaused(true);

    const confirm = document.querySelector('#context-confirm');
    const cancel = document.querySelector('#context-cancel');
    const clean = () => {
      modal.classList.remove('active');
      confirm.onclick = null;
      cancel.onclick = null;
    };
    confirm.onclick = () => {
      clean();
      this.requestReward('medkit', onConfirm);
    };
    cancel.onclick = () => {
      clean();
      if (onCancel) onCancel();
      else if (this.combat.active) this.combat.setPaused(false);
    };
  }

  save(slot) {
    const save = {
      slot,
      cash: this.combat.player.cash,
      weapon: this.combat.weaponKey,
      hp: this.combat.player.hp,
      armor: this.combat.player.armor,
      savedAt: Date.now()
    };
    localStorage.setItem('tactical_zone_save', JSON.stringify(save));
    this.toast('PROGRESS SAVED TO SLOT ' + slot);
  }

  load() {
    try {
      const save = JSON.parse(localStorage.getItem('tactical_zone_save'));
      if (!save) return;
      this.combat.player.cash = Number(save.cash) || 0;
      this.combat.weaponKey = save.weapon || 'M4 CARBINE';
      this.combat.player.armor = Number(save.armor) || 50;
      this.combat.setWeapon(this.combat.weaponKey);
      this.updateCash(this.combat.player.cash);
    } catch (_) {}
  }

  updateCash(cash) {
    document.querySelector('#shop-cash').textContent = '$' + cash;
    document.querySelector('#armory-cash').textContent = '$' + cash;
  }

  updateVitals(hp, armor, stamina) {
    hp = Math.max(0, Math.min(100, hp));
    armor = Math.max(0, Math.min(100, armor));
    stamina = Math.max(0, Math.min(100, stamina));
    document.querySelector('#hp-bar').style.width = hp + '%';
    document.querySelector('#armor-bar').style.width = armor + '%';
    document.querySelector('#stamina-bar').style.width = stamina + '%';
    document.querySelector('#hp-value').textContent = Math.ceil(hp);
    document.querySelector('#armor-value').textContent = Math.ceil(armor);
  }

  updateWeapon(name, ammo, reserve) {
    document.querySelector('#weapon-name').textContent = name;
    document.querySelector('#ammo-count').textContent = ammo;
    document.querySelector('#reserve-count').text = reserve;
    document.querySelector('#reserve-count').textContent = '/' + reserve;
  }

  updateStance(label) {
    document.querySelector('#stance-label').textContent = label;
  }

  updateScores(scores) {
    document.querySelector('#ally-score').textContent = scores[0];
    document.querySelector('#enemy-score').textContent = scores[1];
    document.querySelector('#rival-score').textContent = scores[2];
  }

  updateZone(owner, progress) {
    document.querySelector('#zone-owner').textContent = owner;
    document.querySelector('#zone-progress').style.width = Math.max(4, progress * 100) + '%';
  }

  hitMarker() {
    const marker = document.querySelector('#hit-marker');
    marker.classList.remove('active');
    void marker.offsetWidth;
    marker.classList.add('active');
    setTimeout(() => marker.classList.remove('active'), 90);
  }

  feed(text) {
    const feed = document.querySelector('#score-feed');
    const item = document.createElement('div');
    item.className = 'feed-item';
    item.textContent = text;
    feed.appendChild(item);
    setTimeout(() => item.remove(), 4100);
  }

  toast(text) {
    const toast = document.querySelector('#toast');
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  }
}
