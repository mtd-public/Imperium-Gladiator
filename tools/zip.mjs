#!/usr/bin/env node
// Pack a build to hand on:   node tools/zip.mjs [folder]
// Writes imperium-gladiator-<version>.zip. Unpacked, its index.html opens with a double-click: a browser refuses to
// load JavaScript modules from a disk, so all of them are joined into one plain script (see pack.mjs). The same zip can
// be put on a web host as it is, where the game can also be installed and played without a connection.
import { deflateRawSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { version, name, date, files, licences } from './pack.mjs';

const out = resolve(process.argv[2] || '.');

files.set('READ ME.txt', Buffer.from(`IMPERIUM GLADIATOR  ${version} "${name}"

TO PLAY ON A COMPUTER
1. Unpack the whole zip. Do not open the game from inside it.
2. Double-click index.html. It opens in your browser: Chrome, Edge, Firefox or Safari.
3. It asks for a password. Whoever gave you this zip knows it.

It needs no connection and installs nothing. Progress is saved in that browser.

ON A PHONE OR TABLET
A phone cannot open the folder by itself. Put everything in it on your own web space with an
https address, open that address on the phone, and choose Add to Home Screen. From then on it
plays without a connection. (Sites that show a game in a frame, such as itch.io, take this zip
as it is, but there it plays only online.)

CONTROLS             Keyboard and mouse     Gamepad        Touch
Move                 W A S D or arrows      Left stick     Left thumb
Attack               J or click             X or RT        Tap the right side
Dodge roll           Shift or K             B              Swipe the right side
Jump                 Space                  A              Jump
Take, claim, mount   E                      Y              Take
Grenade              G (hold to aim)        RB             Bomb
Wrath, when full     R                      LB             Wrath
Pause                Esc                    Start          II

Gamepad buttons, colour or black and white, brightness and sound are under Settings.
`.replace(/\n/g, '\r\n')));
for (const [f, body] of licences) files.set(`licences/${f}`, body);

// ---- the zip
const table = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const [y, m, d] = date, day = ((y - 1980) << 9) | (m << 5) | d, noon = 12 << 11;
const parts = [], index = []; let at = 0;
for (const [file, body] of files) {
  const n = Buffer.from(file), z = deflateRawSync(body, { level: 9 }), h = Buffer.alloc(30), c = Buffer.alloc(46);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt16LE(noon, 10); h.writeUInt16LE(day, 12);
  h.writeUInt32LE(crc(body), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(body.length, 22); h.writeUInt16LE(n.length, 26);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); h.copy(c, 6, 4, 28); c.writeUInt32LE(at, 42);
  parts.push(h, n, z); index.push(c, n); at += 30 + n.length + z.length;
}
const dir = Buffer.concat(index), end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
mkdirSync(out, { recursive: true });
const zip = join(out, `imperium-gladiator-${version}.zip`);
writeFileSync(zip, Buffer.concat([...parts, dir, end]));
console.log(`${zip}  ${files.size} files, ${((at + dir.length + 22) / 1048576).toFixed(2)} MB`);
