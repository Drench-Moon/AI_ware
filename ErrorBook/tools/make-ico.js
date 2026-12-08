const fs = require('fs');
const path = require('path');

const sizes = [16, 32, 48, 64, 128, 256];
const dir = path.join(__dirname, '..', 'assets', 'png');
const images = sizes.map((size) => ({
  size,
  data: fs.readFileSync(path.join(dir, `icon-${size}.png`))
}));

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);

const entries = Buffer.alloc(16 * images.length);
let offset = 6 + entries.length;
images.forEach((image, index) => {
  const base = index * 16;
  entries[base] = image.size >= 256 ? 0 : image.size;
  entries[base + 1] = image.size >= 256 ? 0 : image.size;
  entries[base + 2] = 0;
  entries[base + 3] = 0;
  entries.writeUInt16LE(1, base + 4);
  entries.writeUInt16LE(32, base + 6);
  entries.writeUInt32LE(image.data.length, base + 8);
  entries.writeUInt32LE(offset, base + 12);
  offset += image.data.length;
});

const output = path.join(__dirname, '..', 'assets', 'icon.ico');
fs.writeFileSync(output, Buffer.concat([header, entries, ...images.map((image) => image.data)]));
console.log(`icon.ico written: ${output} (${fs.statSync(output).size} bytes)`);
