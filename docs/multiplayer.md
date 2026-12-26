# Playing 1v1, and playing a friend by QR code

How Commander 1v1 works in the app, against a bot or against a friend on another phone with no internet, server or account. The rules of the format are in [formats/commander-1v1.md](formats/commander-1v1.md).

| Part | Status |
|---|---|
| 1v1 against a bot | Built in v0.97.0 |
| Playing a friend by QR code | Built in v0.100.0. Not tried on two real phones yet |

## Landing page

One switch at the top: **4 players | 1v1**. The rest of the page follows it, with no extra screen.

- **4 players:** your deck and three bot decks.
- **1v1:** your deck and one bot deck.
- **Your deck** stays selected when you switch, and Bots 2 and 3 keep theirs while they sit out.
- **Shuffle** picks a random deck for each bot that plays.
- **Remembered:** the app opens on the last choice. New players start on 4 players.
- **Game in progress** starts with "1v1" when the saved game has two players. **Play again** keeps the same decks and mode.

1v1 has a second switch: **Bot | Friend**. Friend replaces the bot's deck with your name and the **Host** and **Join** buttons.

## Rules that differ with two players

- The player who goes first skips the draw step of their first turn (103.8a).
- No mulligan is free: each one puts a card on the bottom (103.5, 103.5c). A bot's automatic redraw costs a card too.
- A player can concede from the menu (104.3a), and the other one wins.
- Everything else is as with four players: 40 life (903.7) and 21 commander damage (903.10a).

The engine applies these when a game *begins* with two players. A pod that is down to two players keeps the multiplayer rules (100.1a, 100.1b).

## Playing a friend by QR code

### What the players do

1. Both phones join the same Wi-Fi. With no Wi-Fi, one phone turns on its hotspot and the other joins it.
2. Each player picks a deck and enters a name. One taps **Host** and the other **Join**. Both allow the camera.
3. The joining player scans the code on the host's phone. Their phone shows a reply code.
4. The host taps **Next: scan the reply** and scans it.
5. Both see the two decks. Either player can still change their own, then the host taps **Start game**.

There is no hurry between the scans. With no camera, the codes can be copied and pasted instead.

### Decks

- Each player picks on their own phone, with the usual deck picker. Locked precons stay locked, and both players may pick the same deck.
- The phones send each other the full deck list, so a player's own deck works too.
- Cards the app can't fully play are flagged to both players before the start.

### During the game

- **Lost connection:** the game stops and says so on both phones. **Connect again** repeats the two scans and goes on from the same point. The game is saved on both phones, also when the app was closed.
- **One phone lost the game:** it joins or hosts again from the landing page, and the other phone hands the game over.
- **Leaving** tells the other player at once.
- **Play again** goes back to the two decks without scanning.
- **Replay and bug report links** are off until the game is over, because they show both hands.

### How it works

- **The codes** (`src/ui/friend/code.ts`): a WebRTC offer and its answer, cut down to the parts that differ, plus the app version. About 105 characters.
- **Connection** (`rtc.ts`): a WebRTC data channel with no STUN or TURN server. Both phones open the camera first, because browsers then give the phone's real address on the network. Without it they give a stand-in name that some networks can't find.
- **Keeping in step** (`link.ts`): both phones run the engine from the same seed and decks and send only actions. The engine takes actions from one seat at a time (`GameState.decider`), so there is one order. After a lost connection, the phone that is ahead sends what the other one missed.
- **Check:** at the start and at each new turn the phones compare a hash of the whole game, card definitions included. If the hashes differ, the game stops and says so.
- **Screen:** the app keeps it on during the game, where the browser allows that.

### Limits

- Both players must have opened the app online once before, and need the same app version. The app says so when the versions differ.
- The codes must be scanned inside the app, not with the phone's own camera app.
- A phone that is locked for a while drops the connection and needs two new scans.
- Some public Wi-Fi stops phones from seeing each other. A hotspot usually avoids that.
- Each phone holds the whole game, so someone technical could look at the other hand. It is for people who trust each other.
- A phone keeps one unfinished game. Starting another one replaces it, but the other phone can hand it over again.

### What was tested

- Two separate Chromium browsers on one computer, with no server: connected within 30 ms, also when the reply was read 100 seconds after it was made.
- Whole games between two copies of the app, with connections cut at bad moments (`tests/ui/friend.test.ts`).
- Games through the screens of two phone-sized browsers, reading real QR codes (`tests/e2e/friend.e2e.ts`).

**Not tested yet:** two real phones. Try these first, iPhone with Android above all:

1. Host on one phone and join on the other, on home Wi-Fi. Then swap.
2. The same on a hotspot, with mobile data off.
3. Lock one phone for a minute during a game, then connect again.

## What could come next

- **Playing over the internet:** a relay server would allow one link and automatic reconnecting, but needs a hosting account. It would replace only `rtc.ts` and the two scans.
- **Duel Commander** (20 life, no commander damage, its own ban list) as a third choice.
