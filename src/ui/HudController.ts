import { MAX_GRENADES, PERKS, WEAPONS } from '../game/constants';
import { loadLeaderboard, saveSettings } from '../game/storage';
import type { DifficultyId, GameHudState, GameSettings, GraphicsQuality, MapId, PowerUpType, VisualStyle } from '../game/types';

export interface HudCallbacks {
  onDeploy: () => void;
  onExtinction?: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnToMenu: () => void;
  onMapSelect: (mapId: MapId) => void;
  onSettingsChange: (next: GameSettings) => void;
  onCoopHost?: () => void;
  onCoopJoin?: (code: string) => void;
  onCoopLeave?: () => void;
}

/**
 * Pure DOM HUD & menu controller decoupled from Three.js render loop.
 * Updates only mutated nodes to stay silky-smooth at 60fps.
 */
export class HudController {
  private readonly cb: HudCallbacks;
  private settings: GameSettings;

  private readonly el = {
    menu: document.getElementById('menu-overlay')!,
    hud: document.getElementById('hud')!,
    pause: document.getElementById('pause-overlay')!,
    gameover: document.getElementById('gameover-overlay')!,
    dmgVig: document.getElementById('vignette-damage')!,
    dmgArc: document.getElementById('damage-arc'),
    lowHpVig: document.getElementById('vignette-lowhp'),
    healVig: document.getElementById('vignette-heal')!,
    nukeFlash: document.getElementById('flash-nuke')!,
    zone: document.getElementById('hud-zone')!,
    power: document.getElementById('hud-power')!,
    fps: document.getElementById('hud-fps')!,
    perks: document.getElementById('hud-perks')!,
    hpFill: document.getElementById('hud-hp-fill')!,
    hpText: document.getElementById('hud-hp-text')!,
    powerups: document.getElementById('hud-powerups')!,
    banner: document.getElementById('hud-banner')!,
    bannerTitle: document.getElementById('banner-title')!,
    bannerSub: document.getElementById('banner-sub')!,
    crosshairWrap: document.getElementById('crosshair-wrap')!,
    crosshair: document.getElementById('crosshair')!,
    hitmarker: document.getElementById('hitmarker')!,
    soundCaptions: document.getElementById('sound-captions'),
    interact: document.getElementById('interact-prompt')!,
    interactKey: document.getElementById('interact-key')!,
    interactLabel: document.getElementById('interact-label')!,
    interactSub: document.getElementById('interact-sub')!,
    interactCost: document.getElementById('interact-cost')!,
    reloadWrap: document.getElementById('reload-wrap')!,
    reloadFill: document.getElementById('reload-fill')!,
    lockHint: document.getElementById('lock-hint')!,
    popups: document.getElementById('hud-popups')!,
    points: document.getElementById('hud-points')!,
    tallies: document.getElementById('hud-round-tallies')!,
    remaining: document.getElementById('hud-remaining')!,
    weaponSec: document.getElementById('hud-weapon-sec')!,
    weaponName: document.getElementById('hud-weapon-name')!,
    ammoMag: document.getElementById('hud-ammo-mag')!,
    ammoRes: document.getElementById('hud-ammo-res')!,
    medkits: document.getElementById('hud-medkits')!,
    grenades: document.getElementById('hud-grenades')!,
    staminaFill: document.getElementById('hud-stamina-fill')!,
    goRecord: document.getElementById('go-record-badge')!,
    goRound: document.getElementById('go-round')!,
    goKills: document.getElementById('go-kills')!,
    goHeadshots: document.getElementById('go-headshots')!,
    goAccuracy: document.getElementById('go-accuracy')!,
    goScore: document.getElementById('go-score')!,
    settingsDialog: document.getElementById('settings-dialog') as HTMLDialogElement,
    recordsDialog: document.getElementById('records-dialog') as HTMLDialogElement,
    coopDialog: document.getElementById('coop-dialog') as HTMLDialogElement,
    recordsBody: document.getElementById('records-body')!,
  };

  private lastPerkKey = '';
  private lastPopupKey = '';
  private lastPowerUpsKey = '';
  private lastRound = -1;
  private lastGrenades = -1;
  private lastMedkits = -1;
  private lastZone = '';
  private lastPowerOn: boolean | null = null;
  private lastFps = -1;
  private lastHpPct = -1;
  private lastHpText = -1;
  private lastPoints = -1;
  private lastRemaining = -1;
  private lastWeaponKey = '';
  private lastAmmoKey = '';
  private lastSecKey = '';
  private lastSpreadPx = -1;
  private lastStaminaPct = -1;
  private lastBannerKey = '';
  private lastInteractKey = '';
  private lastReloadPct = -1;
  private lastDmgVig = '';
  private lastDmgArcOp = '';
  private lastDmgAngle = '';
  private lastLowHpVig = '';
  private lastHealVig = '';
  private lastNukeVig = '';
  private lastHmAlpha = '';
  private lastHmCol = '';

  constructor(initialSettings: GameSettings, cb: HudCallbacks) {
    this.settings = { ...initialSettings };
    this.cb = cb;
    this.installDialogLightDismissFallback();
    this.bindControls();
    this.syncSettingsInputs();
  }

  private installDialogLightDismissFallback(): void {
    // Fallback for browsers missing closedby="any" (modern-web-guidance)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent, dialog: HTMLDialogElement): boolean => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      for (const dialog of document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]')) {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => {
          pressedOutside = outside(e, dialog);
        });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e, dialog)) dialog.close();
        });
      }
    }
  }

  private bindControls(): void {
    document.getElementById('btn-deploy')!.addEventListener('click', () => this.cb.onDeploy());
    document.getElementById('btn-extinction')?.addEventListener('click', () => this.cb.onExtinction?.());
    document.getElementById('btn-resume')!.addEventListener('click', () => this.cb.onResume());
    document.getElementById('btn-restart-pause')!.addEventListener('click', () => this.cb.onRestart());
    document.getElementById('btn-menu-pause')!.addEventListener('click', () => this.cb.onReturnToMenu());
    document.getElementById('btn-redeploy')!.addEventListener('click', () => this.cb.onRestart());
    document.getElementById('btn-go-menu')!.addEventListener('click', () => this.cb.onReturnToMenu());

    document.getElementById('btn-open-settings')!.addEventListener('click', () => this.el.settingsDialog.showModal());
    document.getElementById('btn-settings-pause')!.addEventListener('click', () => this.el.settingsDialog.showModal());
    document.getElementById('btn-open-records')!.addEventListener('click', () => {
      this.renderLeaderboard();
      this.el.recordsDialog.showModal();
    });
    document.getElementById('btn-open-coop')?.addEventListener('click', () => this.el.coopDialog.showModal());
    document.getElementById('btn-coop-host')?.addEventListener('click', () => this.cb.onCoopHost?.());
    document.getElementById('btn-coop-leave')?.addEventListener('click', () => this.cb.onCoopLeave?.());
    document.getElementById('btn-coop-join')?.addEventListener('click', () => {
      const inp = document.getElementById('coop-join-input') as HTMLInputElement | null;
      if (inp) this.cb.onCoopJoin?.(inp.value);
    });
    document.getElementById('btn-coop-copy')?.addEventListener('click', () => {
      const code = document.getElementById('coop-code')?.textContent?.trim();
      if (code && code !== '-----') void navigator.clipboard?.writeText(code);
    });

    // Map selector buttons
    document.querySelectorAll<HTMLButtonElement>('[data-map]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.map as MapId;
        this.settings.mapId = id;
        saveSettings(this.settings);
        document.querySelectorAll('[data-map]').forEach((b) => b.classList.toggle('active', b === btn));
        this.cb.onMapSelect(id);
      });
    });

    // Difficulty selector buttons
    document.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.diff as DifficultyId;
        this.settings.difficulty = id;
        saveSettings(this.settings);
        document.querySelectorAll('[data-diff]').forEach((b) => b.classList.toggle('active', b === btn));
        this.cb.onSettingsChange(this.settings);
      });
    });

    // Range sliders (with CSS custom property sync for WebKit/Blink & fallback!)
    const bindRange = (id: string, valId: string, fmt: (v: number) => string, key: keyof GameSettings): void => {
      const input = document.getElementById(id) as HTMLInputElement;
      const out = document.getElementById(valId)!;
      const sync = (): void => {
        input.style.setProperty('--attr-min', input.min || '0');
        input.style.setProperty('--attr-max', input.max || '100');
        input.style.setProperty('--control-value', input.value);
        const num = Number(input.value);
        out.textContent = fmt(num);
        input.setAttribute('aria-valuetext', fmt(num));
      };
      input.addEventListener('input', () => {
        (this.settings[key] as number) = Number(input.value);
        sync();
        saveSettings(this.settings);
        this.cb.onSettingsChange(this.settings);
      });
      sync();
    };

    bindRange('set-sens', 'val-sens', (v) => v.toFixed(1), 'sensitivity');
    bindRange('set-fov', 'val-fov', (v) => `${Math.round(v)}°`, 'fov');
    bindRange('set-master', 'val-master', (v) => `${Math.round(v * 100)}%`, 'masterVolume');
    bindRange('set-sfx', 'val-sfx', (v) => `${Math.round(v * 100)}%`, 'sfxVolume');
    if (document.getElementById('set-creature')) {
      bindRange('set-creature', 'val-creature', (v) => `${Math.round(v * 100)}%`, 'creatureVolume');
    }
    bindRange('set-music', 'val-music', (v) => `${Math.round(v * 100)}%`, 'musicVolume');
    bindRange('set-amb', 'val-amb', (v) => `${Math.round(v * 100)}%`, 'ambienceVolume');
    bindRange('set-ui', 'val-ui', (v) => `${Math.round(v * 100)}%`, 'uiVolume');
    if (document.getElementById('set-brightness')) {
      bindRange('set-brightness', 'val-brightness', (v) => `${Math.round(v * 100)}%`, 'brightness');
    }
    if (document.getElementById('set-touch-sens')) {
      bindRange('set-touch-sens', 'val-touch-sens', (v) => v.toFixed(1), 'touchSensitivity');
    }
    document.getElementById('btn-open-credits')?.addEventListener('click', () => {
      (document.getElementById('credits-dialog') as HTMLDialogElement | null)?.showModal();
    });

    const gfx = document.getElementById('set-gfx') as HTMLSelectElement;
    gfx.addEventListener('change', () => {
      this.settings.graphics = gfx.value as GraphicsQuality;
      saveSettings(this.settings);
      this.cb.onSettingsChange(this.settings);
    });

    const fpsCap = document.getElementById('set-fpscap') as HTMLSelectElement | null;
    fpsCap?.addEventListener('change', () => {
      this.settings.frameCap = fpsCap.value as '30' | '60' | 'uncapped';
      saveSettings(this.settings);
      this.cb.onSettingsChange(this.settings);
    });

    const resetAutoBtn = document.getElementById('btn-reset-auto') as HTMLButtonElement | null;
    resetAutoBtn?.addEventListener('click', () => {
      this.settings.graphics = 'auto';
      this.settings.frameCap = '60';
      saveSettings(this.settings);
      this.syncSettingsInputs();
      this.cb.onSettingsChange(this.settings);
    });

    const styleSel = document.getElementById('set-style') as HTMLSelectElement | null;
    styleSel?.addEventListener('change', () => {
      this.settings.visualStyle = styleSel.value as VisualStyle;
      saveSettings(this.settings);
      this.cb.onSettingsChange(this.settings);
    });

    const horrorSel = document.getElementById('set-horror') as HTMLSelectElement | null;
    horrorSel?.addEventListener('change', () => {
      this.settings.horrorIntensity = horrorSel.value as 'full' | 'moderate' | 'reduced';
      saveSettings(this.settings);
      this.cb.onSettingsChange(this.settings);
    });

    // One-time clinical 18+ content advisory
    const matureDialog = document.getElementById('mature-dialog') as HTMLDialogElement | null;
    const MATURE_ACK_KEY = 'nacht_zero_mature_ack_v1';
    if (matureDialog) {
      let acked = false;
      try {
        acked = localStorage.getItem(MATURE_ACK_KEY) === '1';
      } catch {
        acked = true;
      }
      if (!acked) {
        try {
          matureDialog.showModal();
        } catch {
          // ignore if modal cannot open in headless context
        }
      }
      const closeMature = (mode: 'full' | 'reduced'): void => {
        this.settings.horrorIntensity = mode;
        saveSettings(this.settings);
        this.syncSettingsInputs();
        this.cb.onSettingsChange(this.settings);
        try {
          localStorage.setItem(MATURE_ACK_KEY, '1');
        } catch {
          // ignore storage errors
        }
        matureDialog.close();
      };
      document.getElementById('btn-mature-accept')?.addEventListener('click', () => closeMature('full'));
      document.getElementById('btn-mature-reduced')?.addEventListener('click', () => closeMature('reduced'));
    }

    const bindCheck = (id: string, key: 'muted' | 'invertY' | 'showCrosshair' | 'reducedMotion' | 'reducedFlashing' | 'audioReducedIntensity' | 'directionalCaptions'): void => {
      const cb = document.getElementById(id) as HTMLInputElement | null;
      if (!cb) return;
      cb.addEventListener('change', () => {
        this.settings[key] = cb.checked;
        saveSettings(this.settings);
        this.cb.onSettingsChange(this.settings);
      });
    };
    bindCheck('set-mute', 'muted');
    bindCheck('set-invert', 'invertY');
    bindCheck('set-crosshair', 'showCrosshair');
    bindCheck('set-reduced', 'reducedMotion');
    bindCheck('set-reduced-flash', 'reducedFlashing');
    bindCheck('set-audio-reduced', 'audioReducedIntensity');
    bindCheck('set-captions', 'directionalCaptions');
  }

  private syncSettingsInputs(): void {
    document.querySelectorAll<HTMLButtonElement>('[data-map]').forEach((b) =>
      b.classList.toggle('active', b.dataset.map === this.settings.mapId)
    );
    document.querySelectorAll<HTMLButtonElement>('[data-diff]').forEach((b) =>
      b.classList.toggle('active', b.dataset.diff === this.settings.difficulty)
    );
    const setRange = (id: string, val: number, fmt: (v: number) => string, valId: string): void => {
      const input = document.getElementById(id) as HTMLInputElement;
      input.value = String(val);
      input.style.setProperty('--attr-min', input.min || '0');
      input.style.setProperty('--attr-max', input.max || '100');
      input.style.setProperty('--control-value', String(val));
      document.getElementById(valId)!.textContent = fmt(val);
    };
    setRange('set-sens', this.settings.sensitivity, (v) => v.toFixed(1), 'val-sens');
    setRange('set-fov', this.settings.fov, (v) => `${Math.round(v)}°`, 'val-fov');
    setRange('set-master', this.settings.masterVolume, (v) => `${Math.round(v * 100)}%`, 'val-master');
    setRange('set-sfx', this.settings.sfxVolume, (v) => `${Math.round(v * 100)}%`, 'val-sfx');
    if (document.getElementById('set-creature')) {
      setRange('set-creature', this.settings.creatureVolume ?? 0.85, (v) => `${Math.round(v * 100)}%`, 'val-creature');
    }
    setRange('set-music', this.settings.musicVolume, (v) => `${Math.round(v * 100)}%`, 'val-music');
    setRange('set-amb', this.settings.ambienceVolume, (v) => `${Math.round(v * 100)}%`, 'val-amb');
    setRange('set-ui', this.settings.uiVolume, (v) => `${Math.round(v * 100)}%`, 'val-ui');
    if (document.getElementById('set-brightness')) {
      setRange('set-brightness', this.settings.brightness ?? 1.0, (v) => `${Math.round(v * 100)}%`, 'val-brightness');
    }
    if (document.getElementById('set-touch-sens')) {
      setRange('set-touch-sens', this.settings.touchSensitivity ?? 1.0, (v) => v.toFixed(1), 'val-touch-sens');
    }
    (document.getElementById('set-gfx') as HTMLSelectElement).value = this.settings.graphics;
    const fpsCap = document.getElementById('set-fpscap') as HTMLSelectElement | null;
    if (fpsCap) fpsCap.value = this.settings.frameCap ?? '60';
    const styleSel = document.getElementById('set-style') as HTMLSelectElement | null;
    if (styleSel) styleSel.value = this.settings.visualStyle;
    const horrorSel = document.getElementById('set-horror') as HTMLSelectElement | null;
    if (horrorSel) horrorSel.value = this.settings.horrorIntensity ?? 'full';
    (document.getElementById('set-mute') as HTMLInputElement).checked = this.settings.muted;
    (document.getElementById('set-invert') as HTMLInputElement).checked = this.settings.invertY;
    (document.getElementById('set-crosshair') as HTMLInputElement).checked = this.settings.showCrosshair;
    (document.getElementById('set-reduced') as HTMLInputElement).checked = this.settings.reducedMotion;
    const rf = document.getElementById('set-reduced-flash') as HTMLInputElement | null;
    if (rf) rf.checked = Boolean(this.settings.reducedFlashing);
    const ar = document.getElementById('set-audio-reduced') as HTMLInputElement | null;
    if (ar) ar.checked = Boolean(this.settings.audioReducedIntensity);
    const cap = document.getElementById('set-captions') as HTMLInputElement | null;
    if (cap) cap.checked = Boolean(this.settings.directionalCaptions);
  }

  private captionHideTimer: number | null = null;
  public showSoundCaption(text: string): void {
    const el = this.el.soundCaptions;
    if (!el) return;
    el.textContent = text;
    el.classList.remove('hidden');
    if (this.captionHideTimer !== null) window.clearTimeout(this.captionHideTimer);
    this.captionHideTimer = window.setTimeout(() => {
      el.classList.add('hidden');
    }, 2600);
  }

  public clearSoundCaption(): void {
    if (this.el.soundCaptions) this.el.soundCaptions.classList.add('hidden');
  }

  public setCoopStatus(status: string, code: string | null, isActive: boolean): void {
    const s = document.getElementById('coop-status');
    const c = document.getElementById('coop-code');
    const copy = document.getElementById('btn-coop-copy');
    const leave = document.getElementById('btn-coop-leave');
    if (s) s.textContent = status;
    if (c) c.textContent = code ?? '-----';
    if (copy) copy.hidden = !code;
    if (leave) leave.hidden = !isActive;
  }

  private renderLeaderboard(): void {
    const list = loadLeaderboard();
    if (list.length === 0) {
      this.el.recordsBody.innerHTML = '<p class="records-empty">NO SURVIVAL RUNS RECORDED YET.</p>';
      return;
    }
    const rows = list
      .map(
        (r, i) => `<tr>
          <td>#${i + 1}</td>
          <td>DEPOT</td>
          <td>${r.difficulty.toUpperCase()}</td>
          <td>${r.round}</td>
          <td>${r.kills}</td>
          <td>${r.score.toLocaleString()}</td>
        </tr>`
      )
      .join('');
    this.el.recordsBody.innerHTML = `<table class="records-table">
      <thead><tr><th>RANK</th><th>MAP</th><th>LEVEL</th><th>RND</th><th>KILLS</th><th>SCORE</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
  }

  public update(s: GameHudState): void {
    this.el.menu.classList.toggle('hidden', s.phase !== 'menu');
    this.el.hud.classList.toggle('hidden', s.phase !== 'playing' && s.phase !== 'reviving');
    this.el.pause.classList.toggle('hidden', s.phase !== 'paused');
    this.el.gameover.classList.toggle('hidden', s.phase !== 'gameover');
    if ((s.phase === 'playing' || s.phase === 'reviving') && this.el.coopDialog.open) {
      this.el.coopDialog.close();
    }

    const dmgOp = Math.min(0.62, s.damageAlpha * 0.72).toFixed(2);
    if (dmgOp !== this.lastDmgVig) { this.lastDmgVig = dmgOp; this.el.dmgVig.style.opacity = dmgOp; }
    if (this.el.dmgArc) {
      const arcOp = Math.min(1.0, s.damageAlpha * 1.15).toFixed(2);
      if (arcOp !== this.lastDmgArcOp) {
        this.lastDmgArcOp = arcOp;
        this.el.dmgArc.style.opacity = arcOp;
      }
      const deg = `${Math.round(((s.damageHitAngle ?? 0) * 180) / Math.PI)}deg`;
      if (deg !== this.lastDmgAngle) {
        this.lastDmgAngle = deg;
        this.el.dmgArc.style.setProperty('--hit-angle', deg);
      }
    }
    if (this.el.lowHpVig) {
      const lowOp = Math.max(0, Math.min(0.75, s.lowHpVignette ?? 0)).toFixed(2);
      if (lowOp !== this.lastLowHpVig) {
        this.lastLowHpVig = lowOp;
        this.el.lowHpVig.style.opacity = lowOp;
      }
    }
    const healOp = s.healPulse.toFixed(2);
    if (healOp !== this.lastHealVig) { this.lastHealVig = healOp; this.el.healVig.style.opacity = healOp; }
    const nukeOp = s.nukeFlash.toFixed(2);
    if (nukeOp !== this.lastNukeVig) { this.lastNukeVig = nukeOp; this.el.nukeFlash.style.opacity = nukeOp; }

    if (s.phase === 'gameover') {
      const acc = s.shotsFired > 0 ? Math.round((s.shotsHit / s.shotsFired) * 100) : 0;
      this.el.goRound.textContent = String(s.round);
      this.el.goKills.textContent = String(s.kills);
      this.el.goHeadshots.textContent = String(s.headshots);
      this.el.goAccuracy.textContent = `${acc}%`;
      this.el.goScore.textContent = s.totalScore.toLocaleString();
      this.el.goRecord.classList.toggle('hidden', !s.isNewHighScore);
      return;
    }

    if (s.phase !== 'playing' && s.phase !== 'reviving') return;

    const zoneText = s.coopCount && s.coopCount > 1 ? `${s.zoneName} · SQUAD ${s.coopCount}/4` : s.zoneName;
    if (zoneText !== this.lastZone) { this.lastZone = zoneText; this.el.zone.textContent = zoneText; }
    if (s.powerOn !== this.lastPowerOn) {
      this.lastPowerOn = s.powerOn;
      this.el.power.textContent = s.powerOn ? 'POWER ON' : 'NO POWER';
      this.el.power.className = `power-pill ${s.powerOn ? 'on' : 'off'}`;
    }
    if (s.fps !== this.lastFps) { this.lastFps = s.fps; this.el.fps.textContent = `${s.fps} FPS`; }

    // Health bar
    const hpPct = Math.round(Math.max(0, Math.min(100, (s.health / s.maxHealth) * 100)));
    if (hpPct !== this.lastHpPct) {
      this.lastHpPct = hpPct;
      this.el.hpFill.style.width = `${hpPct}%`;
      this.el.hpFill.style.backgroundColor = hpPct < 35 ? '#ef4444' : hpPct < 65 ? '#f59e0b' : '#ece7dc';
    }
    if (s.health !== this.lastHpText) { this.lastHpText = s.health; this.el.hpText.textContent = String(s.health); }

    // Perks
    const perkKey = s.perks.join(',');
    if (perkKey !== this.lastPerkKey) {
      this.lastPerkKey = perkKey;
      this.el.perks.innerHTML = s.perks
        .map((id) => {
          const p = PERKS[id];
          return `<span class="perk-badge" style="background:${p.hex}" title="${p.name}">${p.shortName}</span>`;
        })
        .join('');
    }

    // Active Power-Up Timers (dirty-checked — zero innerHTML thrash when idle!)
    const activeEntries = (Object.entries(s.activePowerUps) as [PowerUpType, number][]).filter(([, t]) => t > 0);
    const puKey = activeEntries.map(([type, t]) => `${type}:${Math.ceil(t)}`).join(',');
    if (puKey !== this.lastPowerUpsKey) {
      this.lastPowerUpsKey = puKey;
      this.el.powerups.innerHTML = activeEntries
        .map(([type, t]) => {
          const col = type === 'insta_kill' ? '#ef4444' : '#fbbf24';
          const lbl = type === 'insta_kill' ? 'INSTA-KILL' : '2× POINTS';
          return `<span class="powerup-chip" style="border-color:${col};color:${col}">${lbl} ${Math.ceil(t)}S</span>`;
        })
        .join('');
    }

    // Banner (prioritize DOWNED bleedout countdown in co-op!)
    const effectiveBanner = s.isDowned ? 'DOWNED' : s.bannerText;
    const effectiveSub = s.isDowned
      ? `BLEEDING OUT · ${Math.ceil(s.bleedoutTimer ?? 0)}S · WAIT FOR REVIVE`
      : s.bannerSubtext ?? '';
    const bAlpha = s.isDowned ? '1.00' : s.bannerAlpha.toFixed(2);
    const bKey = `${bAlpha}|${effectiveBanner ?? ''}|${effectiveSub}`;
    if (bKey !== this.lastBannerKey) {
      this.lastBannerKey = bKey;
      this.el.banner.style.opacity = bAlpha;
      if (effectiveBanner) this.el.bannerTitle.textContent = effectiveBanner;
      this.el.bannerSub.textContent = effectiveSub;
    }

    // Crosshair & Hitmarker
    this.el.crosshairWrap.classList.toggle('hidden', !this.settings.showCrosshair || s.isAds);
    const spreadPx = Math.round(6 + s.spreadFactor * 240 + (s.isSprinting ? 10 : 0));
    if (spreadPx !== this.lastSpreadPx) {
      this.lastSpreadPx = spreadPx;
      this.el.crosshair.style.setProperty('--spread', `${spreadPx}px`);
    }
    const hmAlpha = s.hitmarkerAlpha.toFixed(2);
    if (hmAlpha !== this.lastHmAlpha) { this.lastHmAlpha = hmAlpha; this.el.hitmarker.style.opacity = hmAlpha; }
    const hmCol = s.hitmarkerKind === 'headshot' ? '#fbbf24' : s.hitmarkerKind === 'kill' ? '#ef4444' : '#ffffff';
    if (hmCol !== this.lastHmCol) { this.lastHmCol = hmCol; this.el.hitmarker.style.setProperty('--hm-color', hmCol); }

    // Interact prompt
    if (s.interactPrompt) {
      const ip = s.interactPrompt;
      const ipKey = `${ip.id}|${ip.key}|${ip.label}|${ip.sublabel ?? ''}|${ip.cost ?? ''}|${ip.canAfford}`;
      if (ipKey !== this.lastInteractKey) {
        this.lastInteractKey = ipKey;
        this.el.interact.classList.remove('hidden');
        this.el.interactKey.textContent = ip.key;
        this.el.interactLabel.textContent = ip.label;
        this.el.interactSub.textContent = ip.sublabel ?? '';
        if (ip.cost !== undefined) {
          this.el.interactCost.textContent = `${ip.cost} PTS`;
          this.el.interactCost.classList.toggle('unaffordable', !ip.canAfford);
        } else {
          this.el.interactCost.textContent = '';
        }
      }
    } else if (this.lastInteractKey !== '') {
      this.lastInteractKey = '';
      this.el.interact.classList.add('hidden');
    }

    // Reload bar & pointer lock hint (auto-hide hint when an interact prompt is shown)
    this.el.reloadWrap.classList.toggle('hidden', !s.isReloading);
    if (s.isReloading) {
      const rp = Math.round(s.reloadProgress * 100);
      if (rp !== this.lastReloadPct) { this.lastReloadPct = rp; this.el.reloadFill.style.width = `${rp}%`; }
    } else {
      this.lastReloadPct = -1;
    }
    this.el.lockHint.classList.toggle('hidden', s.pointerLocked || s.phase !== 'playing' || Boolean(s.interactPrompt));

    // Points & popups
    if (s.points !== this.lastPoints) { this.lastPoints = s.points; this.el.points.textContent = s.points.toLocaleString(); }
    const popKey = s.popups.map((p) => p.id).join(',');
    if (popKey !== this.lastPopupKey) {
      this.lastPopupKey = popKey;
      this.el.popups.innerHTML = s.popups
        .map((p) => `<span class="popup-item" style="color:${p.color}">${p.text}</span>`)
        .join('');
    }

    // Round tally marks (classic CoD/NZP tally strokes 1-5, bold crimson numeral 6+!)
    if (s.round !== this.lastRound) {
      this.lastRound = s.round;
      this.el.tallies.innerHTML = this.renderTallies(s.round);
    }
    this.el.tallies.classList.toggle('flash', s.roundFlash);
    if (s.zombiesRemaining !== this.lastRemaining) {
      this.lastRemaining = s.zombiesRemaining;
      this.el.remaining.textContent = s.zombiesRemaining > 0 ? `${s.zombiesRemaining} LEFT` : 'CLEAR';
    }

    // Weapon & Ammo
    if (s.activeWeapon) {
      const def = WEAPONS[s.activeWeapon.defId];
      const wKey = `${s.activeWeapon.defId}|${s.activeWeapon.upgraded}`;
      if (wKey !== this.lastWeaponKey) {
        this.lastWeaponKey = wKey;
        this.el.weaponName.textContent = s.activeWeapon.upgraded ? def.papName : def.name;
        this.el.weaponName.classList.toggle('upgraded', s.activeWeapon.upgraded);
      }
      const aKey = `${s.activeWeapon.mag}|${s.activeWeapon.reserve}|${s.activeWeapon.defId}`;
      if (aKey !== this.lastAmmoKey) {
        this.lastAmmoKey = aKey;
        this.el.ammoMag.textContent = String(s.activeWeapon.mag);
        this.el.ammoMag.classList.toggle('low', s.activeWeapon.mag <= Math.max(1, Math.floor(def.magSize * 0.25)));
        this.el.ammoRes.textContent = String(s.activeWeapon.reserve);
      }
    }
    const secKey = s.secondaryWeapon ? `${s.secondaryWeapon.defId}|${s.secondaryWeapon.upgraded}` : '';
    if (secKey !== this.lastSecKey) {
      this.lastSecKey = secKey;
      if (s.secondaryWeapon) {
        const sd = WEAPONS[s.secondaryWeapon.defId];
        this.el.weaponSec.textContent = `[Q] ${s.secondaryWeapon.upgraded ? sd.papName : sd.name}`;
      } else {
        this.el.weaponSec.textContent = '';
      }
    }

    // Health kits, Grenades & Stamina
    if (s.medkits !== this.lastMedkits) {
      this.lastMedkits = s.medkits;
      this.el.medkits.textContent = `[H] + ${s.medkits}`;
      this.el.medkits.classList.toggle('empty', s.medkits <= 0);
    }
    if (s.grenades !== this.lastGrenades) {
      this.lastGrenades = s.grenades;
      let html = '<span class="nade-key">[G]</span>';
      for (let i = 0; i < MAX_GRENADES; i++) {
        html += `<span class="nade-pip ${i < s.grenades ? 'filled' : ''}"></span>`;
      }
      this.el.grenades.innerHTML = html;
      this.el.grenades.classList.toggle('empty', s.grenades <= 0);
    }
    const stamPct = Math.round(s.stamina * 100);
    if (stamPct !== this.lastStaminaPct) {
      this.lastStaminaPct = stamPct;
      this.el.staminaFill.style.width = `${stamPct}%`;
    }
  }

  private renderTallies(round: number): string {
    if (round > 5) return `<span>${round}</span>`;
    let strokes = '';
    const count = Math.min(4, round);
    for (let i = 0; i < count; i++) {
      const tilt = i % 2 === 0 ? 3 : -2;
      strokes += `<line x1="${10 + i * 16}" y1="7" x2="${10 + i * 16 + tilt}" y2="53" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>`;
    }
    if (round === 5) {
      strokes += `<line x1="4" y1="48" x2="66" y2="12" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>`;
    }
    const w = Math.max(26, count * 16 + 10);
    return `<svg width="${w}" height="58" viewBox="0 0 ${w} 58" aria-label="Round ${round}">${strokes}</svg>`;
  }
}
