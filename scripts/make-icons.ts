// Generates PNG app icons from public/favicon.svg. Run: npm run icons
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const svg = readFileSync('public/favicon.svg');
const bg = { r: 11, g: 11, b: 18, alpha: 1 };

async function plain(size: number, out: string) {
  await sharp(svg, { density: 384 }).resize(size, size).flatten({ background: bg }).png().toFile(out);
}

async function maskable(size: number, out: string) {
  // Maskable icons need ~20% safe padding.
  const inner = Math.round(size * 0.8);
  const icon = await sharp(svg, { density: 384 }).resize(inner, inner).png().toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: icon, gravity: 'center' }])
    .png()
    .toFile(out);
}

await plain(192, 'public/icon-192.png');
await plain(512, 'public/icon-512.png');
await plain(180, 'public/apple-touch-icon-180.png');
await maskable(512, 'public/icon-512-maskable.png');
console.log('icons written');
