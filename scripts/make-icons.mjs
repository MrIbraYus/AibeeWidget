// Renders the app icons from an SVG using the Playwright Chromium that is already installed.
// Usage: npm run icons
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const art = (rounded, pad) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2d3140"/><stop offset="1" stop-color="#0b0c10"/></linearGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3c93f0"/><stop offset=".5" stop-color="#ff4f8b"/><stop offset="1" stop-color="#19d3df"/></linearGradient>
  </defs>
  <rect width="512" height="512" ${rounded ? 'rx="112"' : ''} fill="url(#bg)"/>
  <g transform="translate(256 256) scale(${pad}) translate(-256 -256)">
    <circle cx="256" cy="256" r="148" fill="none" stroke="#ffffff" stroke-opacity=".1" stroke-width="30"/>
    <circle cx="256" cy="256" r="148" fill="none" stroke="url(#ring)" stroke-width="30" stroke-linecap="round" stroke-dasharray="700 931" transform="rotate(-90 256 256)"/>
    <path d="M200 262l40 40 76-86" fill="none" stroke="#fff" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

const badge = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96" width="96" height="96"><path d="M24 50l16 16 32-34" fill="none" stroke="#fff" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const jobs = [
  ['public/icons/icon-512.png', art(true, 1), 512],
  ['public/icons/icon-192.png', art(true, 1), 192],
  ['public/icons/apple-touch-icon.png', art(false, 1), 180], // iOS rounds the corners itself
  ['public/icons/maskable-512.png', art(false, 0.78), 512], // keep the glyph inside the safe zone
  ['public/icons/favicon-32.png', art(true, 1), 32],
  ['public/icons/badge-96.png', badge, 96],
];

mkdirSync('public/icons', { recursive: true });
const browser = await chromium.launch();
for (const [file, svg, size] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: file, omitBackground: true });
  await page.close();
  console.log('wrote', file);
}
await browser.close();
