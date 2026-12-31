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

### As a Mac app

```bash
node tools/mac.mjs
```

This writes `imperium-gladiator-<version>-mac.zip`: the game as an app of its own, for macOS 12 and later and for Macs with
an Intel or an Apple chip alike. It needs neither a browser nor a connection, and it keeps its own progress. It can be
made on a Mac or on Linux; the top of `tools/mac.mjs` says what that takes. GitHub makes one too, whenever the app's own
files change or on demand (**Run workflow**), and tries it on real Macs: **Actions, Mac app**, then the newest run, **Artifacts**.

The app carries no Apple developer's name, so the first time it takes a Control-click on it and **Open**. The read-me next
to it says so too.

### The password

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
| Block (hold) | LT | Hold Block | L or the right button |
| Parry | Block as a blow lands | Block as a blow lands | Block as a blow lands |
| Kick | Attack while you block | Tap while you block | Attack while you block |
| Sidestep | B while you block | Flick off Block, or swipe | Shift while you block |
| Dodge roll | B | Swipe the right side | Shift or K |
| Jump | A | Jump | Space |
| Take, claim, mount | Y | Take | E |
| Grenade (hold to aim) | RB | Bomb | G |
| Wrath, when the gauge is full | LB | Wrath | R |
| Pause | Start | II | Esc |
| Turn the camera (over the shoulder only) | Right stick | Draw slowly over the right side | Mouse |
| Lock on to a foe, and let go (over the shoulder only) | Press the right stick | It turns to the fight by itself | C or the middle button |
| Over the shoulder, or from above (Retro 64 only) | Settings, Camera | Settings, Camera | T |

While paused, pan with the right stick, a drag, or W A S D, and zoom with LT and RT, a pinch, or the
mouse wheel. Every gamepad button and the stick can be changed under **Settings, Gamepad buttons**; on a phone or
tablet, **Settings, On-screen buttons** moves, resizes and renames the buttons on the glass.

The game is cel shaded: ink outlines, flat bands of light and strong colour, with fire, shots and glowing eyes the
brightest things in it. **Settings, Colour** shows it in black and white instead, where only those keep their colour.
**Settings, Picture** also offers pixel art, in small pixels or big ones, and **Retro 64**: the whole game as a console of the
late nineties would have drawn it, in few large faces, with a view in real perspective. It also asks the least of a slow device.
In Retro 64, **Settings, Camera** can also stand **over the gladiator's shoulder** instead of high above the pit. It is fixed to
them and turned by hand, can lock on to a foe, and marks at the edge of the picture whoever is about to strike from out of sight.
**Settings, Brightness** makes everything lighter or darker. **Settings, Theme** picks the music of the title screen and the menus: The Devourer, Throne March, Skull Fields or none. Some fights have music of their own. On a slow device the picture is drawn a little coarser until the fight runs smoothly.

- **Aim a throw:** hold attack with a spear, a dagger or an empty gun, and let go to throw. Spears and daggers stick in
  whoever they hit: walk over them, or over the body, to have them back.
- **Keep a rhythm:** every blow costs stamina. Blows struck in time make a chain, and the last of it is the heaviest.
- **From above:** attack in a jump to come down on the nearest foe. Spears and guns fire down from the air.
- **From below:** attack during a roll to slide past and cut whoever is in the way, or to keep firing on the slide.
- **Strike in time:** press again just as a swing ends, and each blow of the chain is harder than the last. Hammering or
  holding the button works as it always did.
- **Block:** what comes from the front costs stamina instead of health. How much gets through, and how dear it is, depends on the weapon:
  an axe holds best, a pistol hardly at all. Stamina barely comes back while you block, and without any your guard breaks and you stand open.
  The arc at your feet shows how far your guard reaches and how much is left.
- **Answer:** attack right after a blow you have caught, and the last and heaviest blow of your weapon's chain follows at once.
- **Parry:** light runs along a weapon just before it lands. If it is white, block or attack at that moment to turn the blow and leave
  them open. If it is red, it cannot be turned, and half of it goes through a block. An axe parries only from a block, but its swing pushes through light blows.
- **Kick:** attack while you block. It breaks off a blow, opens a shield and throws them back. Foes kick too, at whoever stands behind a block for long.
- **Sidestep:** dodge while you block, for half the stamina of a roll and without turning your back.
- **Skills:** see below. They add to all of this.
- **Footing:** the thin line under a foe's health. Empty it and they stagger. Parries, heavy blows and walls empty it fastest.
- **Counter:** dodge a blow, and the next attack hits harder. Dodge it at the last moment, and it is also free.
- **Win it back:** for a moment, some of the health a blow has cost you returns with every blow you land.
- **Second chances:** twice in a run, whoever falls in the pit may fight the same round again, whole, against slightly weaker foes.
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
   Spiked boots are among what they drop: with them on, landing from a jump hurts whoever is beneath you, fourteen times over.
   They last from round to round, and the armory sells and whets them.
6. **Step into the exo-skeleton** if one falls. It takes every blow in your place. Keep at least a quarter of its plating to the end of the
   round and you wear it into the next; the armory can weld it.
7. **Face a boss** in round ten: the Devourer or the Imperator's Hand.
8. **Leave as champion, stay for Run+, or rest.** Run+ is ten harder rounds with everything you carry, for double credits
   and laurels.
9. **Rest** opens a gate in the wall. Walk out through it and down under the arena, into the Blind, where those who won before
   you spend the time between matches. Talk to them, sit down with them, kneel at the Well to mend your wounds and your
   weapon, or let the smith open the Store. The door at the top of the stair leads back up to Run+; the Way Out ends the run.
10. **Go deeper.** A lift in the Blind leads down into the Gyre (see below). **Start in the Gyre** on the title screen takes a new gladiator there at once.

Laurels outlive the run. Spend them in the **Store** on the title screen, on upgrades that are kept.

**Skills** outlive it too. Kills, parries, answers, late dodges, staggers, executions and finished rounds all bring you nearer to the next skill
point, even in a run that is lost. The tree has four branches of six, and each teaches moves or changes a rule of the fight, not just a number:

| Branch | For whoever | Among other things |
|---|---|---|
| Shield | holds their ground | longer parries, a block all round, red blows caught and at last turned |
| Blade | never lets up | the Great Blow, chains without rest, cuts that fly on through the air |
| Wind | is elsewhere | cheap sidesteps, time slowed by a late dodge, a step into the back of whoever struck |
| Blood | pays them back | health won back by a parry, a war cry, Wrath from half a gauge, one last word |

Foes hit harder at whoever has learned much, though never by as much as the skills are worth. The tree is on the title screen, in the armory, at every camp and in the pause. **Unlearn all** gives back every point, whenever you are not in a fight.

## The Gyre

A dungeon under the hall of victors. Two ways lead into it: win ten rounds, rest, and take the lift; or choose **Start in the Gyre** on the
title screen, and a new gladiator rides straight down. It is one large place built by hand, the same at every visit, so it can be learned: six regions, one under the other, from the Cistern under the hall down to the Root and the **Dust Works**,
and two beside the way, the **Pens** and the **Blight**. From the bottom of it a lift goes to the top of the Spire, for whoever has beaten all seven guardians.

- **Eleven camps.** Setup Camp wherever the game offers it. Resting at a camp heals, mends the weapon in hand (or gives back the last one, if it is gone), sells the upgrades of the armory and lets you travel to any other
  camp you have made. Everyone you have slain stands up again, save the guardians.
- **Shortcuts** open from the far side. Beyond every region, past its guardian, stands a chain lift: loose it, and it runs between there and
  the Wheelhouse beside the first camp. A bridge cuts the way through the Foundry short. Nobody slain stands up again for a ride.
- **Every region is harder** than the one above it, and deep down more foes strike at once.
- **The Pens** open off the Sluice. The Beast Master's people keep there what they have broken: a tiger
  that stands saddled for whoever climbs on, sharks in a run of sand, and a caged beast that is let loose on you if a drover whistles for it. Their master fights in a ring of posts, with a lash, with a horn that opens the
  dens, and from the back of a blind Gatebreaker that charges at what it hears. Whoever beats them has a second way down, past the Rib Road into the Foundry.
- **The Blight** opens off the Foundry: the stills where the Imperium's poison is brewed, and the swamp it drains into. The way across is over
  caps, some just wide enough for one, some with room for four. They are slick. A hard blow sends whoever takes it sliding, and a foe who goes over the edge is gone; you
  climb out again, the worse for it. The pale caps are firm, the dark ones sink. Behind the north wall lie three rooms: one full of vials, one full of traps with a
  relic at its end, and one that is locked. The Tanner has the key, out on the Mound.
- **The Devourer's Young** hold the Blight: a pack of small sand worms with one life between them. They swim in a ring of poison round a great circle of floor, leap out of it at
  you, and lie there a moment before they crawl back. Each can be killed by itself, but others hatch from the pods on the wall. Whoever beats them has a second way down, into the Warren.
- **The Dust Works** lie under the Root: a desert under the ground, and in it a labyrinth of sandstone walls, twice as large as any other region, where Worm Dust is refined. The dust makes you high. Then foes have doubles that are not there (they cast no shadow),
  and four walls are not there either, which makes the way half as long. Grates with clean air clear the head. Dust Addicts in torn suits of the Empire stagger about in it, lab assistants
  throw flasks and run for the bell, Dust Masters swing censers, and straggler worms move under the dust. The **Most High** holds the far end.
- **Seven pyres** stand on the title screen, one for each of the seven guardians: Old Night, the Founder, the Matriarch, the Beast Master, the Devourer's Young, the First Victor and the Most High. Beat one and
  their pyre burns for good.
- **The Spire.** Once seven pyres burn, the lift behind the Most High goes up past everything there was, into the Arena Control Room. Behind that lies the Arena Projection Room with the Projectionist, who has no
  pyre, and over both the Crown: the last fight, against the Eye, the Keeper of the Empire, and both as one. The Eye cannot look into a fire. If you fall you begin again at the part you had reached.
- **Mouths in the floor** throw poison. They swell and hiss first: step off, or let a foe walk into it.
- **Death** does not end the run. You wake at your last camp. The credits you had not spent lie where you fell, and
  are gone if you fall again before you reach them.
- **Twenty-four caskets and seven guardians** hold epic weapons, relics, credits and supplies. An epic brought up from the Gyre hangs on the rack in
  the Blind for good, and any run can begin with it. Relics make every later run a little stronger, and add up.
- **No end.** Past the First Victor a gate leads round to the first camp again, also after the last fight. That is the next Turn: harder, with more foes, and with every
  casket filled anew.
- **Come and go.** Ride up to the Blind and down again as often as you like. The gladiator is saved: close the game, and
  **Return to the Gyre** waits on the title screen. Climbing back to the pit, or taking the Way Out, ends the stay.
- **A new gladiator** has no upgrades yet, so the First Turn goes easier on them, most of all in the Cistern; a sword lies near the first stair for whoever comes
  with bare fists. If the Gyre has been walked before, choose whether to **begin anew** or to **go on** with every camp and shortcut as it was left. Relics and the rack
  stay either way. From the Blind, the stair leads up into their first ten rounds. One gladiator can wait below at a time; the game asks before anybody takes their place.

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
| `js/game/gladiators.js`, `beasts.js`, `scarabs.js`, `ram.js`, `blight.js` | Enemies: looks, numbers, behaviour |
| `js/game/bosses.js`, `master.js`, `young.js`, `victor.js`, `highest.js`, `projectionist.js` | The two bosses of the pit, the Beast Master, the Devourer's Young, the First Victor, the Most High, the Projectionist |
| `js/game/crown.js`, `eye.js`, `keeper.js` | The last fight: its three parts and what the pyres do in it, the Eye, the Keeper of the Empire |
| `js/game/dustfolk.js`, `stray.js`, `haze.js` | Who is about in the Dust Works, how the addicts walk, and what being high does |
| `js/game/footing.js`, `mercy.js` | How firmly a foe stands, and when they stagger; second chances in the pit |
| `js/game/shoulder.js`, `js/ui/foebars.js` | The camera over the gladiator's shoulder; the bars over struck foes, and the marks for those out of sight |
| `js/game/drones.js` | The drones, what they bring, and when they come |
| `js/game/strikes.js`, `js/core/strokes.js` | What each weapon paints in the air and leaves on the ground |
| `js/game/flourish.js` | How the gladiator shows a weapon at the choice before a run |
| `js/game/upgrades.js`, `progress.js` | Armory, boons, store |
| `js/world/` | The arena, the crowd, the big screens, the ground, the desert and its sky |
| `js/world/blind.js`, `js/actors/victors.js`, `js/game/rest.js` | The hall under the arena, the victors in it, and what they do and say |
| `js/world/gyremap.js`, `js/game/gyreposts.js` | The Gyre: its map, and who and what stands where in it |
| `js/world/gyre.js`, `gyrethings.js`, `js/game/descent.js` | How it looks, and how it plays |
| `js/world/dustworks.js`, `spire.js`, `crown.js`, `rays.js`, `pyres.js` | The Dust Works; the lift, the control room and the Projection Room; the Crown; beams of light; the pyres of the title |
| `js/world/caps.js`, `waters.js`, `fumes.js`, `js/game/poison.js` | The caps of the Blight, its lakes, the poison in the air, and what poison does to whoever carries it |
| `js/game/keep.js` | The champion who waits under the arena, saved in the browser |
| `tools/check.mjs` | Checks the plan of the Gyre, the walk of the addicts and the pyres without a picture: `node tools/check.mjs` |
| `concepts/gyre/` | The pictures and plans the Dust Works, the Spire and the last fight were built from. Not part of the game |
| `js/core/` | Drawing, effects, sound, input, the offline copy |
| `js/core/recordings.js`, `sounds/` | The recorded effects, and which of them is heard when. Whatever has none is made in `js/core/audio.js` |
| `js/core/music.js`, `music/` | The music, and which piece belongs to which fight |
| `SOUND-LOG.txt` | What still needs a sound of its own, and how to add one. Not part of the game |
| `js/core/low.js`, `texels.js`, `retro.js`, `puffs.js`, `css/retro.css` | The Retro 64 picture: its shapes, textures, light, spells and menus |
| `css/style.css` | Menus and the display over the arena |
| `mac/main.js`, `tools/mac.mjs` | The window of the Mac app, and how the app is put together |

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
effects and most sounds are made in code, for this game. The recorded sounds (`sounds/`) and the music (`music/`) were made for it
too; whose instruments and voices play Throne March and Skull Fields is told in `vendor/music.LICENSE`. The Mac app also contains Electron and Chromium; their licences
are inside it, in `Contents/Resources/licences`.
