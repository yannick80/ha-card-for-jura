# Cards for Jura Connect

Two Home Assistant dashboard cards for JURA coffee machines connected through [Jura Connect](https://github.com/makefu/jura-connect-hass):

- **[Jura Status](#jura-status)** – what the machine needs: clean the milk system, descale, fill water, empty the grounds, and how far away the next service is.
- **[Jura Favorite Button](#jura-favorite-button)** – one favourite drink with your own strength, water and milk, and a Brew button.

![Status card and favorite buttons in light and dark theme](docs/preview.png)

<details>
<summary>German interface (Deutsch)</summary>

![Die Karten auf Deutsch](docs/preview-de.png)

</details>

Both follow your Home Assistant language (English, German), have a visual editor, and need no other custom cards.

## Before you start

- Home Assistant 2024.12 or newer.
- The integration [Jura Connect](https://github.com/makefu/jura-connect-hass), with your machine set up. The favorite button needs 1.5.0 or newer.

<!-- ha-marketplace:exclude-start -->
## Installation

### Home Assistant 2026.11 and newer (Marketplace)

[![Open Marketplace repository on My Home Assistant](https://my.home-assistant.io/badges/marketplace_repository.svg)](https://my.home-assistant.io/redirect/marketplace_repository/?owner=yannick80&repository=ha-card-for-jura&category=plugin)

Or go to **Settings** > **Marketplace** > **Add from link**, enter `https://github.com/yannick80/ha-card-for-jura` (type **Dashboard**), install, and reload the browser.

### Home Assistant 2026.10 and older (HACS)

[![Open in HACS on My Home Assistant](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=yannick80&repository=ha-card-for-jura&category=plugin)

In HACS, add `https://github.com/yannick80/ha-card-for-jura` as a custom repository of type **Dashboard**, download it, and reload the browser.

### Manual installation

1. Download `jura-cards.js` from the [latest release](https://github.com/yannick80/ha-card-for-jura/releases/latest) to `config/www/`.
2. Under **Settings** > **Dashboards** > three dots > **Resources**, add `/local/jura-cards.js?v=0.2.0` as **JavaScript module**.
3. Reload the browser. Raise the `?v=` number after each update.
<!-- ha-marketplace:exclude-end -->

## Jura Status

```yaml
type: custom:jura-status-card
```

That is all it needs. The card finds the machine's entities by itself, also when you have renamed them.

| Option | Default | |
|---|---|---|
| `device_id` | first machine | which machine, if you have several |
| `name` | device name or model | first line of the card |
| `warn_percent` | `90` | from this value a service is *due soon* |

**The dot and the second line**

| Dot | Meaning |
|---|---|
| green | all good |
| orange | something to do soon, or the machine is busy (heating up, rinsing) |
| red | the machine waits for you, e.g. *Fill water tank* |
| blue | the machine announces a service |
| grey | not connected |

**Tasks.** Every message of the machine gets its own row, the ones that stop it first. Rinsing and cleaning the milk system are two separate tasks. Programs are started on the machine; the card never sends a command.

**Bars.** They count up to the next cleaning, descaling and filter change: 0 % is just done, 100 % is due. A service the machine does not report is left out, e.g. the filter when none is fitted.

**Switched off.** The card shows the last values, dimmed, with their time. After a restart of Home Assistant the integration knows nothing until the machine is on again, and the card says so.

Tap a row or a bar for Home Assistant's own dialog with the history.

## Jura Favorite Button

```yaml
type: custom:jura-favorite-button-card
product: espresso        # required, product name from the machine profile
name: Morning espresso   # optional
icon: mdi:coffee         # optional
strength: 9              # optional, as are water_ml, temperature, grinder_ratio,
water_ml: 40             #   milk_s, milk_foam_s and bypass_ml
confirm: false           # true = tap twice to brew
tap_anywhere: false      # true = the whole tile brews, not only the button
# device_id: …           # which machine, if you have several
```

The editor offers only the drinks and parameters your machine really has. Whatever you leave empty brews with the factory setting. The button is disabled while the machine is off, heating up or blocks that drink, and says why.

**Tap anywhere.** With `tap_anywhere: true` you don't have to hit the button, handy on a wall display. The details, normally a tap on the upper part, then open when you hold the tile. If that brews by accident, add `confirm: true`: the first tap arms, the second one brews.

### Coming from `jura-coffee-button-card`?

This card was first part of Jura Connect, which still ships it under that name (as of 1.7.0). The old name works here too, but with both installed the browser uses whichever loads first, and the integration's copy does not know `tap_anywhere`. Change the type to `custom:jura-favorite-button-card` to be sure; all other options stay the same.

## Appearance

Both cards use your theme. The theme variable `jura-accent-color` changes the brown. They also run on older wall tablets such as the Shelly Wall Display.

## For developers

One file without a build step: `dist/jura-cards.js`. Tests: `node --test tests/*.mjs`. `docs/demo.html` shows both cards with a simulated machine.

## Credits and license

MIT License, see [LICENSE](LICENSE). The favorite button is based on the coffee button card from [jura-connect-hass](https://github.com/makefu/jura-connect-hass) by Felix Richter (makefu) and contributors, who also make the integration itself. Not affiliated with JURA Elektroapparate AG.
