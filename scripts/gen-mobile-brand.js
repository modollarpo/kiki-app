/**
 * Generates the Keekii mobile brand assets (Expo / bare RN source images)
 * from the k-arrow mark that ships in public/images/k-arrow-*.svg.
 *
 * Why a script: the original uploads are 700x240 lockups with C2PA metadata
 * and cannot be used directly as square app icons. This extracts the arrow
 * mark geometry and rasterizes the required sizes/backgrounds.
 *
 * Run: node scripts/gen-mobile-brand.js   (uses the root sharp dependency)
 */
const sharp = require("sharp");
const fs = require("fs");
const path = require("path");

const OUT_DIR = path.join(__dirname, "..", "mobile", "assets");
fs.mkdirSync(OUT_DIR, { recursive: true });

const BRAND_BG = "#030712";
const BLUE = "#0066FF";
const MINT = "#41EFC2";

// Arrow mark geometry (verbatim from keekii-k-arrow-*.svg). After its own
// transform the mark occupies roughly x:0..100, y:0..120 user units.
const MARK_PATHS = `
  <path fill="${BLUE}" d="M307 256H410V461L583 256H709L500 497L561 575L497 639L434 569L410 595V768H307Z"/>
  <path fill="${MINT}" d="M510 659L621 539L573 489L729 478L730 645L680 597L560 718ZM573 737L638 665L722 768H599Z"/>
`;

// White lettering lockup (verbatim from the white-lettering SVG).
const WORDMARK_PATHS = `
  <path d="M170 80A30 30 0 1 0 161.2 101.2" fill="none" stroke="#FFFFFF" stroke-width="20"/>
  <path fill="#FFFFFF" d="M110 73H180V85H110Z"/>
  <path d="M260 80A30 30 0 1 0 251.2 101.2" fill="none" stroke="#FFFFFF" stroke-width="20"/>
  <path fill="#FFFFFF" d="M200 73H270V85H200Z"/>
  <path fill="#FFFFFF" transform="translate(282)" d="M0 0H24V76L58 40H90L52 80L90 120H60L36 92L24 104V120H0Z"/>
  <path fill="#FFFFFF" d="M386 48h24v72h-24zM434 48h24v72h-24z"/>
  <circle cx="398" cy="18" r="16" fill="${BLUE}"/>
  <circle cx="446" cy="18" r="16" fill="${MINT}"/>
`;

/**
 * Place the ~100x120 mark into an NxN canvas at a target mark height.
 * Returns the inner markup (without outer <svg>).
 */
function markAt(size, markHeight, { monochrome } = {}) {
  const s = markHeight / 120;
  const w = 100 * s;
  const tx = (size - w) / 2;
  const ty = (size - markHeight) / 2;
  const paths = monochrome
    ? MARK_PATHS.replace(new RegExp(`fill="${BLUE}"`, "g"), 'fill="#FFFFFF"').replace(
        new RegExp(`fill="${MINT}"`, "g"),
        'fill="#FFFFFF"'
      )
    : MARK_PATHS;
  return `<g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${s.toFixed(4)})">
    <g transform="scale(.234375) translate(-307,-256)">${paths}</g>
  </g>`;
}

function iconSvg(size, markHeight, { rounded = 0, monochrome = false } = {}) {
  const bg = rounded
    ? `<rect width="${size}" height="${size}" rx="${rounded}" ry="${rounded}" fill="${BRAND_BG}"/>`
    : `<rect width="${size}" height="${size}" fill="${BRAND_BG}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${bg}
  ${markAt(size, markHeight, { monochrome })}
</svg>`;
}

function adaptiveSvg() {
  // 1024 foreground, transparent; mark inside the ~66% adaptive safe zone.
  const size = 1024;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${markAt(size, 600)}
</svg>`;
}

function notificationSvg() {
  // Android small-icon: white silhouette + alpha, 96x96.
  const size = 96;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  ${markAt(size, 58, { monochrome: true })}
</svg>`;
}

function splashSvg() {
  // 1284x2778 Expo splash canvas; center the full white lockup (~860 wide).
  const W = 1284;
  const H = 2778;
  const VB_W = 498;
  const VB_H = 150;
  const VB_X = -8;
  const VB_Y = -24;
  const targetW = 860;
  const scale = targetW / VB_W;
  const targetH = VB_H * scale;
  const x = (W - targetW) / 2;
  const y = (H - targetH) / 2;
  // Map viewBox (VB_X,VB_Y,VB_W,VB_H) into the target rect.
  const tx = x - VB_X * scale;
  const ty = y - VB_Y * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="${BRAND_BG}"/>
  <g transform="translate(${tx.toFixed(2)},${ty.toFixed(2)}) scale(${scale.toFixed(4)})">
    <g transform="scale(.234375) translate(-307,-256)">${MARK_PATHS}</g>
    <g transform="translate(8)">${WORDMARK_PATHS}</g>
  </g>
</svg>`;
}

async function writePng(name, svg, width, height = width) {
  const buffer = await sharp(Buffer.from(svg), { density: 384 })
    .resize(width, height, { fit: "fill" })
    .png()
    .toBuffer();
  fs.writeFileSync(path.join(OUT_DIR, name), buffer);
  console.log(`wrote ${name} (${width}x${height}, ${buffer.length} bytes)`);
}

async function main() {
  await writePng("icon.png", iconSvg(1024, 620), 1024, 1024);
  await writePng("adaptive-icon.png", adaptiveSvg(), 1024, 1024);
  await writePng("splash.png", splashSvg(), 1284, 2778);
  await writePng("favicon.png", iconSvg(256, 158, { rounded: 56 }), 256, 256);
  await writePng("notification-icon.png", notificationSvg(), 96, 96);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
