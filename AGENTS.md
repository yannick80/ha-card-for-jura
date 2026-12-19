# AGENTS.md – ha-card-for-jura

Dashboard cards for the integration makefu/jura-connect-hass. Sister project of ha-house-alarm-card; same working agreement, card rules and release flow (see its AGENTS.md): feature branch, commit locally, never push without request, old-WebView syntax (no `?.`, `??`, class fields, `catch {`), no build step.

- `dist/jura-cards.js` holds both cards, each in its own scope inside one outer scope: HACS registers one file, and the legacy frontend loads it as a classic script.
- Tests: `node --test tests/*.mjs`. Demo: `docs/demo.html` (`?lang=de`, `?layout=states`; launch entry jura-cards-preview, port 8795). README images: `sh docs/render-previews.sh`.
- `jura-favorite-button-card` is the main name. `jura-coffee-button-card` is an alias, registered only if free: the integration ships an older copy under it, and whichever loads first wins. It needs the integration's websocket command `jura/machines`.
- `tap_anywhere`: the button stops its own click; a hold sets `_held` so the click after it does not brew. Any new tap path must go through `_onPress` (readiness, confirmation, preview).
- `jura-status-card` is read-only and does not use `jura/machines`. It finds entities by platform, device and `translation_key`, never by entity id.
- Percentages count UP to the service (checked on a Z10: 60 → 90 within a week). 255 / unknown = not reported.
- Alerts come from the status sensor's `active_alerts`; its state names only one of them. `no_milk_sensor` means "milk empty". Names: `_STATUS_BITS` and `_snake` in jura-connect.
- Offline keeps the last values, but after a Home Assistant restart the state is `idle` without any data. Never show that as good.
- Never put entity IDs or addresses of the household into this repo.
- A test brew on the real machine only with the user's OK.
