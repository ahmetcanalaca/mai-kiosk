/**
 * Işık Koşusu — oyun tanımı (spec 03; sözleşme: `arena/games/contract.js`). Küçük ve yan etkisiz: oyun kodu (`game.js`),
 * lobi önizlemesi (`attract.js`) ve three.js yalnız gerektiğinde tembel yüklenir.
 */
import { DEFAULTS, maxPlausibleScore } from './defaults.js';

export default {
  id: 'yildiz-kosusu',
  title: 'Işık Koşusu',
  tagline: 'Işıkları topla, lezzetlerle güçlen, yolda kal.',
  scoreUnit: 'puan',
  durationLabel: '≈ 1–2 dk',
  howTo: [
    { icon: 'swipe', text: 'Sağa-sola kaydır: şerit değiştir. Yukarı: zıpla. Aşağı: kay.' },
    { icon: 'star', text: 'Işıkları topla. Lezzetler sana güç verir: Mıknatıs, Kalkan, Turbo, Çift Puan.' },
    { icon: 'combo', text: 'Engele çarparsan oyun biter. Hız giderek artar!' },
  ],
  tieBreakerLabel: 'Toplanan ışık',
  maxPlausibleScore,
  defaults: DEFAULTS,
  resultStats: (s) => [
    { label: 'Koşulan mesafe (m)', value: s.distance ?? 0 },
    { label: 'Toplanan ışık', value: s.stars ?? 0 },
    { label: 'Alınan güç', value: s.powerups ?? 0 },
  ],
  load: () => import('./game.js?v=8'),
  attract: () => import('./attract.js?v=8'),
};
