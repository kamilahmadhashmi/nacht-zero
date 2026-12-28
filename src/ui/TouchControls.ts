import type nipplejs from 'nipplejs';

export interface TouchControlCallbacks {
  onMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onFire: (active: boolean) => void;
  onReload: () => void;
  onInteract: () => void;
  onInteractHold?: (active: boolean) => void;
  onJump: () => void;
}

/**
 * Responsive touch twin-stick FPS controls built on `nipplejs` (MIT).
 * Lazily imports `nipplejs` only on touch-first devices so desktop laptops
 * download and parse zero touch-control library code.
 */
export class TouchControls {
  private readonly root: HTMLDivElement;
  private manager: ReturnType<typeof nipplejs.create> | null = null;
  private lookTouchId: number | null = null;
  private lastLookX = 0;
  private lastLookY = 0;
  private readonly enabled: boolean;
  private disposed = false;

  constructor(container: HTMLElement, cb: TouchControlCallbacks) {
    // Strictly show touch twin-stick controls only on genuine touch-first devices (never desktop PCs with mice)
    this.enabled =
      typeof window !== 'undefined' && window.matchMedia('(pointer: coarse) and (hover: none)').matches;

    this.root = document.createElement('div');
    this.root.className = 'touch-controls hidden';
    if (!this.enabled) return;

    const stickZone = document.createElement('div');
    stickZone.className = 'touch-stick-zone';
    const lookZone = document.createElement('div');
    lookZone.className = 'touch-look-zone';

    const btnCol = document.createElement('div');
    btnCol.className = 'touch-buttons';
    const mkBtn = (label: string, cls: string): HTMLButtonElement => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `touch-btn ${cls}`;
      b.textContent = label;
      btnCol.appendChild(b);
      return b;
    };

    const btnFire = mkBtn('FIRE', 'touch-fire');
    const btnReload = mkBtn('R', 'touch-sm');
    const btnUse = mkBtn('E', 'touch-sm');
    const btnJump = mkBtn('JMP', 'touch-sm');

    this.root.append(stickZone, lookZone, btnCol);
    container.appendChild(this.root);

    void import('nipplejs').then(({ default: nipplejs }) => {
      if (this.disposed) return;
      this.manager = nipplejs.create({
        zone: stickZone,
        mode: 'static',
        position: { left: '72px', bottom: '72px' },
        size: 104,
        color: '#ece7dc',
      });

      this.manager.on('move', (evt) => {
        const vec = evt.data?.vector;
        if (!vec) return;
        cb.onMove(vec.x, vec.y);
      });
      this.manager.on('end', () => cb.onMove(0, 0));
    });

    lookZone.addEventListener('touchstart', (e) => {
      if (this.lookTouchId !== null || e.changedTouches.length === 0) return;
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lastLookX = t.clientX;
      this.lastLookY = t.clientY;
    }, { passive: true });

    lookZone.addEventListener('touchmove', (e) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookTouchId) {
          const dx = t.clientX - this.lastLookX;
          const dy = t.clientY - this.lastLookY;
          this.lastLookX = t.clientX;
          this.lastLookY = t.clientY;
          cb.onLookDelta(dx * 1.4, dy * 1.4);
        }
      }
    }, { passive: true });

    const endLook = (e: TouchEvent): void => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === this.lookTouchId) this.lookTouchId = null;
      }
    };
    lookZone.addEventListener('touchend', endLook, { passive: true });
    lookZone.addEventListener('touchcancel', endLook, { passive: true });

    btnFire.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onFire(true); }, { passive: false });
    btnFire.addEventListener('touchend', () => cb.onFire(false), { passive: true });
    btnFire.addEventListener('touchcancel', () => cb.onFire(false), { passive: true });
    btnReload.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onReload(); }, { passive: false });
    btnUse.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onInteract(); cb.onInteractHold?.(true); }, { passive: false });
    btnUse.addEventListener('touchend', () => cb.onInteractHold?.(false), { passive: true });
    btnUse.addEventListener('touchcancel', () => cb.onInteractHold?.(false), { passive: true });
    btnJump.addEventListener('touchstart', (e) => { e.preventDefault(); cb.onJump(); }, { passive: false });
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
