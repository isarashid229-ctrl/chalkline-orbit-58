// haptics.js — vibration feedback, built so new tactile hardware can plug in later.
//
// A "driver" is any object with:
//   name: string
//   available(): boolean          — is the hardware really connected right now?
//   play(pattern: number[])       — pattern = [on ms, off ms, on ms, …]
//
// Two real drivers ship today:
//   • Device vibration (navigator.vibrate) — phones and tablets.
//   • Game controller rumble (Gamepad API) — a connected controller that supports it.
// A future tactile controller (for example over WebHID or Web Serial) only needs
// a new driver passed to register(). Nothing pretends to vibrate when no
// hardware is connected: status() reports exactly what was found.

export const PATTERNS = {
  root: [35], 'y-intercept': [90], min: [30, 50, 30], max: [30, 50, 30], vertex: [50],
  asymptote: [120, 60, 120], jump: [120, 60, 120], hole: [120, 60, 120], undefined: [20],
  edge: [160], correct: [30, 60, 30], wrong: [220], select: [25],
};

class VibrationDriver {
  name = 'Device vibration';
  // navigator.vibrate exists in some desktop browsers that have no motor, so we
  // also require a touch-first device (phones and tablets) before claiming it works.
  available() {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
      && typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  }
  play(pattern) { navigator.vibrate(pattern); }
}

class GamepadDriver {
  name = 'Game controller rumble';
  pad() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    return [...navigator.getGamepads()].find((g) => g?.vibrationActuator) || null;
  }
  available() { return !!this.pad(); }
  get deviceName() { return this.pad()?.id?.replace(/\s*\(.*\)\s*/g, ' ').trim() || 'controller'; }
  async play(pattern) {
    const act = this.pad()?.vibrationActuator;
    if (!act) return;
    for (let i = 0; i < pattern.length; i += 2) {
      await act.playEffect('dual-rumble', { duration: pattern[i], strongMagnitude: 0.8, weakMagnitude: 0.6 }).catch(() => {});
      if (pattern[i + 1]) await new Promise((r) => setTimeout(r, pattern[i + 1]));
    }
  }
}

export class Haptics {
  constructor() {
    this.enabled = false;
    this.drivers = [new VibrationDriver(), new GamepadDriver()];
    this.listeners = new Set();
    if (typeof window !== 'undefined') {
      window.addEventListener('gamepadconnected', () => this.changed());
      window.addEventListener('gamepaddisconnected', () => this.changed());
    }
  }

  /** Add support for another device. */
  register(driver) { this.drivers.push(driver); this.changed(); }

  onChange(fn) { this.listeners.add(fn); }
  changed() { for (const fn of this.listeners) fn(this.status()); }

  connected() { return this.drivers.filter((d) => { try { return d.available(); } catch { return false; } }); }

  status() {
    const found = this.connected();
    return {
      available: found.length > 0,
      devices: found.map((d) => d.deviceName ? `${d.name} (${d.deviceName})` : d.name),
      message: found.length
        ? `Connected: ${found.map((d) => d.deviceName ? `${d.name} (${d.deviceName})` : d.name).join(', ')}.`
        : 'No haptic device detected. Connect a game controller that supports rumble, or use a phone or tablet.',
    };
  }

  /** Pulse for a feature or event. Does nothing when off or when no device is connected. */
  pulse(kind) {
    if (!this.enabled) return false;
    const pattern = PATTERNS[kind];
    if (!pattern) return false;
    const found = this.connected();
    for (const d of found) d.play(pattern);
    return found.length > 0;
  }
}
