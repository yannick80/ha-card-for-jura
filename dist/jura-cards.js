/**
 * Cards for Jura Connect -- Home Assistant dashboard cards for JURA coffee
 * machines connected through https://github.com/makefu/jura-connect-hass.
 * https://github.com/yannick80/ha-card-for-jura
 *
 * Not affiliated with JURA Elektroapparate AG. Plain custom elements, no build
 * step, no dependencies. One file, because a HACS dashboard repository
 * registers exactly one; the outer scope keeps VERSION out of the global one.
 */
(function () {
const VERSION = "0.1.0";

/*
 * jura-favorite-button-card (also registered as jura-coffee-button-card)
 * A compact (2x2) "favourite drink" button for the makefu/jura-connect-hass
 * integration: one product with your personal parameters and a Brew button.
 *
 * Based on jura-coffee-button-card from jura-connect-hass (1.7.0). The old name
 * keeps working, but while the integration ships its own copy under it, the one
 * loaded first wins -- only the new name is sure to be this card. Pick "Jura
 * Favorite Button" in the card picker and configure it in the visual editor. YAML mirrors the `jura.brew` service fields:
 *
 *   type: custom:jura-favorite-button-card
 *   device_id: 0123abcd...      # optional, first machine when omitted
 *   product: espresso           # product name from the machine profile
 *   name: Morning espresso      # optional, defaults to the product name
 *   icon: mdi:coffee            # optional
 *   strength: 8                 # optional -- omitted = product default
 *   water_ml: 45
 *   temperature: 2              # 0 low, 1 normal, 2 high (profile items)
 *   grinder_ratio: ...          # twin-grinder profiles only
 *   milk_s: 12
 *   milk_foam_s: 8
 *   confirm: false              # true = tap twice to brew
 *   tap_anywhere: false         # true = the whole tile brews, hold = details
 *
 * Product table, parameter ranges and the status / connectivity / progress
 * entities come from the integration's `jura/machines` websocket command, so
 * the editor only offers what the chosen product supports.
 */

// Own scope: the legacy frontend build (older WebViews such as the Shelly
// Wall Display) loads cards as classic scripts that share one global scope,
// where both Jura cards' top-level names (ATTENTION, statusMood, …) collide.
(function () {
  const CARD_TYPE = "jura-favorite-button-card";
  const EDITOR_TYPE = "jura-favorite-button-card-editor";
  const LEGACY_TYPE = "jura-coffee-button-card";

  // tap_anywhere: press this long for the details; moving further is a scroll.
  const HOLD_MS = 500;
  const HOLD_MOVE_PX = 10;

  // Order = display order in the summary line and the editor.
  const PARAM_FIELDS = ["strength", "water_ml", "temperature", "grinder_ratio", "milk_s", "milk_foam_s", "bypass_ml"];
  const PARAM_UNITS = { water_ml: "ml", milk_s: "s", milk_foam_s: "s", bypass_ml: "ml" };
  // Summary entries that need their name to be readable.
  const PREFIXED = new Set(["strength", "milk_s", "milk_foam_s"]);
  // Translation keys of the matching select entities (state names live there).
  const PARAM_TRANSLATION = {
    temperature: "brew_temperature",
    grinder_ratio: "brew_grinder_ratio",
  };

  const STRINGS = {
    en: {
      brew: "Brew",
      brewing: "Brewing…",
      confirm: "Tap again",
      done: "Enjoy!",
      error: "Failed",
      offline: "Offline",
      loading: "Loading…",
      no_machine: "No JURA machine found",
      no_product: "Product not available",
      choose_product: "Choose a drink in the card editor",
      unreachable: "Machine not reachable",
      not_ready: "Not ready",
      not_ready_hint: "Machine not ready yet",
      brew_in_progress: "Already brewing",
      brew_not_started: "Did not start brewing, still heating up?",
      product_blocked: "Drink not available right now",
      setup_retry: "Machine not reachable, retrying…",
      not_loaded: "Integration not loaded",
      default_recipe: "Factory recipe",
      strength: "Strength",
      water_ml: "Water",
      temperature: "Temperature",
      grinder_ratio: "Grinders",
      milk_s: "Milk",
      milk_foam_s: "Foam",
      // editor
      machine: "Machine",
      product: "Drink",
      name: "Name",
      icon: "Icon",
      confirm_label: "Tap twice to brew",
      tap_anywhere: "Tap anywhere on the tile to brew",
      tap_anywhere_hint: "Hold the tile for the details",
      params: "Personal parameters",
      factory_default: "Factory default",
      default_hint: "Empty = factory default",
    },
    de: {
      brew: "Brühen",
      brewing: "Brüht…",
      confirm: "Nochmal tippen",
      done: "Genießen!",
      error: "Fehler",
      offline: "Offline",
      loading: "Lädt…",
      no_machine: "Keine JURA-Maschine gefunden",
      no_product: "Getränk nicht verfügbar",
      choose_product: "Getränk im Karteneditor wählen",
      unreachable: "Maschine nicht erreichbar",
      not_ready: "Nicht bereit",
      not_ready_hint: "Maschine noch nicht bereit",
      brew_in_progress: "Es wird bereits gebrüht",
      brew_not_started: "Brühen nicht gestartet, heizt sie noch auf?",
      product_blocked: "Getränk gerade nicht verfügbar",
      setup_retry: "Maschine nicht erreichbar, neuer Versuch läuft…",
      not_loaded: "Integration nicht geladen",
      default_recipe: "Standardrezept",
      strength: "Stärke",
      water_ml: "Wasser",
      temperature: "Temperatur",
      grinder_ratio: "Mahlwerke",
      milk_s: "Milch",
      milk_foam_s: "Schaum",
      machine: "Maschine",
      product: "Getränk",
      name: "Name",
      icon: "Symbol",
      confirm_label: "Zum Brühen zweimal tippen",
      tap_anywhere: "Ganze Kachel brüht beim Antippen",
      tap_anywhere_hint: "Für Details lange drücken",
      params: "Persönliche Parameter",
      factory_default: "Standard",
      default_hint: "Leer = Werkseinstellung",
    },
  };

  function strings(hass) {
    const lang = (hass && ((hass.locale && hass.locale.language) || hass.language)) || "en";
    return STRINGS[lang.split("-")[0]] || STRINGS.en;
  }

  function prettify(raw) {
    return `${raw}`.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  }

  // Status sensor value -> mood (same buckets as jura-brew-card).
  const ATTENTION = /alert|error|fill_|empty_|insert_|remove_|missing|close_|no_beans|not_enough|please_wait|program_mode/;
  const BUSY = /heating|rinsing|filling|emptying|ventilation|press_rinse|welcome|goodbye|switch_off/;
  function statusMood(raw) {
    if (raw == null || raw === "unavailable" || raw === "unknown") return "offline";
    if (ATTENTION.test(raw)) return "attention";
    if (BUSY.test(raw)) return "busy";
    return "ready";
  }

  function productIcon(product) {
    const n = (product && product.name) || "";
    if (/hotwater|tea/.test(n)) return "mdi:tea";
    if (/milk_foam|milk_portion/.test(n)) return "mdi:cup";
    if (/latte|cappu|milk|flat_white|cortado|macchiato/.test(n)) return "mdi:coffee-outline";
    if (/pot/.test(n)) return "mdi:coffee-maker";
    return "mdi:coffee";
  }

  // Machine states the integration does not translate (raw alert names).
  const STATUS_TEXT = {
    en: {
      heating_up: "Heating up",
      switch_off_delay_active: "Switching off",
      goodbye: "Switching off",
      coffee_rinsing: "Rinsing",
      press_rinse: "Press rinse",
      system_filling: "Filling system",
      system_emptying: "Emptying system",
      please_wait: "Please wait",
      fill_water: "Fill water",
      empty_grounds: "Empty grounds",
      empty_tray: "Empty drip tray",
      insert_tray: "Insert drip tray",
      no_beans: "Fill beans",
      cappu_clean_alert: "Clean milk system",
      descale_alert: "Descale",
      cleaning_alert: "Clean",
      filter_alert: "Change filter",
    },
    de: {
      heating_up: "Heizt auf",
      switch_off_delay_active: "Schaltet aus",
      goodbye: "Schaltet aus",
      coffee_rinsing: "Spült",
      press_rinse: "Spülen drücken",
      system_filling: "System wird gefüllt",
      system_emptying: "System wird entleert",
      please_wait: "Bitte warten",
      fill_water: "Wasser füllen",
      empty_grounds: "Trester leeren",
      empty_tray: "Schale leeren",
      insert_tray: "Schale einsetzen",
      no_beans: "Bohnen füllen",
      cappu_clean_alert: "Milchsystem reinigen",
      descale_alert: "Entkalken",
      cleaning_alert: "Reinigen",
      filter_alert: "Filter wechseln",
    },
  };

  function statusText(hass, stateObj, raw) {
    const value = raw || (stateObj && stateObj.state);
    if (!value) return "";
    const lang = ((hass && ((hass.locale && hass.locale.language) || hass.language)) || "en").split("-")[0];
    const own = (STATUS_TEXT[lang] || STATUS_TEXT.en)[value];
    if (own) return own;
    const formatted = stateObj && hass && hass.formatEntityState && !raw ? hass.formatEntityState(stateObj) : "";
    return formatted && formatted !== value ? formatted : prettify(value);
  }

  // Can this drink be started now? The status sensor carries the
  // integration's verdict (brew_ready / brewing / blocked_products); the
  // Brew button entity is the fallback for older integration versions. The
  // button alone is not enough: its availability reflects the brew panel's
  // own product, not this tile's.
  function brewState(hass, machine, product) {
    const status = machine.entities.status && hass.states[machine.entities.status];
    const a = status && status.attributes;
    if (a && Object.prototype.hasOwnProperty.call(a, "brew_ready")) {
      const wanted = product.name.toLowerCase();
      const blocked = (a.blocked_products || []).some((p) => `${p}`.toLowerCase() === wanted);
      return { ready: !!a.brew_ready && !blocked, blocked: blocked, blocker: a.brew_blocker || null };
    }
    const button = machine.entities.brew_button && hass.states[machine.entities.brew_button];
    return { ready: !(button && button.state === "unavailable"), blocked: false, blocker: null };
  }

  // --- shared machine table ---------------------------------------------------
  // One websocket round-trip per page load, shared by every card + editor.
  let machinesPromise = null;
  function fetchMachines(hass, force = false) {
    if (!machinesPromise || force) {
      const pending = hass.callWS({ type: "jura/machines" }).then(
        (res) => (res && res.machines) || [],
        (err) => {
          // Retry on the next render -- but only drop the cache when this is
          // still the cached request: a superseded forced fetch must not
          // discard a fresher result.
          if (machinesPromise === pending) machinesPromise = null;
          throw err;
        },
      );
      machinesPromise = pending;
    }
    return machinesPromise;
  }

  function resolveMachine(machines, config) {
    if (!machines || !machines.length) return undefined;
    if (config.device_id) return machines.find((m) => m.device_id === config.device_id);
    if (config.entry_id) return machines.find((m) => m.entry_id === config.entry_id);
    return machines[0];
  }

  // No `product` -> no product: the card must never guess a drink (it used to
  // fall back to the first profile product, so every unconfigured tile brewed
  // an espresso).
  function resolveProduct(machine, config) {
    if (!machine || !machine.products.length || !config.product) return undefined;
    const wanted = `${config.product}`.toLowerCase();
    return machine.products.find((p) => p.name.toLowerCase() === wanted || (p.label || "").toLowerCase() === wanted);
  }

  // `jura.brew` call data: product + only the parameters this product has.
  function buildServiceData(config, machine, product) {
    const data = { config_entry_id: machine.entry_id, product: product.name };
    for (const param of product.params) {
      const value = config[param.field];
      if (value !== undefined && value !== null && value !== "") data[param.field] = Number(value);
    }
    return data;
  }

  function productLabel(hass, product) {
    const key = `component.jura.entity.select.brew_product.state.${product.name}`;
    const translated = hass && hass.localize ? hass.localize(key) : "";
    return translated || product.label || prettify(product.name);
  }

  function itemLabel(hass, field, item) {
    const key = PARAM_TRANSLATION[field];
    const translated = key && hass && hass.localize
      ? hass.localize(`component.jura.entity.select.${key}.state.${item.name}`)
      : "";
    if (translated) return translated;
    if (field === "grinder_ratio") return item.name.replace("_", ":");
    return prettify(item.name);
  }

  // Human-readable value of one parameter (configured, else profile default).
  function paramText(hass, param, value) {
    if (param.items) {
      const item = param.items.find((it) => it.value === Number(value));
      return item ? itemLabel(hass, param.field, item) : `${value}`;
    }
    const unit = PARAM_UNITS[param.field];
    return unit ? `${value} ${unit}` : `${value}`;
  }

  // "8 · 45 ml · High" -- strength first, effective values (personal or default).
  function summaryText(hass, config, product) {
    const t = strings(hass);
    const parts = [];
    let personal = false;
    for (const field of PARAM_FIELDS) {
      const param = product.params.find((p) => p.field === field);
      if (!param) continue;
      const own = config[field] !== undefined && config[field] !== null && config[field] !== "";
      personal = personal || own;
      const value = own ? config[field] : param.default;
      if (value === undefined || value === null) continue;
      const text = paramText(hass, param, value);
      // Bare "12 s" is ambiguous (milk or foam?), so those keep their label.
      parts.push(PREFIXED.has(field) ? `${t[field]} ${text}` : text);
    }
    if (!personal && !parts.length) return t.default_recipe;
    return parts.join(" · ");
  }

  class JuraCoffeeButtonCard extends HTMLElement {
    static getConfigElement() {
      return document.createElement(EDITOR_TYPE);
    }

    // The card picker awaits this: start with an explicit drink so the saved
    // YAML always names the product that will be brewed.
    static async getStubConfig(hass) {
      try {
        const machine = resolveMachine(await fetchMachines(hass), {});
        if (machine && machine.products.length) return { product: machine.products[0].name };
      } catch (_err) {
        // Integration not loaded yet: the editor fills the product in later.
      }
      return {};
    }

    setConfig(config) {
      if (!config) throw new Error("Invalid configuration");
      this._config = { ...config };
      this._phase = "idle"; // idle | confirm | brewing | done | error
      if (this._els) this._render();
    }

    getCardSize() {
      return 2;
    }

    // Sections view: 2x2 in the old 4-column grid, half a section in the new
    // 12-column grid -- the same footprint as a default button card.
    getLayoutOptions() {
      return { grid_columns: 2, grid_rows: 2, grid_min_columns: 2, grid_min_rows: 2, grid_max_rows: 2 };
    }

    getGridOptions() {
      return { columns: 6, rows: 2, min_columns: 4, min_rows: 2, max_rows: 2 };
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (!this._config) return;
      if (!this._els) this._build();
      if (first) this._load();
      this._render();
    }

    _load() {
      this._loading = true;
      fetchMachines(this._hass)
        .then((machines) => {
          this._machines = machines;
          this._loadError = undefined;
          // Machine still starting up (setup retry): look again shortly, so
          // the tile turns live without a page reload once it is reachable.
          const machine = resolveMachine(machines, this._config || {});
          if (machine && machine.state && machine.state !== "loaded" && !this._disconnected) {
            clearTimeout(this._retryTimer);
            this._retryTimer = setTimeout(() => {
              fetchMachines(this._hass, true).catch(() => {});
              this._load();
            }, 30000);
          }
        })
        .catch((err) => {
          this._loadError = (err && err.message) || `${err}`;
          // Integration still starting (or reloading): try again shortly --
          // but never re-arm for a card that was removed in the meantime.
          if (!this._disconnected) {
            clearTimeout(this._retryTimer);
            this._retryTimer = setTimeout(() => this._load(), 30000);
          }
        })
        .finally(() => {
          this._loading = false;
          this._render();
        });
    }

    // Detached cards must stop polling: the 30 s machine-state retry and the
    // transient phase timers would otherwise keep firing forever and retain
    // the hass reference through their closures. Own flag, not isConnected:
    // that is a getter-only Element accessor a classic script cannot set.
    disconnectedCallback() {
      this._disconnected = true;
      clearTimeout(this._retryTimer);
      this._retryTimer = null;
      clearTimeout(this._phaseTimer);
      this._phaseTimer = null;
      this._cancelHold();
    }

    connectedCallback() {
      // Grid edits detach/re-append the same element; allow this instance to
      // arm retries again.
      this._disconnected = false;
    }

    _build() {
      const root = this.shadowRoot || this.attachShadow({ mode: "open" });
      root.innerHTML = `
        <style>
          /* Compatible with older WebViews (Shelly Wall Display): every
             color-mix() has a plain fallback declared first, spacing uses
             margins instead of flex gap, no inset shorthand. */
          :host { display: block; height: 100%; }
          ha-card {
            --jura-accent: var(--jura-accent-color, #8b5a3c);
            height: 100%;
            box-sizing: border-box;
            padding: 12px;
            display: flex;
            flex-direction: column;
            justify-content: space-between;
            overflow: hidden;
            background: var(--ha-card-background, var(--card-background-color, #fff));
            background:
              radial-gradient(circle at 0% 0%, color-mix(in srgb, var(--jura-accent) 18%, transparent), transparent 70%),
              var(--ha-card-background, var(--card-background-color, #fff));
          }
          .head { display: flex; align-items: center; min-width: 0; margin-bottom: 10px; cursor: pointer; }
          .cup {
            position: relative;
            flex: 0 0 auto;
            width: 40px; height: 40px;
            border-radius: 50%;
            display: grid; place-items: center;
            color: #fff;
            background: var(--jura-accent);
            background: linear-gradient(145deg, color-mix(in srgb, var(--jura-accent) 80%, #fff), var(--jura-accent));
            box-shadow: 0 2px 6px rgba(0, 0, 0, 0.2);
            box-shadow: 0 2px 6px color-mix(in srgb, var(--jura-accent) 40%, transparent);
          }
          .cup ha-icon { --mdc-icon-size: 22px; }
          .dot {
            position: absolute; right: -1px; bottom: -1px;
            width: 11px; height: 11px; border-radius: 50%;
            border: 2px solid var(--ha-card-background, var(--card-background-color, #fff));
            background: var(--success-color, #43a047);
          }
          .dot.busy { background: var(--warning-color, #ff9800); }
          .dot.attention { background: var(--error-color, #f44336); }
          .dot.offline { background: var(--disabled-text-color, #9e9e9e); }
          /* Steam while brewing. */
          .steam { position: absolute; top: -9px; left: 50%; display: none; transform: translateX(-50%); }
          .steam i {
            width: 2px; height: 8px; margin: 0 1.5px; border-radius: 2px;
            opacity: 0.6;
            background: var(--jura-accent);
            background: color-mix(in srgb, var(--jura-accent) 60%, transparent);
            animation: steam 1.4s ease-in-out infinite;
          }
          .steam i:nth-child(2) { animation-delay: 0.25s; }
          .steam i:nth-child(3) { animation-delay: 0.5s; }
          @keyframes steam {
            0% { opacity: 0; transform: translateY(4px) scaleY(0.6); }
            50% { opacity: 1; }
            100% { opacity: 0; transform: translateY(-6px) scaleY(1.1); }
          }
          ha-card.brewing .steam { display: flex; }
          .text { min-width: 0; flex: 1 1 auto; margin-left: 10px; }
          .name, .sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
          .name { font-size: 1rem; font-weight: 600; line-height: 1.3; color: var(--primary-text-color); }
          .sub { font-size: 0.8rem; line-height: 1.3; color: var(--secondary-text-color); }
          .sub.attention { color: var(--error-color, #f44336); }
          button {
            position: relative;
            overflow: hidden;
            width: 100%;
            min-height: 38px;
            padding: 0 12px;
            border: none;
            border-radius: 12px;
            display: flex; align-items: center; justify-content: center;
            font: inherit; font-size: 0.95rem; font-weight: 600;
            color: #fff;
            background: var(--jura-accent);
            cursor: pointer;
            transition: filter 0.15s, transform 0.1s, background 0.2s;
          }
          button ha-icon { --mdc-icon-size: 20px; margin-right: 8px; }
          button:hover:not(:disabled) { filter: brightness(1.08); }
          button:active:not(:disabled) { transform: scale(0.98); }
          button:disabled { cursor: default; opacity: 0.45; }
          button:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
          button .fill {
            position: absolute; top: 0; bottom: 0; left: 0; width: 0;
            background: rgba(255, 255, 255, 0.22);
            transition: width 0.6s ease;
          }
          button span, button ha-icon { position: relative; }
          ha-card.confirm button { background: var(--warning-color, #ff9800); }
          ha-card.error button { background: var(--error-color, #f44336); }
          ha-card.done button { background: var(--success-color, #43a047); }
          ha-card.brewing button { cursor: progress; }
          ha-card.anywhere {
            touch-action: manipulation;
            -webkit-user-select: none; user-select: none;
            -webkit-touch-callout: none;
            transition: transform 0.1s;
          }
          ha-card.anywhere.armed { cursor: pointer; }
          ha-card.anywhere.armed:active { transform: scale(0.98); }
          ha-card.anywhere.armed:active button { filter: brightness(1.15); }
          ha-card.brewing button:disabled { opacity: 1; }
        </style>
        <ha-card>
          <div class="head" role="button" tabindex="0">
            <div class="cup">
              <div class="steam"><i></i><i></i><i></i></div>
              <ha-icon></ha-icon>
              <span class="dot"></span>
            </div>
            <div class="text">
              <div class="name"></div>
              <div class="sub"></div>
            </div>
          </div>
          <button type="button"><span class="fill"></span><ha-icon icon="mdi:coffee"></ha-icon><span class="label"></span></button>
        </ha-card>
      `;
      this._els = {
        card: root.querySelector("ha-card"),
        head: root.querySelector(".head"),
        icon: root.querySelector(".cup ha-icon"),
        dot: root.querySelector(".dot"),
        name: root.querySelector(".name"),
        sub: root.querySelector(".sub"),
        button: root.querySelector("button"),
        btnIcon: root.querySelector("button ha-icon"),
        fill: root.querySelector(".fill"),
        label: root.querySelector(".label"),
      };
      this._els.button.addEventListener("click", (ev) => {
        ev.stopPropagation();
        this._onPress();
      });
      const moreInfo = () => this._moreInfo();
      this._els.head.addEventListener("click", () => {
        if (!this._config.tap_anywhere) moreInfo(); // else the tile handles it
      });
      this._els.head.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") moreInfo();
      });
      this._listenAnywhere();
    }

    // tap_anywhere: a tap on the tile outside the button brews, holding it
    // opens the details. The button stops its own click, so never both.
    _listenAnywhere() {
      const card = this._els.card;
      const onButton = (ev) => this._els.button.contains(ev.target);
      card.addEventListener("click", () => {
        const held = this._held;
        this._held = false;
        if (this._config.tap_anywhere && !held) this._onPress();
      });
      card.addEventListener("pointerdown", (ev) => {
        this._cancelHold();
        this._held = false;
        if (!this._config.tap_anywhere || onButton(ev)) return;
        this._holdStart = { x: ev.clientX, y: ev.clientY };
        this._holdTimer = setTimeout(() => {
          this._held = true; // the click that follows must not brew
          this._moreInfo();
        }, HOLD_MS);
      });
      card.addEventListener("pointermove", (ev) => {
        const from = this._holdStart;
        if (from && Math.abs(ev.clientX - from.x) + Math.abs(ev.clientY - from.y) > HOLD_MOVE_PX) this._cancelHold();
      });
      ["pointerup", "pointercancel", "pointerleave"].forEach((type) => card.addEventListener(type, () => this._cancelHold()));
      // Android's own long-press menu would cancel the hold.
      card.addEventListener("contextmenu", (ev) => {
        if (this._config.tap_anywhere) ev.preventDefault();
      });
    }

    _cancelHold() {
      clearTimeout(this._holdTimer);
      this._holdTimer = null;
      this._holdStart = null;
    }

    _context() {
      const machine = resolveMachine(this._machines, this._config);
      const product = resolveProduct(machine, this._config);
      return { machine, product };
    }

    _moreInfo() {
      const { machine } = this._context();
      const entityId = machine && (machine.entities.status || machine.entities.connectivity);
      if (!entityId) return;
      this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
    }

    _isOffline(machine) {
      if (machine.state && machine.state !== "loaded") return true;
      const hass = this._hass;
      const conn = machine.entities.connectivity && hass.states[machine.entities.connectivity];
      if (conn) return conn.state !== "on";
      const status = machine.entities.status && hass.states[machine.entities.status];
      return !status || status.state === "unavailable";
    }

    _setPhase(phase, ms) {
      clearTimeout(this._phaseTimer);
      this._phase = phase;
      if (ms) this._phaseTimer = setTimeout(() => this._setPhase("idle"), ms);
      this._render();
    }

    async _onPress() {
      // Home Assistant sets `preview` in the card editor and in edit mode.
      if (this.preview) return;
      const { machine, product } = this._context();
      if (!machine || !product || this._phase === "brewing" || this._isOffline(machine)) return;
      if (!brewState(this._hass, machine, product).ready) return;
      if (this._config.confirm && this._phase !== "confirm") {
        this._setPhase("confirm", 3000);
        return;
      }
      this._error = undefined;
      this._setPhase("brewing");
      try {
        // Resolves once the integration stopped following the brew (ENJOY).
        await this._hass.callService("jura", "brew", buildServiceData(this._config, machine, product));
        this._setPhase("done", 2500);
      } catch (err) {
        // The integration raises translation_key "machine_unreachable" and
        // marks the machine offline at once; show it in the user's language.
        const key = err && (err.translation_key || (err.error && err.error.translation_key));
        const own = {
          machine_unreachable: "unreachable",
          machine_not_ready: "not_ready_hint",
          brew_in_progress: "brew_in_progress",
          brew_not_started: "brew_not_started",
        }[key];
        this._error = own ? strings(this._hass)[own] : (err && err.message) || `${err}`;
        this._setPhase("error", 4000);
      }
    }

    // A render error must stay inside the tile: escaping into Home
    // Assistant it replaces the whole card with an opaque error card.
    _render() {
      try {
        this._renderUnsafe();
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(`${CARD_TYPE} render failed`, err);
        if (!this._els) return;
        this._els.sub.textContent = (err && err.message) || String(err);
        this._els.sub.classList.add("attention");
        this._els.button.disabled = true;
      }
    }

    _renderUnsafe() {
      const els = this._els;
      const hass = this._hass;
      if (!els || !hass || !this._config) return;
      const t = strings(hass);
      const { machine, product } = this._context();
      const phase = this._phase;

      const look = (armed) => {
        els.card.className = [phase === "idle" ? "" : phase, this._config.tap_anywhere ? "anywhere" : "", armed ? "armed" : ""]
          .filter(Boolean).join(" ");
      };
      look(false);
      els.fill.style.width = "0";
      els.btnIcon.setAttribute("icon", "mdi:coffee");
      els.sub.classList.remove("attention");
      els.button.title = "";

      if (!machine || !product) {
        els.icon.setAttribute("icon", this._config.icon || "mdi:coffee");
        els.dot.className = "dot offline";
        els.name.textContent = this._config.name || (this._config.product ? prettify(this._config.product) : "JURA");
        els.sub.textContent = this._loading
          ? t.loading
          : this._loadError || (!machine ? t.no_machine : this._config.product ? t.no_product : t.choose_product);
        els.label.textContent = t.brew;
        els.button.disabled = true;
        return;
      }

      els.icon.setAttribute("icon", this._config.icon || productIcon(product));
      els.name.textContent = this._config.name || productLabel(hass, product);

      const offline = this._isOffline(machine);
      const status = machine.entities.status && hass.states[machine.entities.status];
      const mood = offline ? "offline" : statusMood(status && status.state);
      els.dot.className = `dot ${mood}`;
      // Not ready: heating up, switching off, waiting for water, a brew
      // running anywhere, or this drink blocked by the machine.
      const brew = brewState(hass, machine, product);
      const notReady = !offline && !brew.ready;

      if (notReady && brew.blocked && !brew.blocker && phase === "idle") {
        els.sub.textContent = t.product_blocked;
        els.sub.classList.add("attention");
      } else if ((mood === "attention" || (notReady && status)) && phase === "idle") {
        els.sub.textContent = statusText(hass, status, brew.blocker);
        els.sub.classList.add("attention");
      } else if (phase === "error" && this._error) {
        els.sub.textContent = this._error;
        els.sub.classList.add("attention");
      } else if (machine.state && machine.state !== "loaded") {
        els.sub.textContent = machine.state === "setup_retry" ? t.setup_retry : t.not_loaded;
        els.sub.classList.add("attention");
      } else {
        els.sub.textContent = summaryText(hass, this._config, product);
      }

      let label = t.brew;
      if (offline && phase !== "brewing") {
        label = t.offline;
        els.btnIcon.setAttribute("icon", "mdi:cloud-off-outline");
      } else if (notReady && phase !== "brewing" && phase !== "error") {
        label = t.not_ready;
        els.btnIcon.setAttribute("icon", "mdi:progress-clock");
      } else if (phase === "confirm") {
        label = t.confirm;
        els.btnIcon.setAttribute("icon", "mdi:gesture-tap");
      } else if (phase === "brewing") {
        label = t.brewing;
        els.btnIcon.setAttribute("icon", "mdi:coffee-maker-outline");
        const progress = machine.entities.progress && hass.states[machine.entities.progress];
        const pct = progress && Number(progress.attributes && progress.attributes.percent);
        if (Number.isFinite(pct) && pct > 0) {
          els.fill.style.width = `${Math.min(100, pct)}%`;
          label = `${t.brewing} ${Math.round(pct)} %`;
        }
      } else if (phase === "done") {
        label = t.done;
        els.btnIcon.setAttribute("icon", "mdi:check");
      } else if (phase === "error") {
        label = t.error;
        els.btnIcon.setAttribute("icon", "mdi:alert-circle-outline");
        els.button.title = this._error || "";
      }
      els.label.textContent = label;
      els.button.disabled = offline || notReady || phase === "brewing";
      look(!els.button.disabled);
    }
  }

  // --- visual editor ------------------------------------------------------------

  function editorSchema(hass, machines, machine, product) {
    const t = strings(hass);
    const schema = [];
    if (machines.length > 1) {
      schema.push({ name: "device_id", selector: { device: { integration: "jura" } } });
    }
    schema.push({
      name: "product",
      required: true,
      selector: {
        select: {
          mode: "dropdown",
          options: machine ? machine.products.map((p) => ({ value: p.name, label: productLabel(hass, p) })) : [],
        },
      },
    });
    schema.push({
      type: "grid",
      name: "",
      schema: [
        { name: "name", selector: { text: {} } },
        { name: "icon", selector: { icon: {} } },
      ],
    });
    if (product && product.params.length) {
      const params = [];
      for (const field of PARAM_FIELDS) {
        const param = product.params.find((p) => p.field === field);
        if (!param) continue;
        if (param.items) {
          params.push({
            name: field,
            selector: {
              select: {
                mode: "dropdown",
                options: [
                  { value: "", label: t.factory_default },
                  ...param.items.map((it) => ({ value: `${it.value}`, label: itemLabel(hass, field, it) })),
                ],
              },
            },
          });
        } else {
          params.push({
            name: field,
            selector: {
              number: {
                min: param.min,
                max: param.max,
                step: param.step,
                mode: "slider",
                unit_of_measurement: PARAM_UNITS[field],
              },
            },
          });
        }
      }
      schema.push({ type: "expandable", name: "", flatten: true, title: t.params, icon: "mdi:tune", expanded: true, schema: params });
    }
    schema.push({ name: "tap_anywhere", selector: { boolean: {} } });
    schema.push({ name: "confirm", selector: { boolean: {} } });
    return schema;
  }

  // Editor form data: item params as strings (select values must be strings).
  function toFormData(config, product) {
    const data = { ...config };
    for (const param of (product && product.params) || []) {
      if (param.items) data[param.field] = config[param.field] == null ? "" : `${config[param.field]}`;
    }
    return data;
  }

  // Form data -> card config: numbers back, unset/foreign params removed.
  function fromFormData(data, machine) {
    const config = { ...data };
    const product = resolveProduct(machine, config);
    const fields = new Set(product ? product.params.map((p) => p.field) : []);
    for (const field of PARAM_FIELDS) {
      const value = config[field];
      if (!fields.has(field) || value === undefined || value === null || value === "") delete config[field];
      else config[field] = Number(value);
    }
    for (const key of ["name", "icon", "device_id"]) if (!config[key]) delete config[key];
    if (!config.confirm) delete config.confirm;
    if (!config.tap_anywhere) delete config.tap_anywhere;
    return config;
  }

  // Home Assistant lazy-loads <ha-form>; a custom editor that creates it before
  // any built-in editor did gets an inert unknown element (an empty editor --
  // no drink picker). Loading a built-in card editor pulls ha-form in.
  let haFormPromise = null;
  function ensureHaForm() {
    if (customElements.get("ha-form")) return Promise.resolve();
    if (!haFormPromise) {
      const pending = (async () => {
        const helpers = window.loadCardHelpers ? await window.loadCardHelpers() : undefined;
        if (helpers) {
          const card = await helpers.createCardElement({ type: "button", entity: "sun.sun" });
          if (card && card.constructor.getConfigElement) await card.constructor.getConfigElement();
        }
        await customElements.whenDefined("ha-form");
      })();
      // A failed load must not be memoized forever: clear the cache (for this
      // and only this request) so a later editor retries instead of reusing a
      // dead promise and staying permanently blank.
      pending.then(
        () => {
          if (haFormPromise === pending) haFormPromise = null;
        },
        () => {
          if (haFormPromise === pending) haFormPromise = null;
        },
      );
      haFormPromise = pending;
    }
    return haFormPromise;
  }

  class JuraCoffeeButtonCardEditor extends HTMLElement {
    setConfig(config) {
      this._config = { ...config };
      this._render();
    }

    set hass(hass) {
      const first = !this._hass;
      this._hass = hass;
      if (first) {
        // Independent: the drink is written into the config even if ha-form
        // never loads (the YAML editor still works then).
        fetchMachines(hass, true)
          .then(
            (machines) => {
              this._machines = machines;
            },
            () => {
              this._machines = [];
            },
          )
          .then(() => {
            this._ensureProduct();
            this._render();
          });
        this._loadHaForm();
      }
      if (this._form) this._form.hass = hass;
      else this._render();
    }

    // Render once ha-form exists; retry on a bounded backoff after a failed
    // load (transient network hiccup) so the editor is not blank forever.
    _loadHaForm() {
      ensureHaForm()
        .then(() => this._render())
        .catch(() => {
          if (this._disconnected || this._haFormTimer) return;
          if ((this._haFormTries = (this._haFormTries || 0) + 1) > 3) return;
          this._haFormTimer = setTimeout(() => {
            this._haFormTimer = null;
            this._loadHaForm();
          }, 2000);
        });
    }

    disconnectedCallback() {
      this._disconnected = true;
      clearTimeout(this._haFormTimer);
      this._haFormTimer = null;
    }

    // Make a card without a (known) drink concrete: write the machine's first
    // product into the config, so the dropdown, the preview and the saved
    // YAML all show the drink that will really be brewed.
    _ensureProduct() {
      const machine = resolveMachine(this._machines, this._config || {});
      if (machine && machine.products.length && !resolveProduct(machine, this._config)) {
        this._emit({ ...this._config, product: machine.products[0].name });
      }
    }

    _emit(config) {
      this._config = fromFormData(config, resolveMachine(this._machines, config));
      this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true }));
      this._render();
    }

    _render() {
      if (!this._hass || !this._config || !this._machines || !customElements.get("ha-form")) return;
      const t = strings(this._hass);
      if (!this._form) {
        this._form = document.createElement("ha-form");
        this._form.computeLabel = (s) => t[s.name === "confirm" ? "confirm_label" : s.name] || s.title || s.name;
        this._form.computeHelper = (s) => {
          if (s.name === "tap_anywhere") return t.tap_anywhere_hint;
          return PARAM_FIELDS.includes(s.name) ? this._defaultHint(s.name) : undefined;
        };
        this._form.addEventListener("value-changed", (ev) => this._onChange(ev.detail.value));
        this.appendChild(this._form);
      }
      const machine = resolveMachine(this._machines, this._config);
      const product = resolveProduct(machine, this._config);
      this._form.hass = this._hass;
      this._form.schema = editorSchema(this._hass, this._machines, machine, product);
      this._form.data = toFormData(this._config, product);
    }

    _defaultHint(field) {
      const t = strings(this._hass);
      const machine = resolveMachine(this._machines, this._config);
      const product = resolveProduct(machine, this._config);
      const param = product && product.params.find((p) => p.field === field);
      if (!param || param.default == null) return t.default_hint;
      return `${t.default_hint} (${paramText(this._hass, param, param.default)})`;
    }

    _onChange(value) {
      const next = { ...value };
      // A new machine may not have the chosen product; a new product may not
      // have the old parameters -- fromFormData drops what no longer applies.
      const machine = resolveMachine(this._machines, next);
      if (machine && !resolveProduct(machine, next)) next.product = machine.products[0] && machine.products[0].name;
      this._emit(next);
    }
  }

  if (!customElements.get(CARD_TYPE)) {
    customElements.define(CARD_TYPE, JuraCoffeeButtonCard);
    customElements.define(EDITOR_TYPE, JuraCoffeeButtonCardEditor);
    window.customCards = window.customCards || [];
    // One picker entry, however often the module is evaluated (auto-loaded
    // module plus a leftover manual dashboard resource or import()).
    if (!window.customCards.some((c) => c.type === CARD_TYPE)) window.customCards.push({
      type: CARD_TYPE,
      name: "Jura Favorite Button",
      description: "Your favourite JURA drink with personal parameters and a Brew button, in a compact 2x2 tile.",
      preview: true,
      documentationURL: "https://github.com/yannick80/ha-card-for-jura#jura-favorite-button",
    });
  }
  // Own class: a constructor can be registered only once. Not in the picker,
  // and it opens the editor above, never the integration's.
  if (!customElements.get(LEGACY_TYPE)) {
    customElements.define(LEGACY_TYPE, class extends JuraCoffeeButtonCard {});
  }

  // Test hook (node --test); harmless in the browser.
  if (typeof module !== "undefined") {
    module.exports = {
      resolveMachine,
      resolveProduct,
      buildServiceData,
      summaryText,
      editorSchema,
      fromFormData,
      toFormData,
      ensureHaForm,
    };
  }
})();

// ===========================================================================
// jura-status-card: what does the machine need?
//
//   type: custom:jura-status-card
//   device_id: 0123abcd...      # optional, first machine when omitted
//   name: Kitchen               # optional, defaults to the device / model name
//   warn_percent: 90            # optional, from here a service is "due soon"
//
// Read-only: never calls a service. Entities are found by platform and
// translation_key, so renamed or translated entity ids do not matter.
// ===========================================================================
(function () {
  const CARD_TYPE = "jura-status-card";
  const EDITOR_TYPE = "jura-status-card-editor";
  const DEFAULT_WARN = 90;

  // Alert name of the integration -> look. Array order = display order within
  // a tone. bad: the machine stands still; warn: do it soon, some drinks may be
  // blocked; info: notice.
  // `no_milk_sensor` is the integration's name for JURA's "no milk (milk
  // sensor)": the milk is empty, not the sensor missing.
  const ALERTS = [
    ["error_status", "bad", "mdi:alert-octagon", "Fault", "Störung"],
    ["fill_water", "bad", "mdi:water-plus", "Fill water tank", "Wassertank füllen"],
    ["empty_grounds", "bad", "mdi:delete-empty", "Empty coffee grounds", "Kaffeesatz leeren"],
    ["empty_tray", "bad", "mdi:tray-full", "Empty drip tray", "Restwasserschale leeren"],
    ["insert_tray", "bad", "mdi:tray-arrow-down", "Insert drip tray", "Restwasserschale einsetzen"],
    ["insert_coffee_bin", "bad", "mdi:tray-arrow-down", "Insert grounds container", "Kaffeesatzbehälter einsetzen"],
    ["fill_system", "bad", "mdi:water-sync", "Fill system", "System füllen"],
    ["outlet_missing", "bad", "mdi:puzzle-outline", "Spout missing", "Auslauf fehlt"],
    ["rear_cover_missing", "bad", "mdi:puzzle-outline", "Rear cover missing", "Hintere Abdeckung fehlt"],
    ["close_front_cover", "bad", "mdi:puzzle-outline", "Close front cover", "Frontabdeckung schließen"],
    ["close_powder_cover", "bad", "mdi:puzzle-outline", "Close powder cover", "Pulverdeckel schließen"],
    ["close_tab", "bad", "mdi:water-off", "Close tap", "Hahn schließen"],
    ["open_tap", "warn", "mdi:water-pump", "Open tap", "Hahn öffnen"],
    ["open_tab", "bad", "mdi:water-pump", "Open tap", "Hahn öffnen"],
    ["fill_powder", "bad", "mdi:coffee", "Add ground coffee", "Gemahlenen Kaffee einfüllen"],
    ["remove_water_tank", "bad", "mdi:water-minus", "Remove water tank", "Wassertank entnehmen"],
    ["cappu_clean_alert", "warn", "mdi:spray-bottle", "Clean milk system", "Milchsystem reinigen",
      "Start it on the machine, with milk cleaner", "Am Gerät starten, mit Milchsystem-Reiniger"],
    ["cappu_rinse_alert", "warn", "mdi:cup-water", "Rinse milk system", "Milchsystem spülen",
      "Start it on the machine", "Am Gerät starten"],
    ["cleaning_alert", "warn", "mdi:shimmer", "Clean machine", "Maschine reinigen",
      "Start it on the machine, with a cleaning tablet", "Am Gerät starten, mit Reinigungstablette"],
    ["descale_alert", "warn", "mdi:water-opacity", "Descale machine", "Maschine entkalken",
      "Start it on the machine, with descaling tablets", "Am Gerät starten, mit Entkalkungstabletten"],
    ["filter_alert", "warn", "mdi:filter", "Change water filter", "Wasserfilter wechseln",
      "Start it on the machine", "Am Gerät starten"],
    ["press_rinse", "warn", "mdi:gesture-tap-button", "Rinse: press the button", "Spülen: Taste drücken"],
    ["no_beans", "warn", "mdi:seed", "Fill bean container", "Bohnen nachfüllen"],
    ["left_bean_alert", "warn", "mdi:seed", "Fill left bean container", "Bohnen links nachfüllen"],
    ["right_bean_alert", "warn", "mdi:seed", "Fill right bean container", "Bohnen rechts nachfüllen"],
    ["no_milk_sensor", "warn", "mdi:cup-off", "Milk is empty", "Milch ist leer"],
    ["milk_alert", "warn", "mdi:cup-off", "Milk is empty", "Milch ist leer"],
    ["not_enough_powder", "warn", "mdi:coffee", "Not enough ground coffee", "Zu wenig gemahlener Kaffee"],
    ["milk_sensor_error", "warn", "mdi:alert-circle-outline", "Milk sensor fault", "Störung am Milchsensor"],
    ["milk_sensor_no_signal", "warn", "mdi:alert-circle-outline", "No signal from milk sensor", "Kein Signal vom Milchsensor"],
    ["empty_grounds_rtc", "warn", "mdi:delete-empty", "Empty coffee grounds", "Kaffeesatz leeren"],
    ["info_cappu_clean_alert", "info", "mdi:spray-bottle", "Milk system cleaning soon", "Milchsystem-Reinigung bald fällig"],
    ["info_coffee_clean_alert", "info", "mdi:shimmer", "Cleaning soon", "Reinigung bald fällig"],
    ["info_descale_alert", "info", "mdi:water-opacity", "Descaling soon", "Entkalkung bald fällig"],
    ["info_filter_used_up_alert", "info", "mdi:filter", "Filter change soon", "Filterwechsel bald fällig"],
  ];
  const TONES = ["bad", "warn", "info"];

  // The stronger alert on the left makes the one on the right redundant.
  const COVERS = {
    cappu_clean_alert: "info_cappu_clean_alert",
    cleaning_alert: "info_coffee_clean_alert",
    descale_alert: "info_descale_alert",
    filter_alert: "info_filter_used_up_alert",
    no_milk_sensor: "milk_alert",
    empty_grounds: "empty_grounds_rtc",
  };

  // Passing states: shown in the header line, never as a to-do.
  const BUSY = {
    please_wait: ["Please wait", "Bitte warten"],
    heating_up: ["Heating up", "Heizt auf"],
    coffee_rinsing: ["Rinsing", "Spült"],
    system_filling: ["Filling system", "System wird gefüllt"],
    system_emptying: ["Emptying system", "System wird entleert"],
    program_mode_status: ["Menu open on the machine", "Menü am Gerät geöffnet"],
    switch_off_delay_active: ["Switching off", "Schaltet aus"],
    goodbye: ["Switching off", "Schaltet aus"],
    welcome: ["Switching on", "Schaltet ein"],
  };
  const IGNORED = [
    "coffee_ready", "enjoy_product", "energy_safe", "powder_product", "active_rf_filter",
    "remote_screen", "locked_keys", "steam_ready", "ml_oz_status", "coffee_eye_cup_detected",
  ];

  // Progress towards the next service: 0 = just done, 100 = due.
  const LEVELS = [
    { key: "cleaning", alert: "cleaning_alert", label: ["Cleaning", "Reinigung"] },
    { key: "descale", alert: "descale_alert", label: ["Descaling", "Entkalkung"] },
    { key: "filter_change", alert: "filter_alert", label: ["Filter", "Filter"] },
  ];

  const STRINGS = {
    en: {
      ok: "All good",
      one: "1 thing to do",
      many: "{n} things to do",
      notice: "Service soon",
      brewing: "Brewing…",
      soon: "{what} due soon",
      due: "due",
      offline: "Not connected",
      as_of: "as of {t}",
      no_data: "Values appear once the machine is on",
      no_machine: "No JURA machine found",
      no_machine_hint: "Set up the Jura Connect integration first",
      gone: "Machine not found",
      gone_hint: "Choose it again in the card editor",
      device_id: "Machine",
      name: "Name",
      warn_percent: "\"Due soon\" from",
    },
    de: {
      ok: "Alles in Ordnung",
      one: "1 Sache zu tun",
      many: "{n} Dinge zu tun",
      notice: "Pflege bald fällig",
      brewing: "Brüht…",
      soon: "{what} bald fällig",
      due: "fällig",
      offline: "Nicht verbunden",
      as_of: "Stand {t}",
      no_data: "Werte erscheinen, sobald die Maschine an ist",
      no_machine: "Keine JURA-Maschine gefunden",
      no_machine_hint: "Zuerst die Integration Jura Connect einrichten",
      gone: "Maschine nicht gefunden",
      gone_hint: "Im Karteneditor neu auswählen",
      device_id: "Maschine",
      name: "Name",
      warn_percent: "„Bald fällig“ ab",
    },
  };

  const EMPTY = [undefined, null, "", "unknown", "unavailable"];
  const isEmpty = (v) => EMPTY.indexOf(v) !== -1;

  function language(hass) {
    return (hass && ((hass.locale && hass.locale.language) || hass.language)) || "en";
  }
  const isGerman = (hass) => language(hass).split("-")[0] === "de";
  const strings = (hass) => (isGerman(hass) ? STRINGS.de : STRINGS.en);
  const pick = (hass, pair) => pair[isGerman(hass) ? 1 : 0];

  // translation_key -> entity id, for one machine. Sensors and binary sensors
  // share no key the card uses.
  function findMachine(hass, config) {
    const machines = {};
    Object.keys(hass.entities || {}).forEach((id) => {
      const e = hass.entities[id];
      if (!e || e.platform !== "jura" || !e.translation_key || !e.device_id) return;
      const domain = id.split(".")[0];
      if (domain !== "sensor" && domain !== "binary_sensor") return;
      if (!machines[e.device_id]) machines[e.device_id] = { deviceId: e.device_id, ids: {} };
      machines[e.device_id].ids[e.translation_key] = id;
    });
    // A pinned machine never silently falls back to another one.
    if (config.device_id) return machines[config.device_id];
    return machines[Object.keys(machines).sort()[0]];
  }

  function machineName(hass, machine, config) {
    if (config.name) return config.name;
    const device = (hass.devices || {})[machine.deviceId];
    if (device && device.name_by_user) return device.name_by_user;
    const type = hass.states[machine.ids.machine_type];
    if (type && !isEmpty(type.state) && type.state !== "unconfigured") {
      return `JURA ${type.state.replace(/\s*\([^)]*\)\s*$/, "")}`; // "Z10 (EB)" -> "Z10"
    }
    return "JURA";
  }

  // Alert names currently set. The status sensor knows all of them, also those
  // without a binary sensor; the binary sensors are the fallback.
  function activeAlerts(hass, machine) {
    const status = hass.states[machine.ids.status];
    const list = status && status.attributes && status.attributes.active_alerts;
    if (Array.isArray(list)) return list.slice();
    return Object.keys(machine.ids).filter((key) => {
      const id = machine.ids[key];
      return key !== "connectivity" && id.indexOf("binary_sensor.") === 0 && hass.states[id] && hass.states[id].state === "on";
    });
  }

  function alertRows(hass, machine, active) {
    const hidden = active.map((key) => COVERS[key]);
    const rows = [];
    active.forEach((key) => {
      if (BUSY[key] || IGNORED.indexOf(key) !== -1 || hidden.indexOf(key) !== -1) return;
      const index = ALERTS.findIndex((a) => a[0] === key);
      const entity = machine.ids[key] || machine.ids.status;
      if (index === -1) {
        // New alert of a newer library: show it rather than swallow it.
        const translated = hass.localize && hass.localize(`component.jura.entity.binary_sensor.${key}.name`);
        const title = translated || `${key}`.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
        rows.push({ key, tone: "info", icon: "mdi:information-outline", title, hint: "", entity, order: ALERTS.length });
        return;
      }
      const a = ALERTS[index];
      rows.push({ key, tone: a[1], icon: a[2], title: pick(hass, [a[3], a[4]]), hint: a[5] ? pick(hass, [a[5], a[6]]) : "", entity, order: index });
    });
    return rows.sort((x, y) => TONES.indexOf(x.tone) - TONES.indexOf(y.tone) || x.order - y.order);
  }

  function levelRows(hass, machine, active, warn) {
    const status = hass.states[machine.ids.status];
    const percents = (status && status.attributes && status.attributes.percents) || {};
    const rows = [];
    LEVELS.forEach((level) => {
      const entity = machine.ids[`percent_${level.key}`];
      const own = entity && hass.states[entity];
      const raw = own && !isEmpty(own.state) ? own.state : percents[level.key];
      const due = active.indexOf(level.alert) !== -1;
      const value = isEmpty(raw) ? NaN : Number(raw);
      // Not reported, e.g. no filter fitted (255 is the machine's "n/a").
      if (!isFinite(value) || value < 0 || value > 100) return;
      rows.push({
        key: level.key,
        label: pick(hass, level.label),
        value: Math.round(value),
        tone: due ? "due" : value >= warn ? "soon" : "ok",
        entity: entity || machine.ids.status,
      });
    });
    return rows;
  }

  function timeText(hass, iso, now) {
    const date = new Date(iso);
    if (!iso || isNaN(date.getTime())) return "";
    const locale = hass.locale || {};
    const zone = locale.time_zone === "server" && hass.config && hass.config.time_zone ? { timeZone: hass.config.time_zone } : {};
    const time = { ...zone, hour: "2-digit", minute: "2-digit" };
    if (locale.time_format === "12" || locale.time_format === "24") time.hour12 = locale.time_format === "12";
    const day = (d) => d.toLocaleDateString("en-CA", zone);
    const options = day(date) === day(now || new Date()) ? time : { ...time, day: "numeric", month: "short" };
    return date.toLocaleString(language(hass), options);
  }

  // Everything the card shows, without any DOM.
  function model(hass, config, now) {
    const t = strings(hass);
    const machine = findMachine(hass, config);
    if (!machine || !hass.states[machine.ids.status]) {
      const gone = !!(config.device_id || machine);
      return {
        name: config.name || "JURA",
        mood: "offline",
        sub: gone ? t.gone : t.no_machine,
        note: gone ? t.gone_hint : t.no_machine_hint,
        entity: null, alerts: [], levels: [],
      };
    }
    const warn = isEmpty(config.warn_percent) ? DEFAULT_WARN : Number(config.warn_percent);
    const status = hass.states[machine.ids.status];
    const attrs = status.attributes || {};
    const connectivity = hass.states[machine.ids.connectivity];
    const online = status.state !== "unavailable" && (connectivity ? connectivity.state === "on" : attrs.handshake_state !== "OFFLINE");
    const active = activeAlerts(hass, machine);
    const alerts = alertRows(hass, machine, active);
    const levels = levelRows(hass, machine, active, warn);
    const view = { name: machineName(hass, machine, config), entity: machine.ids.status, alerts, levels, note: "" };

    if (!online) {
      // The integration keeps the last values of a switched-off machine, but
      // knows nothing after a Home Assistant restart: never call that "good".
      const time = timeText(hass, attrs.last_successful_update, now);
      const known = levels.length || alerts.length;
      view.mood = "offline";
      view.sub = known && time ? `${t.offline} · ${t.as_of.replace("{t}", time)}` : t.offline;
      view.note = known ? "" : t.no_data;
      return view;
    }

    const todo = alerts.filter((a) => a.tone !== "info").length;
    const busy = Object.keys(BUSY).find((key) => active.indexOf(key) !== -1);
    const soon = levels.find((l) => l.tone === "soon");
    if (todo) {
      view.mood = alerts[0].tone;
      view.sub = todo === 1 ? t.one : t.many.replace("{n}", todo);
    } else if (attrs.brewing || busy) {
      view.mood = "busy";
      view.sub = attrs.brewing ? t.brewing : pick(hass, BUSY[busy]);
    } else if (alerts.length) {
      view.mood = "info";
      view.sub = t.notice;
    } else if (soon) {
      view.mood = "warn";
      view.sub = t.soon.replace("{what}", soon.label);
    } else {
      view.mood = "good";
      view.sub = t.ok;
    }
    return view;
  }

  const STYLE = `
    /* Older WebViews (Shelly Wall Display): plain fallback before every
       color-mix(), margins instead of flex gap, no inset shorthand. */
    :host { display: block; height: 100%; }
    ha-card {
      --jura-accent: var(--jura-accent-color, #8b5a3c);
      --tone: var(--secondary-text-color, #727272);
      height: 100%;
      box-sizing: border-box;
      padding: 12px;
      overflow: hidden;
      background: var(--ha-card-background, var(--card-background-color, #fff));
      background:
        radial-gradient(circle at 0% 0%, color-mix(in srgb, var(--jura-accent) 18%, transparent), transparent 70%),
        var(--ha-card-background, var(--card-background-color, #fff));
    }
    .bad, .due { --tone: var(--error-color, #db4437); }
    .warn, .soon, .busy { --tone: var(--warning-color, #ff9800); }
    .info { --tone: var(--info-color, #039be5); }
    .good, .ok { --tone: var(--success-color, #43a047); }
    .offline { --tone: var(--disabled-text-color, #9e9e9e); }
    .tap { cursor: pointer; border-radius: 8px; }
    .tap:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
    .head { display: flex; align-items: center; min-width: 0; }
    .cup {
      position: relative;
      flex: 0 0 auto;
      width: 40px; height: 40px;
      border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      color: #fff;
      background: var(--jura-accent);
    }
    ha-icon { display: block; width: 22px; height: 22px; --mdc-icon-size: 22px; }
    .dot {
      position: absolute; right: -1px; bottom: -1px;
      width: 11px; height: 11px; border-radius: 50%;
      border: 2px solid var(--ha-card-background, var(--card-background-color, #fff));
      background: var(--tone);
    }
    .text { min-width: 0; flex: 1 1 auto; margin-left: 10px; }
    .name, .sub { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .name { font-size: 1rem; font-weight: 600; line-height: 1.3; color: var(--primary-text-color); }
    .sub, .hint, .note { font-size: 0.8rem; line-height: 1.3; color: var(--secondary-text-color); }
    .note { margin-top: 10px; }
    .alert { display: flex; align-items: center; margin-top: 10px; }
    .badge {
      flex: 0 0 auto;
      width: 40px; height: 32px;
      border-radius: 10px;
      display: flex; align-items: center; justify-content: center;
      color: var(--tone);
      background: transparent;
      background: color-mix(in srgb, var(--tone) 16%, transparent);
    }
    .title { font-size: 0.95rem; font-weight: 500; line-height: 1.3; color: var(--primary-text-color); }
    .levels { display: flex; flex-wrap: wrap; margin: 4px -6px 0; }
    .level { flex: 1 1 92px; min-width: 0; margin: 8px 6px 0; }
    .line { display: flex; justify-content: space-between; font-size: 0.75rem; line-height: 1.4; color: var(--secondary-text-color); }
    .line b { margin-left: 4px; font-weight: 600; white-space: nowrap; color: var(--primary-text-color); }
    .track { height: 6px; margin-top: 3px; border-radius: 3px; overflow: hidden; background: var(--divider-color, #e0e0e0); }
    .track i { display: block; height: 100%; border-radius: 3px; background: var(--tone); }
    .stale .alert, .stale .levels { opacity: 0.6; }
  `;

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function icon(name) {
    const node = document.createElement("ha-icon");
    node.setAttribute("icon", name);
    return node;
  }

  class JuraStatusCard extends HTMLElement {
    static getConfigElement() {
      return document.createElement(EDITOR_TYPE);
    }

    static getStubConfig() {
      return {};
    }

    setConfig(config) {
      if (!config) throw new Error("Invalid configuration");
      const warn = config.warn_percent;
      if (!isEmpty(warn) && !isFinite(Number(warn))) throw new Error("warn_percent must be a number");
      this._config = { ...config };
      this._update();
    }

    set hass(hass) {
      this._hass = hass;
      this._update();
    }

    getCardSize() {
      return 2 + (this._view ? this._view.alerts.length : 0);
    }

    // Height follows the content: every open task is a row of its own.
    getGridOptions() {
      return { columns: 12, min_columns: 6 };
    }

    _update() {
      if (!this._hass || !this._config) return;
      let view;
      try {
        view = model(this._hass, this._config);
      } catch (err) {
        // eslint-disable-next-line no-console
        console.error(`${CARD_TYPE} failed`, err);
        view = { name: "JURA", mood: "offline", sub: (err && err.message) || `${err}`, note: "", entity: null, alerts: [], levels: [] };
      }
      // hass changes many times a minute; only touch the DOM when the card does.
      const key = JSON.stringify(view);
      if (key === this._key) return;
      this._key = key;
      this._view = view;
      this._render(view);
    }

    _render(view) {
      if (!this._card) {
        const root = this.shadowRoot || this.attachShadow({ mode: "open" });
        root.appendChild(el("style", "", STYLE));
        this._card = document.createElement("ha-card");
        root.appendChild(this._card);
      }
      const card = this._card;
      while (card.firstChild) card.removeChild(card.firstChild);
      card.className = view.mood === "offline" ? "stale" : "";

      const head = this._tappable(el("div", `head ${view.mood}`), view.entity);
      const cup = el("div", "cup");
      cup.appendChild(icon("mdi:coffee-maker"));
      cup.appendChild(el("span", "dot"));
      head.appendChild(cup);
      const text = el("div", "text");
      text.appendChild(el("div", "name", view.name));
      text.appendChild(el("div", "sub", view.sub));
      head.appendChild(text);
      card.appendChild(head);

      if (view.note) card.appendChild(el("div", "note", view.note));

      view.alerts.forEach((alert) => {
        const row = this._tappable(el("div", `alert ${alert.tone}`), alert.entity);
        const badge = el("div", "badge");
        badge.appendChild(icon(alert.icon));
        row.appendChild(badge);
        const body = el("div", "text");
        body.appendChild(el("div", "title", alert.title));
        if (alert.hint) body.appendChild(el("div", "hint", alert.hint));
        row.appendChild(body);
        card.appendChild(row);
      });

      if (!view.levels.length) return;
      const levels = el("div", "levels");
      view.levels.forEach((level) => {
        const item = this._tappable(el("div", `level ${level.tone}`), level.entity);
        const line = el("div", "line");
        line.appendChild(el("span", "", level.label));
        line.appendChild(el("b", "", level.tone === "due" ? strings(this._hass).due : `${level.value} %`));
        item.appendChild(line);
        const track = el("div", "track");
        const bar = el("i");
        bar.style.width = `${level.tone === "due" ? 100 : level.value}%`;
        track.appendChild(bar);
        item.appendChild(track);
        levels.appendChild(item);
      });
      card.appendChild(levels);
    }

    _tappable(node, entityId) {
      if (!entityId) return node;
      node.className += " tap";
      node.setAttribute("role", "button");
      node.setAttribute("tabindex", "0");
      const open = () => {
        this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
      };
      node.addEventListener("click", open);
      node.addEventListener("keydown", (ev) => {
        if (ev.key !== "Enter" && ev.key !== " ") return;
        ev.preventDefault();
        open();
      });
      return node;
    }
  }

  // --- visual editor -----------------------------------------------------------

  function cleanConfig(data) {
    const config = { ...data };
    ["device_id", "name", "warn_percent"].forEach((key) => {
      if (isEmpty(config[key])) delete config[key];
    });
    if (Number(config.warn_percent) === DEFAULT_WARN) delete config.warn_percent;
    return config;
  }

  class JuraStatusCardEditor extends HTMLElement {
    setConfig(config) {
      this._config = { ...config };
      this._render();
    }

    set hass(hass) {
      this._hass = hass;
      this._render();
    }

    connectedCallback() {
      this._loadForm();
    }

    // ha-form is loaded lazily; the editor of a built-in card pulls it in.
    async _loadForm() {
      if (!customElements.get("ha-form")) {
        try {
          const helpers = await window.loadCardHelpers();
          const card = await helpers.createCardElement({ type: "button", entity: "sun.sun" });
          if (card && card.constructor.getConfigElement) await card.constructor.getConfigElement();
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn(`${CARD_TYPE}: could not load the form yet`, err);
        }
        await customElements.whenDefined("ha-form");
      }
      this._render();
    }

    _render() {
      if (!this._hass || !this._config || !customElements.get("ha-form")) return;
      if (!this._form) {
        this._form = document.createElement("ha-form");
        this._form.computeLabel = (s) => strings(this._hass)[s.name] || s.name;
        this._form.schema = [
          { name: "device_id", selector: { device: { integration: "jura" } } },
          { name: "name", selector: { text: {} } },
          { name: "warn_percent", selector: { number: { min: 50, max: 100, step: 10, mode: "slider", unit_of_measurement: "%" } } },
        ];
        this._form.addEventListener("value-changed", (ev) => {
          this._config = cleanConfig(ev.detail.value);
          this.dispatchEvent(new CustomEvent("config-changed", { detail: { config: this._config }, bubbles: true, composed: true }));
          this._render();
        });
        this.appendChild(this._form);
      }
      this._form.hass = this._hass;
      this._form.data = { warn_percent: DEFAULT_WARN, ...this._config };
    }
  }

  if (!customElements.get(CARD_TYPE)) {
    customElements.define(CARD_TYPE, JuraStatusCard);
    customElements.define(EDITOR_TYPE, JuraStatusCardEditor);
    window.customCards = window.customCards || [];
    if (!window.customCards.some((c) => c.type === CARD_TYPE)) window.customCards.push({
      type: CARD_TYPE,
      name: "Jura Status",
      description: "What your JURA needs: milk system, cleaning, descaling, water, beans and more.",
      preview: true,
      documentationURL: "https://github.com/yannick80/ha-card-for-jura#jura-status",
    });
    // eslint-disable-next-line no-console
    console.info(`%c JURA-CARDS %c ${VERSION}`, "background:#8b5a3c;color:#fff;border-radius:3px", "");
  }

  if (typeof module !== "undefined") module.exports.status = { model, cleanConfig, timeText };
})();
})();
