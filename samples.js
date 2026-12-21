const SAMPLE_PHOTO_SOURCE = 'samples/reference.png';
const STUDIO_DEMO_REFERENCE = 'samples/reference-photo/socar-blocky-illustration.svg';
const STUDIO_DEMO_ID = 'photo-socar-blocky';
const PHOTO_SAMPLE_CASES = [
  { id: 'photo-snowglobe', title: 'Yılbaşı Kar Küresi', product: 'Cocostar', productId: 'cocostar' },
  { id: 'photo-adface', title: 'Reklam Yüzü', product: 'Çikolatalı Gofret', productId: 'gofret' },
  { id: 'photo-blocky', title: 'Blok Dünyası', product: 'Biskrem', productId: 'biskrem' },
  { id: 'photo-factory', title: 'Çikolata Fabrikası', product: 'Halley', productId: 'halley' },
  { id: 'photo-space', title: 'Uzay Yolculuğu', product: 'Cocostar', productId: 'cocostar' },
  { id: 'photo-popart', title: 'Pop Art Afiş', product: 'Çikolatalı Gofret', productId: 'gofret' },
];

// Yeni denemeler sona eklenir; id aynı senaryoda değişmez.
const SAMPLE_ATTEMPTS = [
  { id: STUDIO_DEMO_ID, title: 'SOCAR Türkiye · Blok Dünyası', product: 'Petrokimya · temsili portre', topicId: 'petrokimya', kind: 'photo', path: 'samples/photo-socar-blocky' },
  ...PHOTO_SAMPLE_CASES.map(sample => ({
    ...sample, product: `${sample.product} · Önceki etkinlik`, kind: 'photo', path: `samples/${sample.id}`,
    raw: `samples/reference-photo/${sample.id}-raw.png`,
    prompt: `samples/reference-photo/${sample.id}.json`,
  })),
  { id: 'invention', title: 'Lezzet 2.0', product: 'Kayıtlı demo çıktısı', kind: 'photo', agentId: 'invention', path: 'samples/invention-demo' },
  { id: 'lab', title: 'Malzeme Laboratuvarı', product: 'Modüla · PP · Temsili düzenleyici', kind: 'pack', path: 'samples/reference-photo/malzeme-modul', prompt: 'samples/reference-photo/malzeme-modul.json' },
  { id: 'podcast', title: 'Zaman Yolculuğu · Limanda Bir Gün', product: '2004 · Denizcilik · Liman ziyareti', kind: 'podcast', path: 'samples/podcast/enerji-anisi-memory', prompt: 'samples/podcast/enerji-anisi.json', video: 'samples/podcast/enerji-anisi.mp4', poster: 'samples/podcast/enerji-anisi-context.jpg' },
];

function latestSamples() {
  return [...new Map(SAMPLE_ATTEMPTS.map(sample => [sample.id, sample])).values()];
}

function sampleFor(id) {
  const sample = latestSamples().find(sample => sample.id === id);
  if (!sample) throw new Error('Bu senaryo için kayıtlı örnek bulunamadı: ' + id);
  return sample;
}

function sampleExperienceId(sample) {
  return sample.agentId || (sample.kind === 'photo' ? 'photo' : sample.kind === 'pack' ? 'lab' : 'podcast');
}
