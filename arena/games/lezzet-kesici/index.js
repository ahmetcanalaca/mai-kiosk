/**
 * Malzeme Kesici — oyun tanımı (spec 02; sözleşme: `arena/games/contract.js`). Küçük ve yan etkisiz: oyun kodu
 * (`game.js`) ve lobi önizlemesi (`attract.js`) yalnız gerektiğinde tembel yüklenir.
 */
import { DEFAULTS, maxPlausibleScore } from './defaults.js';

export default {
  id: 'lezzet-kesici',
  title: 'Malzeme Kesici',
  tagline: 'Uçan PVC boruları ve bağlantı parçalarını kes, kombo yap.',
  scoreUnit: 'puan',
  durationLabel: '60 sn',
  howTo: [
    { icon: 'swipe', text: 'Parmağını kaydır, uçan PVC boruları ve bağlantı parçalarını kes.' },
    { icon: 'combo', text: 'Tek hamlede 3+ parça = KOMBO. Parça kaçırmadan kes = SERİ çarpanı.' },
    { icon: 'star', text: 'Fırtına bulutuna dokunma: −5 saniye! Kuyruklu yıldızı yakala: Işık Yağmuru!' },
  ],
  tieBreakerLabel: 'En uzun seri',
  maxPlausibleScore,
  defaults: DEFAULTS,
  resultStats: (s) => [
    { label: 'Kesilen parça', value: s.sliced ?? 0 },
    { label: 'En büyük kombo', value: s.maxCombo ?? 0 },
    { label: 'En uzun seri', value: s.longestStreak ?? 0 },
  ],
  load: () => import('./game.js?v=8'),
  attract: () => import('./attract.js?v=8'),
};
