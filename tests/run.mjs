// Runs the app's own day, model, service, page and button code against a made-up clock, so the rules
// about time and taps can be checked without a watch or Garmin's SDK. Needs Node: node tests/run.mjs
import { readFileSync } from "node:fs";

const clock = { utc: 0, offset: 0 };                       // seconds, and minutes ahead of UTC
const store = new Map();
const watch = { light: 0, moveBar: 0, pulse: 60, wakes: [], buzzes: 0, everySecond: null };
const local = () => new Date((clock.utc + clock.offset * 60) * 1000);

// The parts of the watch those files call.
const Toybox = {
  Application: { Storage: { getValue: (k) => store.get(k) ?? null, setValue: (k, v) => store.set(k, v) } },
  Time: { now: () => ({ value: () => clock.utc }) },
  Gregorian: { info: () => ({ month: local().getUTCMonth() + 1, day: local().getUTCDate() }) },
  System: {
    getClockTime: () => ({ hour: local().getUTCHours(), min: local().getUTCMinutes() }),
    getSystemStats: () => ({ solarIntensity: watch.light }),
    getDeviceSettings: () => ({ screenWidth: 260 }),
  },
  ActivityMonitor: { getInfo: () => ({ moveBarLevel: watch.moveBar, steps: 0 }) },
  Background: { exit() {}, requestApplicationWake: (text) => watch.wakes.push(text) },
  Sensor: { getInfo: () => ({ heartRate: watch.pulse, accel: [0, 0, 1000] }), setEnabledSensors() {} },
  Position: { getInfo: () => ({}), enableLocationEvents() {} },
  Attention: { VibeProfile: class {}, vibrate: () => watch.buzzes++ },
  Math: Object.assign(Object.create(Math), {
    toRadians: (d) => (d * Math.PI) / 180,
    toDegrees: (r) => (r * 180) / Math.PI,
  }),
  Timer: { Timer: class { start(tick) { watch.everySecond = tick; } stop() { watch.everySecond = null; } } },
  WatchUi: { requestUpdate() {}, pushView() {}, KEY_ENTER: 4 },
  CardView: class {},
  CardDelegate: class {},
  View: { initialize() {} },
  ServiceDelegate: { initialize() {} },
  BehaviorDelegate: { initialize() {} },
};
Object.assign(Number.prototype, {
  toNumber() { return Math.trunc(this); },
  toFloat() { return Number(this); },
  abs() { return Math.abs(this); },
  format() { return String(Math.trunc(this)); },
});
Array.prototype.size = function () { return this.length; };

// Monkey C is close to JavaScript with types. This takes the types out of a source file and turns
// its module or class into a function that returns everything it defines.
function load(file, change = (text) => text) {
  let text = change(readFileSync(new URL(`../source/${file}.mc`, import.meta.url), "utf8"))
    .replace(/^import .*$|^ *\(:.*\)$/gm, "")
    .replace(/ as [\w.]+(<[\w.<>, ]+>)?\??( or [\w.]+)*/g, "")
    .replace(/([\w.]+) has :(\w+)/g, '("$2" in $1)')
    .replace(/(\w+) instanceof Number/g, 'typeof $1 === "number"')
    .replace(/new \[(\w+)\]/g, "new Array($1)")
    .replace(/method\(:(\w+)\)/g, "$1")
    .replace(/:(\w+) =>/g, "$1:")
    .replace(/([(,] ?):(\w+)/g, '$1"$2"')
    .replace(/^( *)private /gm, "$1");
  // Dividing by a whole number drops the remainder in Monkey C.
  for (let m; (m = / \/ (\d+)(?![\d.])/.exec(text)); ) {
    let from = m.index;
    for (let depth = 0; depth || /[\w.)]/.test(text[from - 1]); ) {
      from--;
      depth += (text[from] === ")") - (text[from] === "(");
    }
    text = `${text.slice(0, from)}Math.trunc(${text.slice(from, m.index)}/${m[1]})${text.slice(m.index + m[0].length)}`;
  }
  const body = text.slice(text.search(/^(module|class) /m)).replace(/^.*\{/, "").replace(/\}\s*$/, "");
  const names = [...body.matchAll(/^ {4}(var|const|function) (\w+)/gm)]
    .map(([, kind, n]) => (kind === "var" ? `get ${n}() { return ${n} }, set ${n}(v) { ${n} = v }` : n));
  const code = `${body}; if (typeof initialize === "function") initialize(...args); return { ${names} };`;
  return (...args) => new Function("Toybox", ...Object.keys(Toybox), "args", code)(Toybox, ...Object.values(Toybox), args);
}

const Day = (Toybox.Day = load("Day")());
const Model = load("LightwellModel");
const Service = load("LightwellService");
const View = load("LightwellView");
const Delegate = load("LightwellDelegate");

let failed = 0;
function check(what, got, want) {
  const same = JSON.stringify(got) === JSON.stringify(want);
  if (!same) failed++;
  console.log(same ? `ok   ${what}` : `FAIL ${what}\n     got ${JSON.stringify(got)}, wanted ${JSON.stringify(want)}`);
}
const CALGARY = -360, TORONTO = -240;                      // minutes ahead of UTC in the summer of 2026
function setClock(time, offset = CALGARY) {
  Object.assign(clock, { offset, utc: Date.parse(`${time}Z`) / 1000 - offset * 60 });
}
function begin(time, offset) {
  store.clear();
  Object.assign(watch, { light: 0, moveBar: 0, pulse: 60, wakes: [], buzzes: 0 });
  setClock(time, offset);
}
// Runs an open app for some seconds and lists the cards it put up.
function run(app, seconds) {
  const cards = [];
  for (; seconds > 0; seconds--, clock.utc++) {
    app.tick();
    if (app.card) cards.push(`${local().toISOString().slice(11, 16)} card ${app.card}`);
    app.card = 0;
  }
  return cards;
}

// The sun is up at 5:21 on June 21 in Calgary, which is well before anybody wants to hear from a watch.
begin("2026-06-21T05:30:00");
Model().start();
watch.moveBar = 1;
for (; local().getUTCHours() < 7; clock.utc += 300) Service().onTemporalEvent();
check("closed app, sitting before 7 in June: no message", watch.wakes, []);
Service().onTemporalEvent();
check("closed app at 7: one message", watch.wakes, ["Sun is up. Go touch grass?"]);

begin("2026-06-21T06:00:00");
let app = Model();
app.start();
watch.moveBar = 1;
check("open app, sitting before 7: no card, no buzz", [run(app, 3600), watch.buzzes], [[], 0]);
check("open app at 7: the sitting card", run(app, 60), ["07:00 card 1"]);

begin("2026-06-21T06:00:00");
watch.light = 50;
Day.roll();
store.set("light", 1080);
Service().onTemporalEvent();
check("closed app, goal reached at 6: counted, no message", [store.get("light"), watch.wakes], [1380, []]);
begin("2026-06-21T06:00:00");
Day.roll();
store.set("light", 1190);
app = Model();
app.start();
watch.light = 50;
check("open app, goal reached at 6: counted, no card", [run(app, 60), app.lightSecs], [[], 1250]);

// Fifteen minutes of a fast pulse while sitting still, ending before 10 PM and after it.
for (const [from, card] of [["21:40", ["21:54 card 3"]], ["21:50", []]]) {
  begin(`2026-06-21T${from}:00`);
  Day.roll();
  store.set("light", 1200);                                // a full well, so no other card comes up
  app = Model();
  app.start();
  watch.pulse = 110;
  check(`open app, tense from ${from}: ${card.length ? "the card" : "no card, no buzz"}`, [run(app, 1200), watch.buzzes], [card, card.length]);
}

// Midnight passes in Toronto, then the plane lands in Calgary where it's still 10 PM the day before.
begin("2026-06-20T23:00:00", TORONTO);
Day.roll();
store.set("light", 1500);
setClock("2026-06-21T00:10:00", TORONTO);
Day.roll();
store.set("light", 300);
setClock("2026-06-20T22:20:00", CALGARY);
Day.roll();
check("flying west over midnight keeps yesterday and today", [Day.history().slice(0, 2), store.get("light"), Day.num("streak")], [[25, 0], 300, 1]);
setClock("2026-06-22T00:10:00", CALGARY);
Day.roll();
check("and the day after is filed as usual", [Day.history().slice(0, 3), store.get("light")], [[5, 25, 0], 0]);

begin("2027-06-21T12:00:00");
Day.roll();
setClock("2026-06-21T12:00:00");
Day.roll();
store.set("light", 1200);
setClock("2026-06-22T12:00:00");
Day.roll();
check("a clock that was a year ahead doesn't stop the days", [Day.history()[0], store.get("light")], [20, 0]);
store.set("seen", clock.utc + 365 * 86400);
watch.light = 50;
Service().onTemporalEvent();
check("and doesn't stop the count while the app is closed", store.get("light"), 300);

// Ten minutes of light on the open page and ten under a menu that then stays up all night. The
// background service keeps coming by, as it does on the watch.
begin("2026-06-20T21:00:00");
app = Model();
app.start();
let page = View(app);
function pass(seconds, light) {
  watch.light = light;
  for (; seconds > 0; seconds--, clock.utc++) {
    watch.everySecond?.();
    if (clock.utc % 300 === 0) Service().onTemporalEvent();
  }
}
page.onShow();
pass(600, 50);
page.onHide();
pass(600, 50);
pass(10 * 3600, 0);
page.onShow();
pass(60, 0);
check("a menu left open over midnight: 20 minutes for yesterday, none for today", [Day.history().slice(0, 2), app.lightSecs, app.streak()], [[20, 0], 0, 1]);

// The watch offers a tap or START to onSelect first, and to onTap or onKey only when that says no.
const tap = (buttons, x, y) => buttons.onSelect() || buttons.onTap({ getCoordinates: () => [x, y] });
const press = (buttons) => buttons.onSelect() || buttons.onKey({ getKey: () => 4 });
begin("2026-06-21T12:00:00");
app = Model();
page = View(app);
page.page = page.DRINKS_PAGE;
for (const x of [60, 200, 200]) tap(Delegate(page, app), x, 130);
check("a tap on the left adds a coffee and on the right a water", [app.cups, app.glasses], [1, 2]);
const setup = load("SetupView")();
setup.step = 1;
tap(load("SetupDelegate")(setup, app, true), 130, 154);
check("a tap on the third setup answer saves the third one", [store.get("words"), setup.step], [3, 2]);

const fakeLight = (phone) => {
  press(Delegate(View(phone), phone));
  return phone.demo;
};
check("START steps the fake light in a demo", fakeLight(Model()), 0);
const Wrist = load("LightwellModel", (text) => text.replace("const DEMO = true;", "const DEMO = false;"));
check("with DEMO off START leaves the light alone", fakeLight(Wrist()), -1);

// Sunrise and sunset at the University of Calgary as PyEphem has them, in minutes after midnight.
const almanac = { "2026-06-21": [322, 1315], "2026-11-14": [532, 1070], "2026-12-21": [578, 1052] };
const late = Object.entries(almanac).filter(([day, [rise, set]]) => {
  begin(`${day}T12:00:00`);
  const sun = Model();
  sun.start();
  return Math.abs(sun.riseMin - rise) > 3 || Math.abs(sun.setMin - set) > 3;
});
check("sunrise and sunset are within 3 minutes in June, November and December", late, []);

process.exitCode = failed ? 1 : 0;
