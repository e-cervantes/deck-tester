# deck-tester

Offline Commander deck tester with AI opponents. Unofficial fan project, free and non-commercial, not affiliated with or endorsed by Wizards of the Coast.

You play seat 1 of a four-player Commander pod against three bots, or Commander 1v1 against one or against a friend on another phone (two QR scans, no internet needed), on a phone or desktop, with the network off. The same engine runs headless to simulate thousands of games and report win rates. Full plan and design notes: [docs/PLAN.md](docs/PLAN.md). Rules of every Magic format: [docs/formats](docs/formats/README.md).

## Status

All six phases of the plan are built. The honest summary of what that means:

- **Engine**: stack and priority, triggered abilities, keywords, combat, commander tax and commander damage, four-seat turns and elimination. Deterministic from a seed; replays are exact.
- **Cards** — The current data includes 6,586 cards from 178 Commander precons. 28 decks are fully supported. The deck picker shows coverage, and partially implemented cards are flagged in play.
- **My decks** — Custom decks appear here. Generated Practice decks were retired in v0.39.0.
- **Bots**: level 0 random (tests), level 1 heuristic, level 2 threat-aware, level 3 lookahead. The app calls 1 to 3 Normal, Smart and Expert bots.
- **App**: mobile-first Svelte PWA, installable, works offline, card images fetched from Scryfall on demand and cached, share links for the app, a deck, or a whole game (exact replay).

## At the table

Astral Court is the default playmat. Its stone surface and brass inlay are available offline. Existing playmat choices are preserved. On phones, rotate to use the landscape controls. Pending spells appear between the two sides of the battlefield.

Tap your portrait or the selected opponent’s life total to see commander damage and zone counts. On desktop, click an opponent’s portrait. The phase tracker opens a guide to the current turn.

Tap the diamond mana counter to see untapped sources and pooled mana. You can tap your own sources for specific colors. Opponent panels are read-only. Unspent mana leaves the pool when the step changes.

Tap a land in your hand during your main phase and choose **Play as land**. Matching basics stack by tap state. Tap a stack to see each land and its mana buttons.

On phones, creatures and planeswalkers face the center. Artifacts and enchantments sit behind them, with lands in the back row. Empty rows collapse. Cards grow to fill available space and keep their 5:7 proportions. Matching names sit together, with separate controls for distinct copies. Swipe along a crowded row to see more cards.

In portrait, **GY** and **EX** open the graveyard and exile. In short landscape, each player has a row switcher when multiple rows are occupied. Tap the swords, gem or mountains to jump to that row, or swipe vertically. The counts include stacked copies.

Drag up from your hand to play a land or cast a spell. Aim at a highlighted card or portrait for targeted spells. Release away from the highlighted destinations to cancel. Spells with extra choices open the card sheet. In combat, drag an attacker to an opponent’s portrait or a blocker to an attacking creature. Tap controls remain available.

At normal or fast speed, mobile cards move from the hand to the stack or battlefield. A colored spark traces manual mana taps to your meter. Instant speed, replay and reduced motion skip these effects. Tap a card or portrait for current effects and restrictions, or open the phase guide to check for extra combat.

On a phone, hold a card to inspect it and slide across the hand to compare cards. Release to dismiss the preview. A quick tap opens the card’s actions. Available exile and graveyard plays appear beside your hand.

At 1024 × 640 or larger, all three opponents share the battlefield. Hover over a card or focus it with Tab to inspect it. Click or tap to open its actions. The stack and the latest 80 game log entries stay visible on the right. Resize the window to switch layouts without restarting the game.

- Open the menu on the home screen or during a game to choose a playmat and turn on sound. The browser generates the tones offline. Sound starts off.
- In the deck picker, tap ☆ to save a favorite or ⓘ to see the starting library and mana curve. Select colors to require all of them. The collection menu shows favorites or the last ten distinct decks you played on this device.
- At game end, compare each seat’s final life, spell casts, land plays and ability activations. **Play again** deals a fresh game with the same decks and bot level. After **View board**, tap **Stats** to reopen the summary.

## Try it

```bash
npm install
npm test               # unit, scenario, data and fuzz tests
npm run typecheck      # tsc (engine, data, sim, tests) ; npm run check also checks .svelte files
npm run dev            # the web app
npm run build && npm run preview   # production build with the service worker
npm run test:e2e       # phone-profile browser tests (needs the build and a local Playwright)
npm run sim -- 1000 7  # 1,000 four-deck games, win rates with 95% intervals
npm run sim -- 600 3 --bots 0,1,2,2 --decks CallingAllAngels_FDC,KeenEngineering_FDC,ReignOfDragons_FDC,TramplesaurusRex_FDC
npm run sim -- --list  # deck ids
```

## Card data

Card data comes from [MTGJSON](https://mtgjson.com) deck files, which embed each card's rules text, so the large Scryfall bulk file is not needed. Images come from [Scryfall](https://scryfall.com) at runtime and are never bundled.

```bash
npm run data:fetch   # downloads the Commander precons into data/cache/ (not committed)
npm run data:build   # compiles cards, writes public/data/*.json (committed, precached by the PWA)
```

In the app, **Update precon list** fetches any newer precons straight from MTGJSON and keeps them in the browser, and **Download images** saves the images for the chosen decks for offline use (requests are spaced about 110 ms apart).

## Layout

- `src/engine/` pure rules engine (state in, new state out)
- `src/data/` oracle-text compiler, MTGJSON conversion, deck coverage and legality
- `src/ai/` bots
- `src/sim/` headless batch simulator (worker threads)
- `src/ui/` Svelte app, service worker config is in `vite.config.ts`
- `scripts/` data fetch and build
- `tests/` Vitest (unit, scenario, fuzz, data, UI modules) and Playwright e2e

## Known simplifications

See "Known limitations" in [docs/PLAN.md](docs/PLAN.md). In short: no priority windows with an empty stack, so opponents can only respond to spells and abilities; the engine now handles single-X spells, "choose one" spells, Auras and Equipment that only change stats, keywords or attacking and blocking, and planeswalker loyalty abilities (planeswalkers cannot be attacked in combat yet), but most one-off card text is still not implemented; triggered-ability targets are chosen by the engine.

## License and legal

Code is released under the [MIT license](LICENSE).

Deck Tester is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.

How this project follows the policy:

- Free and non-commercial: no ads, no paywall, no accounts, no donations.
- No card images are bundled or redistributed. Each player's browser fetches images from Scryfall and caches them locally.
- No Wizards logos or set symbols are used, and the name does not include "Magic" or "MTG".
- QR codes are made and read with [qr](https://github.com/paulmillr/qr) (MIT or Apache-2.0).
- Card data comes from [MTGJSON](https://mtgjson.com), which has its own license. Images and data from Scryfall are subject to Scryfall's terms.

I could not read the live policy text when adding this (the sandbox blocked the page), so the notice follows the standard template. Check the [current policy](https://company.wizards.com/en/legal/fancontentpolicy) before sharing widely.
