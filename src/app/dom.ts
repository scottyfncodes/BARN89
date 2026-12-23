export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function show(el: HTMLElement, on: boolean): void {
  el.hidden = !on;
}

/** For text refreshed every frame: writing the same words again would still cost a layout. */
export function setText(el: HTMLElement, v: string): void {
  if (el.textContent !== v) el.textContent = v;
}

export function formatTime(s: number): string {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** To the tenth, for the short runs where a tenth decides the star. */
export function formatTenths(s: number): string {
  const t = Math.max(0, Math.floor(s * 10 + 1e-6));
  return `${Math.floor(t / 600)}:${String(Math.floor(t / 10) % 60).padStart(2, '0')}.${t % 10}`;
}

export function starSvg(on: boolean, size = 24): string {
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" fill="${on ? '#f2c53d' : '#e8dcc4'}" stroke="#3b2a20" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
}

export function starRow(n: number, max = 3, size = 18): string {
  return Array.from({ length: max }, (_, i) => starSvg(i < n, size)).join('');
}

export const ICONS = {
  cat: `<svg viewBox="0 0 24 24"><path d="M4 9 5 3l4.5 4h5L19 3l1 6c1.3 1.4 2 3.2 2 5 0 4.4-4.5 7-10 7S2 18.4 2 14c0-1.8.7-3.6 2-5Z" fill="#f4a25a" stroke="#3b2a20" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.5" cy="13" r="1.3" fill="#3b2a20"/><circle cx="15.5" cy="13" r="1.3" fill="#3b2a20"/><path d="M11 16h2l-1 1z" fill="#e5737f"/></svg>`,
  grass: `<svg viewBox="0 0 24 24"><path d="M3 21c1-6 2-9 4-12M8 21c0-6 1-11 4-16M13 21c0-5 1-8 3-11M18 21c0-4 1-6 3-8" fill="none" stroke="#4f8a33" stroke-width="2.6" stroke-linecap="round"/><path d="M2 21h20" stroke="#3b2a20" stroke-width="2" stroke-linecap="round"/></svg>`,
  flag: `<svg viewBox="0 0 24 24"><path d="M7 21V3" stroke="#3b2a20" stroke-width="2" stroke-linecap="round"/><path d="M7 3.5l11 4-11 4z" fill="#b8382c" stroke="#3b2a20" stroke-width="1.6" stroke-linejoin="round"/><ellipse cx="9" cy="21" rx="6" ry="1.8" fill="#6cc152" stroke="#3b2a20" stroke-width="1.4"/></svg>`,
  log: `<svg viewBox="0 0 24 24"><rect x="3" y="7" width="16" height="11" rx="3" fill="#9a6b42" stroke="#3b2a20" stroke-width="1.7"/><ellipse cx="18" cy="12.5" rx="3.5" ry="5.5" fill="#e2b77a" stroke="#3b2a20" stroke-width="1.7"/><ellipse cx="18" cy="12.5" rx="1.4" ry="2.4" fill="none" stroke="#b07a44" stroke-width="1.2"/></svg>`,
  hoop: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2" fill="#ee8130" stroke="#3b2a20" stroke-width="1.7"/><path d="M2.8 12h18.4M12 2.8v18.4M5.6 5.4c3 3.6 3 9.6 0 13.2M18.4 5.4c-3 3.6-3 9.6 0 13.2" fill="none" stroke="#3b2a20" stroke-width="1.2"/></svg>`,
  volley: `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.2" fill="#fffaf0" stroke="#3b2a20" stroke-width="1.7"/><path d="M3.4 9.2C8 5.6 16 5.6 20.6 9.2V4.6H3.4Z" fill="#f2c53d"/><path d="M3.6 15c4.6 3.4 12.2 3.4 16.8 0v4.6H3.6Z" fill="#4c6fa8"/><path d="M3.2 9.4c4.8-3.6 12.8-3.6 17.6 0M3.4 14.9c4.8 3.4 12.4 3.4 17.2 0" fill="none" stroke="#3b2a20" stroke-width="1.2"/><circle cx="12" cy="12" r="9.2" fill="none" stroke="#3b2a20" stroke-width="1.7"/></svg>`,
  bat: `<svg viewBox="0 0 24 24"><path d="M3 19.4 13.6 9.6c1.4-1.3 3.4-4.2 5-5.4 1.3-.9 2.9.7 2 2-1.2 1.6-4.1 3.6-5.4 5L5 21.4c-.6.6-1.5.6-2.1 0s-.5-1.4.1-2Z" fill="#d9a866" stroke="#3b2a20" stroke-width="1.6" stroke-linejoin="round"/><circle cx="7" cy="7" r="3.4" fill="#fffaf0" stroke="#3b2a20" stroke-width="1.5"/><path d="M5.3 5.4c1 .8 1.4 2 1 3.4" fill="none" stroke="#b8382c" stroke-width="1"/></svg>`,
  football: `<svg viewBox="0 0 24 24"><path d="M2.6 12C6 5.4 18 5.4 21.4 12 18 18.6 6 18.6 2.6 12Z" fill="#8a4f2b" stroke="#3b2a20" stroke-width="1.7" stroke-linejoin="round"/><path d="M8.5 12h7M10 10.4v3.2M12 10.4v3.2M14 10.4v3.2" fill="none" stroke="#fffaf0" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  fish: `<svg viewBox="0 0 24 24"><path d="M2.5 12c3-4.6 9-6 13.2-3.2 1.3.9 2.3 2 2.8 3.2-.5 1.2-1.5 2.3-2.8 3.2C11.5 18 5.5 16.6 2.5 12Z" fill="#7d9a5a" stroke="#3b2a20" stroke-width="1.7" stroke-linejoin="round"/><path d="M17.5 12l4-3.6v7.2Z" fill="#7d9a5a" stroke="#3b2a20" stroke-width="1.7" stroke-linejoin="round"/><circle cx="7" cy="11" r="1.2" fill="#3b2a20"/><path d="M10.5 9.2c1 1.8 1 3.8 0 5.6" fill="none" stroke="#3b2a20" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  bale: `<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2.5" fill="#e8c76a" stroke="#3b2a20" stroke-width="1.7"/><path d="M8 6v12M16 6v12" stroke="#9a6b42" stroke-width="1.6"/><path d="M5 10h1.5M11 13h2M18 9.5h1" stroke="#b8963f" stroke-width="1.3" stroke-linecap="round"/></svg>`,
};

/** Small toast at the top of the screen. */
export class Toast {
  private t = 0;
  /** Seconds since the last toast went away. */
  private idle = 1;
  constructor(
    private readonly el: HTMLElement,
    /** Finds it a spot clear of the counters, which come and go. */
    private readonly place: () => void,
  ) {}

  show(html: string, seconds = 3.2): void {
    this.place();
    this.el.innerHTML = html;
    this.el.classList.add('show');
    this.t = seconds;
  }

  /** Something is showing, or only just went (leave a breath before the next). */
  get busy(): boolean {
    return this.t > 0 || this.idle < 0.6;
  }

  update(dt: number): void {
    if (this.t <= 0) {
      this.idle += dt;
      return;
    }
    this.t -= dt;
    if (this.t <= 0) {
      this.idle = 0;
      this.el.classList.remove('show');
    }
  }

  clear(): void {
    this.t = 0;
    this.el.classList.remove('show');
  }
}

/** Coaching bubble in the bottom-left. */
export class Hint {
  private last = '';
  constructor(private readonly el: HTMLElement) {}

  set(html: string | null): void {
    const h = html ?? '';
    if (h === this.last) return;
    this.last = h;
    if (h) this.el.innerHTML = h;
    this.el.classList.toggle('show', !!h);
  }
}
