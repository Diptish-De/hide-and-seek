# Hush

![Hush: hide, wear a box, try not to giggle](public/ui/share.jpg)

**[Play it now](https://diptish-de.github.io/hide-and-seek/)**

Multiplayer hide and seek that runs in a browser, on phones and computers. One person counts, everyone else disappears. Squeeze into a wardrobe, tiptoe about under a cardboard box, hold your breath, or run for home when nobody is looking.

- **Play with friends.** Start a room and send the link or the four-letter code.
- **Play with strangers.** Press Play now to join whoever is playing. Computer players fill the empty places.
- **Practise alone** against computer players.
- 2 to 10 players, 2 to 5 minute rounds, and a different seeker each round.

## Places

| | | |
|---|---|---|
| ![](public/ui/map_house.webp) **Number Nine**: a family house at dusk | ![](public/ui/map_school.webp) **After the Bell**: an empty school | ![](public/ui/map_park.webp) **Picnic Park**: a sunny town park |
| ![](public/ui/map_depot.webp) **Bay Fourteen**: a freight depot at 1 am | ![](public/ui/map_museum.webp) **Closed Mondays**: a museum after hours | |

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer.

```sh
npm install
npm run build
npm start
```

Open http://localhost:3000. The terminal also prints an address for other devices on the same Wi-Fi, so you can join from a phone straight away.

`npm run dev` runs the same thing with live reload. `npm test` runs the tests.

## Rules

Hiders get 28 seconds. Then the seeker opens their eyes.

- **Hiding places** (wardrobes, lockers, beds, bushes and more) take one person each. The seeker needs a moment to search one, and an empty one stays marked for a while.
- **Disguises.** Every place has one: a box, a bin, a bush, a barrel or a vase. Stand still and you look like scenery; move and your feet show. Empty ones stand around as decoys, and you score when a seeker walks right past you.
- **Rubber ducks.** A few are loose once the seeking starts. Sneak out and touch them for points. They quack, and they ride on your head for everyone to see. Take the last one and home opens early.
- **Ghosts.** Found, or safe at home? You turn into a bedsheet ghost. Float through walls, rattle an empty wardrobe to send a seeker the wrong way, or get close and shout boo.
- **Peeking.** A counting seeker can cheat and peek through their fingers, twice. It costs points and everybody hears about it, so stand very still.
- **Breath.** When a seeker listens or comes close, hold your breath. Run out and you gasp.
- **Home** opens partway through the round. Touch the chalk circle to be safe for good.
- **Curtain call.** Every round ends on a stage, with the top three on their boxes and awards for what really happened: the quickest find, the closest call, the noisiest feet. Press Show off and everyone sees your trick.
- **Classic**: once you are found, you watch. **Spreading**: once you are found, you seek.

| | Computer | Phone |
|---|---|---|
| Move, look | WASD, mouse | left thumb, right thumb |
| Run | Shift | push the stick further |
| Hide, search, get out | E | the big button |
| Tag | click | the big button |
| Disguise | X | the box button |
| Jump | Space | Jump |
| Hold breath | V, or Space inside a hiding place | Hold breath |
| Crouch, pebble, torch | C, G, F | buttons |
| Whistle (hider), Listen (seeker) | Q | button |
| Peek (while counting), Boo (ghost) | click | the big button |

## Put it online

The game works in two ways and picks the right one by itself.

**With a server (recommended).** Rooms live on the server, so a round carries on whoever leaves. Any host that runs Node or Docker will do. For [Render](https://render.com), choose New, then Blueprint, then this repository; [render.yaml](render.yaml) has the settings. There is also a [Dockerfile](Dockerfile).

**As plain files.** Upload `dist` to any static host. The public copy is on GitHub Pages; `npm run publish:pages` builds and updates it. Players then connect directly to the browser of whoever made the room, and find each other through the free public PeerJS service. This has limits:

- If the room's maker leaves, another player's device takes over within several seconds. Scores and the code are kept, but the round in progress is lost.
- Some company, school and mobile networks block direct connections, and those players cannot join.
- Players who connect directly can discover each other's IP address.
- One player's browser runs the game, so a dishonest one could cheat.

## How it is made

| Folder | What is in it |
|---|---|
| `shared` | Rules, rooms, computer players and the five places. No browser or Node code, so the same room runs on a server or in a browser. |
| `server` | Serves the files and runs rooms over WebSocket. It checks every move and does not send seekers the position of a hider they cannot see. |
| `src` | Drawing, sound, controls and menus. |
| `tools` | Sculpts the characters, draws the surfaces, repaints the furniture, bakes the lighting (`npm run bake`) and drives the game in Chrome for testing. |
| `tests` | Rules, places, computer players, and garbage sent on purpose. |

## Credits

- Characters, trees and surfaces are made by the scripts in [tools](tools) and [src/trees.js](src/trees.js). The cast follow versions of famous characters published before 1931, which are in the public domain in the United States: *Steamboat Willie* (1928), *Trolley Troubles* (1927), *Feline Follies* (1919), *Thimble Theatre* (1919 and 1929), *Dizzy Dishes* (1930), *Winnie-the-Pooh* (1926), *The Wonderful Wizard of Oz* (1900), *Pinocchio* (1883) and *Alice in Wonderland* (1865). Some countries have longer terms, and the names can still be trademarks. This game is not connected with or endorsed by their owners.
- Movement: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT.
- Furniture (repainted by [tools/paint.mjs](tools/paint.mjs)) and skies: [Poly Haven](https://polyhaven.com), CC0.
- Recorded sounds: [Kenney](https://kenney.nl), CC0. The rest is synthesised.
- Drawn with [three.js](https://threejs.org), [postprocessing](https://github.com/pmndrs/postprocessing) and [N8AO](https://github.com/N8python/n8ao). Type: [Bricolage Grotesque](https://github.com/ateliertriay/bricolage), OFL.

The full licence texts are in [public/licences.txt](public/licences.txt).
