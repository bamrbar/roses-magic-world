// Turns a .glb into a self-contained glTF JSON file (binary data embedded as base64).
// The claude.ai online copy can't serve .glb files, but it can serve .json.
// node tools/glb-to-json.mjs in.glb out.json
import fs from 'node:fs';
const [inp, out] = process.argv.slice(2);
const b = fs.readFileSync(inp);
const jsonLen = b.readUInt32LE(12);
const json = JSON.parse(b.slice(20, 20 + jsonLen).toString());
const binStart = 20 + jsonLen;
const binLen = b.readUInt32LE(binStart);
const bin = b.slice(binStart + 8, binStart + 8 + binLen);
json.buffers[0].uri = 'data:application/octet-stream;base64,' + bin.toString('base64');
fs.writeFileSync(out, JSON.stringify(json));
console.log(out, (fs.statSync(out).size / 1024 | 0) + 'KB');
