# Stream Deck

A plugin for [BakingCore](https://github.com/Quillianne/BakingCore) that puts a
Rocket League match on the keys of an Elgato Stream Deck. The keys are alive: they
take the name and the team color of the players, and light up or dim with the game.

![Keys during a simulated match](docs/keys.png)

| Keys | From |
| --- | --- |
| Score, clock, boost of the followed player or of a place such as "Blue 1" | this plugin |
| Pause or resume, HUD, camera on the ball or on a player, moves in a replay | [Cast](https://github.com/Quillianne/baking-plugin-cast) |
| Streak, wins and losses, goals, saves, new session | [Session](https://github.com/Quillianne/baking-plugin-session) |
| Previous and next moment of a replay | [Replays](https://github.com/Quillianne/baking-plugin-replays) |
| Score of the series, a win more or less for a team | [Tournament](https://github.com/Quillianne/baking-plugin-tournament) |
| Automatic, waiting, break or match screen, countdown | [Overlay Editor](https://github.com/Quillianne/baking-plugin-overlay-editor) |

Any other plugin can [add its own](#add-the-keys-of-your-plugin).

## Install

You need Elgato's Stream Deck software 7.1 or later, on Windows or macOS, on the
same PC as BakingCore.

1. Add this plugin to BakingCore, and turn it on.
2. On its page, *Install in Stream Deck*. Elgato's software opens and asks to
   confirm.
3. In Elgato's software, drag a *BakingRL* key onto the device, then choose what it
   shows or does in the list.

The page of the plugin shows every key as it is on the device, and can press them:
no Stream Deck is needed to try.

## Good to know

- **A key follows a place, not a person.** Put "Blue 1" once, and the name changes
  with each match. The key goes dark when nobody has this place.
- **The camera only moves for a spectator or in a replay.** While you play, these
  keys show the names, dimmed.
- **While you play, the game hides the boost of the opponents.** Their keys show a
  dash.
- **The game does not say whether the HUD is shown.** The key goes by the last
  request.
- **With several PCs**, the score, the clock and the boost are those of the main match
  of BakingCore, and the keys of Cast act on the PC chosen in Cast.
- A key flashes a warning sign when its press did not work. The reason is in the log
  of BakingCore.
- A title or an image that you set in Elgato's software hides the one of the plugin.
- A crossed circle means that BakingCore is closed, or that this plugin is off.

## Add the keys of your plugin

Declare them in `baking.json`. There is nothing to change here, nor in Elgato's
software:

```json
"provides": ["contracts/my-plugin.json"],
"extends": [
  {
    "point": "baking.stream-deck@1/keys",
    "entry": {
      "group": { "en": "My keys", "fr": "Mes touches" },
      "state": "author.my-plugin@1/keys",
      "press": "author.my-plugin@1/pressKey",
      "keys": [
        { "id": "horn", "title": { "en": "Goal horn", "fr": "Klaxon de but" } },
        { "id": "goals", "title": { "en": "Goals", "fr": "Buts" }, "displayOnly": true }
      ]
    }
  }
]
```

`state` and `press` are a value and a function of your own contract, with the names
that you like:

```json
"data": { "keys": { "type": "object" } },
"functions": { "pressKey": { "input": { "type": "object", "required": ["key"] } } }
```

Then publish the look of all your keys at each change, by `id`:

```js
await baking.publish("author.my-plugin@1/keys", {
  horn: { title: { en: "Horn", fr: "Klaxon" }, lit: isPlaying },
  goals: { title: String(goals), subtitle: { en: "Goals", fr: "Buts" } },
});
baking.handle("author.my-plugin@1/pressKey", async ({ key }) => { /* ... */ });
```

| Look | |
| --- | --- |
| `title`, `subtitle` | A text, or one per language with at least English. A long one gets smaller, then is cut |
| `color` | Of the title, such as `#1873ff`. Made lighter when it would be hard to read |
| `lit` | What the key stands for is on: `color` fills the key |
| `disabled` | Dimmed, since a press would do nothing now |
| `image` | A PNG, JPEG or SVG as a `data:` address, square, drawn in place of all the rest |
| `null` instead of a look | The key is dark |

- Without `press`, the keys only show something.
- Never change an `id`: the Stream Deck remembers it.
- If `pressKey` fails, the key flashes a warning.
- Publish as often as you want. A key is drawn ten times per second at most, as
  Elgato asks, and always ends up with the last look.
- The extension waits, without any error, until the user has this plugin.

[`contracts/stream-deck.json`](contracts/stream-deck.json) has the details, and
[`test/plugin`](test/plugin) is a small plugin with two keys.

## How it works

Elgato's software runs its own plugins, so there are two halves. They talk through a
WebSocket that only this computer can reach, and that refuses web pages.

| | |
| --- | --- |
| `src/main.ts` | The half in BakingCore: gathers the keys, draws them and calls the plugins |
| `src/deck`, `deck` | The half in Elgato's software: shows images, and says which key was pressed |
| `src/protocol.ts` | What they say to each other |
| `src/panel`, `web` | The page in the app |

The second one is as small as possible, because the user updates it by hand. Raise
`Version` in `deck/manifest.json` when it changes, and the page of the plugin offers
the update.

## Work on it

You need Node.js 22.18 or later, and the `baking` tool of BakingCore.

```sh
npm ci
npm run build
baking dev . ../baking-plugin-cast ../baking-plugin-session --scenario spectator
npm run check
BAKING=/path/to/baking npm test
```

Without `BAKING`, the test with the app is skipped. The tests stand in for Elgato's
software: **nothing was tried yet with the real one, nor with a real Stream Deck.**

## Licence

GPL-3.0-or-later, see [LICENSE](LICENSE). Stream Deck and Elgato are trademarks of
Corsair. This project has no link with them.

The packages that are part of the two halves are under the MIT licence. Their texts are
in `licenses.txt`, in each half.
