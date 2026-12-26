// Progress saved on this device: cash, story, side jobs, passport stamps, stats, settings.
const KEY = 'gta-nanded-save-v2';

const DEFAULT = () => ({
  version: 2,
  cash: 200,
  // also holds side-job ids (s1-s6), next to the c-ids
  story: [], // completed mission ids
  stamps: [], // landmark passport
  districts: [],
  records: {}, // best times
  stats: { distance: 0, fares: 0, deliveries: 0, jacked: 0, busted: 0, wasted: 0, punches: 0, crashes: 0, playTime: 0, shots: 0, kills: 0, headshots: 0, flats: 0, roadblocks: 0, retries: 0, events: 0 },
  // What the player carries (Weapons.toSave): everyone starts with a P92, loaded, and two magazines more.
  inventory: { weapons: ['p92'], mags: { p92: 15 }, ammo: { '9mm': 30 }, equipped: 'fist' },
  settings: { lang: 'en', music: 0.6, sfx: 0.8, radio: 0, sound: true, sensitivity: 1, invertY: false, assist: true, perf: false, awake: true, haptics: true },
  // Where the player was when the page went to the background (resume.js): TAP TO CARRY ON after
  // Android drops the tab or the game reloads itself. Never part of the story; NEW STORY clears it.
  resume: null,
  // Cars the player owns (garage.js). Not 'garage': that is Anna's unlock flag.
  fleet: { cars: [], next: 1 },
  // Street events helped with (street-events.js), and the Izzat they earned.
  events: { done: { snatch: 0, injured: 0, exam: 0, baraat: 0, pickpocket: 0 }, izzat: 0 },
  started: false,
});

export class Save {
  constructor() {
    this.data = DEFAULT();
    this.available = true;
    let raw;
    try { raw = localStorage.getItem(KEY); }
    catch { this.available = false; }
    if (raw) {
      try {
        const d = JSON.parse(raw);
        if (d && d.version === 2) {
          const inventory = d.inventory && Array.isArray(d.inventory.weapons) ? { ...DEFAULT().inventory, ...d.inventory } : DEFAULT().inventory;
          const resume = d.resume && typeof d.resume === 'object' ? d.resume : null;
          const fleet = Array.isArray(d.fleet?.cars) ? d.fleet : DEFAULT().fleet;
          const events = { ...DEFAULT().events, ...d.events, done: { ...DEFAULT().events.done, ...d.events?.done } };
          this.data = { ...DEFAULT(), ...d, stats: { ...DEFAULT().stats, ...d.stats }, settings: { ...DEFAULT().settings, ...d.settings }, inventory, resume, fleet, events };
        }
      } catch { /* A corrupt save starts fresh; storage can still work. */ }
    }
    this._dirty = false;
  }
  get cash() { return this.data.cash; }
  set cash(v) { this.data.cash = Math.max(0, Math.round(v)); this.dirty(); }
  // Starting a session is enough: exploring, visiting landmarks and setting race times
  // all count even before a story mission is finished or the starting cash changes.
  get hasProgress() { return this.data.started; }
  done(id) { return this.data.story.includes(id); }
  complete(id) { if (!this.done(id)) this.data.story.push(id); this.dirty(); this.flush(); }
  stat(k, d = 1) { this.data.stats[k] = (this.data.stats[k] || 0) + d; this.dirty(); }
  /** Change a top-level field (a one-time tip seen, the garage unlocked): flush() writes only what is marked dirty. */
  set(k, v) { this.data[k] = v; this.dirty(); }
  dirty() { this._dirty = true; }
  /** The resume slot (resume.js): a null snapshot (a cutscene, WASTED) keeps the one before. */
  setResume(r) { if (r) this.set('resume', r); }
  clearResume() { if (this.data.resume) this.set('resume', null); }
  /** Write the progress out. The first time storage refuses, `onFail` lets the game tell the player. */
  flush() {
    if (!this._dirty) return true;
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); this._dirty = false; return true; } catch {
      if (this.available) { this.available = false; this.onFail?.(); }
      return false;
    }
  }
  reset() { this.data = DEFAULT(); this._dirty = true; this.flush(); }
}
