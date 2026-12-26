import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

// Just enough of a browser for Input: window and element listeners, a clock, a gamepad, a phone screen.
class El {
  constructor() { this.on = {}; }
  addEventListener(type, f) { (this.on[type] ||= []).push(f); }
}
for (const name of ['HTMLInputElement', 'HTMLTextAreaElement', 'HTMLSelectElement', 'HTMLButtonElement']) globalThis[name] = class extends El {};
const win = new El();
globalThis.addEventListener = (type, f) => win.addEventListener(type, f);
globalThis.document = Object.assign(new El(), { body: new El(), hidden: false, pointerLockElement: null });
globalThis.matchMedia = () => ({ matches: false }); // a phone: no fine pointer
let now = 1000;
globalThis.performance = { now: () => now };
let pads = [];
navigator.getGamepads = () => pads;

const { Input } = await import('../src/core/input.js');
const { GameCamera } = await import('../src/game/camera.js');

/** Dispatch an event at `target`; window listeners see it too, as it bubbles. */
function fire(target, type, props = {}) {
  const e = { type, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...props };
  for (const f of target.on[type] || []) f(e);
  if (target !== win) for (const f of win.on[type] || []) f(e);
  return e;
}
const key = (type, code, target = document.body) => fire(target, type, { code });
const pad = (pressed, axes = [0, 0, 0, 0], index = 0) => ({ index, connected: true, axes, buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });

function fresh() {
  win.on = {}; document.on = {}; // only this test's Input is listening
  const canvas = new El();
  const input = new Input(canvas);
  return { input, canvas };
}

test('a tap on the view looks around but never throws a punch; a mouse click does', () => {
  const { input, canvas } = fresh();
  input.live = true;
  // A tap: the finger goes down and up, then the browser sends the mouse events of a click.
  fire(canvas, 'pointerdown', { pointerType: 'touch', pointerId: 1, clientX: 500, clientY: 200 });
  now += 120;
  fire(win, 'pointerup', { pointerType: 'touch', pointerId: 1 });
  fire(canvas, 'mousedown', { button: 0 });
  assert.equal(input.pressed('attack'), false, 'the tap is not a punch');
  // Chrome marks them however late they come.
  now += 5000;
  fire(canvas, 'mousedown', { button: 0, sourceCapabilities: { firesTouchEvents: true } });
  assert.equal(input.pressed('attack'), false);
  // A real mouse click, well after any touch.
  fire(canvas, 'mousedown', { button: 0, sourceCapabilities: { firesTouchEvents: false } });
  assert.equal(input.pressed('attack'), true);
});

test('keys pressed on the cover or in the intro wait for play, and Tab moves focus there', () => {
  const { input, canvas } = fresh();
  for (const code of ['Tab', 'KeyM', 'Escape', 'Space']) {
    const e = key('keydown', code);
    assert.equal(e.defaultPrevented, false, `${code} does what the page does with it`);
  }
  assert.equal(input.events.size, 0, 'nothing queued for the first frame of play');
  input.live = true;
  const tab = key('keydown', 'Tab', canvas);
  input.update();
  assert.ok(tab.defaultPrevented && input.state.wheelHeld, 'in play, Tab held on the street is the weapon wheel');
  assert.ok(!input.pressed('map'), 'M is the map now, not Tab');
  key('keyup', 'Tab');
  const onButton = key('keydown', 'Tab', new HTMLButtonElement());
  input.update();
  assert.ok(!onButton.defaultPrevented && !input.state.wheelHeld, 'Tab on a menu button moves focus');
});

test('Space and Enter on a focused button click it instead of jumping', () => {
  const { input } = fresh();
  input.live = true;
  const button = new HTMLButtonElement();
  for (const code of ['Space', 'Enter']) {
    const e = key('keydown', code, button);
    assert.equal(e.defaultPrevented, false, code);
  }
  assert.equal(input.events.size, 0);
  assert.ok(key('keydown', 'Space').defaultPrevented, 'Space on the street is still the jump');
  assert.ok(input.pressed('jump'));
});

test('two keys for one action: letting go of one keeps the other held', () => {
  const { input } = fresh();
  input.live = true;
  key('keydown', 'KeyW');
  key('keydown', 'ArrowUp');
  key('keyup', 'ArrowUp');
  input.update();
  assert.equal(input.state.throttle, 1, 'W is still down');
  key('keyup', 'KeyW');
  input.update();
  assert.equal(input.state.throttle, 0);
});

test('Ctrl is not a punch key (Ctrl+W would close the tab)', () => {
  const { input } = fresh();
  input.live = true;
  key('keydown', 'ControlLeft');
  assert.equal(input.pressed('attack'), false);
  key('keydown', 'KeyJ');
  assert.equal(input.pressed('attack'), true);
});

test('a gamepad button held while the pause menu opens is one press, not two', () => {
  const { input } = fresh();
  pads = [pad([9])];
  input.update();
  assert.equal(input.pressed('pause'), true);
  input.clear(); // the pause menu opens
  input.update();
  assert.equal(input.pressed('pause'), false, 'still the same press');
  pads = [pad([])];
  input.update();
  pads = [pad([9])];
  input.update();
  assert.equal(input.pressed('pause'), true, 'pressed again');
  pads = [];
});

test('gamepad X is the action and L3 the sprint, so running past a stall buys nothing', () => {
  const { input } = fresh();
  const ahead = [0, -1, 0, 0];
  pads = [pad([2], ahead)];
  input.update();
  assert.equal(input.state.sprint, false);
  assert.equal(input.pressed('action'), true);
  pads = [pad([10], ahead)];
  input.update();
  assert.equal(input.state.sprint, true);
  assert.equal(input.pressed('action'), false);
  pads = [];
});

test('a click of L3 keeps the run going without holding the stick in, until the stick lets go', () => {
  const { input } = fresh();
  const ahead = [0, -1, 0, 0], other = pad([], [0, 0, 0, 0], 1); // a second pad, idle
  pads = [pad([10], ahead), other];
  input.update();
  for (let i = 0; i < 3; i++) {
    pads = [pad([], ahead), other]; // the click has slipped out at full tilt
    input.update();
    assert.equal(input.state.sprint, true, 'still running');
  }
  pads = [pad([10], ahead), other]; // a second click ends it
  input.update();
  assert.equal(input.state.sprint, false);
  pads = [pad([], ahead), other];
  input.update();
  pads = [pad([10], ahead), other];
  input.update();
  assert.equal(input.state.sprint, true);
  pads = [pad([], [0, 0.05, 0, 0]), other]; // the stick back in the middle: the run is over
  input.update();
  pads = [pad([], ahead), other];
  input.update();
  assert.equal(input.state.sprint, false, 'pushing on again is a jog');
  pads = [pad([10], [0, 0, 0, 0]), other]; // a click standing still is not a run
  input.update();
  pads = [pad([], ahead), other];
  input.update();
  assert.equal(input.state.sprint, false);
  pads = [];
});

test('the wheel zooms over the street only, a notch at a time', () => {
  const { input, canvas } = fresh();
  fire(new El(), 'wheel', { deltaY: 100, deltaMode: 0 }); // the pause menu's city map
  assert.ok(!input.zoom);
  fire(canvas, 'wheel', { deltaY: 100, deltaMode: 0 });
  assert.equal(input.zoom, 1);
  fire(canvas, 'wheel', { deltaY: -4, deltaMode: 0 }); // a trackpad's small step
  assert.ok(Math.abs(input.zoom - 0.96) < 1e-9);
  fire(canvas, 'wheel', { deltaY: 900, deltaMode: 0 });
  assert.ok(Math.abs(input.zoom - 1.96) < 1e-9, 'one event is never more than a notch');
});

test('controller look covers the same angle per second at 30, 60 and 120 fps', () => {
  pads = [pad([], [0, 0, 0.8, -0.4])];
  for (const fps of [30, 60, 120]) {
    const { input } = fresh();
    input.setSensitivity(1.25);
    for (let i = 0; i < fps; i++) input.update(1 / fps);
    assert.ok(Math.abs(input.look.x + 3) < 1e-9, `${fps} fps: same horizontal travel`);
    assert.ok(Math.abs(input.look.y - 1.2) < 1e-9, `${fps} fps: same vertical travel`);
  }
  const { input } = fresh();
  input.update(10);
  assert.ok(Math.abs(input.look.x + 0.12) < 1e-9, 'a delayed frame adds at most 50 ms of stick travel');
  pads = [];
});

test('frame time does not rescale mouse movement or touch drags', () => {
  pads = [];
  for (const dt of [1 / 30, 1 / 120]) {
    const { input, canvas } = fresh();
    input.pointerLocked = true;
    fire(win, 'mousemove', { movementX: 10, movementY: -5 });
    input.update(dt);
    assert.ok(Math.abs(input.look.x + 0.024) < 1e-9);
    assert.ok(Math.abs(input.look.y - 0.012) < 1e-9);
    input.look.x = input.look.y = 0;
    input.pointerLocked = false;
    fire(canvas, 'pointerdown', { pointerType: 'touch', pointerId: 7, clientX: 100, clientY: 100 });
    fire(win, 'pointermove', { pointerType: 'touch', pointerId: 7, clientX: 110, clientY: 95 });
    input.update(dt);
    assert.ok(Math.abs(input.look.x + 0.065) < 1e-9);
    assert.ok(Math.abs(input.look.y - 0.0325) < 1e-9);
  }
});

test('a paused frame polls with elapsed time and drops look input before the camera', async () => {
  const { Game } = await import('../src/game/game.js');
  pads = [pad([], [0, 0, 1, 1])];
  const { input } = fresh();
  let polledDt;
  const poll = input.update.bind(input);
  input.update = dt => { polledDt = dt; poll(dt); };
  let cameraCalls = 0;
  const g = {
    input, paused: true, started: false, _pauseDrawn: true,
    player: { human: {}, speed: 0, heading: 0 },
    camera: { update(dt, polled) { cameraCalls++; assert.equal(dt, 0); assert.deepEqual(polled.look, { x: 0, y: 0 }); } },
  };
  document.body.classList = { toggle() {} };
  Game.prototype.frame.call(g, 1 / 30);
  assert.equal(polledDt, 1 / 30);
  assert.equal(cameraCalls, 1);
  assert.deepEqual(input.look, { x: 0, y: 0 });
  pads = [];
});

test('drags during a scripted shot are dropped, so the camera settles behind the player after it', () => {
  const cam = new GameCamera(new THREE.PerspectiveCamera(62, 2, 0.3, 900), { raycast: () => 1 });
  const input = { look: { x: 0, y: 0 }, zoom: 0, state: {}, pointerLocked: false };
  const subject = { human: { x: 0, y: 0, z: 0 }, speed: 0, heading: 0, groundY: 0 };
  cam.playShot({ from: new THREE.Vector3(0, 20, 20), to: new THREE.Vector3(0, 10, 10), look: new THREE.Vector3(), duration: 3 });
  for (let i = 0; i < 30; i++) { input.look.x += 0.2; input.look.y -= 0.05; input.zoom += 1; cam.update(1 / 30, input, subject); }
  cam.endShot(0.5);
  cam.update(1 / 30, input, subject);
  assert.ok(Math.abs(cam.facing - 0.5) < 1e-6, `facing ${cam.facing}`);
  assert.equal(cam.pitch, 0.22);
  assert.equal(cam.zoom, 1);
});
