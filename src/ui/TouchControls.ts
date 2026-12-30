import type nipplejs from 'nipplejs';

export interface TouchControlCallbacks {
  onMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFire: (active: boolean) => void;
  onReload: () => void;
  onInteract: () => void;
  onInteractHold?: (active: boolean) => void;
  onJump: () => void;
  onGrenade?: () => void;
  onHeal?: () => void;
  onKnife?: () => void;
  onCrouch?: (active: boolean) => void;
  onSwap?: () => void;
  onSprint?: (active: boolean) => void;
}

/**
 * Responsive touch twin-stick FPS controls built on `nipplejs` (MIT).
 * Lazily imports `nipplejs` only on touch-first devices so desktop laptops
 * download and parse zero touch-control library code.
 *
 * Supports:
 * - Left virtual thumbstick (`nipplejs`) for movement
 * - Right touch-look zone with non-passive touch handling (`touch-action: none`)
 * - Simultaneous aim-while-firing by dragging directly on the `FIRE` button
 * - Full action cluster: `FIRE`, `R`, `E`, `JMP`, `G`, `H`, `F`, `C` (toggle), `Q`, `RUN`
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private manager: ReturnType<typeof nipplejs.create> | null = null;
  private lookTouchId: number | null = null;
  private fireTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;
  private lastFireX = 0;
  private lastFireY = 0;
  private lookSensitivity = 1.0;
  private crouchOn = false;
  private readonly enabled: boolean;
  private disposed = false;

  constructor(container: HTMLElement, cb: TouchControlCallbacks) {
    // Show touch controls strictly on touch-first devices / mobile viewports (never desktop PCs with mice).
    this.enabled =
      typeof window !== 'undefined' &&
      window.matchMedia('(pointer: coarse) and (hover: none)').matches;

    this.root = document.createElement('div');
    this.root.className = 'touch-controls hidden';
    this.root.setAttribute('aria-label', 'Mobile touch controls');
    if (!this.enabled) return;

    const stickZone = document.createElement('div');
    stickZone.className = 'touch-stick-zone';
    const lookZone = document.createElement('div');
    lookZone.className = 'touch-look-zone';
    lookZone.setAttribute('aria-label', 'Touch aim area');

    const btnCol = document.createElement('div');
    btnCol.className = 'touch-buttons';
    const mkBtn = (label: string, cls: string, aria: string): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `touch-btn ${cls}`;
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      btnCol.appendChild(b);
      return b;
    };

    const btnSprint = mkBtn('RUN', 'touch-sm', 'Sprint');
    const btnSwap = mkBtn('Q', 'touch-sm', 'Swap weapon');
    const btnCrouch = mkBtn('C', 'touch-sm', 'Toggle crouch');
    const btnGrenade = mkBtn('G', 'touch-sm', 'Throw grenade');
    const btnHeal = mkBtn('H', 'touch-sm', 'Use health pack');
    const btnKnife = mkBtn('F', 'touch-sm', 'Melee knife');
    const btnReload = mkBtn('R', 'touch-sm', 'Reload');
    const btnUse = mkBtn('E', 'touch-sm', 'Interact or revive');
    const btnJump = mkBtn('JMP', 'touch-sm', 'Jump');
    const btnFire = mkBtn('FIRE', 'touch-fire', 'Fire and drag to aim');

    this.root.append(stickZone, lookZone, btnCol);
    container.appendChild(this.root);

    void import('nipplejs').then(({ default: nipplejs }) => {
      if (this.disposed) return;
      this.manager = nipplejs.create({
        zone: stickZone,
        mode: 'static',
        position: { left: '72px', bottom: '72px' },
        size: 100,
        color: '#dfd6c3',
      });

      this.manager.on('move', (evt) => {
        const vec = evt.data?.vector;
        if (!vec) return;
        cb.onMove(vec.x, vec.y);
      });
      this.manager.on('end', () => cb.onMove(0, 0));
    });

    // Dedicated right-side touch aiming (non-passive so browser never scrolls/zooms mid-turn).
    lookZone.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.lookTouchId !== null || e.changedTouches.length === 0) return;
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lastLookX = t.clientX;
      this.lastLookY = t.clientY;
    }, { passive: false });

    lookZone.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookTouchId) {
          const dx = t.clientX - this.lastLookX;
          const dy = t.clientY - this.lastLookY;
          this.lastLookX = t.clientX;
          this.lastLookY = t.clientY;
          cb.onLookDelta(dx * 1.45 * this.lookSensitivity, dy * 1.45 * this.lookSensitivity);
        }
      }
    }, { passive: false });

    const endLook = (e: TouchEvent): void => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookTouchId) this.lookTouchId = null;
      }
    };
    lookZone.addEventListener('touchend', endLook, { passive: true });
    lookZone.addEventListener('touchcancel', endLook, { passive: true });

    // FIRE supports simultaneous aim-while-firing via drag delta.
    btnFire.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (e.changedTouches.length > 0 && this.fireTouchId === null) {
        const t = e.changedTouches[0];
        this.fireTouchId = t.identifier;
        this.lastFireX = t.clientX;
        this.lastFireY = t.clientY;
      }
      btnFire.classList.add('active');
      cb.onFire(true);
    }, { passive: false });

    btnFire.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.fireTouchId) {
          const dx = t.clientX - this.lastFireX;
          const dy = t.clientY - this.lastFireY;
          this.lastFireX = t.clientX;
          this.lastFireY = t.clientY;
          cb.onLookDelta(dx * 1.25 * this.lookSensitivity, dy * 1.25 * this.lookSensitivity);
        }
      }
    }, { passive: false });

    const endFire = (e: TouchEvent): void => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.fireTouchId) this.fireTouchId = null;
      }
      btnFire.classList.remove('active');
      cb.onFire(false);
    };
    btnFire.addEventListener('touchend', endFire, { passive: true });
    btnFire.addEventListener('touchcancel', endFire, { passive: true });

    btnReload.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onReload(); }, { passive: false });
    btnUse.addEventListener('touchstart', (e) => { e.preventDefault(); btnUse.classList.add('active'); cb.onInteract(); cb.onInteractHold?.(true); }, { passive: false });
    btnUse.addEventListener('touchend', () => { btnUse.classList.remove('active'); cb.onInteractHold?.(false); }, { passive: true });
    btnUse.addEventListener('touchcancel', () => { btnUse.classList.remove('active'); cb.onInteractHold?.(false); }, { passive: true });
    btnJump.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onJump(); }, { passive: false });
    btnGrenade.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onGrenade?.(); }, { passive: false });
    btnHeal.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onHeal?.(); }, { passive: false });
    btnKnife.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onKnife?.(); }, { passive: false });
    btnSwap.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onSwap?.(); }, { passive: false });
    btnCrouch.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.crouchOn = !this.crouchOn;
      btnCrouch.classList.toggle('active', this.crouchOn);
      cb.onCrouch?.(this.crouchOn);
    }, { passive: false });
    btnSprint.addEventListener('touchstart', (e) => { e.preventDefault(); btnSprint.classList.add('active'); cb.onSprint?.(true); }, { passive: false });
    btnSprint.addEventListener('touchend', () => { btnSprint.classList.remove('active'); cb.onSprint?.(false); }, { passive: true });
    btnSprint.addEventListener('touchcancel', () => { btnSprint.classList.remove('active'); cb.onSprint?.(false); }, { passive: true });
  }

  public setSensitivity(sens: number): void {
    this.lookSensitivity = Math.max(0.5, Math.min(2.0, sens));
  }

  public setVisible(visible: boolean): void {
    if (!this.enabled) return;
    this.root.classList.toggle('hidden', !visible);
  }

  public dispose(): void {
    this.disposed = true;
    this.manager?.destroy();
    this.root.remove();
  }
}
