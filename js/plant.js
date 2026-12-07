// Draws a cute potted plant as an SVG string for a given stage (0-4).
// Each seed gets its own petal count / leaf tilt from a hash of its id.

function hash(str) {
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, v + amt));
  const r = ch(n >> 16), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

function leaf(x, y, angle, size, droop) {
  const a = angle + (droop ? (angle < 0 ? -35 : 35) : 0);
  const s = size;
  return `<path class="leaf" d="M0 0 Q ${s * 0.5} ${-s * 0.5} ${s} 0 Q ${s * 0.5} ${s * 0.5} 0 0 Z"
    transform="translate(${x} ${y}) rotate(${a})" fill="#6cc070" stroke="#4e9e55" stroke-width="1.2"/>
    <path d="M0 0 L ${s * 0.85} 0" transform="translate(${x} ${y}) rotate(${a})" stroke="#4e9e55" stroke-width="0.8" fill="none"/>`;
}

function flower(cx, cy, color, petals, r) {
  let out = '';
  for (let i = 0; i < petals; i++) {
    const a = (360 / petals) * i;
    out += `<ellipse cx="${cx}" cy="${cy - r}" rx="${r * 0.55}" ry="${r * 0.9}" fill="${color}"
      stroke="${shade(color, -40)}" stroke-width="1" transform="rotate(${a} ${cx} ${cy})"/>`;
  }
  out += `<circle cx="${cx}" cy="${cy}" r="${r * 0.6}" fill="#ffd166" stroke="#e0a93a" stroke-width="1"/>`;
  out += `<circle cx="${cx - 2}" cy="${cy - 1}" r="1.2" fill="#5b3a1e"/><circle cx="${cx + 2}" cy="${cy - 1}" r="1.2" fill="#5b3a1e"/>`;
  out += `<path d="M ${cx - 1.8} ${cy + 1.5} Q ${cx} ${cy + 3} ${cx + 1.8} ${cy + 1.5}" stroke="#5b3a1e" stroke-width="0.9" fill="none" stroke-linecap="round"/>`;
  return out;
}

function face(thirsty) {
  const eyes = thirsty
    ? `<path d="M45 117 q4 3 8 0 M67 117 q4 3 8 0" stroke="#5b3a1e" stroke-width="2" fill="none" stroke-linecap="round"/>`
    : `<circle cx="49" cy="116" r="3" fill="#5b3a1e"/><circle cx="71" cy="116" r="3" fill="#5b3a1e"/>
       <circle cx="50" cy="115" r="1" fill="#fff"/><circle cx="72" cy="115" r="1" fill="#fff"/>`;
  const mouth = thirsty
    ? `<path d="M56 126 q4 -3 8 0" stroke="#5b3a1e" stroke-width="2" fill="none" stroke-linecap="round"/>`
    : `<path d="M55 123 q5 5 10 0" stroke="#5b3a1e" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  return `${eyes}${mouth}
    <ellipse cx="42" cy="123" rx="4" ry="2.5" fill="#ff8fab" opacity="0.6"/>
    <ellipse cx="78" cy="123" rx="4" ry="2.5" fill="#ff8fab" opacity="0.6"/>
    ${thirsty ? '<path d="M82 106 q3 5 0 7 q-3 -2 0 -7z" fill="#7cc6fe"/>' : ''}`;
}

export function plantSVG({ id = 'x', stage = 0, color = '#ff8fab', thirsty = false, ground = false } = {}) {
  const h = hash(id);
  const petals = 5 + (h % 4);
  const tilt = ((h >> 3) % 9) - 4;
  const heights = [0, 22, 42, 52, 58];
  const top = 96 - heights[stage];
  const headTilt = thirsty ? 22 : tilt;

  let plant = '';
  if (stage === 0) {
    plant = `<ellipse cx="60" cy="93" rx="7" ry="5" fill="#a0703c" stroke="#7a5229" stroke-width="1.2"/>
             <path d="M58 90 q2 3 0 6" stroke="#7a5229" stroke-width="1" fill="none"/>
             <path d="M60 88 q1 -5 4 -7" stroke="#6cc070" stroke-width="2" fill="none" stroke-linecap="round"/>`;
  } else {
    plant += `<path d="M60 96 Q ${60 + tilt} ${(96 + top) / 2} ${60 + tilt * 0.6} ${top}" stroke="#4e9e55" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    if (stage === 1) {
      plant += leaf(60 + tilt * 0.6, top + 2, -150, 14, thirsty) + leaf(60 + tilt * 0.6, top + 2, -30, 14, thirsty);
    } else {
      plant += leaf(60, 84, -160, 16, thirsty) + leaf(60, 80, -20, 16, thirsty);
      plant += leaf(60 + tilt * 0.3, 68, -150, 14, thirsty) + leaf(60 + tilt * 0.3, 64, -30, 14, thirsty);
    }
    const hx = 60 + tilt * 0.6;
    if (stage === 2) {
      plant += `<g transform="rotate(${headTilt} ${hx} ${top})">
        <path d="M${hx} ${top - 16} C ${hx + 9} ${top - 8} ${hx + 7} ${top} ${hx} ${top} C ${hx - 7} ${top} ${hx - 9} ${top - 8} ${hx} ${top - 16} Z"
          fill="${color}" stroke="${shade(color, -40)}" stroke-width="1.2"/>
        <path d="M${hx - 6} ${top - 1} L ${hx} ${top - 7} L ${hx + 6} ${top - 1} Z" fill="#6cc070"/></g>`;
    }
    if (stage >= 3) {
      const r = stage === 4 ? 13 : 11;
      plant += `<g transform="rotate(${headTilt} ${hx} ${top - r * 0.4})">${flower(hx, top - r * 0.4, color, petals, r)}</g>`;
    }
    if (stage === 4) {
      const fruit = shade(color, -30);
      plant += `<path d="M60 74 q-14 -2 -18 6 M60 72 q14 -2 18 6" stroke="#4e9e55" stroke-width="2" fill="none"/>
        <circle cx="42" cy="84" r="5" fill="${fruit}" stroke="${shade(fruit, -40)}"/><circle cx="40.5" cy="82.5" r="1.3" fill="#fff" opacity="0.7"/>
        <circle cx="78" cy="84" r="5" fill="${fruit}" stroke="${shade(fruit, -40)}"/><circle cx="76.5" cy="82.5" r="1.3" fill="#fff" opacity="0.7"/>
        <g class="sparkles" fill="#ffd166">
          <path d="M22 40 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2z"/>
          <path d="M98 30 l1.5 4 l4 1.5 l-4 1.5 l-1.5 4 l-1.5 -4 l-4 -1.5 l4 -1.5z"/>
          <path d="M95 64 l1 3 l3 1 l-3 1 l-1 3 l-1 -3 l-3 -1 l3 -1z"/></g>`;
    }
  }

  if (ground) {
    const eyes = thirsty
      ? `<path d="M49 108 q3 2.5 6 0 M65 108 q3 2.5 6 0" stroke="#3b2414" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
      : `<circle cx="52" cy="107" r="2.4" fill="#3b2414"/><circle cx="68" cy="107" r="2.4" fill="#3b2414"/>
         <circle cx="52.8" cy="106.2" r="0.8" fill="#fff"/><circle cx="68.8" cy="106.2" r="0.8" fill="#fff"/>`;
    const mouth = thirsty
      ? `<path d="M57 114 q3 -2.5 6 0" stroke="#3b2414" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
      : `<path d="M56.5 111.5 q3.5 3.5 7 0" stroke="#3b2414" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    return `<svg viewBox="0 0 120 130" class="plant-svg ground ${thirsty ? 'thirsty' : ''}" role="img" aria-label="plant at stage ${stage}">
      <ellipse cx="60" cy="118" rx="46" ry="9" fill="rgba(40,70,30,0.25)"/>
      <path d="M16 112 Q18 90 60 88 Q102 90 104 112 Q104 122 60 122 Q16 122 16 112 Z" fill="${thirsty ? '#a57c55' : '#8a5a33'}" stroke="#6b4325" stroke-width="1.5"/>
      <path d="M26 104 Q60 96 94 104 M22 112 Q60 104 98 112" stroke="${thirsty ? '#8d6542' : '#74482a'}" stroke-width="1.4" fill="none" stroke-linecap="round" ${thirsty ? 'stroke-dasharray="3 4"' : ''}/>
      <ellipse cx="44" cy="96" rx="8" ry="2.5" fill="#a3764b" opacity="0.6"/>
      ${eyes}${mouth}
      <ellipse cx="45" cy="112" rx="3.5" ry="2" fill="#ff8fab" opacity="0.55"/>
      <ellipse cx="75" cy="112" rx="3.5" ry="2" fill="#ff8fab" opacity="0.55"/>
      <g class="plant-top">${plant}</g>
    </svg>`;
  }

  return `<svg viewBox="0 0 120 140" class="plant-svg ${thirsty ? 'thirsty' : ''}" role="img" aria-label="plant at stage ${stage}">
    <path d="M30 104 L90 104 L83 136 Q60 140 37 136 Z" fill="#f4a582" stroke="#d9785a" stroke-width="1.5"/>
    <rect x="26" y="94" width="68" height="12" rx="5" fill="#f0957a" stroke="#d9785a" stroke-width="1.5"/>
    <ellipse cx="60" cy="96" rx="29" ry="3.5" fill="#7a5229"/>
    ${face(thirsty)}
    <g class="plant-top">${plant}</g>
  </svg>`;
}
