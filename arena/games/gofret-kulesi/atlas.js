import { mix } from './palette.js?v=8';
import { TYPE_GOLD } from './stack.js';

function star(ctx, x, y, radius) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i - 2.5) * Math.PI / 5;
    const r = i % 2 ? radius * .45 : radius;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
}

function region(ctx, x, y, width, height, draw) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  draw();
  ctx.restore();
}

function ribs(x, width, origin, step, draw) {
  for (let px = origin - step * Math.ceil((origin - x) / step); px < x + width; px += step) draw(px);
}

function topFace(ctx, x, w, h, ox, oy, tile, color, gold) {
  const light = ctx.createLinearGradient(ox, oy, ox + tile, oy + tile);
  light.addColorStop(0, mix(color, '#ffffff', .42));
  light.addColorStop(.48, color);
  light.addColorStop(.62, mix(color, '#ffffff', .18));
  light.addColorStop(1, mix(color, '#071d32', .23));
  ctx.fillStyle = light;
  ctx.fillRect(x, 0, w, h);
  if (gold) {
    ctx.fillStyle = mix(color, '#ffffff', .7);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) star(ctx, ox + (col + .5) * tile / 3, oy + (row + .5) * tile / 3, tile * .062);
    }
    return;
  }
  ribs(x, w, ox, tile / 12, px => {
    ctx.fillStyle = mix(color, '#071d32', .27);
    ctx.fillRect(px, 0, Math.max(1, tile * .008), h);
    ctx.fillStyle = 'rgba(255,255,255,.44)';
    ctx.fillRect(px + tile * .01, 0, Math.max(1, tile * .012), h);
  });
}

function edgeFace(ctx, x, y, w, h, ox, by, tile, band, color, cut, gold) {
  const gradient = ctx.createLinearGradient(0, by, 0, by + band);
  gradient.addColorStop(0, mix(color, '#ffffff', cut ? .58 : .42));
  gradient.addColorStop(.16, color);
  gradient.addColorStop(.6, mix(color, '#092035', cut ? .56 : .4));
  gradient.addColorStop(.86, mix(color, '#ffffff', .18));
  gradient.addColorStop(1, mix(color, '#09182d', .48));
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, w, h);
  const pitch = tile / 12;
  if (gold) {
    ctx.fillStyle = mix(color, '#ffffff', .75);
    ribs(x, w, ox, pitch * 2, px => star(ctx, px + pitch, by + .5 * band, .22 * band));
    return;
  }
  ribs(x, w, ox, pitch, px => {
    ctx.fillStyle = mix(color, '#081827', cut ? .64 : .44);
    ctx.fillRect(px + pitch * .13, by + .23 * band, pitch * .70, band * .48);
    ctx.fillStyle = mix(color, '#ffffff', cut ? .45 : .32);
    ctx.fillRect(px + pitch * .82, by + .21 * band, Math.max(1, pitch * .1), band * .53);
  });
}

// Preserve the atlas gutters so filtering cannot bleed across colours or faces.
export function drawAtlas(ctx, L, palette) {
  const { tile, g, pitch, band, topY, sideY, innerY, columns } = L;
  for (let col = 0; col < columns; col++) {
    const x = col * pitch, ox = x + g, gold = col === TYPE_GOLD;
    const color = gold ? palette.gold : palette.panels[col];
    const topHeight = topY + tile + g;
    region(ctx, x, 0, pitch, topHeight, () => topFace(ctx, x, pitch, topHeight, ox, topY, tile, color, gold));
    for (const by of [sideY, innerY]) {
      const y = by - g, height = band + 2 * g;
      region(ctx, x, y, pitch, height, () => edgeFace(ctx, x, y, pitch, height, ox, by, tile, band, color, by === innerY, gold));
    }
  }
}
