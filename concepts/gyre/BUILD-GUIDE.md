# Build guide: seven pyres, the Dust Works, and the Eye

> **All of this was built in version 1.15.0.** What follows is the plan as it was before that, kept for the reasons in it. Where plan and game differ, the game is right.
>
> | Part of the plan | Where it is now |
> | --- | --- |
> | Pyres (4) | `js/game/progress.js` (`PYRES`, `Profile.light`), `js/world/titleview.js` |
> | The Dust Works (5): the place | `js/world/gyremap.js`, `gyre.js`, `dustworks.js`; who stands where: `js/game/gyreposts.js` |
> | ... its people, being high, the boss | `js/game/dustfolk.js`, `stray.js` (the addicts' walk), `haze.js`, `highest.js` |
> | Lift and rooms (6) | `js/world/spire.js`, `js/game/projectionist.js`, scenes `ascend` and `hoist` in `js/game/descent.js` |
> | The Crown (7) | `js/world/crown.js`, `rays.js`, `js/game/crown.js` (the three parts), `eye.js`, `keeper.js` |
> | Checks (8) | `node tools/check.mjs` |
>
> Decided on the way: the Projectionist has no pyre; pyres burn for good; numbers were set by letting one simple scripted fighter fight every guardian. No person has played the fights yet.

For the agent (or person) who takes these concepts into the game. Written against version 1.14.0, commit `a41e251`. Line numbers
drift, so names are given instead; search for them. Nothing under `concepts/` is part of the shipped game: the pages workflow does not
copy it and `sw.js` does not list it.

Look at `index.html` in this folder first (the pictures), then read parts 1 to 3 here before writing any code.

## 1. What is decided, what is not

**Asked for by the owner. Do not change without asking.**

- Seven levels with seven bosses. Each boss, when beaten, lights one of the seven large pyres of the title screen.
- When all seven burn: a final boss in several parts, in and against the Eye, and the Keeper of the Empire.
- The title screen gets seven prominent pyres.
- The seventh level is built on **Worm Dust**, the hallucinogenic drug of choice of the Imperium: the place where it is refined,
  overflowing with it. In it: small straggler worms, lab assistants, Dust Masters, Dust Addicts. It is larger and more of a labyrinth
  than any other level, because it is near the end of the game.
- It ends with an elevator, all the way up to the top of the spire, through the arena control room.
- The room with the lenses is kept as it was drawn, as the **Arena Projection Room**.
- **Dust Addicts** wear the suits of the empire, dishevelled; walk like zombies, mouths agape, eyes purple; and walk **erratic paths**.
- Everything has to look right in both the pixel style and Retro 64.

**Proposed here. Ask the owner before building on it.**

| Open question | Proposal | Why |
| --- | --- | --- |
| Is the figure in the Projection Room (the Oculist) a boss? | No pyre. A short fight at the door, as the Projectionist | Seven is the number. It would be the eighth |
| Do pyres stay lit for good? | Yes, across runs and Turns | They are on the title: they are the long goal |
| What happens after the ending? | The Eye stays shut on the title, all seven burn, further Turns stay open | A picture that says it was done |
| Name of the seventh boss | The Most High, "First of the Dust Masters" | Placeholder |
| The Hollow Choir and the Cantor (`choir`) | Kept in reserve, not in the seven | An eighth idea that came out well |

## 2. The seven, and the end

Six of the seven guardians are in the game already. **Only one level and one boss are new**, plus the finale.

| Pyre | Level (area id) | Guardian (id in `GUARDIANS`) | State | Slot on the title, left to right |
| --- | --- | --- | --- | --- |
| 1 | The Rib Road (`ribs`) | Old Night (`night`) | built | 1 |
| 2 | The Pens (`pens`) | The Beast Master (`master`) | built | 7 |
| 3 | The Foundry (`foundry`) | The Founder (`founder`) | built | 2 |
| 4 | The Blight (`blight`) | The Devourer's Young (`young`) | built | 6 |
| 5 | The Warren (`warren`) | The Matriarch (`matriarch`) | built | 3 |
| 6 | The Root (`root`) | The First Victor (`victor`) | built | 5 |
| 7 | **The Dust Works (`dust`)** | **The Most High (`high`)** | **new** | 4, under the Eye |
| | **The Crown (`crown`)** | **The Eye; the Keeper of the Empire** | **new** | the Eye itself |

The Cistern stays the way in, without a guardian. The outer pyres are lit first and the middle one last, so the fire climbs towards the Eye.

The Pens and the Blight can be walked past today. They no longer can if every pyre counts: the lift at the end of the Dust Works has
seven lamps, and goes to the top only when all seven are lit. Until then it goes to the Wheelhouse like any other cage, and says which
guardians are missing. Nobody loses anything: within a Turn the others are still where they were.

## 3. How the game is put together, as far as this needs it

- One model serves both styles. `Geo` (`js/core/gfx.js`) builds it once and makes the low twin for Retro 64 by itself. Colour comes from
  dyes and moods (`js/palette.js`); `c: 0x...` is unlit and not dyed, and belongs to light, fire, glass and eyes only.
- The Gyre is one map, `js/world/gyremap.js`: rooms and stairs on a grid of quarter metres. +x is down-right on the screen, +z
  down-left. The way leads down the screen. Tall walls stand at the -x and -z sides of a floor only; at the near sides stands a kerb.
- It imports nothing but `core/util.js`, so it runs in Node. Use that. `plan/dustworks.mjs` does.
- How an area looks is a set of tables in `js/world/gyre.js`, one entry per area. Who stands where is `js/game/gyreposts.js`. What
  happens is `js/game/descent.js`. What is remembered is `js/game/progress.js` (`Profile`).

**Traps that cost time**

1. `ids` in `gyremap.js` is a `Uint8Array`: at most **255 floors**. There are 124; the plan here brings it to 192.
2. In `gyre.js`, `GROUND = { sandrun: AREAS.length, ..., cradle: AREAS.length + 1 }` points at tiles that come *after* the areas. When an
   area is added, its tile has to go in *before* those in `pavements()`, or the Sand Run gets the new floor. Both `pavements()` and `build()` are generators, so that the place is built a little at a time: a new tile, and anything else that takes long, needs a `yield` after it.
3. `gyrethings.js` picks its materials with `A.id === 'pens' || A.id === 'blight'`: decide which side the new areas belong to.
4. `Profile.d.gyre` is emptied with every Turn (`nextTurn`), and when somebody begins the Gyre anew from the title (`unwind`). Pyres need a list of their own, beside it.
5. The number of dyes is fixed when the program loads. Moods can be added at run time, dyes have to be in `DYES`.
6. About ten clouds are drawn at once (`poison.js` thins the oldest). A place full of dust cannot be made of clouds: see part 5.
7. In Retro 64 anything bright washes out to white. Glass, ghosts and glows need their own strength there (`gfx.low`), see `gfxLow` in `scenes/dust.js`.
8. The camera of Retro 64 is a real perspective: it sees over walls that hide things in pixel style, and the other way round. Look at both, always.
9. What a figure wears on its head has to be scaled with `headSize`, or the face comes through (`folk.js`: `HEAD`; `crown.js`: the mask).

## 4. Seven pyres (build this first: it is small and it carries everything)

1. `js/game/progress.js`: add `pyres: []` to `blank()`. In `load()` keep only ids that are in the list of seven. Add
   `light(id)`: append once, save, return whether it was new.
2. Existing players: on the first load without `pyres`, take over `gyre.slain`. If `gyre.best > 0`, also add `matriarch` and `victor` (`best`, not `turn`: that one goes back to 0 when the Gyre is begun anew):
   nobody reaches a second Turn past those two. The others may have been walked round, so leave them dark.
3. `js/game/descent.js`, `beaten(e, tamed)`: call `Profile.light(H.id)` beside `note('slain', H.id)`. A tamed Old Night counts.
   If it was new, the message after the banner says "A pyre burns above", with how many of seven.
4. `js/world/titleview.js`: the pyres. `scenes/title.js` holds positions that were checked in both styles (`ARCH`: right, up, behind),
   columns, bowls and glows. Turn them into real models built once, with the fires of `standingFire`. Do not carry over the way it hangs itself into the scene.
5. The first time the title is shown after a pyre was lit, light it there: dark for a second, then the fire goes up, with the bell. Remember
   what has been shown (`pyresSeen`), so that it happens once.
6. `js/world/arena.js` has four pyres in the pit already. They stay as they are.

Done when: a new profile shows seven dark bowls; each guardian lights its own, once, for a champion as well as for a newcomer who started in the Gyre; a reload, a new run, a new Turn and beginning the Gyre anew change nothing;
a damaged save loads; narrow phones in portrait still show all seven, or the arch is folded for them.

## 5. The Dust Works

> Since 1.15.1 the region is a desert with walls of sandstone, not the tiled refinery that is described and pictured here. `js/world/dustworks.js` is right.

White and sea-green tile, copper stills, columns of glass full of amber, and Worm Dust over everything: in drifts, in the joints of the floor, in the air.
**The dust is amber. What it does to you is violet.** Keep the two apart, so that violet always means: this may not be there.

### The plan

`plan/rooms.txt` can be pasted into `gyremap.js` as it is. `node concepts/gyre/plan/dustworks.mjs` puts it into a copy of the game's map,
lets the game's own code draw the grid, and fails if anything below stops being true.

| | |
| --- | --- |
| Floor | 4,575 m², about twice the size of the next largest (the Pens, 2,306 m²) |
| Way from the entrance to the boss | 308 m for the sober; 131 m through the walls that only the dust opens |
| Ways round | 11 loops; 8 dead ends, 4 of them with a casket |
| Halls | Weighing Hall, Dormitory, Masters' Table, Great Still, Worm Pits, Packing Floor; then the Retort (boss) and the Shaft (lift) |
| Grid | `H` from 880 to 1304. Drawing it takes about 30 to 50 ms longer here; measure on a phone |
| What was there | not one spot of the old map changes |

To do in `gyremap.js`: the areas `dust` (rank 5) and `crown` (rank 6), `DUST = 7`, `CROWN = 8`, the new `H`, the rooms. The Victor's death opens a new
gate `victor2` at the head of stair `s25` (`by: 'victor'`). The lids in the Last Floor stay the way to the next Turn, as now.
Then two camps (`FIRES`: Weighing Hall, Packing Floor), the cage of the place (`CAGES`), four `CASKETS`. `plan.json` has coordinates for all of it.
Partitions of the labyrinth should be about 1.5 m high at the near sides, with everything else as in the other areas: whoever stands behind one must be seen.

### Being high

A number from 0 to 1 on the player. Not a second kind of poison: dust does no damage by itself.

- **Up**: standing in a drift (0.10 a second), a cloud of a censer (0.25), an assistant's flask or needle (0.35 at once). **Down**: 0.05 a second in
  clean air, 0.5 at a vent. Drifts are floor that knows it is dusty (a list of circles, like `BASINS`), not clouds. All numbers are starting points.
- **From 0.35**: the mood slides from `dust` to `high` (both are in `scenes/dust.js`); every third foe has a double. Doubles have no shadow, make no footprints, and
  burst when struck. Their blows do nothing, but they do not say so.
- **From 0.6**: the false walls stand open. There are four (`plan.json`, `falseWalls`): sober, they are walls like any other, with a violet shimmer in the joints.
  Make them gates of their own kind, whose state follows the number, and never close one on somebody: wait until the doorway is empty.
- **At 1**: the room turns slowly, controls are never reversed, and vitae ebbs until one is below 0.8.
- So the drug is a key as well as a danger. The long way is for the careful, the short way for the brave.
- **Accessibility**: with reduced motion or shake at 0, only the colours change. Doubles must differ by the missing shadow too, not by colour alone.

### Who is about

Counts are for the first Turn; places are in `plan.json` (`crew`). Models: `scenes/folk.js`.

| | How many | Vitae, pace (start here) | What they do |
| --- | --- | --- | --- |
| **Dust Addict** `addict` | 15 | 34, 1.1 (lurch 3.4) | see below |
| **Lab assistant** `assistant` | 11 | 30, 3.4 | Keeps away. Throws a flask that leaves a small cloud. On seeing the gladiator, one of a group runs for the bell: that calls the nearest Dust Master. Injects an addict if one is near: that one goes wild for 6 s |
| **Dust Master** `duster` | 5 | 210, 2.6, poise | Still for a helmet, saffron robe, censer on a pole. A wide sweep that leaves a trail of dust, and a slam that calls straggler worms out of the nearest drift. Struck in the helmet from behind, it leaks: a cloud where they stand |
| **Straggler worm** `straggler` | 12 | 40, 5 | The young worm there is (`youngling`), at 0.62 of its size. Moves under drifts as a ripple, comes up to bite, dives again. Out on bare tile it is slow and helpless |

**The addicts' erratic paths.** They do not hunt. Each has a heading, and every 0.4 to 1.6 s something happens to it: 45% a new heading up to 70° off, 20% a dead stop with
the head falling to one side, 20% a lurch of 0.5 s at three times the pace, 15% a full turn as if called. A slow drift of the heading (noise, ±25° a second) goes on underneath, so that no path is ever straight.
Weak pulls bend it: towards drifts, towards other addicts, towards noise. A wall turns them by a random angle, never cleanly. Within 2.2 m they see the gladiator with a chance of 0.5 a second, and then lunge and
hold on for 1.2 s (shake off by rolling), after which they may forget again. They strike whatever is nearest when they lunge, other foes too. Their walk has a limp: legs out of time, arms hanging or half raised, head loose, mouth open (`addict()` in `folk.js` sets the pose on the bones, for three variants).
They hold no token of the round (`G.round`), so they never keep others from attacking. Give each addict a `makeRng` of its own (`core/util.js`), so that a walk can be repeated and tested (part 8).

### The Most High

First of the Dust Masters: has breathed nothing else for so long that they float in it. A glass retort on four brass legs, with a ladle and a hook. Scenes `dust` and `high`.
Start at 1,150 vitae before `might` (the Victor has 900). Newcomers from the title have gentler numbers in the First Turn (`might(area, turn, fresh)`): play it both ways. `js/game/victor.js` shows a boss with phases, `young.js` one that is not a person.

1. **In the glass** (to 60%). Stamps with a foreleg, sweeps with the ladle and leaves a drift, takes hold with the hook. Glass only cracks from behind and from the sides. Three panes: each one that breaks pours dust over the floor.
2. **Out of the glass** (to 25%). The legs fall. They float, with three images. Only the true one has a shadow and drips dust; vents at the wall can be struck open to clear one's head and the images with it.
3. **The worms answer.** The drain in the middle opens, stragglers come out of it, the floor becomes one drift from the wall inwards. The way to win is to stay high enough to see the true one, and no higher.

Give them two epics (`arms`) as the other guardians have, and one relic. Suggestion: *The Ladle* (heavy; leaves dust that makes foes strike each other) and *Second Sight* (daggers; every third blow comes twice). Relic: *The Still*, highs come slower.

## 6. The lift, and the two rooms under the Eye

- **The lift** (`lift()` in `scenes/works.js`). `descent.js` has the scenes `down` and `up`; make a third, `ascend`, of about 12 s: the cage rises past every place there was, each seen for a moment in its own
  colour, then daylight. It can be skipped. Do not let the camera fly the whole way through the map: fade between places.
- **Arena Control Room** (`control`). The room the pit is run from. Levers, screens (`js/world/jumbotron.js` already renders what drones film; these are smaller copies), a chart with a light for everybody who is alive in the pit, and the window down onto the sand.
  No guardian. Six assistants and an addict who has found the way up. One lever can be pulled: far below, all hatches open. It is remembered, and is the reason the pit is empty in the finale.
- **Arena Projection Room** (`lens`). Kept as drawn. What the crowd sees is made here. The Projectionist fights with the light: a beam that is turned by the three mirrors, and split by the prism.
  About 420 vitae, two minutes. This is where the player learns the one rule of the finale: **a beam can be led, and it is blind where it meets fire or glass.**
- Both rooms and the Crown are in `rooms.txt`, on an empty part of the same grid, so no second kind of map is needed. The plan checks that nobody can walk there from below.

## 7. The Crown

The top of the spire, a round floor at the foot of the Eye, seven pyres about its rim. Scenes `eye`, `keeper`, `crown`, `face`. Each part has its own bar, and a checkpoint at its start.

**Its rule: the Eye cannot look into a fire.** Everything follows from that. A lit pyre is cover and weapon; a dark one is danger.

1. **The Eye** (`eye`). Its beam goes over the floor and leaves it burning cold. Stand so that a pyre is between you and it: the beam falls into the fire, the Eye is blinded for 4 s, and the lids stay open. Only then can it be hurt (thrown weapons, bolts,
   or the pupil itself when it comes down to look closer). At 70% and 35% it closes the lids, and wind puts out two pyres. Relight one by standing at it for 1.5 s, or with anything that burns.
2. **The Keeper of the Empire** (`keeper`). The pupil opens, and whoever has been sitting on the throne in the Emperor's box all this time comes down in the light. White robe, brass collar, no face, a crown with seven points, a staff with **seven keys**.
   They turn a key: a pyre goes dark, and an echo of that guardian steps out of it and makes that guardian's best known attack, once (Old Night's leap, the Master's whip, the Founder's overhead blow, the Young's breath, the Matriarch's web, the Victor's drop, the Most High's images).
   Relighting that pyre while the echo stands breaks the key. Each broken key takes away their guard for 5 s. With all seven broken the mask cracks.
3. **Keeper and Eye** (`crown`). The iris comes off the spire and opens behind them, twelve blades like wings. The floor breaks into seven pieces along its gold lines, a pyre on each; pieces sink and rise under whoever stands on them (the caps of the Blight do that already:
   `js/world/caps.js` moves `F.y`; give the pieces the same, with a jump between them that everybody can make). Three beams at once. All seven pyres burning at the same time leave the Eye with nowhere to look: it shuts, and for 6 s the Keeper is only a person. Three times.

Starting numbers: 1,000, 1,300 and 900 vitae, no `might` for rank above 6. A first win should take 6 to 9 minutes with the checkpoints. Ending: the lids come down for good, the crowd is silent, then the bell. `Profile.d.crowned = true`; the title shows `t-end`.

New files: `js/world/crown.js` (floor, sky, cowl, pyres, pieces), `js/game/eye.js`, `js/game/keeper.js`, and one small state machine, `js/game/crown.js` (`part`, checkpoint, who is lit). `lensShape` in `arena.js` is exported, `cowl` and `smoothed` are not: export them rather than keep the copies in `scenes/crown.js`.

## 8. Tests and checks

The repository has no test runner. What can be checked without a browser should be, as `plan/dustworks.mjs` does:

- `node concepts/gyre/plan/dustworks.mjs` while the plan is still outside the game. Once it is in, turn it on `gyremap.js` itself: every room, camp, casket and post can be reached; 255 floors at most; false walls shorten the way; the Crown cannot be walked to.
- Save data: no `pyres`, wrong ids, doubles, wrong types, a save from 1.14.0 in the First Turn, in the Third, and in the First again after beginning anew.
- The addicts' walk, 60 s, 50 seeds: never inside a wall, never longer than 3 s straight on, comes back within 25 m of where it began, and no two paths alike.
- The number for the drug: goes up and down at the rates above; no false wall closes on anybody.
- In the browser, `?debug` and `window.__ig` (`freeze`, `step`, `act`, `draw`, `give`): each guardian lights its pyre; each part of the finale can be won and lost; leaving and reloading in each of them.
- Both styles, 1280x720 and a phone in portrait, and at least a look at Smooth. Frame time in the Great Still with 12 foes, against the Brood Well as it is now.
- `js/game/warm.js` spawns every type of `TYPES` before the first round. New ones are picked up by themselves; check that a worm in the ground and a boss on legs survive it.

## 9. In which order

Each step can be shipped alone.

1. **Pyres**: part 4. Six of seven can be lit from the first day; the seventh bowl stays dark and makes people wonder.
2. **The place**: area, plan, tiles, walls, props, mood; empty. Walk it in both styles.
3. **The folk**: addicts first (they make the place), then assistants, worms, Dust Masters.
4. **Being high**: number, mood, doubles, false walls, vents.
5. **The Most High**, epics, relic, and the seventh pyre.
6. **Lift, control room, projection room.**
7. **The Crown**: part 1, then 2, then 3, then the ending and the title after it.

Before every release: `CHANGELOG.md`, the list of areas and guardians in `README.md`, then `node tools/release.mjs <version> "<name>"` (it writes the version and `sw.js`), and `node tools/release.mjs --check`.
New files have to end up in `sw.js`, or the game breaks offline. The pages workflow deploys from one branch only (`.github/workflows/pages.yml`): check which one before promising anybody a link.

## 10. How far to trust the concept code

`stage.js` and `scenes/` are there to make pictures. Take the **shapes, colours and positions**: they were built with the game's own tools and looked at in both styles. Do not take the structure:

- everything is built anew for one picture, with no instancing and no thought for draw calls;
- poses are set by hand on the bones, nothing is animated;
- figures are single models; in the game they need parts that can be struck and thrown about;
- no sound, no collisions, no behaviour. **None of the fights was played.** All numbers in parts 5 to 7 are first guesses.

New pictures after a change: `node concepts/gyre/shoot.cjs works,addict` (needs Playwright), all of them in about two minutes without arguments.
