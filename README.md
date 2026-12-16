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
with a custom three-character code made from letters and numbers. Public lobbies
also use three-character codes. Set `PORT` to change the server port.
For example, `PORT=8081 npm start` serves the game on port 8081.
Choose a class and start solo mode to play with bots filling the other four
classes. The miner bot gathers supplies while the fighter and mage attack
monsters; builder and engineer bots use those supplies to build defenses.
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

Structures snap to the four-unit grid and rotate with the direction you face.
Aim at an existing wall or floor to attach the next piece beside it, place
perpendicular walls at its corner, place stairs in front of a structure, or
place a sentry on top of one. Attacks, harvesting, building, crafting,
switching weapons, item use, and spells have server-enforced cooldowns;
available timers appear in the HUD.

Held tools animate during actions, including sword swings, harvesting, building,
spellcasting, and item use.

Protect the 3,000-health Heartmushroom: monsters attack it through defenses,
which snap to a four-unit grid and can be destroyed. Players respawn after ten
seconds while the Heartmushroom survives; if every player is down, the room
returns everyone to the lobby.
