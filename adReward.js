export class AdRewardManager {
  constructor() {
    this.modal = document.querySelector('#ad-modal');
    this.countdown = document.querySelector('#ad-countdown');
    this.status = document.querySelector('#ad-status');
  }

  show(type, complete) {
    const sdk = window.TacticalZoneAds;
    if (sdk?.showRewarded) {
      try {
        Promise.resolve(sdk.showRewarded(type)).then(complete).catch(() => this.fallback(type, complete));
        return;
      } catch (_) {}
    }
    this.fallback(type, complete);
  }

  fallback(type, complete) {
    let seconds = 5;
    this.status.textContent = `Local test reward: ${type}`;
    this.countdown.textContent = String(seconds);
    this.modal.classList.add('active');
    const timer = setInterval(() => {
      seconds--;
      this.countdown.textContent = String(seconds);
      if (seconds <= 0) {
        clearInterval(timer);
        this.modal.classList.remove('active');
        complete();
      }
    }, 1000);
  }
}

export function installAdReward(combatRef) {
  const manager = new AdRewardManager();
  window.triggerAdReward = (actionType, onRewardGranted) => {
    const combat = combatRef();
    const wasPaused = combat?.paused;
    if (combat) combat.setPaused(true);
    if (combat?.audio?.suspend) combat.audio.suspend();
    const finish = () => {
      Promise.resolve(onRewardGranted?.()).finally(() => {
        if (combat?.audio?.resume) combat.audio.resume();
        if (combat?.active && !wasPaused) combat.setPaused(false);
      });
    };
    manager.show(actionType, finish);
  };
  window.showRewardedAd = (type, complete) => window.triggerAdReward(type, complete);
}
