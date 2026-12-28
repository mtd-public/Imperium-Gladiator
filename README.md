# Imperium Gladiator

A space gladiator game for phones, tablets and computers. Ten random rounds in the pit, a boss at
the end, and a gladiator who starts with bare fists and no armour, all under one enormous Eye.

It is a plain web page: no build step, no server code, no outside requests. Three.js and the fonts are
in the repository.

## Play it here

Any static web server will do. From this folder:

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` straight from disk does not work, because
browsers refuse to load JavaScript modules that way. For a copy that does open with a double-click, pack one:

```bash
node tools/zip.mjs
```

This writes `imperium-gladiator-<version>.zip`, to hand on or to upload to a web host as it is.

The game asks for a password. To change it:

```bash
node tools/set-password.mjs "new password"
```

The gate runs in the browser. It keeps casual visitors out, but anyone who can read the page's source
can get past it. For real protection, put the page behind a login on the host.

## Controls

| | Gamepad | Touch | Keyboard and mouse |
|---|---|---|---|
| Move | Left stick, D-pad | Left thumb: virtual stick | W A S D, arrows |
| Attack | X or RT | Tap the right side | J or click |
| Dodge roll | B | Swipe the right side | Shift or K |
| Jump | A | Jump | Space |
| Take, claim, mount | Y | Take | E |
| Grenade (hold to aim) | RB | Bomb | G |
| Wrath, when the gauge is full | LB | Wrath | R |
| Pause | Start | II | Esc |

While paused, pan with the right stick, a drag, or W A S D, and zoom with LT and RT, a pinch, or the
mouse wheel. Every gamepad button and the stick can be changed under **Settings, Gamepad buttons**; on a phone or
tablet, **Settings, On-screen buttons** moves, resizes and renames the buttons on the glass.

The game is cel shaded: ink outlines, flat bands of light and strong colour, with fire, shots and glowing eyes the
brightest things in it. **Settings, Colour** shows it in black and white instead, where only those keep their colour.
**Settings, Picture** also offers pixel art, in small pixels or big ones; **Settings, Brightness** makes everything
lighter or darker. On a slow device the picture is drawn a little coarser until the fight runs smoothly.

- **Aim a throw:** hold attack with a spear, a dagger or an empty gun, and let go to throw. Spears and daggers stick in
  whoever they hit: walk over them, or over the body, to have them back.
- **Keep a rhythm:** every blow costs stamina. Blows struck in time make a chain, and the last of it is the heaviest.
- **From above:** attack in a jump to come down on the nearest foe. Spears and guns fire down from the air.
- **From below:** attack during a roll to slide past and cut whoever is in the way, or to keep firing on the slide.
- **Counter:** dodge a blow cleanly, and the next attack is free and hits far harder.
- **Send a bolt back:** with a dagger or sword in hand, attack just as a magenta bolt reaches you. One
  well-timed blow does it; hammering or holding the button does not. Spears, webs and acid cannot be
  turned.
- **Execute:** attack beside anyone with a hooked blade hanging over their head.
- **Ride:** a great beast near death can be mounted instead, and turned on the rest.

## How a run works

1. **Choose a weapon.** Fists and the dagger are yours from the start. Fell a rival who carries a
   weapon you have never held, take it from where it lies, and later runs can begin with it.
2. **Survive nine rounds**, drawn from forty-three: beasts, rivals, swarms, gangs of one kind, traps, lava, a
   creeping miasma, rising ground and stones over the void.
3. **Spend credits between rounds** on vitality, stamina, weapon, armour and durability, on repairs and
   supplies, and take one free boon. Credits are paid for every foe and every round, more for clean,
   fast and stylish fighting. They last for the run.
4. **Look out for epic weapons**, which glow: the best rivals carry one, and each has a power of its own.
5. **Watch the sky.** Drones fly in while you fight. Some hang over a ring that refills guns, hones blades and feeds
   Wrath; some drop a weapon, grenades or a surge of strength, speed or protection. Red ones bring another foe: shoot
   them down first and nobody lands.
6. **Step into the exo-skeleton** if one falls. It takes every blow in your place. Keep at least a quarter of its plating to the end of the
   round and you wear it into the next; the armory can weld it.
7. **Face a boss** in round ten: the Devourer or the Imperator's Hand.
8. **Leave as champion, stay for Run+, or rest.** Run+ is ten harder rounds with everything you carry, for double credits
   and laurels.
9. **Rest** opens a gate in the wall. Walk out through it and down under the arena, into the Blind, where those who won before
   you spend the time between matches. Talk to them, sit down with them, kneel at the Well to mend your wounds and your
   weapon, or let the smith open the Store. The door at the top of the stair leads back up to Run+; the Way Out ends the run.

Laurels outlive the run. Spend them in the **Store** on the title screen, on upgrades that are kept.

Progress and settings are saved in the browser, on that device only.

## On the Home Screen

The game is played at <https://mtd-public.github.io/Imperium-Gladiator/>. Every push goes live there, through
`.github/workflows/pages.yml`. Any other host that serves `https` will do as well: put the folder on it.

Open the page on the phone or tablet and choose **Add to Home Screen**, on the title screen or in the browser's
menu. After it has been opened once from its icon it needs no connection.

An installed copy fetches the new version the next time it is opened online, and offers it on the title
screen.

## Changing the game

| | |
|---|---|
| `js/config.js` | Version, password hash, sizes, the gladiator's base numbers, the colours of fire and shots |
| `js/palette.js` | The colours of everything else: one ramp for each material, and the moods of the rounds |
| `js/items/weapons.js`, `js/game/epic.js` | Weapons, their moves, the epic ones and what they do; grenades |
| `js/game/roundlist.js` | The forty-three rounds and the two bosses |
| `js/game/gladiators.js`, `beasts.js`, `scarabs.js`, `bosses.js` | Enemies: looks, numbers, behaviour |
| `js/game/drones.js` | The drones, what they bring, and when they come |
| `js/game/strikes.js`, `js/core/strokes.js` | What each weapon paints in the air and leaves on the ground |
| `js/game/upgrades.js`, `progress.js` | Armory, boons, store |
| `js/world/` | The arena, the crowd, the big screens, the ground, the desert and its sky |
| `js/world/blind.js`, `js/actors/victors.js`, `js/game/rest.js` | The hall under the arena, the victors in it, and what they do and say |
| `js/core/` | Drawing, effects, sound, input, the offline copy |
| `css/style.css` | Menus and the display over the arena |

**Before every push**, run this. It lists the files of the offline copy again; without it, installed
copies never notice the change:

```bash
node tools/release.mjs
```

For a release, give it the version, which is shown on the title screen and in Settings:

```bash
node tools/release.mjs 1.0.1 "First Blood"
```

For testing, `index.html?debug` puts a small toolkit in the browser's console as `__ig`:
`__ig.startRound('pride', 3)` starts a round, `__ig.give('axe')` hands over a weapon, and
`__ig.bot(true)` lets the machine play. The rounds are named in `js/game/roundlist.js`.

## Licences

Three.js is under the MIT licence (`vendor/three.LICENSE`). The typefaces Federo (from which the
title lettering is set), Cinzel and Alegreya are under the SIL Open Font License (`vendor/fonts.LICENSE`). All models,
effects, sounds and music are made in code, for this game.
