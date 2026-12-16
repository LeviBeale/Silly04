# Silly04

Whisperwood: Nightfall is a first-person, low-poly co-op forest survival game.

Run the multiplayer server:

```bash
npm install
npm start
```

Open `http://localhost:8080` in a browser. Players connect to the same server to
see one another, share resources, fight monsters, and build defenses. Create a
public lobby to list it for everyone on the server, or create a private lobby
and share its invite code. Set `PORT` to change the server port.
For example, `PORT=8081 npm start` serves the game on port 8081.
The page and multiplayer WebSocket must both come from this Node server; do not
open `index.html` directly or use a static-only preview server.

## Classes and controls

- **Builder:** select wall, floor, stairs, or spike wall with `1`–`4`, then click to place.
- **Fighter:** click to attack; craft swords with `1`–`3` and cycle crafted swords with `Q`.
- **Miner:** click trees and ore to harvest; `X` switches tools, `F` eats an apple, `G` gives one to a nearby player.
- **Mage:** cast attack, defence, and healing spells with `1`–`6`.
- **Engineer:** select one of two sentries with `1`–`2`, then click to place.

Movement uses `WASD` or arrow keys; hold `Shift` to sprint. Click the scene to
capture the mouse and look around. The first three players receive unique,
randomly selected builder/fighter/miner roles; the mage and engineer are then
assigned, and roles can repeat after all five are filled. Monsters become
stronger as nights pass. Their brightness reflects their strength: bright
monsters have 0.5× health and damage, while dark monsters have 1.5×.
A rare ogre may appear starting on Night 2; it has a large health bar, a heavy
club, and a much larger health pool than other monsters.
