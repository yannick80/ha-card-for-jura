// Tests for jura-status-card, run with `node --test tests/*.mjs`.
// The states mirror a real Z10 (integration 1.7.0).

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../dist/jura-cards.js", import.meta.url), "utf8");

class FakeEl {
  constructor(tag) {
    this.tag = tag; this.children = []; this.attrs = {}; this.listeners = {}; this.style = {}; this.className = ""; this.textContent = "";
  }
  get firstChild() { return this.children[0]; }
  appendChild(c) { this.children.push(c); return c; }
  removeChild(c) { this.children.splice(this.children.indexOf(c), 1); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener(t, fn) { this.listeners[t] = fn; }
  all(cls) { return this.children.flatMap((c) => [...(c.className.split(" ").includes(cls) ? [c] : []), ...c.all(cls)]); }
}
class FakeHTMLElement extends FakeEl {
  constructor() { super("host"); this.events = []; }
  attachShadow() { this.shadowRoot = new FakeEl("root"); return this.shadowRoot; }
  dispatchEvent(ev) { this.events.push(ev); }
}

function load() {
  const defined = {};
  const module = { exports: {} };
  const errors = [];
  vm.runInNewContext(src, {
    HTMLElement: FakeHTMLElement,
    CustomEvent: class { constructor(type, init) { this.type = type; Object.assign(this, init); } },
    document: { createElement: (tag) => new FakeEl(tag) },
    customElements: { get: (n) => (n === "ha-form" ? class {} : defined[n]), define: (n, c) => { defined[n] = c; } },
    window: {}, console: { info() {}, warn() {}, error: (...a) => errors.push(a) }, setTimeout: () => 0, clearTimeout() {}, module,
  });
  return { Card: defined["jura-status-card"], Editor: defined["jura-status-card-editor"], api: module.exports.status, errors };
}
const { api } = load();
const plain = (v) => JSON.parse(JSON.stringify(v));
const NOW = new Date("2026-12-19T21:00:00Z");

// alerts / percents as the status sensor reports them
function hass({ alerts = ["coffee_ready"], percents = { cleaning: 40, filter_change: null, descale: 40 }, online = true,
  lang = "de", attrs = {}, device = "dev1", noAttr = false, states = {} } = {}) {
  const h = { locale: { language: lang, time_format: "24", time_zone: "server" }, config: { time_zone: "Europe/Berlin" }, language: lang,
    devices: { [device]: { name: "Jura 192.0.2.7" } }, entities: {}, states: {}, localize: () => "" };
  const add = (domain, key, state, attributes = {}) => {
    const id = `${domain}.kueche_${device}_umbenannt_${key}`;
    h.entities[id] = { entity_id: id, platform: "jura", device_id: device, translation_key: key };
    h.states[id] = { entity_id: id, state, attributes };
  };
  add("sensor", "status", alerts[0] || "idle", noAttr ? {} : {
    active_alerts: alerts, percents, handshake_state: online ? "CORRECT" : "OFFLINE",
    last_successful_update: "2026-12-19T19:39:00+00:00", brewing: false, ...attrs });
  add("sensor", "machine_type", "Z10 (EB)");
  Object.entries(percents).forEach(([k, v]) => add("sensor", `percent_${k}`, v === null ? "unknown" : `${v}`));
  add("binary_sensor", "connectivity", online ? "on" : "off");
  ["cappu_clean_alert", "cappu_rinse_alert", "fill_water", "heating_up", "cleaning_alert"].forEach((k) =>
    add("binary_sensor", k, alerts.includes(k) ? "on" : "off"));
  Object.assign(h.states, states);
  return h;
}
const view = (opts, config = {}) => plain(api.model(hass(opts), config, NOW));

test("ready machine: all good, only the services it reports", () => {
  const v = view();
  assert.equal(v.name, "JURA Z10");
  assert.equal(v.mood, "good");
  assert.equal(v.sub, "Alles in Ordnung");
  assert.deepEqual(v.alerts, []);
  assert.deepEqual(v.levels.map((l) => [l.label, l.value, l.tone]), [["Reinigung", 40, "ok"], ["Entkalkung", 40, "ok"]]);
});

test("milk system: rinse and clean are two different tasks", () => {
  const clean = view({ alerts: ["cappu_clean_alert", "energy_safe"] });
  assert.equal(clean.mood, "warn");
  assert.equal(clean.sub, "1 Sache zu tun");
  assert.deepEqual(clean.alerts.map((a) => a.title), ["Milchsystem reinigen"]);
  assert.match(clean.alerts[0].entity, /^binary_sensor\..*cappu_clean_alert$/);
  assert.equal(view({ alerts: ["cappu_rinse_alert"], lang: "en" }).alerts[0].title, "Rinse milk system");
});

test("what stops the machine comes first, every task is listed", () => {
  // The status sensor's own state names only one of them.
  const v = view({ alerts: ["cappu_clean_alert", "no_beans", "fill_water"] });
  assert.deepEqual(v.alerts.map((a) => [a.key, a.tone]), [["fill_water", "bad"], ["cappu_clean_alert", "warn"], ["no_beans", "warn"]]);
  assert.equal(v.mood, "bad");
  assert.equal(v.sub, "3 Dinge zu tun");
});

test("the percentage counts up to the service: 90 is soon, the alert makes it due", () => {
  const soon = view({ percents: { cleaning: 90, descale: 40 } });
  assert.equal(soon.levels[0].tone, "soon");
  assert.equal(soon.sub, "Reinigung bald fällig");
  assert.equal(view({ percents: { cleaning: 80 } }).mood, "good");
  assert.equal(view({ percents: { cleaning: 80 } }, { warn_percent: 80 }).mood, "warn");
  const due = view({ alerts: ["cleaning_alert"], percents: { cleaning: 100 } });
  assert.equal(due.levels[0].tone, "due");
  assert.equal(due.alerts[0].title, "Maschine reinigen");
});

test("no filter fitted (unknown or 255): no filter bar, 0 % is a value", () => {
  assert.deepEqual(view({ percents: { cleaning: 0, filter_change: 255 } }).levels.map((l) => [l.key, l.value]), [["cleaning", 0]]);
});

test("switched off: last values with their time, never 'all good'", () => {
  const v = view({ online: false, alerts: ["cappu_clean_alert"] });
  assert.equal(v.mood, "offline");
  assert.equal(v.sub, "Nicht verbunden · Stand 20:39");
  assert.equal(v.alerts.length, 1);
  assert.equal(v.levels.length, 2);
  const old = plain(api.model(hass({ online: false }), {}, new Date("2026-12-21T09:00:00Z")));
  assert.match(old.sub, /19\. Dez\., 20:39/);
});

test("switched off after a Home Assistant restart: says that it knows nothing", () => {
  // Real snapshot: state "idle", no alerts, no percents, no timestamp.
  const v = view({ online: false, alerts: [], percents: {}, attrs: { last_successful_update: null } });
  assert.equal(v.mood, "offline");
  assert.equal(v.sub, "Nicht verbunden");
  assert.equal(v.note, "Werte erscheinen, sobald die Maschine an ist");
});

test("heating and switching off are states, not tasks", () => {
  assert.equal(view({ alerts: ["heating_up"] }).sub, "Heizt auf");
  assert.deepEqual(view({ alerts: ["switch_off_delay_active"] }).alerts, []);
  assert.equal(view({ attrs: { brewing: true } }).mood, "busy");
  // ...but a task still wins the header.
  assert.equal(view({ alerts: ["heating_up", "fill_water"] }).mood, "bad");
});

test("notices: no duplicates, no 'to do'", () => {
  const both = view({ alerts: ["cappu_clean_alert", "info_cappu_clean_alert"] });
  assert.deepEqual(both.alerts.map((a) => a.key), ["cappu_clean_alert"]);
  const info = view({ alerts: ["info_descale_alert"] });
  assert.equal(info.mood, "info");
  assert.equal(info.sub, "Pflege bald fällig");
});

test("empty milk is called that, not a missing sensor", () => {
  assert.deepEqual(view({ alerts: ["no_milk_sensor", "milk_alert"] }).alerts.map((a) => a.title), ["Milch ist leer"]);
});

test("a cup under the spout is not a notice", () => {
  assert.equal(view({ alerts: ["coffee_ready", "coffee_eye_cup_detected", "ml_oz_status"] }).mood, "good");
});

test("an alert the card does not know is shown, not swallowed", () => {
  assert.deepEqual(view({ alerts: ["brand_new_alert"] }).alerts.map((a) => [a.title, a.tone]), [["Brand new alert", "info"]]);
});

test("without the alert list the binary sensors decide", () => {
  assert.deepEqual(view({ alerts: ["fill_water"], noAttr: true }).alerts.map((a) => a.key), ["fill_water"]);
});

test("names: own name, then the device's, then the model", () => {
  const h = hass();
  assert.equal(api.model(h, { name: "Küche" }, NOW).name, "Küche");
  h.devices.dev1.name_by_user = "Kaffeebar";
  assert.equal(api.model(h, {}, NOW).name, "Kaffeebar");
});

test("a pinned machine never falls back to another one; none at all is explained", () => {
  assert.equal(view({}, { device_id: "gone" }).sub, "Maschine nicht gefunden");
  assert.equal(plain(api.model({ states: {}, entities: {}, language: "en" }, {}, NOW)).sub, "No JURA machine found");
});

test("integration not set up yet (all unavailable) is offline", () => {
  const h = hass({ alerts: [], percents: {} });
  Object.values(h.states).forEach((s) => { s.state = "unavailable"; s.attributes = {}; });
  assert.equal(api.model(h, {}, NOW).mood, "offline");
});

test("card: rows, more-info on tap, no re-render without a change", () => {
  const { Card, errors } = load();
  const card = new Card();
  card.setConfig({ type: "custom:jura-status-card" });
  const opts = { alerts: ["cleaning_alert"], percents: { cleaning: 100, descale: 40 } };
  card.hass = hass(opts);
  const root = card.shadowRoot;
  assert.equal(root.all("alert").length, 1);
  assert.deepEqual(root.all("track").map((t) => t.children[0].style.width), ["100%", "40%"]);
  root.all("alert")[0].listeners.click();
  assert.match(card.events[0].detail.entityId, /cleaning_alert$/);
  assert.equal(card.events[0].type, "hass-more-info");

  const row = root.all("alert")[0];
  card.hass = hass(opts);
  assert.equal(root.all("alert")[0], row);
  card.hass = hass();
  assert.equal(root.all("alert").length, 0);
  assert.equal(card.getCardSize(), 2);
  assert.deepEqual(errors, []);
});

test("card: an error stays inside the card", () => {
  const { Card, errors } = load();
  const card = new Card();
  card.setConfig({});
  const h = hass();
  Object.defineProperty(h, "states", { get() { throw new Error("boom"); } });
  card.hass = h;
  assert.equal(card.shadowRoot.all("sub")[0].textContent, "boom");
  assert.equal(errors.length, 1);
  assert.throws(() => card.setConfig({ warn_percent: "soon" }), /number/);
});

test("editor: drops empty values and the default", () => {
  assert.deepEqual(plain(api.cleanConfig({ type: "x", name: "", device_id: undefined, warn_percent: 90 })), { type: "x" });
  const { Editor } = load();
  const editor = new Editor();
  editor.setConfig({ type: "x" });
  editor.hass = hass();
  const form = editor.children[0];
  assert.equal(form.data.warn_percent, 90);
  form.listeners["value-changed"]({ detail: { value: { type: "x", warn_percent: 80 } } });
  assert.deepEqual(plain(editor.events[0].detail.config), { type: "x", warn_percent: 80 });
});
