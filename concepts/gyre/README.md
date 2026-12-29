# Concepts for the Gyre: seven levels, seven pyres, and the Eye

**Built into the game in version 1.15.0.** What is here is how it was planned.

Concept art and plans, not part of the game. Nothing in here is shipped or loaded by it.

| | |
| --- | --- |
| `index.html` | The gallery: every level and boss in pixel and Retro 64. Open it through any web server, or straight from disk |
| `BUILD-GUIDE.md` | For whoever builds this: what is decided, what is open, where things go in the code, in which order, and how to check it |
| `art/` | The pictures. `lv-*` are guardians of the game as it is now; `t-*` the title with 0, 3 and 7 pyres and after the ending; `m-*` maps; the rest are new |
| `plan/` | The floor plan of the Dust Works, checked against the game's own map code: `node concepts/gyre/plan/dustworks.mjs` |
| `stage.js`, `scenes/` | The scenes, built with the game's own tools |
| `shoot.cjs` | Takes all pictures again (needs Playwright): `node concepts/gyre/shoot.cjs [ids] [pixel or retro]` |
