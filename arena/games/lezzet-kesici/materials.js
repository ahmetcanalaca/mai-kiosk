export const PVC_PIECES = [
  { id: 'straight', color: '#C7E5F3' },
  { id: 'elbow', color: '#58AFC7' },
  { id: 'tee', color: '#98DAB4' },
  { id: 'coupling', color: '#BAA8F1' },
  { id: 'reducer', color: '#F4B96B' },
  { id: 'corrugated', color: '#F68EA4' },
];

const SHAPES = {
  straight: ({ tube, opening }) => `<g transform="translate(80 70) rotate(-23)">
    ${tube(-61, -25, 112, 50)}${opening(51, 0, 12, 25)}
  </g>`,
  elbow: ({ pipe, opening }) => `
    ${pipe('M43 35v20c0 27 16 44 43 44h40', 46)}
    ${opening(43, 35, 23, 9)}${opening(126, 99, 11, 23)}`,
  tee: ({ tube, opening }) => `<g transform="translate(80 74) rotate(-17)">
    ${tube(-24, -47, 44, 61)}${opening(-2, -44, 22, 9)}
    ${tube(-60, -20, 111, 46)}${opening(51, 3, 12, 23)}
  </g>`,
  coupling: ({ tube, opening }) => `<g transform="translate(80 70) rotate(-24)">
    ${tube(-43, -29, 79, 58)}${tube(-47, -34, 18, 68)}${tube(21, -34, 19, 68)}
    ${opening(39, 0, 15, 34)}
  </g>`,
  reducer: ({ surface, tube, opening }) => `<g transform="translate(80 70) rotate(-20)">
    ${tube(-49, -30, 29, 60)}<path d="M-25-30 27-18h22v36H27l-52 12Z" ${surface}/>
    ${tube(26, -20, 25, 40)}${opening(51, 0, 10, 20)}
  </g>`,
  corrugated: ({ tube, opening, light }) => `<g transform="translate(80 70) rotate(-24)">
    ${tube(-57, -24, 106, 48)}
    ${Array.from({ length: 10 }, (_, i) => tube(-56 + i * 10, -27, 8, 54)).join('')}
    <path d="M-54-19h96" fill="none" stroke="${light}" stroke-width="2" opacity=".55"/>
    ${opening(49, 0, 12, 24)}
  </g>`,
};

export function pvcPieceArt({ id, color }, uid) {
  const light = '#F0FBFF', shade = '#24344F', interior = '#14243D';
  const fill = `url(#${uid}shell)`;
  const surface = `fill="${fill}" stroke="${shade}" stroke-width="2" stroke-linejoin="round"`;
  const tube = (x, y, width, height) =>
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${Math.min(11, width / 2)}" ${surface}/>`;
  const opening = (x, y, rx, ry) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" ${surface}/>
    <ellipse cx="${x}" cy="${y}" rx="${rx * .66}" ry="${ry * .76}" fill="url(#${uid}bore)" stroke="${light}" stroke-opacity=".7" stroke-width="1.2"/>`;
  const pipe = (d, width) => `<path d="${d}" fill="none" stroke="${shade}" stroke-width="${width + 3}"/>
    <path d="${d}" fill="none" stroke="${fill}" stroke-width="${width}"/>`;
  return `<g>
    <defs>
      <linearGradient id="${uid}shell" x2=".33" y2="1"><stop stop-color="${light}"/><stop offset=".43" stop-color="${color}"/><stop offset="1" stop-color="${shade}"/></linearGradient>
      <linearGradient id="${uid}bore" x2="1" y2=".75"><stop stop-color="${interior}"/><stop offset="1" stop-color="${color}"/></linearGradient>
    </defs>
    ${SHAPES[id]({ tube, opening, surface, pipe, light })}
  </g>`;
}
