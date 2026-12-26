# Playing 1v1, and playing a friend by QR code

How a player sets up a Commander 1v1 game, and the plan for playing a friend on another phone with no internet, server or account. The rules of the format are in [formats/commander-1v1.md](formats/commander-1v1.md).

| Part | Status |
|---|---|
| 1v1 against a bot | Built in v0.97.0 |
| Playing from either seat, player names, conceding | Not built |
| Playing a friend by QR code | Not built |

## Landing page

One switch at the top: **4 players | 1v1**. The rest of the page follows it, with no extra screen.

- **4 players:** your deck and three bot decks.
- **1v1:** your deck and one bot deck.
- **Your deck** stays selected when you switch, and Bots 2 and 3 keep theirs while they sit out.
- **Shuffle** picks a random deck for each bot that plays.
- **Remembered:** the app opens on the last choice. New players start on 4 players.
- **Game in progress** starts with "1v1" when the saved game has two players. **Play again** keeps the same decks and mode.

For friends, 1v1 gets a second switch: **Bot | Friend**. Friend replaces the bot's deck with **Host** and **Join** buttons.

## Rules that differ with two players

- The player who goes first skips the draw step of their first turn (103.8a).
- No mulligan is free: each one puts a card on the bottom (103.5, 103.5c). A bot's automatic redraw costs a card too.
- Everything else is as with four players: 40 life (903.7) and 21 commander damage (903.10a).

The engine applies these when a game *begins* with two players. A pod that is down to two players keeps the multiplayer rules (100.1a, 100.1b).

## Playing a friend by QR code

### What the players do

1. Both phones join the same Wi-Fi. With no Wi-Fi, one phone turns on its hotspot and the other joins it.
2. The host picks a deck and taps **Host**. A QR code appears.
3. The friend taps **Join**, picks a deck and scans the code. Their phone shows a reply code.
4. The host scans the reply. Both see the two commanders, and the game starts.

That is two scans. After that the phones send each other the moves directly.

### Choosing decks

- Each player picks on their own phone, with the usual deck picker.
- Precons at 100% can be used, and so can the player's own decks. Locked precons stay locked. Both players may pick the same deck.
- The reply code names the friend's deck. The full list of a custom deck is sent after connecting, so the other phone doesn't need to have it.
- Cards the app can't fully play are flagged to both players before the start.
- **Play again** lets each player keep or change their deck without scanning again.

### How it works

- **Connection:** a WebRTC data channel with no STUN or TURN server. The two QR codes carry its offer and answer.
- **Game:** both phones run the engine from the same seed and decks, and send only actions. The engine accepts actions from one seat at a time (`GameState.decider`), so there is one agreed order.
- **Check:** the phones compare a hash of the game each turn. On a mismatch they rebuild it from the list of actions.
- **Saving:** both phones save the seed, decks and actions, as solo games do.

### Limits

- Both players must have opened the app online once before, and need the same app version.
- The codes must be scanned inside the app. The phone's own camera may open the browser instead of the installed app.
- If a phone locks, the game may pause and need two new scans.
- Some public Wi-Fi stops phones from seeing each other. A hotspot usually avoids that.
- Each phone holds the whole game, so someone technical could look at the other hand. It is for people who trust each other. Replay and bug-report links must stay off until the game ends, because they contain everything.

### What was tested

In December 2026, two separate Chromium browsers on one computer connected with no server in 20 ms, with 1-2 ms for a message there and back. The offer and the answer took about 430 bytes each when compressed, which fits in one QR code. In 28 bot games of 1v1, the turn to act changed hands 139 times in a typical game, so sending every move by QR code is not practical.

**Not tested yet:** two real phones. That is the biggest unknown, iPhone with Android above all.

## What comes next

1. **Test page:** a small page that only connects two phones, to try on an iPhone and an Android phone.
2. **Either seat:** the screens assume the player is seat 0 (`HUMAN` in `src/ui/session.ts`). Make it the session's seat, add player names, and add conceding (104.3a, 800.4a).
3. **QR connection:** Host and Join, making and scanning codes, sending actions, reconnecting.

A relay server would allow play over the internet with one link and automatic reconnecting, but needs a hosting account. It could replace the QR connection without changing the game screens.
