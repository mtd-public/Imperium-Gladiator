#!/usr/bin/env node
// Change the boot password:  node tools/set-password.mjs "new password"
// Only the SHA-256 of the (trimmed, lower-cased) password is stored in js/config.js.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const pass = (process.argv[2] || '').trim().toLowerCase();
if (!pass) { console.error('usage: node tools/set-password.mjs "new password"'); process.exit(1); }
const file = fileURLToPath(new URL('../js/config.js', import.meta.url));
const hash = createHash('sha256').update(pass).digest('hex');
const src = readFileSync(file, 'utf8');
const out = src.replace(/export const PASS_HASH = '[^']*';/, `export const PASS_HASH = '${hash}';`);
if (out === src && !src.includes(hash)) { console.error('PASS_HASH line not found in js/config.js'); process.exit(1); }
writeFileSync(file, out);
console.log('Password updated. New hash:', hash);
