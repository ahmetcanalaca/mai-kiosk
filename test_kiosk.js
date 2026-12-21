const assert = require('node:assert/strict');
const { createHash, webcrypto } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const engine = fs.readFileSync(path.join(__dirname, 'kiosk-engine.js'), 'utf8').replace(/\r\n/g, '\n');
const sampleSource = fs.readFileSync(path.join(__dirname, 'samples.js'), 'utf8');
const visibilitySource = fs.readFileSync(path.join(__dirname, 'experience-visibility.js'), 'utf8');
const inventionSource = fs.readFileSync(path.join(__dirname, 'invention.js'), 'utf8');
const toySource = fs.readFileSync(path.join(__dirname, 'toy-friend.js'), 'utf8');
const sourceBetween = (start, end) => {
  const offset = engine.indexOf(start);
  assert.notEqual(offset, -1);
  const finish = engine.indexOf(end, offset);
  assert.notEqual(finish, -1);
  return engine.slice(offset, finish);
};

const podcastSource = fs.readFileSync(path.join(__dirname, 'podcast.js'), 'utf8');
const studioSource = sourceBetween('const STUDIO_BRAND =', '/* ---------- Deneyimler') +
  sourceBetween('const STUDIO_TOPICS =', '/* ---------- Lezzet 2.0');
function customInputHarness(overrides = {}) {
  const context = vm.createContext({
    API: { live: false }, AbortController, AbortSignal, thread: null, view: 'chat',
    add: () => {}, render: () => {},
    trLow: value => value.toLocaleLowerCase('tr-TR'),
    byId: (items, id) => items.find(item => item.id === id),
    ask: (owner, phase, text) => { owner.phase = phase; owner.reply = text; },
    promptPodcastSelfie: owner => { owner.phase = 'podcast-reference'; },
    prepareLab: owner => { owner.phase = 'approval'; },
    ...overrides,
  });
  const app = fs.readFileSync(path.join(__dirname, 'copilot', 'app.js'), 'utf8');
  const inputStart = app.indexOf('  function readInput(');
  const inputEnd = app.indexOf('  const referenceOptions =', inputStart);
  assert.ok(inputStart >= 0 && inputEnd > inputStart);
  vm.runInContext(
    podcastSource.slice(0, podcastSource.indexOf('function validatePodcastInput')) +
    sourceBetween('const LAB_NOTE_LIMIT', 'function validateLabRevision') +
    studioSource +
    app.slice(app.indexOf('  const normalize ='), app.indexOf('  const add =')) +
    app.slice(inputStart, inputEnd) +
    app.slice(app.indexOf('  async function parsePodcastDate('), app.indexOf('  async function estimatePodcastAge(')) +
    '\nglobalThis.input = readInput;', context);
  return context.input;
}

test('Copilot Studio offers sectors and distinguishes the selected product from the service', () => {
  const read = customInputHarness({
    ask: (owner, phase, _text, options) => { owner.phase = phase; owner.options = options; },
    say: (owner, text) => { owner.details = text; },
  });
  for (const match of ['Havacılık', 'Ufku aşan']) {
    const thread = { phase: 'start', values: {}, agent: { id: 'photo' } };
    read(thread, 'Enerji portremi hazırlayalım');
    assert.deepEqual(Array.from(thread.options, option => option.name), ['Petrokimya', 'Kara Ulaşımı', 'Havacılık', 'Denizcilik']);
    read(thread, match);
    assert.equal(thread.values.topic.id, 'havacilik');
    assert.equal(thread.phase, 'theme');
    assert.match(thread.details, /Ürün: STAR Rafineri · Jet yakıtı\nHizmet: SOCAR Aviation · Havacılık yakıtı ikmali/);
  }
});

test('unmatched free text follows the existing custom date, moment and note paths', () => {
  const read = customInputHarness();
  const era = { phase: 'podcast-era', values: {} };
  read(era, '23.04.2004');
  assert.equal(era.phase, 'podcast-moment');
  assert.equal(era.values.era.id, 'custom');
  assert.equal(era.values.era.name, '23.04.2004');
  const moment = { phase: 'podcast-moment', values: {} };
  read(moment, 'Üniversite mezuniyetim');
  assert.equal(moment.phase, 'podcast-reference');
  assert.equal(moment.values.moment.id, 'other');
  assert.equal(moment.values.moment.name, 'Üniversite mezuniyetim');
  const note = { phase: 'lab-note-choice', values: {} };
  read(note, 'Şeker miktarı azaltılsın.');
  assert.equal(note.phase, 'approval');
  assert.equal(note.values.rdNote, 'Şeker miktarı azaltılsın.');
});

test('explicit custom selections and recognized choices retain their existing paths', () => {
  const read = customInputHarness();
  const other = { phase: 'podcast-moment', values: {} };
  read(other, 'Diğer…', { id: 'other', name: 'Diğer…' });
  assert.equal(other.phase, 'podcast-other');
  assert.match(other.reply, /nasıl adlandıralım/);
  const known = { phase: 'podcast-moment', values: {} };
  read(known, 'İlk uçuş');
  assert.equal(known.phase, 'podcast-reference');
  assert.equal(known.values.moment.id, 'flight');
  const topic = { phase: 'podcast-topic', values: {} };
  read(topic, 'Bambaşka bir alan');
  assert.equal(topic.phase, 'podcast-topic', 'No custom path when there is no custom option');
});

test('automatically selected custom paths keep their input validation', () => {
  const read = customInputHarness();
  const date = { phase: 'podcast-era', values: {} };
  read(date, '31.02.2004');
  assert.equal(date.phase, 'podcast-date');
  assert.match(date.reply, /geçerli/);
  const moment = { phase: 'podcast-moment', values: {} };
  read(moment, 'x'.repeat(81));
  assert.equal(moment.phase, 'podcast-other');
  assert.match(moment.reply, /80 karakter/);
  const note = { phase: 'lab-note-choice', values: {} };
  read(note, 'x'.repeat(501));
  assert.equal(note.phase, 'lab-note');
  assert.match(note.reply, /500 karakter/);
});

for (const mode of ['chat', 'cowork']) test(`${mode} typed nostalgic dates preserve decade, month and day precision`, () => {
  const read = customInputHarness();
  for (const phase of ['podcast-era', 'podcast-date']) {
    for (const [text, expected] of [
      ['90 lar', '01.01.1995'], ['90’lar', '01.01.1995'], ['70 ler', '01.01.1975'],
      ['1970’ler', '01.01.1975'], ['2000ler', '01.01.2005'],
      ['Mayıs 1995', '01.05.1995'], ['Şubat 2004', '01.02.2004'],
      ['23 Nisan 2004', '23.04.2004'], ['29 Şubat 2004', '29.02.2004'],
      ['2004-05', '01.05.2004'], ['05/2004', '01.05.2004'], ['2004', '2004'],
    ]) {
      const owner = { mode, phase, values: {} };
      read(owner, text);
      assert.equal(owner.phase, 'podcast-moment', text);
      assert.equal(owner.values.era.name, expected, text);
      assert.match(owner.reply, new RegExp(expected.replace(/\./g, '\\.')));
    }
  }
  const selected = { mode, phase: 'podcast-era', values: {} };
  read(selected, '90’lar', { id: '1990', name: '90’lar', start: 1990, end: 1999 });
  assert.equal(selected.values.era.end, 1999, 'Explicit decade buttons retain their range');
});

test('natural date resolver uses the shared model only for unfamiliar expressions and validates its output', async () => {
  const calls = [];
  let result = { year: 1995, month: 5, day: 23 };
  const { context } = podcastHarness({ Chat: { json: async (...args) => { calls.push(args); return result; } } });
  const controller = new AbortController();
  assert.equal((await context.resolvePodcastDate('90 lar')).name, '01.01.1995');
  assert.equal(calls.length, 0);
  assert.equal((await context.resolvePodcastDate('1995 senesinde mayısın yirmi üçü', controller.signal)).name, '23.05.1995');
  assert.equal(calls[0][3].json_schema.name, 'podcast_date');
  assert.equal(JSON.parse(calls[0][1]).text, '1995 senesinde mayısın yirmi üçü');
  for (const invalid of [
    { year: null, month: 5, day: 1 }, { year: 2004, month: 2, day: 31 },
    { year: 2999, month: 1, day: 1 }, { year: 1943, month: 1, day: 1 },
    { year: '1995', month: 5, day: 23 }, {},
  ]) {
    result = invalid;
    await assert.rejects(context.resolvePodcastDate('özel doğal ifade'));
  }
  context.Chat.json = async () => { throw new Error('Metin modeli isteği başarısız (503)'); };
  await assert.rejects(context.resolvePodcastDate('özel doğal ifade'), /503/);
  controller.abort();
  result = { year: 1995, month: 5, day: 23 };
  context.Chat.json = async () => result;
  await assert.rejects(context.resolvePodcastDate('özel doğal ifade', controller.signal), { name: 'AbortError' });
  context.API.live = false;
  await assert.rejects(context.resolvePodcastDate('Mayıs'), /yıl ile birlikte/);
  assert.equal((await context.resolvePodcastDate('70 ler')).name, '01.01.1975');
  for (const text of ['31 Nisan 2004', '29 Şubat 2003', '13/2004', '00.01.2004', 'x'.repeat(161)]) {
    await assert.rejects(context.resolvePodcastDate(text));
  }
});

test('chat date parsing locks the pending step, advances once, and recovers visibly from errors', async () => {
  let resolve;
  const pending = new Promise(done => { resolve = done; });
  const read = customInputHarness({ API: { live: true }, Chat: { json: () => pending } });
  const owner = { mode: 'cowork', phase: 'podcast-era', values: {} };
  const task = read(owner, '1995 senesinde mayısın yirmi üçü');
  assert.equal(owner.phase, 'podcast-date-loading');
  assert.equal(owner.job.status, 'running');
  resolve({ year: 1995, month: 5, day: 23 });
  await task;
  assert.equal(owner.values.era.name, '23.05.1995');
  assert.equal(owner.phase, 'podcast-moment');
  assert.equal(owner.job, null);
  const fail = customInputHarness({ API: { live: true }, Chat: { json: async () => { throw new Error('Model unavailable'); } } });
  const failed = { phase: 'podcast-date', values: {} };
  await fail(failed, 'özel doğal ifade');
  assert.equal(failed.phase, 'podcast-date');
  assert.match(failed.reply, /Model unavailable/);
  assert.equal(failed.values.era, undefined);
  assert.equal(failed.job, null);
  fail(failed, '23 Nisan 2004');
  assert.equal(failed.phase, 'podcast-moment');
});

function coworkReplyHarness(t, mode = 'cowork') {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const owner = { mode, messages: [] }, rendered = [], updates = [];
  const context = vm.createContext({
    setTimeout, clearTimeout, threads: [owner], thread: owner, view: 'chat',
    render: () => rendered.push(context.thread),
    updateReplyText: (_, entry) => updates.push(entry.displayText),
  });
  const source = fs.readFileSync(path.join(__dirname, 'copilot', 'app.js'), 'utf8');
  vm.runInContext(source.slice(source.indexOf('  const add ='), source.indexOf('  function renderCards()')) +
    '\nglobalThis.replies = { say, finishReplies, replying, turnStart };', context);
  return { owner, rendered, updates, context, replies: context.replies };
}

for (const mode of ['chat', 'cowork']) test(`${mode} replies wait 1.5 seconds each and are revealed in order`, t => {
  const { owner, rendered, replies } = coworkReplyHarness(t, mode);
  replies.say(owner, 'First reply');
  replies.say(owner, 'Second reply');
  t.mock.timers.tick(1499);
  assert.equal(owner.messages.every(entry => entry.pending), true);
  assert.equal(rendered.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(owner.messages.map(entry => entry.pending), [false, true]);
  assert.equal(replies.replying(owner), true);
  t.mock.timers.tick(1499);
  assert.equal(owner.messages[1].pending, true);
  t.mock.timers.tick(1);
  assert.equal(replies.replying(owner), false);
  assert.equal(rendered.length, 2);
});

test('scroll anchors stay on the latest user input while agent replies arrive', t => {
  const { owner, replies } = coworkReplyHarness(t);
  replies.say(owner, 'First reply');
  owner.messages.push({ type: 'job' });
  replies.say(owner, 'Second reply');
  assert.equal(replies.turnStart(owner), owner.messages[0], 'Without user input, retain the first reply');
  owner.messages.push({ type: 'user', text: 'Continue' });
  assert.equal(replies.turnStart(owner), owner.messages[3], 'Anchor the user input before any reply arrives');
  replies.say(owner, 'Next reply');
  replies.say(owner, 'Next continuation');
  assert.equal(replies.turnStart(owner), owner.messages[3]);
  owner.messages.push({ type: 'user', text: 'Another input' });
  assert.equal(replies.turnStart(owner), owner.messages[6]);
  replies.finishReplies(owner);
});

test('reply text streams in Unicode-safe chunks without restarting when modes change', t => {
  const { owner, rendered, updates, replies } = coworkReplyHarness(t);
  const text = 'ş😀'.repeat(35);
  replies.say(owner, text);
  t.mock.timers.tick(1499);
  assert.equal(owner.messages[0].displayText, undefined);
  t.mock.timers.tick(1);
  assert.equal(owner.messages[0].displayText, Array.from(text).slice(0, 25).join(''));
  assert.equal(replies.replying(owner), true);
  owner.mode = 'chat';
  t.mock.timers.tick(80);
  assert.equal(owner.messages[0].displayText, Array.from(text).slice(0, 50).join(''));
  assert.equal(updates.length, 1);
  t.mock.timers.tick(80);
  assert.equal(replies.replying(owner), false);
  assert.equal(owner.messages[0].text, text);
  assert.equal(rendered.length, 2, 'Intermediate chunks do not rebuild the full transcript');
  replies.say(owner, text);
  t.mock.timers.tick(1500);
  replies.finishReplies(owner);
  assert.equal(replies.replying(owner), false);
  assert.equal(owner.messages[1].displayText, undefined);
  const count = rendered.length;
  t.mock.timers.tick(5000);
  assert.equal(rendered.length, count);
});

test('delayed replies update their own thread without rendering another conversation', t => {
  const { owner, rendered, context, replies } = coworkReplyHarness(t);
  replies.say(owner, 'Background reply');
  const foreground = { mode: 'cowork', messages: [] };
  context.threads.push(foreground);
  context.thread = foreground;
  replies.say(foreground, 'Foreground reply');
  t.mock.timers.tick(1500);
  assert.equal(owner.messages[0].pending, false);
  assert.deepEqual(rendered, [foreground]);
  replies.say(foreground, 'Discarded reply');
  replies.finishReplies(foreground);
  context.threads.length = 0;
  t.mock.timers.tick(5000);
  assert.equal(rendered.length, 1);
});

const podcastVoice = 'en-US-Harper:MAI-Voice-2-Flash';
test('decade music validates selections and files, fades, resamples, ducks and clips the original bed', async () => {
  let response = new Response(fs.readFileSync(path.join(__dirname, 'assets', 'podcast-music', '2000.wav')));
  const context = vm.createContext({ Uint8Array, fetch: async () => response });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'podcast-music.js'), 'utf8') + '\nglobalThis.music = PodcastMusic;', context);
  const music = context.music;
  for (const [year, decade] of [[1944, 1940], [1969, 1960], [2004, 2000], [2020, 2020]]) assert.equal(music.decade({ start: year }), decade);
  for (const year of [1943, '2004', new Date().getFullYear() + 1]) assert.throws(() => music.decade({ start: year }), /geçerli/);
  assert.ok((await music.load({ start: 2004 })).byteLength > 44);
  response = new Response('missing', { status: 404 });
  await assert.rejects(music.load({ start: 2004 }), /HTTP 404/);
  response = new Response(new Uint8Array(44));
  await assert.rejects(music.load({ start: 2004 }), /geçerli bir ses/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(music.load({ start: 2004 }, controller.signal), /abort/i);
  const buffer = value => {
    const samples = new Float32Array(400).fill(value);
    return { sampleRate: 100, duration: 4, getChannelData: () => samples };
  };
  const bed = { sampleRate: 50, getChannelData: () => new Float32Array([1, -.5]) };
  const quiet = buffer(0), speaking = buffer(.5);
  music.mix(quiet, bed);
  music.mix(speaking, bed);
  const samples = quiet.getChannelData();
  assert.equal(samples[0], 0);
  assert.ok(samples[200] > 0 && samples[202] < 0);
  assert.ok(Math.abs(samples[399]) < .001);
  assert.ok(speaking.getChannelData()[200] - .5 < samples[200]);
  const loud = buffer(.999);
  music.mix(loud, { sampleRate: 100, getChannelData: () => new Float32Array([1]) });
  assert.ok(loud.getChannelData().every(value => Number.isFinite(value) && value <= 1 && value >= -1));
});
function webIQResponse() {
  return { webResults: [
    { title: 'Test archive', url: 'https://example.test/2004-school-calendar', content: '2003–2004 öğretim yılı 15 Haziran 2004 tarihinde sona erdi.', isAdult: false },
    { title: 'Test archive', url: 'https://example.test/2004-school-calendar', content: '2004–2005 öğretim yılı 13 Eylül 2004 tarihinde başladı.', isAdult: false },
  ] };
}
function podcastHarness(overrides = {}) {
  const calls = [], stages = [], sessions = [];
  const input = { topic: { id: 'denizcilik' }, era: { id: 'custom', name: '2004' }, moment: { id: 'port' }, memory: 'Kıyıdaki feribotu arkadaşımla izledim.', photo: 'test-selfie', currentAge: 80 };
  const sample = JSON.parse(fs.readFileSync(path.join(__dirname, 'samples', 'podcast', 'enerji-anisi.json'), 'utf8'));
  const mp3 = fs.readFileSync(path.join(__dirname, 'samples', 'podcast', 'radio-memory.mp3'));
  const config = { ai: { endpoint: 'https://test.services.ai.azure.com', apiKey: 'test-placeholder', webIQApiKey: 'webiq-test-placeholder', labDeployment: 'gpt-test', speechVoice: podcastVoice } };
  const context = vm.createContext({
    URL: class extends URL {}, AbortController, AbortSignal, Blob, Uint8Array, atob,
    CONFIG: config, API: { live: true }, SCREENS: {}, STATE: { podcast: {} },
    PodcastMusic: { load: async (_era, signal) => { signal?.throwIfAborted(); return new ArrayBuffer(44); }, decade: era => Math.floor(era.start / 10) * 10 },
    PodcastVideo: {
      format() { return 'video/mp4'; },
      prepare() { const session = { ready: Promise.resolve(), disposed: false, async dispose() { this.disposed = true; } }; sessions.push(session); return session; },
      async render(options) { calls.push(['video', options]); options.signal?.throwIfAborted(); return { video: new Blob(['test movie'], { type: 'video/mp4' }), videoPoster: 'radio-poster', sceneStartTimes: [0, 1, 2], videoDuration: 3 }; },
      async validate(blob) { return blob; },
    },
    byId: (items, id) => items.find(item => item.id === id),
    icon: () => '', keyboardHTML: () => '',
    FoundrySettings: {
      voice: value => { if (!/^[a-z0-9:._-]{1,120}$/i.test(value)) throw new Error('Invalid voice'); return value; },
      webIQKey: value => { if (value?.includes('*')) throw new Error('Masked WebIQ key'); return value || ''; },
    },
    esc: value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]),
    FileReader: class {
      readAsDataURL(blob) {
        blob.arrayBuffer().then(bytes => { this.result = `data:${blob.type};base64,${Buffer.from(bytes).toString('base64')}`; this.onload(); }).catch(error => { this.error = error; this.onerror(); });
      }
    },
    MAI: {
      request: async () => assert.fail('WebIQ must not use Foundry responses'),
      generate: async (...args) => { calls.push(['image', ...args]); return 'generated-image'; },
      edit: async (...args) => { calls.push(['edit', ...args]); return 'generated-image'; },
    },
    Chat: { json: async (...args) => {
      if (args[3]?.json_schema?.name === 'podcast_age') { calls.push(['age', ...args]); return { hasSingleFace: true, estimatedAge: 80 }; }
      if (args[3]?.json_schema?.name === 'period_headlines') {
        calls.push(['headlines', ...args]);
        return { facts: JSON.parse(args[1]).sources.slice(0, 2).map((source, sourceIndex) => ({ text: source.content.slice(0, 240), sourceIndex })) };
      }
      calls.push(['story', ...args]); return { title: 'Limanda Bir Gün', featureHeadline: 'Kıyıdaki Yolculuklar', contextLead: 'güneşli bir yaz gününde',
        memorySentence: sample.scenes[1].text, endingSentence: sample.scenes[2].text,
        memoryVisual: 'Public pier with the younger selfie person.', endingVisual: 'The same promenade seen from a different angle at dusk.' };
    } },
    createCameraScreen: () => ({}), resizeDataUrl: async () => 'prepared-selfie', dataUrlToBlob: data => new Blob([data], { type: 'image/jpeg' }), loadImage: async () => ({ width: 896, height: 1120 }),
    composePhoto: async image => { calls.push(['compose', image]); return 'composed-image'; },
    fetch: async (...args) => {
      if (args[0] === 'https://api.microsoft.ai/v3/search/web') {
        calls.push(['research', ...args]); args[1].signal?.throwIfAborted();
        return { ok: true, json: async () => webIQResponse() };
      }
      calls.push(['speech', ...args]); return new Response(mp3, { headers: { 'content-type': 'audio/mpeg' } });
    },
    sampleFor: () => ({ prompt: 'sample.json', video: 'sample.mp4', poster: 'radio-poster.png' }),
    SavedSamples: { response: async (_path, signal) => { signal?.throwIfAborted(); return { json: async () => sample, blob: async () => new Blob([Buffer.alloc(128)], { type: _path.endsWith('.jpg') ? 'image/jpeg' : 'video/mp4' }) }; }, image: async () => 'saved-image' },
    ...overrides,
  });
  vm.runInContext(studioSource + sourceBetween('function previewImage(', 'function studioArtwork(') + podcastSource, context);
  context.podcastComposeFrame = async raw => { calls.push(['compose', raw]); return 'composed-image'; };
  context.prepareStudioReference = async path => { calls.push(['scene-reference', path]); return new Blob(['approved-scene'], { type: 'image/png' }); };
  context.withSceneReference = path => vm.runInContext(`STUDIO_TOPICS.find(topic => topic.id === 'denizcilik').reference = ${JSON.stringify(path)}`, context);
  return { context, calls, stages, sessions, input, config, sample, mp3 };
}
function stubPodcastImages(context, callback) {
  context.MAI.generate = (prompt, _width, _height, signal) => callback(prompt, [], signal);
  context.MAI.edit = callback;
}

test('podcast validates all periods, calendar dates, Other and optional bounded details', () => {
  const { context, input } = podcastHarness();
  assert.match(context.SCREENS['podcast.product'].render(), /data-topic="denizcilik"/);
  assert.match(context.SCREENS['podcast.other'].render(), /data-go="podcast.moment"/);
  for (const id of ['1960', '1970', '1980', '1990', '2000', '2010']) assert.equal(context.validatePodcastInput({ ...input, era: { id } }).era.start, Number(id));
  assert.equal(context.podcastDate('29.02.2004').start, 2004);
  assert.equal(context.podcastDate('23/04/2004').name, '23/04/2004');
  for (const date of ['1943', '2999', '29.02.2003', '31.04.2004', '1.1.2004', '2004-04-23']) assert.throws(() => context.podcastDate(date));
  for (const id of ['flight', 'port', 'work', 'travel']) assert.equal(context.validatePodcastInput({ ...input, moment: { id } }).moment.id, id);
  assert.equal(context.validatePodcastInput({ ...input, moment: { id: 'other', name: 'Yaz tatili' } }).moment.name, 'Yaz tatili');
  for (const memory of ['', '   ', undefined]) assert.equal(context.validatePodcastInput({ ...input, memory }).memory, '');
  for (const memory of ['Bir detay. İkinci detay.', 'İlk satır\nİkinci satır']) assert.equal(context.validatePodcastInput({ ...input, memory }).memory, memory);
  for (const memory of ['a'.repeat(241), 123]) assert.throws(() => context.validatePodcastInput({ ...input, memory }));
  assert.equal(context.validatePodcastInput({ ...input, memory: 'a'.repeat(240) }).memory.length, 240);
  assert.equal(context.podcastDetailQuestion({ name: 'İlk uçuş' }), '(An: İlk uçuş) anın ile ilgili paylaşmak istediğin bir detay var mı?');
  assert.throws(() => context.validatePodcastInput({ ...input, moment: { id: 'other', name: 'a'.repeat(81) } }));
  assert.throws(() => context.validatePodcastInput({ ...input, topic: { id: 'gofret' } }), /enerji alanı/);
});

test('podcast generates without optional details and keeps personal context empty', async () => {
  const { context, input, calls } = podcastHarness();
  Object.assign(context.STATE.podcast, context.validatePodcastInput({ ...input, memory: '' }));
  assert.equal(context.SCREENS['podcast.gen'].guard(), null);
  assert.equal(context.SCREENS['podcast.memory'].title, 'Detay');
  assert.match(context.SCREENS['podcast.memory'].render(), /An: Liman ziyareti/);
  const result = await context.API.podcast.generate({ ...input, memory: '' });
  assert.equal(result.scenes.length, 3);
  const story = calls.find(call => call[0] === 'story');
  assert.equal(JSON.parse(story[2]).memory, '');
  assert.match(story[1], /Kişisel detay \(memory\) isteğe bağlıdır/);
  assert.equal(story[4].json_schema.name, 'radio_theater');
});

test('Time Travel animates the selected portrait while preparing the video', async () => {
  const canvas = {}, animations = [], transitions = [];
  const tips = [{ label: 'Shared tip', text: 'Example advice' }];
  const { context, input } = podcastHarness({
    EXPS: { podcast: { c1: '#ff9f43', c2: '#ff4d6d' } },
    $: selector => { assert.equal(selector, '.gen-canvas'); return canvas; },
    ParticlePortrait: (...args) => animations.push(args),
    tipsFor: exp => { assert.equal(exp, 'podcast'); return tips; },
    genViewHTML: ({ tips: displayed }) => { assert.equal(displayed, tips); return ''; },
    runGenView: (_el, _ctx, { task, tipsCount }) => { assert.equal(tipsCount, tips.length); return task(); },
    App: { go: screen => transitions.push(screen) },
  });
  const state = context.STATE.podcast = context.validatePodcastInput(input);
  const pending = Promise.withResolvers();
  context.API.podcast.generate = (values, { onStage }) => {
    assert.equal(values, state);
    onStage(2);
    return pending.promise;
  };
  const ctx = { alive: true, cleanup() {} };
  assert.match(context.SCREENS['podcast.gen'].render(ctx), /Vazgeç/);
  context.SCREENS['podcast.gen'].mount({ addEventListener() {} }, ctx);
  assert.equal(animations.length, 1);
  assert.equal(animations[0][0], canvas);
  assert.equal(animations[0][1], ctx);
  assert.equal(animations[0][2].src, state.photo);
  assert.equal(ctx.stage, 2);
  assert.deepEqual(transitions, []);
  const result = {};
  pending.resolve(result);
  await new Promise(setImmediate);
  assert.equal(state.result, result);
  assert.deepEqual(transitions, ['podcast.result']);
});

test('all four energy areas show their sector photo without making it a production reference', async () => {
  for (const [id, name, file = id] of [['petrokimya', 'Petrokimya'], ['kara', 'Kara Ulaşımı', 'kara-ulasimi'], ['havacilik', 'Havacılık'], ['denizcilik', 'Denizcilik']]) {
    const { context, input, calls } = podcastHarness();
    await context.API.podcast.generate({ ...input, topic: { id } });
    const story = calls.find(call => call[0] === 'story');
    assert.equal(JSON.parse(story[2]).topic.name, name);
    const newspaper = calls.find(call => call[0] === 'image')[1];
    assert.ok(newspaper.includes(`Selected energy field: ${name}`));
    assert.doesNotMatch(newspaper, /Reference 1|snack|Ülker|Çikolata|assets\/previews/);
    assert.match(context.SCREENS['podcast.product'].render(), new RegExp(`data-topic="${id}"[^>]*>\\s*<span class="podcast-preview"><img[^>]*src="assets/previews/${file}\\.webp"`));
    assert.equal(calls.find(call => call[0] === 'scene-reference'), undefined);
  }
});

test('podcast privately projects approximate age onto the selected era with a minimum of ten', () => {
  const { context, input } = podcastHarness();
  const age = context.podcastAge({ start: 1960, end: 1969 }, 80);
  assert.equal(age.birthYear, 1946); assert.equal(age.year, 1964); assert.equal(age.age, 18);
  assert.equal(age.min, 14); assert.equal(age.max, 23);
  const overlap = context.podcastAge({ start: 2000, end: 2009 }, 22);
  assert.equal(overlap.year, 2004); assert.equal(overlap.min, 10); assert.equal(overlap.max, 10);
  assert.equal(context.podcastAge({ start: 2004, end: 2004 }, 22).age, 10);
  assert.equal(context.podcastAge({ start: 1960, end: 1969 }, 40).age, 10);
  for (const invalid of [0, 111, 2.5, '40', NaN]) assert.throws(() => context.podcastAge({ start: 2004, end: 2004 }, invalid));
  assert.throws(() => context.validatePodcastInput({ ...input, photo: '' }), /selfie/);
});

test('selfie analysis uses vision and rejects unclear faces, invalid ages, cancellation and unsupported recording', async () => {
  const { context, calls, input } = podcastHarness();
  assert.equal(await context.API.podcast.estimateAge(input.photo), 80);
  assert.equal(calls[0][2][1].image_url.url, 'prepared-selfie');
  assert.equal(calls[0][4].json_schema.name, 'podcast_age');
  let resized;
  context.loadImage = async () => ({ width: 2000, height: 1000 });
  context.resizeDataUrl = async (_photo, width, height) => { resized = [width, height]; return 'prepared-selfie'; };
  await context.API.podcast.estimateAge(input.photo);
  assert.deepEqual(resized, [768, 384], 'Vision must see the entire photo, not crop other faces out');
  for (const result of [{ hasSingleFace: false, estimatedAge: 80 }, { hasSingleFace: true, estimatedAge: 0 }, { hasSingleFace: true, estimatedAge: '40' }]) {
    context.Chat.json = async () => result;
    await assert.rejects(context.API.podcast.estimateAge(input.photo), /Tek ve net/);
  }
  const controller = new AbortController();
  context.Chat.json = async () => { controller.abort(new Error('Stopped')); return { hasSingleFace: true, estimatedAge: 80 }; };
  await assert.rejects(context.API.podcast.estimateAge(input.photo, controller.signal), /Stopped/);
  context.PodcastVideo.format = () => { throw new Error('Unsupported recording'); };
  await assert.rejects(context.API.podcast.estimateAge(input.photo), /Unsupported recording/);
});

test('a late selfie estimate cannot repopulate a closed or retaken kiosk screen', async () => {
  const { context } = podcastHarness();
  let resolve;
  const waiting = new Promise(done => { resolve = done; }), cleanups = [];
  context.STATE.podcast = { photo: 'old-photo', era: { start: 2004, end: 2004 }, estimatedAge: null };
  context.API.podcast.estimateAge = () => waiting;
  const control = () => ({ addEventListener() {}, disabled: true, value: '', textContent: '' });
  const nodes = { '.podcast-prep': control(), '.podcast-age-error': control() };
  context.$ = selector => nodes[selector];
  const ctx = { alive: true, cleanup: action => cleanups.push(action) };
  context.SCREENS['podcast.age'].mount(control(), ctx);
  ctx.alive = false; cleanups.forEach(action => action());
  context.STATE.podcast.photo = 'new-photo';
  resolve(80);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(context.STATE.podcast.estimatedAge, null);
  assert.equal(context.STATE.podcast.photo, 'new-photo');
});

test('radio theater separates newspaper from two brief memory sentences without narrating the news', async () => {
  const { context, input } = podcastHarness();
  const copy = await context.Chat.json('', '');
  const facts = [{ text: '2004 yılında bir kültür etkinliği düzenlendi.' }, { text: '2004 yılında bir bilim etkinliği duyuruldu.' }];
  const values = context.validatePodcastInput({ ...input, era: { id: 'custom', name: '23.04.2004' } });
  const theater = context.podcastTheater(copy, values);
  assert.equal(theater.scenes.length, 3);
  assert.match(theater.scenes[0].text, /23 Nisan 2004/);
  assert.equal(theater.narration, theater.scenes.map(scene => scene.text).join(' '));
  assert.match(theater.scenes[0].text, /güneşli bir yaz gününde ülke gündemi oldukça hareketliydi/);
  for (const fact of facts) assert.ok(!theater.narration.includes(fact.text));
  assert.match(theater.scenes[1].text, /^O gün kahramanımız/);
  assert.throws(() => context.podcastTheater({ ...copy, contextLead: 'yaz' }, values), /3–6 kelimelik/);
  assert.equal(context.podcastTheater({ ...copy, endingSentence: 'Kısa bir anıydı.' }, values).scenes[2].text, 'Kısa bir anıydı.');
  assert.throws(() => context.podcastTheater({ ...copy, memorySentence: copy.memorySentence + ' Sonra eve gitti.' }, values), /tek cümle/);
  const longerEnding = Array(23).fill('anı').join(' ');
  assert.equal(context.podcastTheater({ ...copy, endingSentence: longerEnding }, values).scenes[2].text, longerEnding + '.');
});

test('podcast accepts real WebIQ sources and maps headlines only to returned safe URLs', () => {
  const { context } = podcastHarness();
  const sources = context.podcastWebIQSources(webIQResponse());
  assert.equal(sources.length, 2);
  assert.equal(context.podcastWebIQFacts({ facts: [{ text: 'Kısa haber.', sourceIndex: 0 }] }, sources)[0].url, sources[0].url);
  for (const broken of [{}, { webResults: {} }, { webResults: [{ url: 'javascript:alert(1)', content: 'text' }] }, { webResults: [{ url: 'https://user:password@example.test', content: 'text' }] }, { webResults: [{ url: 'https://example.test' }] }]) {
    assert.throws(() => context.podcastWebIQSources(broken));
  }
  for (const sourceIndex of [-1, 2, '0']) assert.throws(() => context.podcastWebIQFacts({ facts: [{ text: 'Haber', sourceIndex }] }, sources));
  assert.equal(context.podcastWebIQSources({ webResults: [] }).length, 0);
  assert.equal(context.podcastWebIQFacts({ facts: [] }, sources).length, 0);
  const adult = webIQResponse(); adult.webResults[0].isAdult = true;
  assert.equal(context.podcastWebIQSources(adult).length, 1);
});

test('WebIQ uses the requested API parameters and handles missing keys, service errors and cancellation without fallback', async () => {
  const { context, config, calls } = podcastHarness();
  const era = context.podcastDate('04.04.1992');
  const result = await context.podcastWebIQSearch(era);
  assert.match(result.query, /^4 Nisan 1992 Türkiye kültür sanat .*spor bilim teknoloji/);
  assert.doesNotMatch(result.query, /gazete manşetleri/);
  const request = calls[0][2];
  assert.equal(request.method, 'POST');
  assert.equal(request.headers['x-apikey'], config.ai.webIQApiKey);
  assert.equal(request.headers['content-type'], 'application/json');
  assert.equal(request.headers['api-key'], undefined);
  assert.deepEqual(JSON.parse(request.body), { query: result.query, maxResults: 10, language: 'tr', region: 'TR', safeSearch: 'off' });
  assert.equal(request.credentials, 'omit');
  assert.equal(request.redirect, 'error');
  config.ai.webIQApiKey = '';
  await assert.rejects(context.podcastWebIQSearch(era), /WebIQ API anahtarını kaydet/);
  await assert.rejects(context.API.podcast.generate(podcastHarness().input), /WebIQ API anahtarını kaydet/);
  assert.equal(calls.length, 1);
  config.ai.webIQApiKey = 'masked***key';
  await assert.rejects(context.podcastWebIQSearch(era), /Masked/);
  assert.equal(calls.length, 1);
  config.ai.webIQApiKey = 'webiq-test-placeholder';
  for (const status of [401, 403, 429, 503]) {
    context.fetch = async () => ({ ok: false, status });
    await assert.rejects(context.podcastWebIQSearch(era), new RegExp(`HTTP ${status}`));
  }
  context.fetch = async () => { throw new Error('Network failed'); };
  await assert.rejects(context.podcastWebIQSearch(era), /WebIQ bağlantısı/);
  context.fetch = async () => ({ ok: true, json: async () => { throw new SyntaxError('Bad JSON'); } });
  await assert.rejects(context.podcastWebIQSearch(era), /WebIQ geçerli bir JSON/);
  const controller = new AbortController(); controller.abort();
  context.fetch = () => assert.fail('No WebIQ request after cancellation');
  await assert.rejects(context.podcastWebIQSearch(era, controller.signal), { name: 'AbortError' });
});

test('podcast uses sourced headlines directly before fiction, image and same-endpoint Speech with a snapshot voice', async () => {
  const { context, input, calls, config } = podcastHarness();
  const stages = [];
  const result = await context.API.podcast.generate(input, { onStage: index => { stages.push(index); if (index === 2) config.ai.speechVoice = 'en-US-AvaMultilingualNeural'; } });
  assert.deepEqual(stages, [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(calls.map(call => call[0]), ['research', 'headlines', 'story', 'image', 'edit', 'edit', 'compose', 'compose', 'speech', 'speech', 'speech', 'video']);
  for (const call of calls.filter(call => call[0] === 'research')) {
    assert.equal(call[1], 'https://api.microsoft.ai/v3/search/web');
    assert.equal(call[2].headers['x-apikey'], config.ai.webIQApiKey);
    assert.ok(!Object.values(call[2].headers).includes(config.ai.apiKey));
    assert.match(JSON.parse(call[2].body).query, /^2004 Türkiye kültür sanat/);
    assert.ok(!JSON.stringify(call[2]).includes(input.memory), 'Personal memory must not be sent to public web research');
  }
  const speech = calls.find(call => call[0] === 'speech');
  assert.equal(speech[1], `${config.ai.endpoint}/tts/cognitiveservices/v1`);
  assert.equal(speech[2].headers['Ocp-Apim-Subscription-Key'], config.ai.apiKey);
  assert.match(speech[2].body, /xml:lang="tr-TR"/);
  assert.ok(speech[2].body.includes(podcastVoice));
  assert.equal(result.voice, podcastVoice);
  assert.equal(result.image, 'composed-image');
  const recording = calls.find(call => call[0] === 'video')[1];
  assert.equal(recording.brand.partnerName, 'SOCAR Türkiye');
  assert.ok(recording.scenes.every(scene => scene.image === 'generated-image'), 'The recorder must receive frames with no pre-applied signature');
  assert.match(result.scenes[0].text, /^Takvimler 2004/);
  assert.equal(result.scenes.length, 3);
  assert.deepEqual(Array.from(result.scenes, scene => scene.kind), ['context', 'memory', 'ending']);
  assert.equal(result.narration, result.scenes.map(scene => scene.text).join(' '));
  const newspaper = calls.find(call => call[0] === 'image');
  const edits = calls.filter(call => call[0] === 'edit');
  assert.deepEqual(newspaper.slice(2, 4), [896, 1120]);
  assert.equal(result.scenes[0].image, 'generated-image', 'Newspaper must not receive app-drawn typography or composition');
  for (const edit of edits) {
    assert.equal(edit[2].length, 1);
    assert.equal(await edit[2][0].text(), 'prepared-selfie');
    assert.doesNotMatch(edit[1], /Reference 2|selected snack/);
  }
  assert.match(newspaper[1], /Anılar Gazetesi/);
  assert.ok(newspaper[1].includes(result.featureHeadline));
  for (const fact of result.facts) {
    assert.ok(newspaper[1].includes(fact.text));
    assert.ok(!result.narration.includes(fact.text));
  }
  assert.equal(result.video.type, 'video/mp4');
  assert.equal(calls.filter(call => call[0] === 'speech').every(call => call[2].body.includes(podcastVoice)), true);
});

test('podcast reports step outputs as they are produced without exposing private inputs', async () => {
  const { context, input, config } = podcastHarness(), outputs = [];
  await context.API.podcast.generate(input, {
    onOutput: (index, data) => { outputs[index] = { ...outputs[index], ...data }; },
    onStage: index => {
      if (index === 1) assert.match(outputs[0].text, /Test archive/);
      if (index === 2) assert.match(outputs[1].text, /O gün kahramanımız/);
      if (index === 3) assert.equal(outputs[2].image, 'generated-image');
    },
  });
  assert.equal(JSON.parse(outputs[1].text).scenes.length, 3);
  assert.match(outputs[2].text, /Anılar Gazetesi/);
  assert.equal(outputs[3].image, 'composed-image');
  assert.equal(outputs[4].image, 'composed-image');
  assert.match(outputs[5].text, /Voice:/);
  assert.match(outputs[6].text, /video\/mp4/);
  const displayed = JSON.stringify(outputs);
  for (const privateValue of [input.photo, config.ai.apiKey, config.ai.webIQApiKey, 'currentAge', 'birthYear']) assert.ok(!displayed.includes(privateValue));
});

test('podcast starts all three image requests together and preserves scene order after out-of-order completion', async () => {
  const { context, input, calls } = podcastHarness(), pending = [], states = [];
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  stubPodcastImages(context, (_prompt, _references, signal) => new Promise(resolve => {
    pending.push({ resolve, signal });
    if (pending.length === 3) started();
  }));
  context.podcastComposeFrame = async raw => `composed:${raw}`;
  const generation = context.API.podcast.generate(input, { onStep: (index, state) => { states[index] = state; } });
  await ready;
  assert.deepEqual(states.slice(2), ['running', 'running', 'running']);
  assert.equal(calls.some(call => call[0] === 'speech'), false);
  pending[2].resolve('ending');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(states.slice(2), ['running', 'running', 'complete']);
  pending[1].resolve('memory');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.some(call => call[0] === 'speech'), false);
  pending[0].resolve('newspaper');
  const result = await generation;
  assert.deepEqual(Array.from(result.scenes, scene => scene.image), ['newspaper', 'composed:memory', 'composed:ending']);
  assert.deepEqual(states.slice(2), ['complete', 'complete', 'complete']);
});

test('parallel image failure aborts siblings and waits for settlement without late outputs or narration', async () => {
  const { context, input, calls, sessions } = podcastHarness(), pending = [], outputs = [], states = [];
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  stubPodcastImages(context, (_prompt, _references, signal) => new Promise((resolve, reject) => {
    pending.push({ resolve, reject, signal });
    if (pending.length === 3) started();
  }));
  const error = new Error('Image service rejected the scene');
  const generation = context.API.podcast.generate(input, {
    onStep: (index, state) => { states[index] = state; },
    onOutput: (index, data) => { outputs[index] = { ...outputs[index], ...data }; },
  });
  let settled = false;
  const rejection = assert.rejects(generation, received => received === error).then(() => { settled = true; });
  await ready;
  pending[1].reject(error);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(pending.every(request => request.signal.aborted), true);
  assert.equal(settled, false);
  assert.equal(sessions[0].disposed, false);
  pending[0].resolve('late-newspaper');
  pending[2].resolve('late-ending');
  await rejection;
  assert.deepEqual(states.slice(2), ['stopped', 'error', 'stopped']);
  assert.equal(outputs.slice(2).some(output => output?.image), false);
  assert.equal(calls.some(call => ['speech', 'video'].includes(call[0])), false);
  assert.equal(sessions[0].disposed, true);
});

test('user cancellation aborts all three running image requests', async () => {
  const { context, input, calls, sessions } = podcastHarness(), controller = new AbortController(), signals = [];
  let started;
  const ready = new Promise(resolve => { started = resolve; });
  stubPodcastImages(context, (_prompt, _references, signal) => new Promise((_resolve, reject) => {
    signals.push(signal);
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    if (signals.length === 3) started();
  }));
  const generation = context.API.podcast.generate(input, { signal: controller.signal });
  const rejection = assert.rejects(generation, { name: 'AbortError' });
  await ready;
  controller.abort();
  await rejection;
  assert.equal(signals.every(signal => signal.aborted), true);
  assert.equal(calls.some(call => ['speech', 'video'].includes(call[0])), false);
  assert.equal(sessions[0].disposed, true);
});

test('failed parallel podcast images retain the story, prior image and failed-step prompt without retries', async () => {
  const { context, input } = podcastHarness(), outputs = [];
  let edits = 0;
  stubPodcastImages(context, async () => {
    if (++edits === 2) throw new Error('Image service rejected the scene');
    return 'first-generated-image';
  });
  await assert.rejects(context.API.podcast.generate(input, {
    onOutput: (index, data) => { outputs[index] = { ...outputs[index], ...data }; },
  }), /rejected/);
  assert.equal(edits, 3);
  assert.match(outputs[1].text, /O gün kahramanımız/);
  assert.equal(outputs[2].image, 'first-generated-image');
  assert.match(outputs[3].text, /Create the personal memory/);
  assert.equal(outputs[3].image, undefined);
  assert.match(outputs[4].text, /Create the continuation/);
  assert.equal(outputs[4].image, undefined);
});

test('step details escape outputs and remember their expansion independently of the parent job', () => {
  const { context } = podcastHarness();
  const source = fs.readFileSync(path.join(__dirname, 'copilot', 'app.js'), 'utf8');
  context.svg = () => '<svg></svg>';
  vm.runInContext(source.slice(source.indexOf('  function timeline('), source.indexOf('  const jobLabel')) +
    source.slice(source.indexOf('  function rememberJobExpansion('), source.indexOf("  el('messages').addEventListener('toggle'")) +
    '\nglobalThis.jobUI = { timeline, rememberJobExpansion };', context);
  const job = { steps: ['Write the radio story', 'Create the newspaper frame'], step: 1, status: 'running', outputs: [{ text: '<script>unsafe</script>' }, { text: 'Prompt', image: 'output.png' }] };
  context.thread = { messages: [{ job }] };
  const html = context.jobUI.timeline(job, 0);
  assert.ok(html.includes('&lt;script&gt;unsafe&lt;/script&gt;'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('data-step="1"'));
  assert.ok(html.includes('src="output.png"'));
  const node = { isConnected: true, open: true, dataset: { jobIndex: '0', step: '1' }, matches: selector => selector === 'details[data-step]' };
  context.jobUI.rememberJobExpansion({ target: node });
  assert.equal(job.stepExpanded[1], true);
  assert.equal(job.expanded, undefined);
  assert.match(context.jobUI.timeline(job, 0), /data-step="1" open/);
  node.isConnected = false; node.open = false;
  context.jobUI.rememberJobExpansion({ target: node });
  assert.equal(job.stepExpanded[1], true, 'Detached re-render events must not collapse the step');
  node.isConnected = true; node.open = false;
  context.jobUI.rememberJobExpansion({ type: 'click', target: { closest: () => ({ parentElement: node }) } });
  assert.equal(job.stepExpanded[1], true, 'Record the native click before a progress update can replace the node');
});

test('parallel timeline steps show independent running, complete and failed states', () => {
  const { context } = podcastHarness();
  const source = fs.readFileSync(path.join(__dirname, 'copilot', 'app.js'), 'utf8');
  context.svg = name => `<svg data-icon="${name}"></svg>`;
  vm.runInContext(source.slice(source.indexOf('  function timeline('), source.indexOf('  const jobLabel')) +
    '\nglobalThis.renderTimeline = timeline;', context);
  const job = { steps: ['Newspaper', 'Memory', 'Ending'], step: 0, status: 'running', stepStates: ['running', 'running', 'running'] };
  assert.equal((context.renderTimeline(job, 0).match(/data-icon="loading"/g) || []).length, 3);
  job.stepStates[2] = 'complete';
  const progress = context.renderTimeline(job, 0);
  assert.equal((progress.match(/data-icon="loading"/g) || []).length, 2);
  assert.equal((progress.match(/data-icon="check"/g) || []).length, 1);
  job.status = 'error';
  job.step = 1;
  job.stepStates = ['stopped', 'error', 'complete'];
  const failed = context.renderTimeline(job, 0);
  assert.equal((failed.match(/data-icon="check"/g) || []).length, 1);
  assert.equal((failed.match(/data-icon="close"/g) || []).length, 1);
  assert.equal((failed.match(/data-icon="circle"/g) || []).length, 1);
  assert.ok(!failed.includes('data-icon="loading"'));
});

test('podcast stops before fiction and images when WebIQ returns a malformed response', async () => {
  const malformed = podcastHarness();
  malformed.context.fetch = async () => ({ ok: true, json: async () => ({}) });
  await assert.rejects(malformed.context.API.podcast.generate(malformed.input), /WebIQ/);
  assert.equal(malformed.calls.length, 0);
  const harness = podcastHarness();
  harness.context.Chat.json = async (...args) => args[3]?.json_schema?.name === 'period_headlines'
    ? { facts: [{ text: 'Haber', sourceIndex: 0 }] } : { title: 'a'.repeat(81), scene: 'Anı', visualDirection: 'Art' };
  await assert.rejects(harness.context.API.podcast.generate(harness.input), /Başlık/);
  assert.deepEqual(harness.calls.map(call => call[0]), ['research']);
});

test('political search results never reach headline selection and a politics-only period uses a fictional newspaper', async () => {
  const political = [
    { title: 'Günün kültürü', url: 'https://news.example.test/arsiv', content: 'Cumhurbaşkanı seçime ilişkin açıklama yaptı.' },
    { title: 'Etkinlik haberi', url: 'https://news.example.test/%73iyaset/etkinlik', content: 'Şehirde bir toplantı düzenlendi.' },
    { title: 'CHP parti kongresi', url: 'https://news.example.test/haber', content: 'Bir toplantı düzenlendi.' },
  ];
  const culture = { title: 'Kürtçe film gösterimi', url: 'https://arts.example.test/sinema', content: 'Festivalde bir Kürtçe film gösterildi.' };
  for (const safe of [[], [culture]]) {
    const { context, input, calls } = podcastHarness();
    const fetch = context.fetch;
    context.fetch = async (...args) => args[0] === 'https://api.microsoft.ai/v3/search/web'
      ? { ok: true, json: async () => ({ webResults: [...political, ...safe] }) } : fetch(...args);
    const result = await context.API.podcast.generate(input);
    const headlines = calls.find(call => call[0] === 'headlines');
    const newspaper = calls.find(call => call[0] === 'image')[1];
    if (safe.length) {
      assert.deepEqual(JSON.parse(headlines[2]).sources, safe);
      assert.equal(result.facts[0].url, culture.url);
      assert.ok(newspaper.includes(culture.content));
      assert.equal(context.podcastWebIQFacts({ facts: [{ text: 'CHP seçim sonuçlarını açıkladı.', sourceIndex: 0 }] }, safe).length, 0);
    } else {
      assert.equal(headlines, undefined);
      assert.equal(result.facts.length, 0);
      assert.match(newspaper, /There are no approved news headlines/);
      assert.match(result.scenes[0].text, /anı hikâyemiz başlıyor/);
    }
    assert.doesNotMatch(newspaper, /Cumhurbaşkanı|parti kongresi/);
    assert.equal(result.scenes.length, 3);
  }
});

test('newspaper prompt preserves the chosen date, two sourced headlines and the fictional energy feature', () => {
  const { context, input } = podcastHarness();
  const values = context.validatePodcastInput({ ...input, era: { id: 'custom', name: '23.04.2004' } });
  const facts = [{ text: 'İlk doğrulanmış haber.' }, { text: 'İkinci doğrulanmış haber.' }, { text: 'Üçüncü haber gönderilmemeli.' }];
  const prompt = context.podcastFramePrompt(0, { visualDirection: 'A period newspaper.' }, values, facts, 'Kıyıdaki Yolculuklar');
  assert.ok(prompt.includes('"23.04.2004"'));
  assert.ok(prompt.includes('"Anılar Gazetesi"'));
  assert.ok(prompt.includes(facts[0].text) && prompt.includes(facts[1].text));
  assert.ok(!prompt.includes(facts[2].text));
  assert.ok(prompt.includes('Kıyıdaki Yolculuklar'));
  assert.ok(!prompt.includes('added separately') && !prompt.includes('empty headline'));
  assert.match(prompt, /COMPLETE finished fictional newspaper/);
});

test('memory photo prompts follow the selected period and personal memory without a numerical age', () => {
  const { context, input } = podcastHarness();
  const currentYear = new Date().getFullYear();
  for (const [era, moment, memory, visualDirection] of [
    [{ id: 'custom', name: '1992' }, { id: 'flight' }, 'İlk uçuşumda pencereden bulutlara baktım', 'An airline terminal seen through period glazing.'],
    [{ id: '1990' }, { id: 'port' }, 'Ailemle limandaki vapuru izledim', 'Family on a harbor promenade and a distant ferry.'],
    [{ id: '2000' }, { id: 'work' }, 'İlk iş günümde malzeme sergisini gezdim', 'Colleagues viewing a public exhibition.'],
    [{ id: 'custom', name: '2004' }, { id: 'travel' }, 'Tren yolculuğunda arkadaşım yanımdaydı', 'Friends overlooking the railway landscape.'],
    [{ id: 'custom', name: '1995' }, { id: 'other', name: 'Üniversite mezuniyetim' }, 'Mezuniyet töreninde arkadaşlarımla kıyıda yürüdük', 'Graduates on a waterfront promenade.'],
  ]) {
    const values = context.validatePodcastInput({ ...input, era, moment, memory });
    const yearsAgo = currentYear - values.age.year;
    for (const index of [1, 2]) {
      const entry = { text: memory + '.', visualDirection: index === 1 ? visualDirection : visualDirection + ' A warm farewell.' };
      const prompt = context.podcastFramePrompt(index, entry, { ...values, memoryVisual: visualDirection }, [], '');
      assert.ok(prompt.includes(`An original ${values.age.year} sepia-toned vintage photograph from Turkey`));
      assert.ok(prompt.includes(`appearing as they looked ${yearsAgo} years ago from today`));
      assert.doesNotMatch(prompt, /\b(?:\d+[\s-]+years?[\s-]+old|(?:age|aged)\s+\d+)\b/i);
      assert.ok(prompt.includes(JSON.stringify(values.moment.name)));
      assert.ok(prompt.includes(JSON.stringify(memory)));
      assert.ok(prompt.includes(JSON.stringify(entry.visualDirection)));
      assert.match(prompt, /fully preserving their recognizable facial identity and features/);
      assert.match(prompt, /Integrate the energy setting in the background/);
      assert.doesNotMatch(prompt, /Reference 2|snack|wrapper/);
      if (index === 2) {
        assert.ok(prompt.includes(`Preceding memory description: ${JSON.stringify(visualDirection)}`));
        assert.match(prompt, /do not duplicate the previous pose/);
      } else assert.ok(!prompt.includes('Preceding memory description:'));
    }
  }
});

test('memory photo prompts handle this year and one year ago without forcing a younger present-day face', () => {
  const { context, input } = podcastHarness();
  const currentYear = new Date().getFullYear();
  const entry = { text: input.memory, visualDirection: 'Friends watching the ferry.' };
  for (const yearsAgo of [0, 1]) {
    const values = context.validatePodcastInput({ ...input, era: { id: 'custom', name: String(currentYear - yearsAgo) } });
    for (const index of [1, 2]) {
      const prompt = context.podcastFramePrompt(index, entry, { ...values, memoryVisual: entry.visualDirection }, [], '');
      if (yearsAgo) assert.match(prompt, /appearing as they looked 1 year ago from today/);
      else {
        assert.match(prompt, /appearing as they look today/);
        assert.doesNotMatch(prompt, /younger version|0 years ago/);
      }
    }
  }
});

test('an approved period scene is the first newspaper reference and second in the portraits', async () => {
  const { context, input, calls } = podcastHarness();
  context.withSceneReference('approved-harbor');
  await context.API.podcast.generate(input);
  assert.equal(calls.find(call => call[0] === 'image'), undefined);
  const edits = calls.filter(call => call[0] === 'edit');
  for (const [index, edit] of edits.entries()) {
    const refs = await Promise.all(Array.from(edit[2], blob => blob.text()));
    assert.deepEqual(refs, index ? ['prepared-selfie', 'approved-scene'] : ['approved-scene']);
    assert.match(edit[1], index ? /Reference 2 is an approved non-person scene/ : /Reference 1 is an approved non-person scene/);
  }
});

test('a missing feature title or unavailable approved scene stops before image generation', async () => {
  const missingCopy = podcastHarness();
  const copy = await missingCopy.context.Chat.json('', '');
  delete copy.featureHeadline;
  missingCopy.calls.length = 0;
  missingCopy.context.Chat.json = async (...args) => args[3]?.json_schema?.name === 'period_headlines' ? { facts: [{ text: 'Haber', sourceIndex: 0 }] } : copy;
  await assert.rejects(missingCopy.context.API.podcast.generate(missingCopy.input), /Enerji köşesi başlığı/);
  assert.equal(missingCopy.calls.some(call => ['image', 'edit'].includes(call[0])), false);
  assert.equal(missingCopy.sessions.every(session => session.disposed), true);
  const missingImage = podcastHarness();
  missingImage.context.withSceneReference('approved-harbor');
  missingImage.context.prepareStudioReference = async () => { throw new Error('Sahne görseli yüklenemedi'); };
  await assert.rejects(missingImage.context.API.podcast.generate(missingImage.input), /Sahne görseli/);
  assert.equal(missingImage.calls.some(call => ['image', 'edit'].includes(call[0])), false);
  assert.equal(missingImage.sessions.every(session => session.disposed), true);
});

test('podcast photos have visible pan and alternating zoom without jitter, uncovered edges or reduced-motion movement', () => {
  let reduced = false, rectangle;
  const video = vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'podcast-video.js'), 'utf8') + '\nPodcastVideo;', {
    window: { matchMedia: () => ({ matches: reduced }) },
  });
  const canvas = { width: 720, height: 900, getContext: () => ({
    save() {}, restore() {}, drawImage(_picture, ...rect) { rectangle = rect; },
  }) };
  for (const index of [0, 1, 2]) {
    const positions = [];
    for (let frame = 0; frame <= 9 * 24; frame++) {
      video.drawFrame(canvas, {}, frame / 24, undefined, 9, index);
      positions.push(rectangle);
      const [x, y, width, height] = rectangle;
      assert.ok(x <= 0 && y <= 0 && x + width >= 720 && y + height >= 900);
      if (frame) assert.ok(rectangle.every((value, axis) => Math.abs(value - positions[frame - 1][axis]) < 1), 'Adjacent frames must move smoothly, not shake');
    }
    const widths = positions.map(rect => rect[2]);
    assert.ok(index % 2 ? widths.at(-1) < widths[0] : widths.at(-1) > widths[0]);
    assert.ok(widths.every((value, frame) => frame === 0 || (index % 2 ? value <= widths[frame - 1] : value >= widths[frame - 1])));
    assert.ok(Math.abs(widths.at(-1) - widths[0]) >= canvas.width * .1, 'Zoom must change image size by at least 10%');
    const center = rect => rect[0] + rect[2] / 2;
    assert.ok(Math.abs(center(positions.at(-1)) - center(positions[0])) >= canvas.width * .05, 'Pan must move image center by at least 5% of frame width');
  }
  reduced = true;
  for (const time of [0, 9, 18]) {
    video.drawFrame(canvas, {}, time, undefined, 18, 1);
    assert.deepEqual(rectangle, [0, 0, 720, 900]);
  }
});

test('podcast timeline holds the newspaper for 8–10 seconds and two memory frames for 15–20 seconds without cutting speech', () => {
  const video = vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'podcast-video.js'), 'utf8') + '\nPodcastVideo;');
  for (const durations of [[2, 2, 2], [8, 7, 8], [9.5, 9.2, 9.4], [10, 10, 9.84]]) {
    const timeline = video.timeline(durations), newspaper = timeline.starts[1], memory = timeline.duration - newspaper;
    assert.ok(newspaper >= 8 && newspaper <= 10);
    assert.ok(memory >= 15 && memory <= 20);
    assert.ok(durations[0] <= newspaper);
    assert.ok(timeline.starts[1] + durations[1] <= timeline.starts[2]);
    assert.ok(timeline.starts[2] + durations[2] <= timeline.duration + 1e-9);
  }
  for (const durations of [[], [0, 1, 1], [NaN, 1, 1]]) assert.throws(() => video.timeline(durations), /geçerli/);
  assert.throws(() => video.timeline([10.1, 7, 8]), /10 saniyeyi/);
  assert.throws(() => video.timeline([8, 10, 10]), /20 saniyeyi/);
});

test('Time Travel waits for the tab and restarts only a recording interrupted by visibility loss', async () => {
  const document = Object.assign(new EventTarget(), { hidden: true, createElement: () => ({ toDataURL: () => 'poster' }) });
  const setHidden = hidden => { document.hidden = hidden; document.dispatchEvent(new Event('visibilitychange')); };
  const attempts = [];
  let decoded = 0, mixed = 0;
  const video = vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'podcast-video.js'), 'utf8') + '\nPodcastVideo;', {
    document, AbortController, AbortSignal, atob, loadImage: async source => source,
    PodcastMusic: { mix() { mixed++; } },
  });
  video.drawFrame = () => {};
  video.validate = async blob => blob;
  video.record = ({ signal, buffer, pictures }) => {
    const pending = Promise.withResolvers();
    signal.addEventListener('abort', () => pending.reject(signal.reason), { once: true });
    attempts.push({ signal, buffer, pictures, resolve: pending.resolve });
    return pending.promise;
  };
  const controller = new AbortController();
  const scenes = ['context', 'memory', 'ending'].map(kind => ({ kind, image: kind, audio: 'data:audio/wav;base64,AQ==' }));
  const session = { ready: Promise.resolve(), context: {
    state: 'running', sampleRate: 100,
    async decodeAudioData() { decoded++; return { duration: 1, getChannelData: () => new Float32Array(100) }; },
    createBuffer: (_channels, length, rate) => ({ duration: length / rate, copyToChannel() {} }),
  } };
  const options = { scenes, music: new ArrayBuffer(1), session, signal: controller.signal };
  const rendering = video.render(options);
  const settle = () => new Promise(setImmediate);
  await settle();
  assert.equal(attempts.length, 0);
  setHidden(false);
  await settle();
  assert.equal(attempts.length, 1);
  setHidden(true);
  await settle();
  assert.equal(attempts[0].signal.aborted, true);
  assert.equal(controller.signal.aborted, false, 'A hidden tab does not cancel the generation');
  assert.equal(attempts.length, 1);
  setHidden(false);
  await settle();
  assert.equal(attempts.length, 2);
  assert.equal(attempts[1].buffer, attempts[0].buffer);
  assert.equal(attempts[1].pictures, attempts[0].pictures);
  const blob = new Blob(['fixture video'], { type: 'video/webm' });
  attempts[1].resolve(blob);
  assert.equal((await rendering).video, blob);
  assert.equal(decoded, 4);
  assert.equal(mixed, 1);

  setHidden(true);
  const cancelled = assert.rejects(video.render(options), { name: 'AbortError' });
  await settle();
  controller.abort();
  await cancelled;
  setHidden(false);
  await settle();
  assert.equal(attempts.length, 2, 'Cancel while waiting must not start another recording');
});

test('podcast accepts one encyclopedic headline without a strict verification pass and searches the whole decade', async () => {
  const response = { webResults: [{ title: 'Dönem özeti', url: 'https://tr.wikipedia.org/wiki/Test', content: 'Önemli bir kültür etkinliği düzenlendi.' }] };
  const { context, input, calls } = podcastHarness();
  const original = context.fetch;
  context.fetch = async (...args) => args[0] === 'https://api.microsoft.ai/v3/search/web'
    ? (calls.push(['research', ...args]), { ok: true, json: async () => response }) : original(...args);
  const result = await context.API.podcast.generate({ ...input, era: { id: '1990' } });
  const searches = calls.filter(call => call[0] === 'research');
  assert.equal(searches.length, 1);
  assert.match(JSON.parse(searches[0][2].body).query, /1990-1999/);
  assert.equal(calls.filter(call => call[0] === 'headlines').length, 1);
  assert.equal(result.facts.length, 1);
  assert.equal(result.facts[0].url, response.webResults[0].url);
  assert.equal(result.facts[0].text, 'Önemli bir kültür etkinliği düzenlendi.');
  assert.ok(calls.find(call => call[0] === 'image')[1].includes(result.facts[0].text));
  assert.equal(result.scenes.length, 3);
  assert.equal(result.video.type, 'video/mp4');
});

test('podcast custom dates keep the selected year and cutoff in the single research request', async () => {
  const { context, input, calls } = podcastHarness();
  await context.API.podcast.generate({ ...input, era: { id: 'custom', name: '23.04.2004' } });
  const searches = calls.filter(call => call[0] === 'research');
  assert.equal(searches.length, 1);
  assert.match(JSON.parse(searches[0][2].body).query, /^23 Nisan 2004 Türkiye kültür sanat/);
  assert.equal(JSON.parse(calls.find(call => call[0] === 'headlines')[2]).before, '2004-04-23');
});

test('podcast Speech escapes SSML and surfaces service and malformed-audio errors', async () => {
  const { context, calls } = podcastHarness();
  await context.podcastAudio('<anı & "dün">');
  assert.match(calls[0][2].body, /&lt;anı &amp; &quot;dün&quot;&gt;/);
  context.fetch = async () => new Response('Denied', { status: 403 });
  await assert.rejects(context.podcastAudio('Anı'), /HTTP 403/);
  context.fetch = async () => new Response('Not audio', { headers: { 'content-type': 'audio/mpeg' } });
  await assert.rejects(context.podcastAudio('Anı'), /MP3/);
  context.fetch = async () => { throw new Error('Network failure'); };
  await assert.rejects(context.podcastAudio('Anı'), /Ses servisine bağlanılamadı/);
});

test('podcast cancellation at every stage prevents later requests and successful results', async () => {
  for (const cancelAt of [0, 1, 2, 3, 4, 5, 6]) {
    const { context, input, calls, sessions } = podcastHarness();
    const controller = new AbortController();
    await assert.rejects(context.API.podcast.generate(input, { signal: controller.signal, onStage: index => { if (index === cancelAt) controller.abort(); } }), /abort/i);
    assert.equal(calls.filter(call => call[0] === 'speech').length, cancelAt === 6 ? 3 : 0);
    assert.equal(calls.filter(call => ['image', 'edit'].includes(call[0])).length, cancelAt <= 2 ? 0 : 3);
    assert.equal(sessions.every(session => session.disposed), true);
  }
});

test('podcast Demo reads the saved video, rejects malformed metadata and honors cancellation', async () => {
  const { context, input, calls, sample } = podcastHarness();
  const copy = await context.Chat.json('', '');
  const theater = context.podcastTheater(copy, context.validatePodcastInput(input));
  Object.assign(sample, { format: 'radio-theater-v1', narration: theater.narration, scene: theater.scenes.slice(1).map(scene => scene.text).join(' '),
    scenes: theater.scenes.map((scene, index) => ({ ...scene, image: `samples/podcast/${['radio-context', 'radio-memory', 'radio-ending'][index]}.jpg` })) });
  calls.length = 0;
  context.API.live = false;
  const result = await context.API.podcast.generate(input);
  assert.equal(result.demo, true);
  assert.equal(result.image, 'saved-image');
  assert.equal(result.narration, sample.narration);
  assert.equal(calls.length, 0);
  sample.facts.push({ url: 'javascript:bad', text: 'Bir haber', title: 'Kaynak' });
  await assert.rejects(context.API.podcast.generate(input), /kaynak/);
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(context.API.podcast.generate(input, { signal: controller.signal }), /abort/i);
});

test('legacy Demo is explicitly unavailable rather than passed off as a new selfie theater', async () => {
  const { context, sample, input } = podcastHarness();
  context.API.live = false; delete sample.format;
  await assert.rejects(context.API.podcast.estimateAge(input.photo), /henüz hazır değil/);
  await assert.rejects(context.API.podcast.sample(), /üç sahne/);
});

test('current registered Demo loads matching narration without spoken visual continuity directions', async () => {
  const selected = vm.runInNewContext(sampleSource + '\nsampleFor("podcast");');
  const { context } = podcastHarness({
    sampleFor: () => selected,
    SavedSamples: {
      response: async file => {
        const bytes = fs.readFileSync(path.join(__dirname, ...file.split('/')));
        return { json: async () => JSON.parse(bytes.toString('utf8')), blob: async () => new Blob([bytes], { type: file.endsWith('.jpg') ? 'image/jpeg' : 'video/mp4' }) };
      },
      image: async () => 'saved-image',
    },
  });
  const result = await context.API.podcast.sample();
  assert.equal(result.narration, result.scenes.map(scene => scene.text).join(' '));
  assert.equal(result.scene, result.scenes.slice(1).map(scene => scene.text).join(' '));
  assert.doesNotMatch(result.narration, /aynı (?:arkadaşlar|montlar|kıyafetler|merdiven boşluğunda)/iu);
  assert.match(result.scenes[2].text, /yolculuğun sesi ve ışığı/);
  assert.doesNotMatch(result.narration, /gofret|çikolata|atıştırmalık/iu);
  assert.ok(result.sceneStartTimes[1] >= 8 && result.sceneStartTimes[1] <= 10);
  assert.ok(result.videoDuration - result.sceneStartTimes[1] >= 15 && result.videoDuration - result.sceneStartTimes[1] <= 20);
  for (const fact of result.facts) assert.ok(!result.narration.includes(fact.text));
});

test('image policy refusal remains an explicit failure, not a replacement image', async () => {
  const response = new Response(JSON.stringify({ error: { code: 'content_safety_violation', message: 'Output content violated safety policies.' } }), { status: 400, headers: { 'content-type': 'application/json' } });
  const context = vm.createContext({ response });
  vm.runInContext(sourceBetween('const MAI =', 'const Chat ='), context);
  await assert.rejects(vm.runInContext('MAI.parse(response)', context), /content_safety_violation/);
});

test('MAI reports recognized 400 reasons without exposing raw service messages', async () => {
  const context = vm.createContext({});
  vm.runInContext(sourceBetween('const MAI =', 'const Chat ='), context);
  for (const [body, hint] of [
    [{ error: { code: 'InvalidImageDimensions', message: 'private-test-detail' } }, /referans görselin biçimini, boyutunu/],
    [{ error: { code: 'BadRequest', message: 'Only 1 to 5 image files are supported (private-test-detail)' } }, /biçimini, boyutunu veya sayısını/],
    [{ error: { code: 'DeploymentNotFound', message: 'private-test-detail' } }, /tam dağıtım adını/],
    [{ error: { code: 'UnrecognizedError', message: 'private-test-detail' } }, /destekleyen dağıtımın tam adını/],
    ['{"private-test-detail":', /destekleyen dağıtımın tam adını/],
  ]) {
    context.response = new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status: 400, headers: { 'content-type': 'application/problem+json; charset=utf-8' },
    });
    await assert.rejects(vm.runInContext('MAI.parse(response)', context), error =>
      error.message.includes('(400)') && hint.test(error.message) && !error.message.includes('private-test-detail'));
  }
});

test('MAI edits send the configured deployment and distinguish deployment-not-found from a generic 404', async () => {
  const endpoint = 'https://resource.example.test';
  const deployment = 'custom-image-deployment';
  const requests = [];
  let response = Response.json({ error: { code: 'DeploymentNotFound', message: 'private-test-detail' } }, { status: 404 });
  const context = vm.createContext({
    FormData, Blob, AbortSignal,
    CONFIG: { ai: { endpoint, imageDeployment: deployment, apiKey: 'fixture-only' } },
    fetch: async (url, options) => { requests.push({ url, options }); return response; },
  });
  vm.runInContext(sourceBetween('const MAI =', 'const Chat ='), context);
  const edit = () => vm.runInContext(`MAI.edit('A sample image edit', [new Blob(['sample'], { type: 'image/png' })])`, context);
  await assert.rejects(edit(), error =>
    /\(404\).*görsel dağıtımını bulamadı/.test(error.message) && !error.message.includes('private-test-detail'));
  assert.equal(requests[0].url, `${endpoint}/mai/v1/images/edits`);
  assert.equal(requests[0].options.body.get('model'), deployment);
  assert.equal(requests[0].options.body.getAll('image').length, 1);
  response = new Response('private-test-detail', { status: 404 });
  await assert.rejects(edit(), error =>
    /\(404\).*görsel uç noktasını veya dağıtımı/.test(error.message) && !error.message.includes('private-test-detail'));
  assert.equal(requests.length, 2, 'A failed request does not retry or select another deployment');
});

function imageEditHarness(fetch, overrides = {}) {
  const context = vm.createContext({
    FormData, Blob, AbortSignal, setTimeout, clearTimeout, fetch,
    CONFIG: { ai: { endpoint: 'https://resource.example.test', imageDeployment: 'test-image', apiKey: 'fixture-only' } },
    ...overrides,
  });
  const mai = vm.runInContext(sourceBetween('const MAI =', 'const Chat =') + '\nMAI;', context);
  return (signal, retryThrottled = true, preparePhoto = false, onConnectionReady) =>
    mai.edit('Synthetic portrait', [new Blob(['sample'], { type: 'image/png' })], signal, { retryThrottled, preparePhoto, onConnectionReady });
}

test('MAI checks the direct photo connection before each edit without sending the key or image', async () => {
  const calls = [], order = [];
  const edit = imageEditHarness(async (url, options) => {
    calls.push({ url, options });
    order.push(options.method);
    return options.method === 'HEAD' ? new Response(null, { status: 405 }) : Response.json({ data: [{ b64_json: 'c2FtcGxl' }] });
  });
  const generate = () => edit(undefined, false, true, () => order.push('ready'));
  assert.equal(await generate(), 'data:image/png;base64,c2FtcGxl');
  await generate();
  assert.deepEqual(order, ['HEAD', 'ready', 'POST', 'HEAD', 'ready', 'POST']);
  for (const { url, options } of calls) {
    assert.equal(url, 'https://resource.example.test/mai/v1/images/edits');
    assert.equal(options.credentials, 'omit');
    if (options.method === 'HEAD') {
      assert.equal(options.mode, 'no-cors');
      assert.equal(options.referrerPolicy, 'no-referrer');
      assert.equal(options.headers, undefined);
      assert.equal(options.body, undefined);
    } else {
      assert.equal(options.headers['api-key'], 'fixture-only');
      assert.equal(options.body.getAll('image').length, 1);
      assert.notEqual(options.mode, 'no-cors', 'Production still uses normal CORS');
    }
  }
});

test('MAI waits through the observed reconnect delay and does not repeat an ambiguous photo POST', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const deadlines = [];
  const methods = [];
  let ready = false;
  const edit = imageEditHarness(async (_url, { method }) => {
    methods.push(method);
    if (ready && method === 'HEAD') return new Response(null, { status: 405 });
    throw new TypeError('synthetic disconnected transport');
  }, { AbortSignal: { any: AbortSignal.any, timeout: ms => { deadlines.push(ms); return new AbortController().signal; } } });
  const result = assert.rejects(edit(undefined, true, true), /Üretimin başlayıp başlamadığı doğrulanamadı/);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  await flush();
  for (let i = 0; i < 15; i++) {
    t.mock.timers.tick(2_000);
    await flush();
  }
  assert.equal(methods.length, 16);
  assert.ok(methods.every(method => method === 'HEAD'));
  assert.equal(deadlines[0], 45_000, 'Connection recovery has its own bounded budget');
  ready = true;
  t.mock.timers.tick(2_000);
  await result;
  assert.deepEqual(methods.slice(-2), ['HEAD', 'POST']);
  assert.equal(methods.filter(method => method === 'POST').length, 1);
  assert.equal(deadlines.at(-1), 180_000, 'The production timeout starts after reconnecting');
});

test('MAI stops waiting without sending a photo when reconnecting times out or is cancelled', async () => {
  const deadline = new AbortController();
  const methods = [];
  const edit = imageEditHarness(async (_url, { method }) => {
    methods.push(method);
    throw new TypeError('synthetic disconnected transport');
  }, { AbortSignal: { any: AbortSignal.any, timeout: ms => ms === 45_000 ? deadline.signal : new AbortController().signal } });
  const controller = new AbortController();
  const cancelled = assert.rejects(edit(controller.signal, true, true), { name: 'AbortError' });
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  await cancelled;
  const expired = assert.rejects(edit(undefined, true, true), /45 saniye.*Fotoğraf gönderilmedi/);
  await new Promise(resolve => setImmediate(resolve));
  deadline.abort(new DOMException('Synthetic timeout', 'TimeoutError'));
  await expired;
  assert.deepEqual(methods, ['HEAD', 'HEAD']);
});

test('MAI sends no connection or production request while the browser remains offline', async () => {
  const deadline = new AbortController();
  const edit = imageEditHarness(async () => {
    assert.fail('No network data should be sent while offline');
  }, { navigator: { onLine: false }, AbortSignal: { timeout: () => deadline.signal } });
  const result = assert.rejects(edit(undefined, true, true), /Fotoğraf gönderilmedi/);
  deadline.abort(new DOMException('Synthetic timeout', 'TimeoutError'));
  await result;
});

test('MAI retries an explicitly throttled portrait once after the server delay and cancels the wait on stop', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const attempts = [];
  const throttled = () => new Response(null, { status: 429, headers: { 'Retry-After': '1' } });
  const edit = imageEditHarness(async (_url, options) => {
    attempts.push(options);
    return throttled();
  });
  const failed = assert.rejects(edit(), /429.*istek sınırına/);
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(999);
  assert.equal(attempts.length, 1);
  t.mock.timers.tick(1);
  await failed;
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].body, attempts[1].body, 'The same reference payload is retried once');
  const controller = new AbortController();
  const cancelled = assert.rejects(edit(controller.signal), { name: 'AbortError' });
  await new Promise(resolve => setImmediate(resolve));
  controller.abort();
  await cancelled;
  t.mock.timers.tick(1000);
  assert.equal(attempts.length, 3, 'Cancellation prevents the pending retry');
  let resumed = 0;
  const recover = imageEditHarness(async () => ++resumed === 1
    ? new Response(null, { status: 429, headers: { 'retry-after-ms': '250' } })
    : Response.json({ data: [{ b64_json: 'c2FtcGxl' }] }));
  const result = recover();
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(250);
  assert.equal(await result, 'data:image/png;base64,c2FtcGxl');
  assert.equal(resumed, 2);
});

test('MAI does not automatically resubmit ambiguous failures or throttling without a short valid delay', async () => {
  for (const [result, message] of [
    [() => { throw new TypeError('sensitive-fixture'); }, /bağlantısı kurulamadı/],
    [() => new Response(null, { status: 429 }), /429.*istek sınırına/],
    [() => new Response(null, { status: 429, headers: { 'Retry-After': '60' } }), /429.*istek sınırına/],
    [() => new Response(null, { status: 503 }), /503.*geçici/],
    [() => new Response('sensitive-fixture'), /geçerli bir görsel yanıtı/],
  ]) {
    let attempts = 0;
    const edit = imageEditHarness(async () => { attempts++; return result(); });
    await assert.rejects(edit(), error => message.test(error.message) && !error.message.includes('sensitive-fixture'));
    assert.equal(attempts, 1);
  }
  const offline = imageEditHarness(async () => { throw new TypeError('Connection failed'); }, { navigator: { onLine: false } });
  await assert.rejects(offline(), /İnternet bağlantısı kesildi/);
});

test('MAI applies the image deadline during both the upload and response body', async () => {
  for (const bodyReceived of [false, true]) {
    const deadline = new AbortController();
    const waiting = Promise.withResolvers();
    let budget, attempts = 0;
    const edit = imageEditHarness(async (_url, { signal }) => {
      attempts++;
      const read = () => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(new DOMException('Read interrupted', 'AbortError')), { once: true });
        waiting.resolve();
      });
      return bodyReceived ? { ok: true, status: 200, json: read } : read();
    }, { AbortSignal: { timeout: ms => { budget = ms; return deadline.signal; } } });
    const failed = assert.rejects(edit(), /3 dakika.*zaman aşımı/);
    await waiting.promise;
    assert.equal(budget, 180_000);
    deadline.abort(new DOMException('Synthetic timeout', 'TimeoutError'));
    await failed;
    assert.equal(attempts, 1);
  }
});

function loadOperatorVault(localStorage, isSecureContext = true) {
  const lifecycle = {};
  const window = { isSecureContext, addEventListener: (type, callback) => { lifecycle[type] = callback; } };
  window.parent = window;
  const context = vm.createContext({ window, localStorage });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'operator-vault.js'), 'utf8'), context);
  return { vault: context.OperatorVault, lifecycle };
}

test('the fixed launch PIN gates saving while credentials stay in memory across applies', () => {
  const pin = '2760';
  const preferences = { endpoint: 'https://foundry.example.test', imageModel: 'test-image' };
  const connection = { ...preferences, key: 'foundry-fixture', webIQKey: 'search-fixture', blobSas: 'share-fixture' };
  let record = null;
  const storage = { getItem: () => record, setItem: (_key, value) => { record = value; } };
  let { vault, lifecycle } = loadOperatorVault(storage);
  assert.equal(vault.read(), null);
  assert.throws(() => loadOperatorVault(storage, false).vault.save(connection, pin), /HTTPS veya localhost/);
  assert.throws(() => vault.save(connection), /kilitli/);
  for (const invalid of ['123', '12345', '12a4', Number(pin), pin + '\n']) {
    assert.throws(() => vault.save(connection, invalid), /Dört haneli/);
  }
  assert.throws(() => vault.save(connection, '0000'), /PIN yanlış/);
  assert.equal(record, null);
  vault.save(connection, pin);
  assert.deepEqual({ ...vault.read() }, connection);
  const { format, ...stored } = JSON.parse(record);
  assert.deepEqual(stored, preferences);
  const updated = { ...connection, blobSas: '' };
  assert.throws(() => vault.save(updated, '0000'), /PIN yanlış/);
  assert.deepEqual({ ...vault.read() }, connection);
  vault.save(updated, pin);
  assert.deepEqual({ ...vault.read() }, updated);
  lifecycle.pagehide();
  assert.equal(vault.read(), null);
  ({ vault } = loadOperatorVault(storage));
  assert.equal(vault.read(), null);
  assert.deepEqual({ ...vault.readPreferences() }, preferences);
  assert.throws(() => vault.save(updated), /kilitli/);
  vault.save(updated, pin);
  assert.deepEqual({ ...vault.read() }, updated);
});

test('a confirmed launch replaces legacy password or custom PIN records without restoring them', () => {
  const preferences = { endpoint: 'https://foundry.example.test', imageModel: 'test-image' };
  for (const legacy of ['kiosk-vault-v1', 'kiosk-vault-pin-v2']) {
    let record = JSON.stringify({ format: legacy, encrypted: 'legacy-record' });
    const storage = { getItem: () => record, setItem: (_key, value) => { record = value; } };
    const { vault } = loadOperatorVault(storage);
    assert.deepEqual({ ...vault.readPreferences() }, {});
    assert.equal(vault.read(), null);
    vault.save(preferences, '2760');
    assert.doesNotMatch(record, /legacy-record|2760/);
    assert.deepEqual({ ...vault.readPreferences() }, preferences);
  }
});

test('a fresh Settings visit requires the fixed PIN only after a connection has been applied', () => {
  let record = null, submitPin, selectedTab;
  const { vault, lifecycle } = loadOperatorVault({
    getItem: () => record,
    setItem: (_key, value) => { record = value; },
  });
  const dialog = () => ({
    open: false, showModal() { this.open = true; }, close() { this.open = false; },
  });
  const input = { value: '', select() {} };
  const key = { value: '' };
  const controls = {
    settings: dialog(), settingsLock: dialog(), settingsPin: input,
    settingsLockTitle: {}, settingsLockHelp: {}, settingsPinSubmit: {}, settingsLockStatus: {}, voiceModel: {},
    settingsPinForm: {
      reset() { input.value = ''; },
      addEventListener(_type, handler) { submitPin = handler; },
    },
    connection: {
      elements: { voice: {}, blobSas: {}, key },
      reset() { key.value = ''; },
    },
  };
  const app = fs.readFileSync(path.join(__dirname, 'copilot', 'app.js'), 'utf8');
  const section = (start, end) => app.slice(app.indexOf(start), app.indexOf(end, app.indexOf(start)));
  const context = vm.createContext({
    el: name => controls[name], OperatorVault: vault, CONFIG: { ai: { speechVoice: podcastVoice } },
    selectSettingsTab: tab => { selectedTab = tab; }, syncSettingsControls() {}, uiError: error => error.message,
    FoundrySettings: { loadSaved: form => { form.elements.key.value = vault.read()?.key || ''; } },
  });
  vm.runInContext('let pinRequest = null;\n' +
    section('  function closeSettingsPin()', '  function closeSettings(launch') +
    section('  function requestSettingsPin(', '  async function saveConnection(') +
    section('  function openSettings(', '  async function changeConnection('), context);
  const answer = pin => { input.value = pin; submitPin({ preventDefault() {} }); };

  context.openSettings();
  assert.equal(controls.settings.open, true);
  assert.equal(controls.settingsLock.open, false);
  controls.settings.close();
  vault.save({ key: 'in-memory-fixture' }, '2760');

  context.openSettings('connections');
  assert.equal(controls.settingsLock.open, true);
  assert.equal(controls.settings.open, false);
  assert.equal(key.value, '');
  answer('0000');
  assert.equal(controls.settingsLock.open, true);
  assert.equal(controls.settings.open, false);
  answer('2760');
  assert.equal(controls.settings.open, true);
  assert.equal(selectedTab, 'connections');
  assert.equal(key.value, 'in-memory-fixture');

  controls.settings.close();
  context.openSettings();
  assert.equal(controls.settingsLock.open, true);
  lifecycle.pagehide();
  context.closeSettingsPin();
  context.openSettings();
  assert.equal(controls.settingsLock.open, false);
  assert.equal(controls.settings.open, true);
  assert.equal(key.value, '');
});

test('saving narrator voice preserves shared credentials and rejects invalid names and storage failures', async () => {
  const saved = { endpoint: 'https://test.services.ai.azure.com', key: 'test-placeholder', webIQKey: 'webiq-test-placeholder', imageModel: 'image', labModel: 'text' };
  let record = JSON.stringify(saved);
  const config = { ai: { speechVoice: podcastVoice } };
  const storage = { getItem: () => record, setItem: (_key, value) => { record = value; } };
  const context = vm.createContext({ CONFIG: config, OperatorVault: {
    read: () => JSON.parse(record), save: values => storage.setItem('test', JSON.stringify(values)),
  } });
  vm.runInContext(sourceBetween('const FoundrySettings =', 'function boot()') + '\nglobalThis.foundry = FoundrySettings;', context);
  await context.foundry.saveVoice('en-US-AvaMultilingualNeural');
  assert.deepEqual(JSON.parse(record), { ...saved, voice: 'en-US-AvaMultilingualNeural' });
  assert.equal(config.ai.speechVoice, 'en-US-AvaMultilingualNeural');
  await assert.rejects(context.foundry.saveVoice('<voice>'), /Speech/);
  storage.setItem = () => { throw new Error('Storage full'); };
  await assert.rejects(context.foundry.saveVoice(podcastVoice));
  assert.equal(config.ai.speechVoice, 'en-US-AvaMultilingualNeural');
});

test('preferred interface persists independently of mode and connection settings', () => {
  const stored = new Map(), storage = {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  };
  const load = () => {
    const context = vm.createContext({ localStorage: storage, OperatorVault: { storageKey: 'mai-kiosk-foundry' } });
    vm.runInContext(sourceBetween('const FoundrySettings =', 'function chooseConnection(') + '\nglobalThis.settings = FoundrySettings;', context);
    return context.settings;
  };
  assert.equal(load().loadInterface(), 'copilot');
  stored.set('mai-kiosk-mode', 'live');
  stored.set('mai-kiosk-foundry', '{"key":"test-placeholder"}');
  load().saveInterface('kiosk');
  assert.equal(load().loadInterface(), 'kiosk');
  assert.equal(stored.get('mai-kiosk-mode'), 'live');
  assert.equal(stored.get('mai-kiosk-foundry'), '{"key":"test-placeholder"}');
  assert.throws(() => load().saveInterface('invalid'), /Geçersiz/);
  storage.setItem = () => { throw new Error('Storage blocked'); };
  assert.throws(() => load().saveInterface('copilot'), /Storage blocked/);
  assert.equal(load().loadInterface(), 'kiosk');
});

test('Demo Mode preference survives reloads independently of saved credentials', () => {
  const stored = new Map(), storage = {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  };
  const load = () => {
    const context = vm.createContext({ localStorage: storage, OperatorVault: { storageKey: 'mai-kiosk-foundry' } });
    vm.runInContext(sourceBetween('const FoundrySettings =', 'function chooseConnection(') + '\nglobalThis.settings = FoundrySettings;', context);
    return context.settings;
  };
  const settings = load();
  assert.equal(settings.loadMode(), null);
  settings.saveMode('live');
  assert.equal(load().loadMode(), 'live');
  stored.set(settings.storageKey, '{"key":"test-placeholder"}');
  settings.saveMode('mock');
  assert.equal(load().loadMode(), 'mock');
  assert.equal(stored.get(settings.storageKey), '{"key":"test-placeholder"}');
  assert.throws(() => settings.saveMode('invalid'), /geçersiz/);
  storage.setItem = () => { throw new Error('Storage blocked'); };
  assert.throws(() => settings.saveMode('live'), /Storage blocked/);
  assert.equal(load().loadMode(), 'mock');
});

test('podcast video players use managed media URLs and release them exactly once when the view closes', () => {
  const { context } = podcastHarness();
  let paused = 0, loaded = 0, removed = 0, disposed;
  const revoked = [];
  context.URL.createObjectURL = blob => { assert.equal(blob.type, 'video/mp4'); return 'blob:test-podcast'; };
  context.URL.revokeObjectURL = url => revoked.push(url);
  const audio = { addEventListener() {}, removeEventListener() {}, pause() { paused++; }, load() { loaded++; }, removeAttribute() { removed++; } };
  const root = { querySelector: selector => selector === 'video' ? audio : null };
  context.mountPodcastMedia(root, { cleanup: fn => { disposed = fn; } }, { video: new Blob(['movie'], { type: 'video/mp4' }) });
  assert.equal(audio.src, 'blob:test-podcast');
  disposed(); disposed();
  assert.deepEqual(revoked, ['blob:test-podcast']);
  assert.deepEqual([paused, loaded, removed], [1, 1, 1]);
});

test('classic Materials Lab carries the chosen material and features into the use screen', () => {
  const context = vm.createContext({
    SCREENS: {}, API: { live: false }, tipsFor: () => [],
    STATE: { lab: { materialId: 'pp', featureIds: ['modular'], useId: 'display' } },
    LAB_MATERIALS: [{ id: 'pp', name: 'Polipropilen' }], LAB_FEATURES: [{ id: 'modular', name: 'Modüler yapı' }], LAB_USES: [{ id: 'display', name: 'Sergileme', story: 'Story', icon: 'flask' }],
    byId: (items, id) => items.find(item => item.id === id), esc: value => value, icon: () => '',
    genViewHTML: ({ stages }) => { assert.ok(stages.length > 0); return 'generation-screen'; },
  });
  vm.runInContext(sourceBetween('const labStages =', "SCREENS['lab.result']"), context);
  assert.match(context.SCREENS['lab.moment'].render(), /Polipropilen/);
  assert.match(context.SCREENS['lab.moment'].render(), /Modüler yapı/);
  assert.match(context.SCREENS['lab.moment'].render(), /data-moment="display"/);
  assert.equal(context.SCREENS['lab.gen'].render({}), 'generation-screen');
});

test('connection selection can repeatedly switch Demo and Live and cancel without changing mode', async () => {
  const nodes = new Map();
  const element = (selector) => {
    if (!nodes.has(selector)) nodes.set(selector, {
      listeners: new Map(), open: false, value: '',
      addEventListener(type, handler) {
        const handlers = this.listeners.get(type) || [];
        handlers.push(handler); this.listeners.set(type, handlers);
      },
      async dispatch(type) {
        const event = { prevented: false, preventDefault() { this.prevented = true; } };
        for (const handler of this.listeners.get(type) || []) await handler(event);
        return event;
      },
      setAttribute(name, value) { this[name] = value; },
      focus() {}, showModal() { this.open = true; }, close() { this.open = false; },
    });
    return nodes.get(selector);
  };
  const form = element('#connection-form');
  form.elements = Object.fromEntries(['endpoint', 'key', 'webIQKey', 'imageModel', 'labModel', 'voice'].map(name => [name, element(name)]));
  form.reset = () => Object.values(form.elements).forEach(field => { field.value = ''; });
  const config = { ai: { mode: 'mock', speechVoice: podcastVoice } }, stored = new Map(), transitions = [], launches = [];
  let blockSwitch = false;
  const context = vm.createContext({
    CONFIG: config, $: element, icon: () => '',
    OperatorVault: { unlocked: true, fields: Object.keys(form.elements), read: () => null, save: () => {} },
    document: { documentElement: { setAttribute() {} } },
    location: { protocol: 'https:', hostname: 'example.test' },
    KioskSession: { show(view) { if (blockSwitch) throw new Error('Switch blocked'); launches.push(view); } },
    localStorage: { getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value) },
    FormData: class { constructor(form) { this.form = form; } get(name) { return this.form.elements[name].value; } },
  });
  vm.runInContext(sourceBetween('const PhotoSharing =', 'function boot()'), context);
  const reopen = context.chooseConnection(() => transitions.push(config.ai.mode));
  assert.equal((await element('#connection-dialog').dispatch('cancel')).prevented, true);
  element('#connection-demo').checked = true;
  await element('#connection-demo').dispatch('change');
  assert.equal(element('#connection-dialog').open, true);
  await element('#connection-continue').dispatch('click');
  for (let i = 0; i < 2; i++) {
    reopen();
    element('#connection-demo').checked = false;
    await element('#connection-demo').dispatch('change');
    assert.equal(form.hidden, false);
    assert.equal(config.ai.mode, 'mock');
    await element('#connection-continue').dispatch('click');
    Object.entries({
      endpoint: 'https://test-resource.services.ai.azure.com',
      key: 'test-placeholder', imageModel: 'test-image', labModel: 'test-text', voice: 'en-US-Harper:MAI-Voice-2-Flash',
    }).forEach(([name, value]) => { form.elements[name].value = value; });
    await form.dispatch('submit');
    assert.equal(config.ai.mode, 'live');
    reopen();
    assert.equal((await element('#connection-dialog').dispatch('cancel')).prevented, false);
    element('#connection-dialog').close();
    assert.equal(config.ai.mode, 'live');
    reopen();
    element('#connection-demo').checked = true;
    await element('#connection-demo').dispatch('change');
    assert.equal(config.ai.mode, 'live');
    await element('#connection-continue').dispatch('click');
    assert.equal(config.ai.mode, 'mock');
    assert.equal(element('#connection-dialog').open, false);
  }
  assert.deepEqual(transitions, ['mock', 'live', 'mock', 'live', 'mock']);
  assert.equal(form.listeners.get('submit').length, 1);
  assert.equal(element('#connection-demo').listeners.get('change').length, 1);
  reopen();
  await element('#connection-chat').dispatch('click');
  blockSwitch = true;
  await element('#connection-continue').dispatch('click');
  assert.equal(element('#connection-dialog').open, true);
  assert.equal(element('#connection-error').hidden, false);
  assert.equal(launches.length, 0);
  blockSwitch = false;
  await element('#connection-continue').dispatch('click');
  assert.deepEqual(launches, ['chat']);
  assert.deepEqual(transitions, ['mock', 'live', 'mock', 'live', 'mock'], 'Copilot navigation does not also start the classic kiosk');
});

test('settings reflect sound and busy state and report fullscreen failures explicitly', async () => {
  const nodes = new Map();
  const element = selector => {
    if (!nodes.has(selector)) nodes.set(selector, { attributes: {}, setAttribute(name, value) { this.attributes[name] = value; } });
    return nodes.get(selector);
  };
  const config = { sound: true, ai: { mode: 'mock' } }, app = { cur: { def: {} } };
  const labels = [{}, {}], notifications = [], errors = [];
  const document = {
    fullscreenElement: null,
    documentElement: { requestFullscreen: async () => { document.fullscreenElement = {}; } },
    exitFullscreen: async () => { document.fullscreenElement = null; },
  };
  const context = vm.createContext({
    CONFIG: config, App: app, document, $: element, $$: () => labels,
    API: { get live() { return config.ai.mode === 'live'; } },
    Toast: { show: message => notifications.push(message) },
    console: { error: (...args) => errors.push(args) },
  });
  vm.runInContext(sourceBetween('function modeLabel()', '/* ---------- Açılış') + '\nglobalThis.settings = Settings;', context);
  const settings = context.settings;
  settings.el = {};
  settings.refresh();
  assert.equal(element('[data-settings="sound"]').attributes['aria-checked'], 'true');
  assert.equal(element('#settings-sound-state').textContent, 'Açık');
  assert.equal(labels[0].textContent, 'Demo Modu');
  config.sound = false;
  config.ai.mode = 'live';
  app.cur.def.noIdle = true;
  settings.refresh();
  assert.equal(element('[data-settings="sound"]').attributes['aria-checked'], 'false');
  assert.equal(element('#settings-sound-state').textContent, 'Kapalı');
  assert.equal(element('[data-settings="mode"]').disabled, true);
  assert.equal(element('#settings-busy').hidden, false);
  assert.ok(labels.every(label => label.textContent === '' && label.hidden));
  app.cur.def.noIdle = false;
  await settings.toggleFullscreen();
  assert.equal(element('#settings-fullscreen-label').textContent, 'Tam ekrandan çık');
  await settings.toggleFullscreen();
  assert.equal(element('#settings-fullscreen-label').textContent, 'Tam ekran yap');
  document.documentElement.requestFullscreen = async () => { throw new Error('Permission denied'); };
  await settings.toggleFullscreen();
  assert.equal(errors.length, 1);
  assert.match(notifications[0], /Tam ekran değiştirilemedi/);
  assert.equal(element('[data-settings="mode"]').disabled, false);
});

test('idle timeout and replacement discard a delayed modal opening and stop its countdown', () => {
  const classes = new Set(), frames = [], countdowns = [], cleared = [], cancelled = [], actions = [];
  const root = {
    classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
  };
  const context = vm.createContext({
    $: selector => selector === '#modal-root' ? root : null,
    CONFIG: { idle: { countdownSec: 1 } }, icon: () => '',
    App: { home: () => actions.push('home') },
    requestAnimationFrame: fn => frames.push(fn),
    cancelAnimationFrame: id => cancelled.push(id),
    setInterval: fn => countdowns.push(fn),
    clearInterval: id => cleared.push(id),
    setTimeout() {},
  });
  const { Modal, Idle } = vm.runInContext(
    sourceBetween('const Modal =', 'function kvkkModal(') +
    sourceBetween('const Idle =', '/* Kamera */') + '\n({ Modal, Idle });',
    context,
  );

  Idle.warn();
  countdowns[0]();
  assert.equal(Idle.modal, null);
  assert.equal(Modal.cur, null);
  assert.equal(root.onclick, null);
  assert.deepEqual(actions, ['home']);
  frames[0]();
  assert.equal(classes.has('is-open'), false);

  Idle.warn();
  const next = Modal.open({ title: 'New dialog' });
  assert.equal(Idle.modal, null);
  frames[1]();
  assert.equal(classes.has('is-open'), false);
  frames[2]();
  assert.equal(Modal.cur, next);
  assert.equal(classes.has('is-open'), true);
  countdowns[1]();
  assert.deepEqual(actions, ['home']);
  assert.deepEqual(cleared, [1, 2]);
  assert.deepEqual(cancelled, [1, 2]);
});

test('all four SOCAR studio topics use their own scene and only an available reference', () => {
  const context = vm.createContext({});
  vm.runInContext(studioSource +
    sourceBetween('function buildPhotoPrompt(', 'async function prepareStudioReference('), context);
  const topics = vm.runInContext('STUDIO_TOPICS', context);
  const theme = vm.runInContext("THEMES.find(theme => theme.id === 'blocky')", context);
  assert.equal(topics.length, 4);
  const keywords = [/polymer samples/, /logistics vehicle/, /SOCAR Aviation.*observation area/, /SOCAR Marine.*waterfront lookout/];
  for (const [index, topic] of topics.entries()) {
    const prompt = context.buildPhotoPrompt(theme, 0, false, topic);
    assert.match(prompt, /4:5 vertical.*SOCAR Türkiye/);
    assert.match(prompt, keywords[index]);
    assert.match(prompt, /Reference image 1 is the only likeness reference/);
    assert.match(prompt, /cuboid head.*stepped hair/);
    assert.doesNotMatch(prompt, /Reference image 2|Coco Star|Ülker|snack/);
  }
  const prompt = context.buildPhotoPrompt(theme, 1, true, topics[2]);
  assert.match(prompt, /Reference image 2 is an approved non-person scene reference/);
  assert.match(prompt, /keep its defining outline.*instead of pixelating/);
});

test('exports use the original Microsoft lockup and preserve the layout alongside SOCAR', async () => {
  const lines = [], logos = [], drawings = [];
  const microsoft = 'assets/microsoft-lockup-white.svg';
  const socar = 'assets/socar-lockup-dark.png';
  let failMicrosoft = true;
  const context = vm.createContext({
    icon: () => '', COPILOT_TIPS: [],
    cfont: (_weight, size) => `${size}px sans-serif`, FONT_T: 'sans-serif',
    loadImage: async path => {
      logos.push(path);
      if (path === microsoft && failMicrosoft) throw new Error('offline fixture');
      const [naturalWidth, naturalHeight] = path === microsoft ? [604, 129] : [2550, 777];
      return { path, naturalWidth, naturalHeight };
    },
  });
  vm.runInContext(
    sourceBetween('const CONFIG =', '/* ---------- Ülker ürünleri') +
    sourceBetween('const esc =', 'const clamp =') +
    sourceBetween('function msLogo()', '\n\n/* =') +
    sourceBetween('function ellipsize(', 'function spaced(') +
    sourceBetween('const partnerLogos =', '/* Kayıtlı örnek fotoğraf') +
    sourceBetween('const MobilePage =', '/* Tasarım incelemesi'),
    context,
  );
  const mobile = vm.runInContext('MobilePage', context);
  const defaultBrand = context.brandLockup();
  assert.match(defaultBrand, /aria-label="Microsoft"/);
  assert.match(defaultBrand, /<img class="ms-lockup" src="assets\/microsoft-lockup-white\.svg" alt="">/);
  assert.doesNotMatch(defaultBrand, /partner-(?:word|logo)/);
  const html = mobile.html(mobile.data('lab', ''));
  assert.match(html, /üretilmiştir<\/footer>/);
  const canvas = {
    save() {}, restore() {}, fillRect() {},
    drawImage: (image, ...rect) => drawings.push({ path: image.path, rect }),
    createLinearGradient: () => ({ addColorStop() {} }),
    measureText: text => ({ width: text.length * 10 }),
    fillText: (text, x) => { if (text) lines.push([text, x]); },
  };
  await assert.rejects(context.drawBrandBand(canvas, 1080, 1350), /Microsoft logosu yüklenemedi/);
  assert.deepEqual(drawings, [], 'An unavailable original must not fall back to font-rendered lettering');
  failMicrosoft = false;
  await context.drawBrandBand(canvas, 1080, 1350, { title: 'Demo' });
  const [single] = drawings;
  assert.equal(single.path, microsoft);
  const [singleLeft, singleTop, singleWidth, singleHeight] = single.rect;
  assert.equal(singleLeft + singleWidth, 1036);
  assert.equal(singleWidth / singleHeight, 604 / 129);
  assert.ok(singleTop + singleHeight < 1305);
  assert.deepEqual(lines, [['Demo', 44], ['Microsoft AI ile üretildi', 1036]]);
  lines.length = 0;
  drawings.length = 0;
  const brand = vm.runInContext('STUDIO_BRAND', context);
  await context.drawBrandBand(canvas, 1080, 1350, { brand, title: 'Demo', sub: 'Petrokimya' });
  assert.deepEqual(logos, [microsoft, microsoft, socar]);
  assert.deepEqual(drawings.map(logo => logo.path), [socar, microsoft]);
  const [left, top, width, height] = drawings[0].rect;
  assert.equal(left + width, 1036);
  assert.equal(top + height, 1274);
  assert.equal(width / height, 2550 / 777);
  const [msLeft, msTop, msWidth, msHeight] = drawings[1].rect;
  assert.equal(msLeft + msWidth, left - 24);
  assert.equal(msWidth / msHeight, 604 / 129);
  assert.ok(msTop >= top && msTop < top + height / 2);
  assert.deepEqual(lines, []);
  const header = context.brandLockup('lg', brand);
  assert.match(header, /aria-label="Microsoft ve SOCAR"/);
  assert.match(header, /<img class="partner-lockup" src="assets\/socar-lockup-header\.png" alt="SOCAR">/);
  assert.doesNotMatch(header, /socar-lockup-dark\.png/);
  assert.doesNotMatch(header, /Türkiye/);
  assert.match(mobile.html(mobile.data('photo', '')), /aria-label="Microsoft ve SOCAR"/);
  assert.doesNotMatch(mobile.data('photo', '').caption, /Ülker/);
});

test('photo compositors omit left-hand captions and product thumbnails but retain the signature band', async () => {
  const pack = {};
  const bands = [];
  const canvas = { getContext: () => ({ save() {}, restore() {} }), toDataURL: () => 'image' };
  const context = vm.createContext({
    makeCanvas: () => canvas,
    loadImage: async () => ({}),
    photoPackImage: async () => pack,
    mulberry32: () => () => 0,
    hashStr: () => 0,
    PHOTO_RENDERERS: { snowglobe() {} },
    coverDraw() {},
    drawBrandBand: (_g, _w, _h, options = {}) => bands.push(options),
  });
  vm.runInContext(sourceBetween('async function renderPhotoMock(', '/* ---------- Lezzet laboratuvarı ambalajı'), context);
  await context.renderPhotoMock({ photo: 'reference', product: { id: 'snack' }, theme: { id: 'snowglobe' } });
  await context.composePhoto('generated');
  assert.equal(bands.length, 2);
  for (const options of bands) {
    assert.equal(options.pack, undefined);
    assert.equal(options.title, undefined);
    assert.equal(options.sub, undefined);
  }
});

test('Classic Studio Demo shows the selected theme at the pose step without opening the webcam', () => {
  const elements = Object.fromEntries(['video', '.cam-shot', '.cam-count', '.cam-flash'].map(selector => [selector, {}]));
  const transitions = [];
  let click;
  const el = { dataset: {}, classList: { add() {} }, addEventListener: (_type, handler) => { click = handler; } };
  const context = vm.createContext({
    API: { live: false }, STATE: { photo: { themeId: 'snowglobe', photo: 'stale-selection' } }, SCREENS: {},
    $: selector => elements[selector],
    Camera: { stream: null, start: () => assert.fail('Demo must not request webcam access'), stop() {} },
    Sound: { tap() {} },
    App: { go: id => transitions.push({ id, photo: context.STATE.photo.photo }) },
  });
  vm.runInContext(studioSource, context);
  const reference = 'samples/studio-themes/snowglobe.jpg';
  assert.ok(fs.statSync(path.join(__dirname, ...reference.split('/'))).isFile());
  vm.runInContext(sourceBetween("function createCameraScreen(", "SCREENS['photo.gen'] ="), context);
  const press = act => click({ target: { closest: () => ({ dataset: { act } }) } });
  context.SCREENS['photo.camera'].mount(el, { alive: true, cleanup() {} });
  assert.equal(context.STATE.photo.photo, reference);
  assert.equal(elements['.cam-shot'].src, reference);
  assert.equal(el.dataset.state, 'review');
  press('start');
  assert.deepEqual(transitions, [{ id: 'photo.gen', photo: reference }]);
});

test('pose button ignores the document color theme and keeps the selected photo theme', () => {
  let click;
  const next = { disabled: true }, grid = { classList: { add() {} } }, transitions = [];
  const context = vm.createContext({
    SCREENS: {}, STATE: { photo: { topicId: 'petrokimya' } },
    $: selector => selector === '.theme-grid' ? grid : next,
    $$: () => [], Sound: { tap() {}, select() {} },
    App: { go: id => transitions.push(id) },
  });
  vm.runInContext(sourceBetween("SCREENS['photo.theme'] =", "SCREENS['photo.camera'] ="), context);
  context.SCREENS['photo.theme'].mount({ addEventListener: (_event, handler) => { click = handler; } });
  const theme = { dataset: { theme: 'snowglobe' } };
  click({ target: { closest: selector => selector === 'button[data-theme]' ? theme : null } });
  assert.equal(next.disabled, false);
  for (const colorTheme of ['light', 'dark']) {
    click({ target: { closest: selector => {
      if (selector === '[data-theme]') return { dataset: { theme: colorTheme } };
      return selector === '[data-act="next"]' ? next : null;
    } } });
    assert.equal(context.STATE.photo.themeId, 'snowglobe');
  }
  assert.deepEqual(transitions, ['photo.camera', 'photo.camera']);
});

function cameraHarness(getUserMedia) {
  const context = vm.createContext({
    navigator: { mediaDevices: { getUserMedia } }, DOMException, setTimeout, clearTimeout,
    requestAnimationFrame: fn => setTimeout(fn, 0), cancelAnimationFrame: clearTimeout,
  });
  vm.runInContext(sourceBetween('const Camera = {', '/* Türkçe Q ekran klavyesi */') + '\nglobalThis.camera = Camera;', context);
  return context.camera;
}
const testStream = () => {
  const track = { stopped: 0, stop() { this.stopped++; } };
  return { track, getTracks: () => [track] };
};
const testVideo = play => ({
  srcObject: null, videoWidth: 1080, videoHeight: 1350, readyState: 4,
  setAttribute() {}, play: play || (async () => {}),
});

test('late camera permission cannot revive a closed screen or stop a newer camera', async () => {
  const pending = [];
  const camera = cameraHarness(() => new Promise(resolve => pending.push(resolve)));
  const first = testStream(), second = testStream(), oldVideo = testVideo(), newVideo = testVideo();
  const oldRequest = camera.start(oldVideo);
  camera.stop();
  const newRequest = camera.start(newVideo);
  pending[1](second);
  assert.equal(await newRequest, second);
  pending[0](first);
  await assert.rejects(oldRequest, { name: 'AbortError' });
  assert.equal(first.track.stopped, 1);
  assert.equal(second.track.stopped, 0);
  assert.equal(oldVideo.srcObject, null);
  assert.equal(newVideo.srcObject, second);
  camera.stop();
  assert.equal(second.track.stopped, 1);
  assert.equal(newVideo.srcObject, null);
});

test('camera playback and permission failures propagate and release acquired tracks', async () => {
  const stream = testStream(), video = testVideo(async () => { throw new Error('Playback blocked'); });
  const camera = cameraHarness(async () => stream);
  await assert.rejects(camera.start(video), /Playback blocked/);
  assert.equal(stream.track.stopped, 1);
  assert.equal(video.srcObject, null);
  assert.equal(camera.stream, null);
  await assert.rejects(cameraHarness(async () => { throw new DOMException('Permission denied', 'NotAllowedError'); }).start(testVideo()), { name: 'NotAllowedError' });
  assert.equal(camera.capture({ videoWidth: 1080, videoHeight: 1350, readyState: 1 }), null);
});

test('camera waits for a drawable frame and cancels that wait when its screen closes', async () => {
  const stream = testStream(), camera = cameraHarness(async () => stream), video = testVideo();
  video.readyState = 1;
  let ready = false;
  const opening = camera.start(video).then(() => { ready = true; });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(ready, false);
  video.readyState = 2;
  await opening;
  camera.stop();
  const nextStream = testStream(), nextCamera = cameraHarness(async () => nextStream), nextVideo = testVideo();
  nextVideo.readyState = 1;
  const pending = nextCamera.start(nextVideo);
  await new Promise(resolve => setImmediate(resolve));
  nextCamera.stop();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(nextStream.track.stopped, 1);
  assert.equal(nextVideo.srcObject, null);
});

test('failed live capture shows an error without silently substituting the demo photo', async () => {
  const elements = Object.fromEntries(['video', '.cam-shot', '.cam-count', '.cam-flash', '.cam-state.error p']
    .map(selector => [selector, { classList: { add() {}, remove() {} } }]));
  let click, stopped = 0;
  const errors = [], transitions = [];
  const el = { dataset: {}, classList: { add() {} }, addEventListener: (_type, handler) => { click = handler; } };
  const context = vm.createContext({
    SCREENS: {}, API: { live: true }, STATE: { photo: {} },
    $: selector => elements[selector],
    Camera: { start: async () => ({ getVideoTracks: () => [] }), capture: () => null, stop: () => { stopped++; } },
    Sound: { tick() {}, tap() {} }, console: { error: (...args) => errors.push(args) },
    App: { go: id => transitions.push(id) },
    demoPortrait: () => assert.fail('A failed real capture must not become a sample photo'),
  });
  vm.runInContext(sourceBetween("function createCameraScreen(", "SCREENS['photo.gen'] ="), context);
  context.SCREENS['photo.camera'].mount(el, { alive: true, cleanup() {}, sleep: async () => {} });
  await new Promise(resolve => setImmediate(resolve));
  click({ target: { closest: () => ({ dataset: { act: 'shoot' } }) } });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(el.dataset.state, 'error');
  assert.equal(context.STATE.photo.photo, undefined);
  assert.match(elements['.cam-state.error p'].textContent, /fotoğraf çekmeye hazır değil/);
  assert.equal(stopped, 1);
  assert.equal(errors.length, 1);
  click({ target: { closest: () => ({ dataset: { act: 'start' } }) } });
  assert.deepEqual(transitions, []);
});

test('leaving the live pose screen during the countdown never captures or starts a design', async () => {
  const elements = Object.fromEntries(['video', '.cam-shot', '.cam-count', '.cam-flash']
    .map(selector => [selector, { classList: { add() {}, remove() {} } }]));
  const sleeping = Promise.withResolvers(), timers = [];
  let click, cleanup, captured = 0, launched = 0, stopped = 0;
  const ctx = { alive: true, cleanup: fn => { cleanup = fn; }, sleep: ms => { timers.push(ms); return sleeping.promise; } };
  const el = { dataset: {}, classList: { add() {} }, addEventListener: (_type, handler) => { click = handler; } };
  const context = vm.createContext({
    SCREENS: {}, API: { live: true }, STATE: { photo: {} }, $: selector => elements[selector],
    Camera: {
      start: async () => ({ getVideoTracks: () => [] }),
      capture: () => { captured++; return 'synthetic-capture'; },
      stop: () => { stopped++; },
    },
    Sound: { tick() {} }, App: { go: () => { launched++; } },
  });
  vm.runInContext(sourceBetween("function createCameraScreen(", "SCREENS['photo.gen'] ="), context);
  context.SCREENS['photo.camera'].mount(el, ctx);
  await new Promise(resolve => setImmediate(resolve));
  click({ target: { closest: () => ({ dataset: { act: 'shoot' } }) } });
  assert.equal(el.dataset.state, 'countdown');
  ctx.alive = false;
  cleanup();
  sleeping.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(timers, [1000]);
  assert.deepEqual([captured, launched, stopped], [0, 0, 1]);
  assert.equal(context.STATE.photo.photo, undefined);
});

test('a kiosk launch applies the requested session mode instead of another tab’s saved preference', () => {
  const config = { ai: { mode: 'mock', speechVoice: podcastVoice } };
  let savedMode = 'mock';
  const context = vm.createContext({
    CONFIG: config,
    localStorage: { getItem: () => savedMode },
    OperatorVault: { read: () => ({ endpoint: 'https://test.services.ai.azure.com', key: 'test-placeholder', imageModel: 'test-image' }) },
  });
  const settings = vm.runInContext(sourceBetween('const FoundrySettings =', 'function chooseConnection(') + '\nFoundrySettings;', context);
  assert.equal(settings.restoreMode('live'), true);
  assert.equal(config.ai.mode, 'live');
  assert.equal(config.ai.imageDeployment, 'test-image');
  assert.equal(settings.restoreMode('live'), false, 'Reapplying the same connection does not restart the result');
  savedMode = 'live';
  settings.restoreMode('mock');
  assert.equal(config.ai.mode, 'mock');
  assert.equal(config.ai.apiKey, '');
});

test('connection validation names the field that prevents applying Live mode', () => {
  const context = vm.createContext({ CONFIG: { ai: { speechVoice: podcastVoice } } });
  const settings = vm.runInContext(sourceBetween('const FoundrySettings =', 'function chooseConnection(') + '\nFoundrySettings;', context);
  const endpoint = 'https://test.services.ai.azure.com';
  const data = { endpoint, key: 'test-placeholder', imageModel: 'test-image' };
  assert.throws(() => settings.parseConnection({ ...data, endpoint: endpoint + '/api/projects/example' }), /Foundry kaynak adresini/);
  assert.throws(() => settings.parseConnection({ ...data, key: ' ' }), /API anahtarını gir/);
  assert.throws(() => settings.parseConnection({ ...data, imageModel: ' ' }), /Image model deployment/);
  assert.equal(settings.parseConnection({ ...data, endpoint: endpoint + '/mai/v1/images/edits' }).endpoint, endpoint);
});

test('local connection defaults do not replace credentials already entered in the open session', async () => {
  const fields = ['endpoint', 'key', 'webIQKey', 'imageModel', 'labModel', 'voice'];
  const form = { elements: Object.fromEntries(fields.map(name => [name, { value: '' }])) };
  let saved;
  const vault = { fields, unlocked: true, save: values => { saved = values; }, read: () => saved };
  const context = vm.createContext({
    CONFIG: { ai: {} }, AbortSignal,
    OperatorVault: vault,
    location: { hostname: 'localhost', protocol: 'http:' },
    fetch: async () => ({ ok: true, json: async () => ({ key: 'local-test-key', webIQKey: 'local-webiq-test-key', labModel: '' }) }),
  });
  vm.runInContext(sourceBetween('const FoundrySettings =', 'function chooseConnection(') + '\nglobalThis.settings = FoundrySettings;', context);
  const settings = { endpoint: 'https://test.services.ai.azure.com', apiKey: 'shared-test-key', webIQApiKey: 'webiq-test-placeholder', imageDeployment: 'test-image', labDeployment: 'test-text' };
  await context.settings.save(settings);
  context.settings.loadSaved(form);
  assert.equal(form.elements.key.value, 'shared-test-key');
  assert.equal(form.elements.webIQKey.value, 'webiq-test-placeholder');
  assert.equal(form.elements.imageModel.value, 'test-image');
  await context.settings.saveVoice('en-US-Harper:MAI-Voice-2-Flash');
  context.settings.fill(form, await context.settings.loadLocal());
  assert.equal(form.elements.key.value, 'shared-test-key');
  assert.equal(form.elements.webIQKey.value, 'webiq-test-placeholder');
  assert.equal(form.elements.labModel.value, 'test-text');
  const active = saved;
  saved = { endpoint: active.endpoint };
  context.settings.fill(form, await context.settings.loadLocal());
  assert.equal(form.elements.key.value, 'local-test-key');
  assert.equal(form.elements.webIQKey.value, 'local-webiq-test-key');
  assert.equal(form.elements.labModel.value, '');
  assert.equal(form.elements.endpoint.value, settings.endpoint);
  saved = active;
  context.settings.apply(settings);
  assert.equal(context.CONFIG.ai.modelLabel, 'test-image');
  assert.equal(context.CONFIG.ai.webIQApiKey, 'webiq-test-placeholder');
  const beforeInvalid = saved;
  await assert.rejects(context.settings.save({ ...settings, webIQApiKey: 'masked***key' }), /maskelenmemiş/);
  assert.equal(saved, beforeInvalid);
  saved = {};
  context.fetch = async () => ({ ok: false, status: 500 });
  await assert.rejects(context.settings.loadLocal(), /HTTP 500/);
  vault.save = () => { throw new Error('Storage blocked'); };
  await assert.rejects(context.settings.save(settings), /Storage blocked/);
});

test('Demo returns saved gallery outputs and matching material concept copy without a model call', async () => {
  const record = JSON.parse(fs.readFileSync(path.join(__dirname, 'samples', 'reference-photo', 'malzeme-modul.json'), 'utf8'));
  const paths = [];
  const context = vm.createContext({
    CONFIG: { ai: { mode: 'mock' }, mock: { speed: 0 } }, sleep: async () => {},
    fetch: async path => {
      paths.push(path);
      return { ok: true, json: async () => record, blob: async () => ({ path, type: 'image/jpeg' }) };
    },
    FileReader: class { readAsDataURL(blob) { this.result = 'saved:' + blob.path; this.onload(); } },
    MAI: { generate: () => assert.fail('No model call in Demo'), edit: () => assert.fail('No model call in Demo') },
    Chat: { json: () => assert.fail('No text model call in Demo') },
    mockConcept: () => assert.fail('Demo must use the copy belonging to its saved output'),
    renderPhotoMock: () => assert.fail('Demo must not draw a synthetic photo'),
    renderPackaging: () => assert.fail('Demo must not draw a synthetic package'),
  });
  vm.runInContext(sampleSource, context);
  vm.runInContext(sourceBetween('const LAB_COPY_LIMITS =', '/* ---------- Mock üreticiler'), context);
  vm.runInContext(sourceBetween('const SavedSamples =', 'function shareUrlFor(') + '\nglobalThis.api = API;', context);
  const result = await context.api.photo.generate({ photo: 'other input', topic: { id: 'denizcilik' }, theme: { id: 'popart' }, variation: 3 }, { fast: true });
  assert.equal(result.image, 'saved:samples/photo-socar-blocky.jpg');
  const concept = await context.api.lab.concept({});
  assert.equal(concept.name, record.concept.name);
  assert.equal(concept.slogan, record.concept.slogan);
  assert.equal(await context.api.lab.design(concept, { fast: true }), 'saved:samples/reference-photo/malzeme-modul.jpg');
  assert.ok(paths.includes('samples/reference-photo/malzeme-modul.json'));
  context.fetch = async () => ({ ok: false, status: 404 });
  await assert.rejects(context.api.photo.generate({ theme: { id: 'snowglobe' } }, { fast: true }), /Kayıtlı örnek yüklenemedi/);
  context.fetch = async () => ({ ok: true, blob: async () => ({ type: 'text/html' }) });
  await assert.rejects(context.api.photo.generate({ theme: { id: 'snowglobe' } }, { fast: true }), /bir görsel değil/);
  context.CONFIG.ai.mode = 'live';
  await assert.rejects(context.api.lab.design(concept), /Foundry endpoint/);
});

test('Classic Studio uses the same selected theme for a Demo result, its download, and its QR', async () => {
  const requests = [];
  const context = vm.createContext({
    URL, document: { baseURI: 'https://example.test/event/' },
    CONFIG: { ai: { mode: 'mock' } },
    fetch: async path => {
      requests.push(path);
      return { ok: true, blob: async () => ({ path, type: 'image/jpeg' }) };
    },
    FileReader: class { readAsDataURL(blob) { this.result = 'saved:' + blob.path; this.onload(); } },
    MAI: { edit: () => assert.fail('No model call for a saved theme') },
  });
  vm.runInContext(studioSource + sampleSource +
    sourceBetween('const SavedSamples =', 'function shareUrlFor(') + '\nglobalThis.api = API; globalThis.samples = SavedSamples;', context);
  const themes = vm.runInContext('THEMES', context);
  const files = new Set();
  for (const theme of themes) {
    const result = await context.api.photo.generate({ theme, topic: { id: 'havacilik' } }, { matchPreview: true, fast: true });
    const file = `samples/studio-themes/${theme.id}.jpg`;
    assert.equal(result.image, 'saved:' + file);
    assert.equal(requests.at(-1), file);
    const bytes = fs.readFileSync(path.join(__dirname, ...file.split('/')));
    assert.deepEqual([...bytes.subarray(0, 2)], [0xff, 0xd8]);
    files.add(createHash('sha256').update(bytes).digest('hex'));
    const qr = await context.api.share.publish('photo', result.image, { demoThemeId: theme.id });
    assert.equal(qr.url, 'https://example.test/event/' + file);
    assert.equal(qr.url, context.samples.download('photo', theme.id));
    assert.equal(qr.demo, true);
  }
  assert.equal(files.size, themes.length);
  await assert.rejects(context.api.photo.generate({ theme: { id: 'constructor' } }, { matchPreview: true, fast: true }), /tema seç/);
  await assert.rejects(context.api.share.publish('photo', '', { demoThemeId: '../reference' }), /tema için kayıtlı örnek/);
  assert.equal(requests.length, themes.length);
});

test('Studio edits keep selfie first and distinguish bottle, city and sector references', async () => {
  const edits = [], compositions = [], drawings = [], warnings = [];
  const bottleRef = 'assets/studio-pet-bottle.svg';
  const bakuRef = 'assets/studio-baku-reference.jpg';
  const materialBakuRef = 'assets/studio-baku-material-reference.jpg';
  const productionRef = 'assets/studio-materials-production-reference.jpg';
  const futureBakuRef = 'assets/studio-baku-future-reference.jpg';
  const images = {
    [bottleRef]: ['clear-bottle', 576, 896],
    [bakuRef]: ['baku-landscape', 626, 587],
    [materialBakuRef]: ['baku-material', 384, 478],
    [productionRef]: ['materials-hall', 461, 688],
    [futureBakuRef]: ['baku-future', 512, 518],
    'approved-scene': ['landscape', 800, 300],
  };
  let missingRef;
  const context = vm.createContext({
    console: { warn: (...messages) => warnings.push(messages) },
    CONFIG: { ai: { mode: 'live', photoSize: { w: 896, h: 1120 } } },
    resizeDataUrl: async (input, w, h) => { assert.equal(input, 'fixture-portrait'); assert.deepEqual([w, h], [896, 1120]); return 'selfie'; },
    dataUrlToBlob: value => new Blob([value]),
    loadImage: async src => {
      if (src === missingRef) throw new Error('Test asset unavailable');
      assert.ok(images[src], `Unexpected image reference: ${src}`);
      const [pixels, naturalWidth, naturalHeight] = images[src];
      return { pixels, naturalWidth, naturalHeight };
    },
    makeCanvas: (w, h) => {
      assert.deepEqual([w, h], [1024, 1024]);
      let pixels;
      return {
        getContext: () => ({ fillRect() {}, drawImage: (image, ...rect) => {
          drawings.push(rect);
          pixels = image.pixels;
        } }),
        toDataURL: () => pixels,
      };
    },
    MAI: { edit: async (prompt, refs) => {
      edits.push({ prompt, refs: await Promise.all(Array.from(refs, blob => blob.text())) });
      return 'live-image';
    } },
    composePhoto: async (raw, brand) => { compositions.push([raw, brand.partnerName]); return 'signed-photo'; },
  });
  vm.runInContext(studioSource +
    sourceBetween('function buildPhotoPrompt(', 'async function packagingLogoReference(') +
    sourceBetween('const SavedSamples =', 'function shareUrlFor(') + '\nglobalThis.api = API;', context);
  const [topic, theme] = vm.runInContext("[STUDIO_TOPICS.find(item => item.id === 'havacilik'), THEMES[0]]", context);
  for (const reference of [undefined, 'approved-scene']) {
    const result = await context.api.photo.generate({ photo: 'fixture-portrait', topic: { ...topic, reference }, theme }, { fast: true });
    assert.equal(result.image, 'signed-photo');
    const request = edits.at(-1);
    assert.deepEqual(request.refs, reference ? ['selfie', 'landscape'] : ['selfie']);
    assert.equal(request.prompt.includes('Reference image 2'), Boolean(reference));
  }
  assert.deepEqual(drawings, [[112, 362, 800, 300]]);
  assert.deepEqual(compositions, [['live-image', 'SOCAR Türkiye'], ['live-image', 'SOCAR Türkiye']]);
  const portraits = {
    kara: {
      action: /unfolded paper map by its lower corners with both hands/,
      adface: /coastal boulevard curve.*unmarked freight trucks/,
      factory: /voxel logistics show hall.*stationary unmarked freight truck/,
      space: /future Baku waterfront.*coastal logistics lane/,
      popart: /text-free advertising poster around the map: a single amber route line/,
      snowglobe: /snowy coastal road overlook.*curving boulevard/,
    },
    havacilik: {
      action: /palm-sized model airplane supported from below by one open palm.*Tilt its nose gently upward/,
      adface: /public aviation exhibition terrace overlooking Baku Bay.*distant aircraft silhouette/,
      factory: /voxel-style aircraft design exhibition hangar.*parked unmarked exhibition aircraft/,
      space: /public aviation viewing terrace.*fictional passenger aircraft/,
      popart: /text-free aviation poster.*gold takeoff arcs/,
      snowglobe: /winter aviation exhibition deck.*aircraft silhouette/,
    },
    denizcilik: {
      action: /twin-barrel binoculars in one hand at eye level.*barrels stay horizontal, parallel to the distant waterline.*never down or at the camera/,
      adface: /public observation deck in Baku.*distant ship on the right/,
      factory: /voxel maritime design hall.*stationary port cranes/,
      space: /future Baku harbor with planted pier terraces.*small passenger ferry/,
      popart: /text-free maritime advertising poster.*horizontal harbor line/,
      snowglobe: /snowy public harbor deck.*distant ship on the horizon/,
    },
  };
  const themes = vm.runInContext("THEMES.filter(item => item.id !== 'blocky')", context);
  for (const topic of vm.runInContext('STUDIO_TOPICS.slice(1)', context)) {
    for (const theme of themes) {
      await context.api.photo.generate({ photo: 'fixture-portrait', topic, theme, variation: 1 }, { matchPreview: true });
      const { prompt, refs } = edits.at(-1);
      const skyline = { adface: 'baku-landscape', space: 'baku-future' }[theme.id];
      assert.deepEqual(refs, skyline ? ['selfie', skyline] : ['selfie']);
      assert.match(prompt, /Reference image 1 is the only likeness reference/);
      assert.match(prompt, portraits[topic.id].action, `${topic.id} ${theme.id}: held object and pose`);
      assert.match(prompt, portraits[topic.id][theme.id], `${topic.id} ${theme.id}: setting`);
      assert.match(prompt, /Variation 1:.*preserving the framing, pose, setting and lighting/);
      assert.doesNotMatch(prompt, /Do not force a holding|secondary detail|Product context:|bottle design only|undefined/);
      if (skyline) {
        assert.match(prompt, /Reference image 2 is a person-free scene reference for Baku, Azerbaijan/);
        assert.doesNotMatch(prompt, /not a named or identifiable real site/);
      }
      if (topic.id === 'denizcilik') {
        assert.match(prompt, /Variation 1:.*Keep the binoculars at eye level, with the barrels horizontal and the gaze aimed out toward the horizon/);
      }
    }
  }
  const petrokimya = vm.runInContext('STUDIO_TOPICS[0]', context);
  const factory = vm.runInContext("THEMES.find(theme => theme.id === 'factory')", context);
  const winter = vm.runInContext("THEMES.find(theme => theme.id === 'snowglobe')", context);
  const bottleTopic = { ...petrokimya, portraitByTheme: null };
  const bottleDrawStart = drawings.length;
  for (const [variation, reference] of [[0, undefined], [2, undefined], [0, 'approved-scene']]) {
    await context.api.photo.generate({ photo: 'fixture-portrait', topic: { ...bottleTopic, reference }, theme: winter, variation }, { matchPreview: true });
    const { prompt, refs } = edits.at(-1);
    assert.deepEqual(refs, reference ? ['selfie', 'clear-bottle', 'landscape'] : ['selfie', 'clear-bottle']);
    assert.match(prompt, /holds one empty, transparent, unbranded PET bottle with a turquoise screw cap/);
    assert.match(prompt, /one hand naturally gripping.*holding the bottle upright at chest level/);
    assert.match(prompt, /Do not include sample pouches, bags, loose pellets, or powder as props/);
    assert.match(prompt, /never put it on a table, in the background, or floating/);
    assert.match(prompt, /Reference image 2 is the bottle design only/);
    assert.match(prompt, /snowy birch grove.*amber lantern/);
    assert.doesNotMatch(prompt, /Do not force a holding|secondary detail|Reference image 2 is an approved non-person scene/);
    assert.equal(prompt.includes('Reference image 3 is an approved non-person scene reference'), Boolean(reference));
    if (variation) assert.match(prompt, /bottle must still be visibly held at chest level/);
  }
  assert.deepEqual(drawings.slice(bottleDrawStart), [[224, 64, 576, 896], [224, 64, 576, 896], [224, 64, 576, 896], [112, 362, 800, 300]]);
  const cinematic = vm.runInContext("THEMES.find(theme => theme.id === 'adface')", context);
  const future = vm.runInContext("THEMES.find(theme => theme.id === 'space')", context);
  const poster = vm.runInContext("THEMES.find(theme => theme.id === 'popart')", context);
  for (const [theme, ref, rect, scene, prop] of [
    [cinematic, materialBakuRef, [320, 273, 384, 478], /public exhibition terrace above Baku Bay.*Flame Towers visible on the right/, /molecule model/],
    [factory, productionRef, [281, 168, 461, 688], /voxel-style materials production hall with tall sunlit windows.*transparent polymer film sheet.*Stack clear sample plates/, /molecule model/],
    [future, futureBakuRef, [256, 253, 512, 518], /future Baku on the Caspian Sea.*planted terraces.*elevated passenger train.*three existing Flame Towers/, /swatch of clear polymer film/],
  ]) {
    const request = { photo: 'fixture-portrait', topic: { ...petrokimya, reference: 'approved-scene' }, theme, variation: 1 };
    await context.api.photo.generate(request, { matchPreview: true });
    const { refs, prompt } = edits.at(-1);
    assert.deepEqual(refs, ['selfie', images[ref][0], 'landscape']);
    assert.deepEqual(drawings.at(-2), rect);
    assert.match(prompt, /Reference image 1 is the only likeness reference/);
    assert.match(prompt, /Reference image 2 is a person-free scene reference/);
    assert.match(prompt, /Reference image 3 is an approved non-person sector reference/);
    assert.match(prompt, /white lab coat.*magnifying glass/);
    assert.match(prompt, prop);
    assert.match(prompt, scene);
    assert.doesNotMatch(prompt, /bottle design only|Do not force a holding|Product context:|undefined/);
    if (theme === factory) {
      assert.match(prompt, /Variation 1:.*keep the same coat, magnifying glass, molecule model, and sunlit production hall/);
      assert.doesNotMatch(prompt, /Baku|Bakü|Flame Towers/);
    }
    if (theme === future) {
      assert.match(prompt, /Reference image 2 is a person-free scene reference for Baku, Azerbaijan/);
      assert.match(prompt, /Variation 1:.*same future Baku skyline and rail line/);
      assert.doesNotMatch(prompt, /molecule model|at blue hour/);
    }

    missingRef = ref;
    await context.api.photo.generate(request, { matchPreview: true });
    assert.deepEqual(edits.at(-1).refs, ['selfie', 'landscape']);
    assert.match(edits.at(-1).prompt, scene);
    assert.match(edits.at(-1).prompt, /Reference image 2 is an approved non-person scene reference/);
    assert.doesNotMatch(edits.at(-1).prompt, /is a person-free scene reference|Reference image 3/);
  }
  assert.equal(warnings.length, 3);
  await context.api.photo.generate({ photo: 'fixture-portrait', topic: petrokimya, theme: poster, variation: 2 }, { matchPreview: true });
  const posterEdit = edits.at(-1);
  assert.deepEqual(posterEdit.refs, ['selfie']);
  assert.match(posterEdit.prompt, /Reference image 1 is the only likeness reference/);
  assert.match(posterEdit.prompt, /clear, gently curved polymer film swatch.*holds a magnifying glass/);
  assert.match(posterEdit.prompt, /text-free advertising poster.*coral and amber graphic shapes.*halftone texture/);
  assert.match(posterEdit.prompt, /Variation 2:.*keep.*clear film swatch.*text-free campaign poster layout/);
  assert.doesNotMatch(posterEdit.prompt, /Flame Towers|bottle design only|Reference image 2/);
  await context.api.photo.generate({ photo: 'fixture-portrait', topic: petrokimya, theme: winter, variation: 1 }, { matchPreview: true });
  const winterEdit = edits.at(-1);
  assert.deepEqual(winterEdit.refs, ['selfie']);
  assert.match(winterEdit.prompt, /Reference image 1 is the only likeness reference/);
  assert.match(winterEdit.prompt, /off-white winter coat, a navy knitted scarf, and dark gloves.*magnifying glass at chest height.*molecule model made of transparent cubes/);
  assert.match(winterEdit.prompt, /snowy public overlook above Baku Bay.*Flame Towers visible on the right.*amber sunset highlights/);
  assert.match(winterEdit.prompt, /Variation 1:.*keep.*clear molecule model, and snowy Baku waterfront/);
  assert.doesNotMatch(winterEdit.prompt, /not a named or identifiable real site|bottle design only|snowy birch grove|Reference image 2/);
  const editCount = edits.length;
  missingRef = bottleRef;
  await assert.rejects(context.api.photo.generate({ photo: 'fixture-portrait', topic: bottleTopic, theme: winter }, { matchPreview: true }), /PET şişe referansı hazırlanamadı/);
  assert.equal(edits.length, editCount, 'Do not call the model with a missing bottle reference');
});

test('Classic Blok Dünyası uses the selected sector object without sending the PET bottle', async () => {
  const prompts = [], selfie = new Blob(['fixture portrait'], { type: 'image/jpeg' });
  const context = vm.createContext({
    CONFIG: { ai: { mode: 'live', photoSize: { w: 896, h: 1120 } } },
    resizeDataUrl: async input => {
      assert.equal(input, 'fixture');
      return 'fixture';
    },
    dataUrlToBlob: () => selfie,
    loadImage: () => assert.fail('No extra reference is configured for this portrait'),
    MAI: { edit: async (prompt, refs) => {
      assert.deepEqual(Array.from(refs), [selfie]);
      prompts.push(prompt);
      return 'fixture image';
    } },
    composePhoto: async image => image,
  });
  vm.runInContext(studioSource +
    sourceBetween('function buildPhotoPrompt(', 'async function packagingLogoReference(') +
    sourceBetween('const SavedSamples =', 'function shareUrlFor(') + '\nglobalThis.api = API;', context);
  const theme = vm.runInContext("THEMES.find(item => item.id === 'blocky')", context);
  const poses = {
    petrokimya: /magnifying glass by its handle in one hand.*model in the other.*ivory cubes joined by thin charcoal rods.*chest height.*looks at the model through the clear lens.*no bottle.*liquid-filled container, or flame/,
    kara: /holds one unfolded paper map with both hands.*contrasting winding route line/,
    havacilik: /presents one small, handheld voxel model airplane.*open palm raised above shoulder height.*visible hand contact/,
    denizcilik: /holds compact twin-barrel voxel binoculars in one hand at eye level.*both barrels run horizontally, parallel to the distant waterline.*never tilt the lenses downward or toward the camera/i,
  };
  const compositions = {
    petrokimya: /waist up behind an exhibition lab bench.*bright voxel materials laboratory with tall windows.*Warm sunlight from the right/,
    kara: /head to knees on the left side.*both eyes remain visible above the map.*cinematic sunset over a divided coastal highway.*Leave the right half open to the road/,
    havacilik: /model beside the head, not across the face.*cinematic sunset at a fictional voxel airport.*control tower on the left.*unmarked passenger jet in the distance on the right/,
    denizcilik: /near eye, profile, and both level barrels remain readable.*cinematic sunset over a fictional voxel harbor.*unmarked cargo ship on the right.*amber reflection.*deep blue water/,
  };
  for (const topic of vm.runInContext('STUDIO_TOPICS', context)) {
    await context.api.photo.generate({ photo: 'fixture', topic, theme, variation: 1 }, { matchPreview: true });
    const prompt = prompts.at(-1);
    assert.match(prompt, poses[topic.id]);
    assert.match(prompt, /whole head, both hands and the complete prop shapes visible/);
    assert.match(prompt, /same props, holding action, setting, palette and lighting/);
    assert.match(prompt, compositions[topic.id]);
    assert.match(prompt, /Sculpt the selfie’s distinctive brows, eyes, nose, jaw, and hairstyle into dimensional voxel forms/);
    assert.match(prompt, /Preserve the specified crop and placement within the frame/);
    assert.doesNotMatch(prompt, /outdoor voxel valley/);
    assert.doesNotMatch(prompt, /Product context:|Reference image 2|PET bottle|Do not force a holding/);
    for (const [id, pose] of Object.entries(poses)) if (id !== topic.id) assert.doesNotMatch(prompt, pose);
    if (topic.id === 'denizcilik') {
      assert.match(prompt, /Variation 1:.*Keep the binoculars at eye level, with the barrels horizontal and the gaze aimed out toward the horizon/);
    }
  }
});

function photoSharingHarness() {
  const calls = [];
  const link = `https://photos.example.test/s/${'a'.repeat(32)}`;
  const expires = new Date(Date.now() + 900000).toISOString();
  const context = vm.createContext({
    URL, URLSearchParams, Blob, Uint8Array, atob, AbortSignal, crypto: webcrypto,
    location: { protocol: 'http:', hostname: 'localhost', origin: 'http://localhost:8000' },
    saved: {},
    OperatorVault: { read: () => context.saved, save: async values => { context.saved = values; } },
    fetch: async (url, options) => {
      calls.push({ url, options });
      return Response.json({ url: link, expires, localOnly: false }, { status: 201 });
    },
  });
  vm.runInContext(sourceBetween('function dataUrlToBlob(', 'function makeCanvas('), context);
  vm.runInContext(sourceBetween('const PhotoSharing =', 'function chooseConnection(') +
    '\nglobalThis.share = PhotoSharing; globalThis.foundry = FoundrySettings;', context);
  const apply = async (sas, apiKey = 'foundry-fixture') => context.foundry.save({
    endpoint: 'https://test.services.ai.azure.com', apiKey, webIQApiKey: '',
    imageDeployment: 'test-image', labDeployment: 'test-lab', speechVoice: podcastVoice,
  }, context.share.parseSettings(sas));
  return { context, calls, link, expires, apply };
}

function containerSasFixture(container, overrides = {}) {
  const signed = new URLSearchParams({
    sr: 'c', sp: 'c', spr: 'https', sv: '2023-11-03', se: new Date(Date.now() + 120_000).toISOString(),
    sig: Buffer.alloc(32, 255).toString('base64'), ...overrides,
  });
  return `${container}?${signed}`;
}

test('public Blob QR reuses one Create SAS and returns a distinct unsigned HTTPS file URL for each upload', async () => {
  const { context, apply } = photoSharingHarness();
  const container = 'https://kiosktest.blob.core.windows.net/results';
  context.location = { protocol: 'https:', hostname: 'kiosk.example.test', origin: 'https://kiosk.example.test' };
  const uploadSas = containerSasFixture(container, { se: new Date(Date.now() + 48 * 60 * 60_000).toISOString() });
  const calls = [];
  context.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(null, { status: 201 });
  };
  await apply(uploadSas);
  assert.deepEqual({ ...await context.share.status() }, { available: true, localOnly: false, publicBlob: true });
  assert.equal(calls.length, 0, 'Saving or viewing settings is not upload consent');
  const links = new Set();
  for (const [mime, extension] of [['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'], ['image/jpeg', 'jpg']]) {
    const result = await context.share.publish(`data:${mime};base64,aW1hZ2U=`);
    const url = new URL(result.url);
    assert.equal(url.origin + '/results', container);
    assert.match(url.pathname, new RegExp(`^/results/[0-9a-f-]{36}\\.${extension}$`));
    assert.equal(url.search, '');
    assert.equal(url.hash, '');
    assert.equal(result.expires, undefined, 'The upload grant does not set the lifetime of a public link');
    assert.equal(result.publicBlob, true);
    assert.equal(result.localOnly, false);
    links.add(result.url);
    const { url: destination, options } = calls.at(-1);
    assert.equal(destination === result.url + new URL(uploadSas).search, true, 'Only the upload URL has the Create SAS');
    assert.equal(options.method, 'PUT');
    assert.equal(options.headers['If-None-Match'], '*');
    assert.equal(options.headers['Content-Type'], mime);
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    assert.equal(await options.body.text(), 'image');
  }
  assert.equal(links.size, 4);
  assert.equal(calls.length, 4, 'Only the consented uploads are sent to Azure');
});

test('Time Travel uploads only the consented MP4 or WebM bytes and returns an unsigned video link', async () => {
  const { context, calls, apply } = photoSharingHarness();
  const container = 'https://kiosktest.blob.core.windows.net/results';
  const sas = containerSasFixture(container);
  context.CONFIG = { ai: { mode: 'live', shareUploadUrl: 'https://legacy.example.test/share' } };
  context.Backend = { post: () => assert.fail('A configured Blob SAS takes priority over the legacy server') };
  context.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(null, { status: 201 });
  };
  vm.runInContext(sourceBetween('const SavedSamples =', 'function shareUrlFor(') + '\nglobalThis.api = API;', context);
  await apply(sas);
  assert.equal(context.api.share.videoStatus().publicBlob, true);
  const frames = new Uint8Array(9 * 1024 * 1024);
  for (const extension of ['mp4', 'webm']) {
    const video = new Blob([frames], { type: `video/${extension}` });
    const meta = { podcast: { video, narration: 'not sent' } };
    const before = calls.length;
    await assert.rejects(context.api.share.publish('podcast', 'poster', meta), /yüklemeyi onayla/);
    assert.equal(calls.length, before);
    const result = await context.api.share.publish('podcast', 'poster', { ...meta, uploadConsent: true });
    const link = new URL(result.url);
    assert.match(link.pathname, new RegExp(`^/results/[0-9a-f-]{36}\\.${extension}$`));
    assert.equal(link.search, '');
    assert.equal(result.publicBlob, true);
    const { url, options } = calls.at(-1);
    assert.equal(url === result.url + new URL(sas).search, true);
    assert.equal(options.method, 'PUT');
    assert.equal(options.headers['If-None-Match'], '*');
    assert.equal(options.headers['Content-Type'], video.type);
    assert.strictEqual(options.body === video, true, 'Send the original video Blob, not the poster, story, or JSON');
  }
  assert.equal(calls.length, 2);
});

test('video sharing needs a Blob grant and never returns a link after a failed upload', async () => {
  const { context, calls, apply } = photoSharingHarness();
  context.CONFIG = { ai: { mode: 'live' } };
  vm.runInContext(sourceBetween('const SavedSamples =', 'function shareUrlFor(') + '\nglobalThis.api = API;', context);
  const publish = video => context.api.share.publish('podcast', 'poster', { podcast: { video }, uploadConsent: true });
  const video = new Blob(['fixture frames'], { type: 'video/webm' });
  assert.equal(context.api.share.videoStatus().code, 'share_blob_required');
  await assert.rejects(publish(video), /Azure Blob yükleme SAS/);
  await apply(containerSasFixture('https://kiosktest.blob.core.windows.net/results'));
  await assert.rejects(publish(new Blob([], { type: 'video/webm' })), /MP4 veya WebM/);
  await assert.rejects(publish(new Blob(['poster'], { type: 'image/jpeg' })), /MP4 veya WebM/);
  assert.equal(calls.length, 0);
  let attempts = 0;
  for (const [status, error] of [[403, /Azure yükleme izni/], [200, /video yüklemesini onaylamadı/]]) {
    context.fetch = async () => {
      attempts++;
      return new Response(null, { status });
    };
    await assert.rejects(publish(video), error);
  }
  assert.equal(attempts, 2, 'A failed PUT never probes the public link or automatically retries');
});

test('public Blob QR does not expose a URL when Azure rejects creation', async () => {
  const { context, apply } = photoSharingHarness();
  const container = 'https://kiosktest.blob.core.windows.net/results';
  await apply(containerSasFixture(container));
  const calls = [];
  context.fetch = async url => {
    calls.push(new URL(url).pathname);
    return new Response(null, { status: 412 });
  };
  const image = 'data:image/jpeg;base64,aW1hZ2U=';
  await assert.rejects(context.share.publish(image), /Mevcut fotoğraf paylaşılmadı/);
  assert.equal(calls.length, 1, 'No automatic retry after a write is rejected');
});

test('public Blob QR reports a stale session grant before any upload', async () => {
  const { context, calls } = photoSharingHarness();
  context.saved = { blobSas: containerSasFixture('https://kiosktest.blob.core.windows.net/results', {
    se: new Date(Date.now() - 60_000).toISOString(),
  }) };
  assert.deepEqual({ ...await context.share.status() }, { available: false, code: 'share_blob_invalid' });
  await assert.rejects(context.share.publish('data:image/jpeg;base64,aW1hZ2U='), /süresi dolmuş/);
  assert.equal(calls.length, 0);
});

test('Apply saves the Foundry key and SAS together and clears the SAS when its field is blank', async () => {
  const { context, calls, apply } = photoSharingHarness();
  const container = 'https://kiosktest.blob.core.windows.net/results';
  const sas = containerSasFixture(container);
  const image = 'data:image/jpeg;base64,aW1hZ2U=';
  context.saved = { key: 'foundry-fixture' };
  context.location = { protocol: 'https:', hostname: 'kiosk.example.test', origin: 'https://kiosk.example.test' };
  await assert.rejects(context.share.publish(image), /Connections bölümünde Azure Blob yükleme SAS/);
  assert.equal(calls.length, 0, 'No upload without a Create grant on Pages');
  await apply(sas, 'replacement-fixture');
  assert.equal(context.saved.key, 'replacement-fixture');
  assert.equal(context.saved.blobSas, sas);
  await apply(' ', 'replacement-fixture');
  assert.equal(context.saved.blobSas, '');
  assert.equal(context.saved.key, 'replacement-fixture');
});

test('container SAS sharing refuses broader grants and sanitizes denied uploads', async () => {
  const { context, apply } = photoSharingHarness();
  const container = 'https://kiosktest.blob.core.windows.net/results';
  const image = 'data:image/jpeg;base64,aW1hZ2U=';
  for (const fields of [{ sr: 'b' }, { sp: 'rc' }, { sp: 'rcw' }, { sp: 'rl' }, { spr: 'https,http' }]) {
    await assert.rejects(apply(containerSasFixture(container, fields)), /HTTPS only ve yalnızca Create/);
  }
  await assert.rejects(apply(containerSasFixture(container, { se: new Date(Date.now() - 1).toISOString() })), /süresi dolmuş/);
  await apply(containerSasFixture(container));
  let attempts = 0;
  context.fetch = async (_url, options) => {
    attempts++;
    assert.equal(options.method, 'PUT');
    return new Response('private-fixture-do-not-show', {
      status: 403, headers: { 'x-ms-error-code': 'AuthenticationFailed' },
    });
  };
  await assert.rejects(context.share.publish(image), error => /Azure SAS imzasını/.test(error.message) && !error.message.includes('private-fixture'));
  assert.equal(attempts, 1, 'A failed upload never probes or returns a phone link');
});

test('private sharing POSTs only image bytes and accepts a short HTTPS application link', async () => {
  const { context, calls, link, expires } = photoSharingHarness();
  for (const mime of ['image/png', 'image/jpeg', 'image/webp']) {
    const result = await context.share.publish(`data:${mime};base64,aW1hZ2U=`);
    const call = calls.at(-1);
    assert.equal(call.url, '/api/share');
    assert.equal(result.url, link);
    assert.equal(call.options.method, 'POST');
    assert.deepEqual(Object.keys(call.options.headers), ['Content-Type']);
    assert.equal(call.options.headers['Content-Type'], mime);
    assert.equal(await call.options.body.text(), 'image');
    assert.equal(result.expires, expires);
  }
});

test('private sharing rejects a signed or unsafe URL and exposes only known server error hints', async () => {
  const { context, link, expires } = photoSharingHarness();
  const image = 'data:image/png;base64,aW1hZ2U=';
  for (const url of [link + '?sig=private-test-secret', link.replace('https:', 'http:'), 'https://azure.blob.core.windows.net/container/file.png']) {
    context.fetch = async () => Response.json({ url, expires, localOnly: false }, { status: 201 });
    await assert.rejects(context.share.publish(image), error => /geçerli bir görsel bağlantısı/.test(error.message) && !error.message.includes('private-test-secret'));
  }
  context.fetch = async () => Response.json({ code: 'storage_permissions', detail: 'private-test-secret' }, { status: 502 });
  await assert.rejects(context.share.publish(image), error => /Read ve Create/.test(error.message) && !error.message.includes('private-test-secret'));
  context.fetch = async () => Response.json({ code: 'private-test-secret' }, { status: 502 });
  await assert.rejects(context.share.publish(image), error => /sunucusuna ulaşılamadı/.test(error.message) && !error.message.includes('private-test-secret'));
});

test('private sharing accepts the direct read-only route, not retired Pages readers', async () => {
  const { context, expires, link } = photoSharingHarness();
  const image = 'data:image/png;base64,aW1hZ2U=';
  context.fetch = async () => Response.json({ url: link, expires, localOnly: false }, { status: 201 });
  assert.equal((await context.share.publish(image)).url, link);
  for (const [invalid, localOnly] of [
    [`https://kiosk.example.test/mai-kiosk/foto/#${'a'.repeat(32)}`, false],
    [`https://kiosk.example.test/mai-kiosk/share.html#${'a'.repeat(32)}`, false],
    [link + '#fragment', false], [link + '/oops', false], [link, true],
  ]) {
    context.fetch = async () => Response.json({ url: invalid, expires, localOnly }, { status: 201 });
    await assert.rejects(context.share.publish(image), /geçerli bir görsel bağlantısı/);
  }
});

test('short and dense share links use correct byte-mode QR matrices and a four-module quiet zone', () => {
  const context = vm.createContext({ TextEncoder });
  const qr = vm.runInContext(sourceBetween('const QR =', '/* ==========================================================================') + 'QR;', context);
  // Independent qrcodegen 1.8 byte-mode vectors (M, mask 0, no ECC boost).
  for (const [length, expected] of [
    [32, '398e5b59bf0c5ef658b324ce5e307c464c02a1c12ccbafbb0c14d9b1de9b4661'],
    [205, 'ef5f9d6fc5cb07e0a8c735fa8938c62c4f377fd5f6bd595977ec5aa6656c9ea0'],
    [460, '80c97857b9cafd49950bcbdf465c77f267d6d7c8480b03951e109f741bad5ca7'],
  ]) {
    const url = 'https://example.test/results/photo.jpg?fixture=' + 'a'.repeat(length);
    const { size, modules } = qr.encode(url, 'M', 0);
    const digest = createHash('sha256').update(modules.flat().map(Number).join('')).digest('hex');
    assert.equal(digest, expected);
    assert.ok(qr.svg(url).includes(`viewBox="0 0 ${size + 8} ${size + 8}"`));
    assert.match(qr.svg(url), /<path d="M4 4h7/);
  }
});

test('sharing uses saved Demo files, keeps video sharing and requires consent for private photo uploads', async () => {
  const calls = [];
  const context = vm.createContext({
    URL, document: { baseURI: 'https://example.test/mai-kiosk/' },
    CONFIG: { ai: { mode: 'mock' } },
    PhotoSharing: { blobStatus: () => null, publish: async image => { calls.push(['python-share', image]); return { url: 'https://example.test/short' }; } },
    Backend: { post: async (...args) => { calls.push(args); return { url: 'https://example.test/result.jpg' }; } },
    uid: () => 'synthetic-id',
  });
  vm.runInContext(sampleSource, context);
  vm.runInContext(sourceBetween('const SavedSamples =', 'function shareUrlFor(') + '\nglobalThis.api = API;', context);
  for (const theme of ['snowglobe', 'popart']) {
    const result = await context.api.share.publish('photo', '', { theme });
    assert.equal(result.url, 'https://example.test/mai-kiosk/samples/photo-socar-blocky.jpg');
    assert.equal(result.demo, true);
  }
  assert.equal((await context.api.share.publish('lab', '')).url, 'https://example.test/mai-kiosk/samples/reference-photo/malzeme-modul.jpg');
  assert.equal((await context.api.share.publish('podcast', '')).url, 'https://example.test/mai-kiosk/samples/podcast/enerji-anisi.mp4');
  context.CONFIG.ai.mode = 'live';
  await assert.rejects(context.api.share.publish('photo', ''), /yüklemeyi onayla/);
  context.CONFIG.ai.shareUploadUrl = 'https://example.test/share';
  await assert.rejects(context.api.share.publish('podcast', 'synthetic-image'), /yüklemeyi onayla/);
  const result = await context.api.share.publish('podcast', 'synthetic-image', { uploadConsent: true });
  assert.equal(result.url, 'https://example.test/result.jpg');
  assert.equal(calls[0][0], 'https://example.test/share');
  assert.equal(JSON.stringify(calls[0][1]), '{"image":"synthetic-image","meta":{"exp":"podcast","uploadConsent":true}}');
  context.Backend.post = async () => ({ url: 'javascript:void(0)' });
  await assert.rejects(context.api.share.publish('podcast', 'synthetic-image', { uploadConsent: true }), /HTTP veya HTTPS/);
  await context.api.share.publish('photo', 'synthetic-image', { uploadConsent: true, theme: 'blocky' });
  assert.deepEqual(calls[1], ['python-share', 'synthetic-image']);
});

test('the compact result reveals the saved video QR without a photo-upload action', async () => {
  const url = 'https://kiosk.example.test/samples/podcast/enerji-anisi.mp4';
  const qrBox = { hidden: true }, link = { hidden: true }, status = {};
  const context = vm.createContext({
    API: { live: false, share: { publish: async () => ({ url, demo: true }) } },
    STATE: {}, Sound: { success() {} }, icon: () => '', esc: value => value,
    $: selector => ({ '.qr-box': qrBox, '.qr-url': status, '.qr-link': link })[selector] || null,
    shareQrHTML: href => { assert.equal(href, url); return '<svg role="img"></svg>'; },
  });
  vm.runInContext(sourceBetween('function resultViewHTML(', '/* Genel etkileşimler */'), context);
  const html = context.resultViewHTML({ hideImage: true });
  assert.match(html, /<div class="qr-box" hidden><\/div>/);
  assert.doesNotMatch(html, /data-share-action/);
  context.mountResult({ addEventListener() {} }, { alive: true, timeout() {} }, { exp: 'podcast' });
  assert.equal(qrBox.hidden, true);
  await new Promise(setImmediate);
  assert.equal(qrBox.hidden, false);
  assert.match(qrBox.innerHTML, /<svg/);
  assert.equal(link.hidden, false);
  assert.equal(link.href, url);
});

test('the legacy canvas mock still pixelates the blocky package and keeps the source in other themes', async () => {
  const pack = { naturalWidth: 1000, naturalHeight: 300 };
  let output;
  const context = vm.createContext({
    packImage: async () => pack,
    makeCanvas: (width, height) => {
      const g = { imageSmoothingEnabled: true, drawImage() {} };
      output = { width, height, getContext: () => g };
      return output;
    },
  });
  vm.runInContext(sourceBetween('async function photoPackImage(', '/* Karakter sorusu ikonları'), context);
  assert.equal(await context.photoPackImage({}, { id: 'snowglobe' }), pack);
  const pixel = await context.photoPackImage({}, { id: 'blocky' });
  assert.ok(pixel.width <= 64 && pixel.height <= 64);
  assert.equal(pixel.getContext('2d').imageSmoothingEnabled, false);
  assert.ok(Math.abs(pixel.width / pixel.height - pack.naturalWidth / pack.naturalHeight) < 0.1);
});

test('GPT Lab requests use the OpenAI v1 endpoint and strict structured output; MAI retains its endpoint', async () => {
  for (const model of ['gpt-5.4-mini', 'MAI-Thinking-1']) {
    let request;
    const context = vm.createContext({
      CONFIG: { ai: { labDeployment: model } },
      MAI: { request: async (route, body, api) => {
        request = { route, body, api };
        return { ok: true, json: async () => ({ choices: [{ finish_reason: 'stop', message: { content: '{"name":"Test"}' } }] }) };
      } },
    });
    vm.runInContext(sourceBetween('const LAB_COPY_LIMITS =', '/* ---------- Mock üreticiler'), context);
    vm.runInContext(sourceBetween('const Chat = {', 'const Backend = {') + '\nglobalThis.chat = Chat;', context);
    assert.equal((await context.chat.json('Instructions', 'Choices')).name, 'Test');
    if (model.startsWith('gpt-')) {
      assert.equal(request.api, 'openai/v1');
      assert.equal(request.body.messages[0].role, 'developer');
      assert.equal(request.body.response_format.json_schema.strict, true);
      assert.deepEqual(Array.from(request.body.response_format.json_schema.schema.required), ['name', 'slogan', 'story', 'visualDirection']);
      assert.match(request.body.response_format.json_schema.schema.properties.visualDirection.description, /360 characters/);
      assert.match(request.body.response_format.json_schema.schema.properties.name.description, /one short word/);
      assert.match(request.body.response_format.json_schema.schema.properties.slogan.description, /never more than three/);
    } else {
      assert.equal(request.api, 'mai/v1');
      assert.equal(request.body.response_format, undefined);
    }
  }
});

test('Lab copy validates character and word limits instead of truncating or using mock text', async () => {
  const good = { name: 'Modüla', slogan: 'Düzenini sen kur.', story: 'Düzenleyicinin bölmeleri bir araya gelir.', visualDirection: 'Matte teal trays on a neutral podium.' };
  let response = good, calls = 0, instructions, choices;
  const context = vm.createContext({
    CONFIG: { ai: { labDeployment: 'gpt-5.4-mini' } },
    STUDIO_BRAND: { partnerName: 'SOCAR Türkiye' },
    Chat: { json: async (system, input) => { calls++; instructions = system; choices = JSON.parse(input); return response; } },
  });
  vm.runInContext(sourceBetween('const LAB_COPY_LIMITS =', '/* ---------- Mock üreticiler'), context);
  const lab = sourceBetween('  lab: {\n    async concept', '  share: {');
  vm.runInContext(`globalThis.API = { get live() { return true; }, ${lab} };`, context);
  const picks = { material: { name: 'Polipropilen (PP)', en: 'polypropylene' }, features: [{ name: 'Mat yüzey', en: 'matte finish', color: '#ccc' }], use: { name: 'Düzenleme', en: 'an organizer' } };
  assert.equal((await context.API.lab.concept(picks)).name, good.name);
  assert.equal(choices.rdNote, '');
  const note = 'Sade bir görünüm olsun.\nKoyu yeşil kullan.';
  await context.API.lab.concept({ ...picks, rdNote: `  ${note}  ` });
  assert.equal(choices.rdNote, note);
  assert.equal(choices.material, picks.material.name);
  assert.deepEqual(choices.features, picks.features.map(feature => feature.name));
  assert.equal(choices.use, picks.use.name);
  assert.match(instructions, /Tasarım notunu tercih verisi/);
  await context.API.lab.concept({ ...picks, rdNote: 'x'.repeat(500) });
  assert.equal(choices.rdNote.length, 500);
  const beforeInvalidNote = calls;
  await assert.rejects(context.API.lab.concept({ ...picks, rdNote: 'x'.repeat(501) }), /en fazla 500 karakter/);
  await assert.rejects(context.API.lab.concept({ ...picks, rdNote: null }), /metin olmalıdır/);
  assert.equal(calls, beforeInvalidNote);
  assert.equal(context.validateLabCopy({ ...good, name: 'x'.repeat(16) }).name.length, 16);
  assert.equal(context.validateLabCopy({ ...good, slogan: 'Çıtır mola' }).slogan, 'Çıtır mola');
  assert.equal(context.validateLabCopy({ ...good, slogan: '  Molana\tçıtır\nışıltı.  ' }).slogan, 'Molana\tçıtır\nışıltı.');
  response = { ...good, name: 'x'.repeat(17) };
  await assert.rejects(context.API.lab.concept(picks), /karakter sınırını aştı/);
  response = { ...good, name: 'Fıstık Işığı' };
  await assert.rejects(context.API.lab.concept(picks), /name alanı için kelime sınırını aştı/);
  response = { ...good, slogan: 'Molana çıtır bir ışıltı.' };
  await assert.rejects(context.API.lab.concept(picks), /slogan alanı için kelime sınırını aştı/);
  response = { ...good, story: ' ' };
  await assert.rejects(context.API.lab.concept(picks), /eksik bir konsept/);
  const before = calls;
  context.CONFIG.ai.labDeployment = '';
  await assert.rejects(context.API.lab.concept(picks), /metin modeli dağıtımı seçin/);
  assert.equal(calls, before);
});

test('Materials Lab uses design features instead of food ingredients', () => {
  const context = vm.createContext({
    STATE: { lab: { materialId: 'pp', featureIds: [] } },
    SCREENS: {},
    esc: value => value,
    icon: name => `<svg data-icon="${name}"></svg>`,
  });
  vm.runInContext(sourceBetween('const LAB_BASES =', '/* ---------- "Biliyor muydun?"'), context);
  vm.runInContext(sourceBetween('function designFeatureChoices(', "SCREENS['lab.moment'] ="), context);
  const rendered = context.SCREENS['lab.flavor'].render();
  assert.equal([...rendered.matchAll(/data-flavor=/g)].length, 8);
  assert.match(rendered, /Modüler yapı/);
  assert.match(rendered, /Mat yüzey/);
  assert.doesNotMatch(rendered, /undefined|gofret|çikolata|lezzet/i);
});

test('Laboratory generation waits for copy and never requests an image when copy fails', async () => {
  const order = [];
  let task, releaseCopy;
  const copyReady = new Promise(resolve => { releaseCopy = resolve; });
  const context = vm.createContext({
    DOMException, AbortController,
    STATE: { lab: {} },
    SCREENS: {},
    $: () => null,
    FlaskViz() {},
    labStages: () => [],
    labPicks: () => ({ material: { name: 'PP' }, features: [{ name: 'Mat', color: 'green' }], use: { name: 'Düzenleme' } }),
    runGenView: (_el, _ctx, options) => { task = options.task; return new Promise(() => {}); },
    API: { live: true, lab: {
      concept: async () => { order.push('copy'); await copyReady; return { name: 'Generated name' }; },
      design: async concept => { assert.equal(concept.name, 'Generated name'); order.push('image'); return 'generated image'; },
    } },
  });
  vm.runInContext(sourceBetween("SCREENS['lab.gen'] =", "SCREENS['lab.result'] ="), context);
  const ctx = { alive: true, tips: [], cleanup() {} };
  context.SCREENS['lab.gen'].mount({}, ctx);
  const generation = task();
  assert.deepEqual(order, ['copy']);
  releaseCopy();
  await generation;
  assert.deepEqual(order, ['copy', 'image']);
  context.API.lab.concept = async () => { throw new Error('Copy validation failed'); };
  await assert.rejects(task(), /Copy validation failed/);
  assert.deepEqual(order, ['copy', 'image']);
  let releaseAbandoned;
  context.API.lab.concept = () => new Promise(resolve => { releaseAbandoned = resolve; });
  const abandoned = task();
  ctx.alive = false;
  releaseAbandoned({ name: 'Abandoned copy' });
  await assert.rejects(abandoned, error => error.name === 'AbortError');
  assert.deepEqual(order, ['copy', 'image']);
});

test('live Laboratory creates an unbranded prototype and adds both logos only to the export', async () => {
  const images = [], concept = { name: 'Modüla', slogan: 'Düzenini sen kur', materialEn: 'polypropylene', featureEn: 'a matte finish', useEn: 'a desk organizer', visualDirection: 'Teal forms on a podium' };
  const brand = { partnerName: 'SOCAR Türkiye' };
  const context = vm.createContext({
    CONFIG: { ai: { endpoint: 'test' } }, STUDIO_BRAND: brand,
    MAI: {
      generate: async (...args) => { images.push(args); return 'generated'; },
      edit: () => assert.fail('An initial concept must not have an image reference'),
    },
    composePhoto: async (image, signingBrand) => { assert.equal(signingBrand, brand); return `signed:${image}`; },
  });
  vm.runInContext(sourceBetween('function buildMaterialPrompt(', 'const LAB_COPY_LIMITS'), context);
  vm.runInContext(`globalThis.API = { live: true, ${sourceBetween('  lab: {\n    async concept', '  share: {')} };`, context);
  assert.equal(await context.API.lab.design(concept), 'signed:generated');
  const [prompt, width, height] = images[0];
  assert.deepEqual([width, height], [896, 1120]);
  for (const term of ['desk organizer', 'polypropylene', 'matte finish', 'KONSEPT', 'SOCAR Türkiye']) assert.ok(prompt.includes(term));
  assert.doesNotMatch(prompt, /Ülker|reference image/i);
});

test('canvas packaging renderer draws the real logo instead of a typeset imitation', async () => {
  const logo = { naturalWidth: 1200, naturalHeight: 384 }, images = [], text = [];
  const gradient = { addColorStop() {} };
  const g = new Proxy({
    drawImage: (...args) => images.push(args),
    fillText: value => text.push(value),
    measureText: () => ({ width: 20 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  }, { get: (target, name) => target[name] || (() => {}) });
  const context = vm.createContext({
    CONFIG: { event: { productBrand: 'Ülker', productLogo: 'assets/ulker-logo.png' } },
    loadImage: async src => { assert.equal(src, 'assets/ulker-logo.png'); return logo; },
    makeCanvas: () => ({ getContext: () => g, toDataURL: () => 'demo-pack' }),
    mulberry32: () => () => 0.5, hashStr: () => 1, TAU: Math.PI * 2, FONT_T: 'font',
    shade: color => color, trUp: value => value.toUpperCase(), trLow: value => value.toLowerCase(),
    cfont: () => '', wrapLines: (_g, value) => [value],
    rr() {}, softDot() {}, spaced() {}, burstPath() {}, drawBrandBand() {},
  });
  vm.runInContext(sourceBetween('function drawFlowPack(', '/* ==========================================================================\n   Yapay zekâ / servis'), context);
  const concept = { baseId: 'gofret', baseName: 'Gofret', name: 'Test', slogan: 'Slogan', colors: ['red', 'green'], flavorColors: ['green'], flavorText: 'Fıstık' };
  assert.equal(await context.renderPackaging(concept), 'demo-pack');
  assert.equal(images.length, 1);
  assert.equal(images[0][0], logo);
  assert.ok(Math.abs(images[0][3] / images[0][4] - 1200 / 384) < 0.0001);
  assert.ok(images[0][3] / 880 >= 0.12 && images[0][3] / 880 <= 0.15, 'Logo remains subordinate to the product name');
  assert.ok(!text.includes('ülker'));
});

test('Laboratory revisions send only the existing concept and preserve it on failures', async () => {
  const previous = JSON.parse(fs.readFileSync(path.join(__dirname, 'samples', 'reference-photo', 'malzeme-modul.json'), 'utf8')).concept;
  const original = JSON.stringify(previous), previousBlob = new Blob(['previous']);
  const edits = [], textCalls = [];
  let response = { ...previous, visualDirection: 'Use a calmer background; preserve the organizer.' };
  const context = vm.createContext({
    CONFIG: { ai: { endpoint: 'https://test.example' } }, STUDIO_BRAND: { partnerName: 'SOCAR Türkiye' },
    Chat: { json: async (system, user, signal) => { textCalls.push({ system, input: JSON.parse(user), signal }); return response; } },
    resizeDataUrl: async (image, width, height) => { assert.equal(image, 'previous-image'); assert.deepEqual([width, height], [896, 1120]); return 'previous-blob'; },
    dataUrlToBlob: image => { assert.equal(image, 'previous-blob'); return previousBlob; },
    MAI: { edit: async (prompt, refs, signal) => { edits.push({ prompt, refs, signal }); return 'revised-raw'; } },
    composePhoto: async (image, brand) => { assert.equal(image, 'revised-raw'); assert.equal(brand.partnerName, 'SOCAR Türkiye'); return 'revised-image'; },
  });
  vm.runInContext(sourceBetween('function buildMaterialPrompt(', '/* ---------- Mock üreticiler'), context);
  vm.runInContext(`globalThis.API = { live: true, ${sourceBetween('  lab: {\n    async concept', '  share: {')} };`, context);
  const request = { image: 'previous-image', concept: previous, instruction: '  Arka planı sadeleştir.  ' };
  const controller = new AbortController();
  const result = await context.API.lab.revise(request, { signal: controller.signal });
  assert.equal(result.img, 'revised-image');
  assert.equal(result.concept.name, previous.name);
  assert.equal(JSON.stringify(previous), original);
  assert.deepEqual(textCalls[0].input.previousCopy, Object.fromEntries(['name', 'slogan', 'story', 'visualDirection'].map(key => [key, previous[key]])));
  assert.equal(textCalls[0].input.instruction, 'Arka planı sadeleştir.');
  assert.deepEqual(Array.from(edits[0].refs), [previousBlob]);
  assert.equal(edits[0].signal, controller.signal);
  assert.match(edits[0].prompt, /Reference image 1 is the existing concept design/);
  assert.match(edits[0].prompt, /Omit any existing kiosk signature/);
  assert.doesNotMatch(edits[0].prompt, /Reference image 2|Ülker/);
  for (const instruction of ['', '   ', null, 'x'.repeat(501)]) {
    await assert.rejects(context.API.lab.revise({ ...request, instruction }), /değişikliği yaz|en fazla 500/);
  }
  assert.equal(textCalls.length, 1);
  response = { ...previous, slogan: 'Bu slogan dört kelime' };
  await assert.rejects(context.API.lab.revise(request), /kelime sınırını aştı/);
  assert.equal(edits.length, 1);
  response = previous;
  await assert.rejects(context.API.lab.revise(request, { signal: controller.signal, onCopy: () => controller.abort() }), { name: 'AbortError' });
  assert.equal(edits.length, 1);
  context.API.live = false;
  await assert.rejects(context.API.lab.revise(request), /Demo Modunu kapat/);
  assert.equal(textCalls.length, 3);
  assert.equal(JSON.stringify(previous), original);
});

test('the Lab revision animates the previous design and never replaces it after cancellation', async () => {
  const image = 'previous-design', palette = ['#22d3a0'];
  const request = { image, concept: { featureColors: palette }, instruction: 'Kenarları yuvarlat.' };
  const canvas = {}, pending = Promise.withResolvers();
  let motionReduced = false, animation, preview, click, cleanup, signal;
  const context = vm.createContext({
    AbortController, SCREENS: {}, STATE: { lab: { result: image, revision: request } },
    matchMedia: () => ({ matches: motionReduced }),
    tipsFor: () => [],
    genViewHTML: options => { preview = options.preview; return ''; },
    $: () => canvas,
    ParticlePortrait: (...args) => { animation = args; },
    runGenView: (_el, _ctx, { task }) => task(),
    API: { live: true, lab: { revise(input, options) {
      assert.equal(input, request);
      signal = options.signal;
      return pending.promise;
    } } },
    App: { go: screen => { assert.equal(screen, 'lab.result'); ctx.alive = false; cleanup(); } },
  });
  const ctx = { alive: true, cleanup(fn) { cleanup = fn; } };
  const el = { addEventListener(_type, handler) { click = handler; } };
  vm.runInContext(sourceBetween("SCREENS['lab.revision.gen'] =", 'function downloadImage('), context);
  const screen = context.SCREENS['lab.revision.gen'];
  screen.render(ctx);
  assert.equal(preview.src, image);
  screen.mount(el, ctx);
  assert.equal(animation[0], canvas);
  assert.equal(animation[2].src, image);
  assert.equal(animation[2].palette, palette);
  click({ target: { closest: () => true } });
  assert.equal(signal.aborted, true);
  pending.resolve({ img: 'late-design', concept: {} });
  await new Promise(setImmediate);
  assert.equal(context.STATE.lab.result, image);
  assert.equal(context.STATE.lab.revision, null);
  motionReduced = true;
  animation = null;
  context.STATE.lab.revision = request;
  screen.mount(el, { ...ctx, alive: true });
  assert.equal(animation, null);
});

test('podcast recording setup rejects blocked audio or cancellation and closes its context', async () => {
  let timeout, closed = 0;
  class AudioContextStub {
    state = 'suspended';
    resume() { return new Promise(() => {}); }
    async close() { this.state = 'closed'; closed++; }
  }
  const context = vm.createContext({
    window: { AudioContext: AudioContextStub },
    document: Object.assign(new EventTarget(), { hidden: false }), AbortController, AbortSignal,
    HTMLCanvasElement: { prototype: { captureStream() {} } },
    MediaRecorder: { isTypeSupported: () => true },
    setTimeout(callback) { timeout = callback; return 1; },
    clearTimeout() {},
  });
  new vm.Script(fs.readFileSync(path.join(__dirname, 'podcast-video.js'), 'utf8') + '\nthis.Video = PodcastVideo;').runInContext(context);
  for (const mode of ['timeout', 'cancel']) {
    const controller = new AbortController();
    const session = context.Video.prepare(controller.signal);
    const rejected = assert.rejects(session.ready, mode === 'timeout' ? /Video sesi başlatılamadı/ : /cancelled/);
    if (mode === 'timeout') timeout();
    else controller.abort(new Error('Test setup cancelled'));
    await rejected;
    await session.dispose();
    assert.equal(session.context.state, 'closed');
  }
  assert.equal(closed, 2);
});

test('Lezzet 2.0 Demo uses the supplied JPG unchanged and only falls back when it is absent', async () => {
  const image = 'data:image/jpeg;base64,' + Buffer.from('mock-image').toString('base64');
  const paths = [];
  let status = 200, compositions = 0;
  const context = vm.createContext({
    byId: (list, id) => list.find(item => item.id === id), API: { live: false }, nextUid: () => 'demo',
    fetch: async path => {
      paths.push(path);
      return { status, ok: status === 200, blob: async () => ({ type: 'image/jpeg' }) };
    },
    FileReader: class { readAsDataURL() { this.result = image; this.onload(); } },
    loadImage: async source => assert.equal(source, image),
    composePhoto: async source => { assert.match(source, /^data:image\/svg\+xml/); compositions++; return 'illustration'; },
  });
  vm.runInContext(sampleSource, context);
  vm.runInContext(sourceBetween('const LAB_BASES =', 'const LAB_MATERIALS =') +
    sourceBetween('const SavedSamples =', 'function studioTopic(') +
    inventionSource.slice(0, inventionSource.indexOf('function inventionRedirect(')) +
    '\nglobalThis.invention = Invention;', context);
  const values = { base: 'gofret', flavor: 'antep', power: 'flight' };
  const first = await context.invention.generate(values, { fast: true });
  const second = await context.invention.generate({ ...values, power: 'ice' }, { fast: true });
  assert.equal(first.savedDemo, true);
  assert.equal(first.image, image);
  assert.equal(second.image, image, 'A saved demo does not depend on the visitor’s selection');
  assert.deepEqual(paths, ['samples/invention-demo.jpg', 'samples/invention-demo.jpg']);
  assert.equal(compositions, 0, 'An already finished result is not recomposed');
  status = 404;
  assert.equal((await context.invention.generate(values, { fast: true })).image, 'illustration');
  status = 500;
  await assert.rejects(context.invention.generate(values, { fast: true }), /HTTP 500/);
  assert.equal(compositions, 1);
});

test('invention prompts use three distinct compositions with the selected flavor and side or location variations', () => {
  const context = vm.createContext({ byId: (list, id) => list.find(item => item.id === id) });
  vm.runInContext(sourceBetween('const LAB_BASES =', 'const LAB_MATERIALS =') +
    inventionSource.slice(0, inventionSource.indexOf('function inventionRedirect(')), context);
  assert.deepEqual(Array.from(vm.runInContext('INVENTION_POWERS.map(power => power.id)', context)), ['flight', 'gravity', 'ice']);
  const design = context.inventionPicks({ base: 'bar', flavor: 'hcevizi', power: 'flight' });
  const prompt = context.buildInventionPrompt(design);
  assert.equal(design.title, 'Kokoro Pervane');
  assert.match(prompt, /inventor stands on the right.*FLIES at upper left.*waves its raised open hand/);
  assert.match(context.buildInventionPrompt(design, 1), /inventor stands on the left.*FLIES at upper right/);
  assert.match(prompt, /image 1 only as the likeness.*molded chocolate bar.*coconut as the only featured flavor.*shredded coconut/);
  const gravity = context.inventionPicks({ base: 'biskuvi', flavor: 'tuzlu', power: 'gravity' });
  assert.match(context.buildInventionPrompt(gravity), /inventor FLOATING.*small objects float separately.*robot stays ON THE FLOOR.*contact shadow.*salt crystals/);
  const ice = context.inventionPicks({ base: 'kek', flavor: 'visne', power: 'ice' });
  const winter = [0, 1, 2].map(variation => context.buildInventionPrompt(ice, variation));
  assert.equal(new Set(winter).size, 3);
  for (const scene of winter) assert.match(scene, /Istanbul.*Galata Bridge.*Golden Horn.*snow covers the street/);
  for (const scene of [prompt, context.buildInventionPrompt(gravity), ...winter]) {
    assert.match(scene, /Image 2 is the official Ülker wordmark.*small, legible red-and-white.*front of the chocolate torso.*one fifth of the torso width/);
  }
  assert.throws(() => context.inventionPicks({ base: 'bar', flavor: 'hcevizi', power: 'teleport' }), /bir süper güç/);
  assert.throws(() => context.inventionPicks({ base: 'bar', flavor: ['findik', 'hcevizi'], power: 'flight' }), /bir lezzet/);
});

const toyChoices = { materialId: 'pp', featureIds: ['modular', 'color'], powerId: 'flight' };
function toyHarness(globals = {}) {
  const context = vm.createContext({
    byId: (list, id) => list.find(item => item.id === id),
    SCREENS: {}, createCameraScreen: () => ({}), nextUid: () => 'example',
    ...globals,
  });
  vm.runInContext(sourceBetween('const LAB_MATERIALS =', '/* ---------- "Biliyor muydun?" kutuları') +
    sourceBetween('const STUDIO_BRAND =', '/* ---------- Deneyimler') + toySource, context);
  return context;
}

test('Süper Dost blocks incomplete designs and puts both features and the power into the portrait', () => {
  const context = toyHarness({ STATE: { toy: {} } });
  assert.equal(context.toyRedirect(), 'toy.base');
  context.STATE.toy.materialId = 'pp';
  for (const featureIds of [[], ['modular'], ['matte', 'matte'], ['modular', 'color', 'window'], ['color', 'unknown']]) {
    context.STATE.toy.featureIds = featureIds;
    assert.equal(context.toyRedirect(), 'toy.features');
    assert.throws(() => context.toyPicks({ ...toyChoices, featureIds }), /iki farklı tasarım özelliği/);
  }
  context.STATE.toy.featureIds = toyChoices.featureIds;
  assert.equal(context.toyRedirect(), 'toy.power');
  context.STATE.toy.powerId = 'flight';
  assert.equal(context.toyRedirect(), null);
  const flight = context.toyPicks(toyChoices);
  const prompt = context.buildToyPrompt(flight);
  assert.match(prompt, /vertical 4:5.*selfie \(image 1\) only for the visitor’s likeness/);
  assert.match(prompt, /polypropylene \(PP\): a turquoise molded shell.*snap-fit torso panels.*contrasting color accents.*warm orange/);
  assert.match(prompt, /visitor waist up on the left.*toy hovers freely at shoulder height on the right.*waves/);
  assert.match(context.buildToyPrompt(flight, 1), /visitor waist up on the right.*toy hovers freely at shoulder height on the left/);
  assert.match(context.buildToyPrompt(context.toyPicks({ ...toyChoices, materialId: 'yype', powerId: 'gravity' })),
    /high-density polyethylene \(HDPE\).*visitor floats.*toy stays grounded.*contact shadow/);
  assert.match(context.buildToyPrompt(context.toyPicks({ ...toyChoices, materialId: 'pvc', powerId: 'ice' })),
    /polyvinyl chloride \(PVC\).*snowy Caspian waterfront promenade in Baku.*ice crystals.*not made of ice/);
  for (const powerId of ['flight', 'gravity', 'ice']) {
    const prompt = context.buildToyPrompt(context.toyPicks({ ...toyChoices, powerId }), 1);
    assert.match(prompt, /Reference image 2 is the official SOCAR flame and wordmark.*once.*upper chest.*unmirrored/);
  }
});

test('Süper Dost Demo embeds the SOCAR chest badge without mirroring it or processing a selfie', async () => {
  const badge = 'data:image/png;base64,' + Buffer.from('logo fixture').toString('base64');
  const logo = { naturalWidth: 2550, naturalHeight: 777 };
  const context = toyHarness({
    API: { live: false },
    async resizeDataUrl() { assert.fail('Demo must not process a selfie'); },
    async loadImage(src) { assert.equal(src, 'assets/socar-lockup-dark.png'); return logo; },
    makeCanvas(w, h) {
      assert.deepEqual([w, h], [192, 59]);
      return {
        getContext: () => ({ drawImage: (...args) => assert.deepEqual(args, [logo, 0, 0, 192, 59]) }),
        toDataURL: type => { assert.equal(type, 'image/png'); return badge; },
      };
    },
    async composePhoto(src, brand) {
      assert.match(src, /^data:image\/svg\+xml/);
      assert.equal(brand.partnerName, 'SOCAR Türkiye');
      return decodeURIComponent(src.slice(src.indexOf(',') + 1));
    },
  });
  const draw = async (choices, variation = 0) =>
    (await context.generateToyFriend({ ...toyChoices, ...choices, photo: 'unused-photo' }, { variation })).image;
  const flight = await draw({});
  assert.match(flight, /width="480" height="600"/);
  assert.equal([...flight.matchAll(/<image href="([^"]+)"/g)].map(match => match[1]).join(), badge);
  const mirrored = await draw({}, 1);
  assert.match(mirrored, /translate\(480\) scale\(-1 1\)/);
  assert.match(mirrored, /<g transform="scale\(-1 1\)">\s*<rect[^>]*>\s*<image href="data:image\/png;base64,/);
  for (const choices of [
    { materialId: 'pvc' }, { featureIds: ['modular', 'window'] }, { featureIds: ['matte', 'color'] }, { powerId: 'ice' },
  ]) {
    assert.notEqual(await draw(choices), flight);
  }
});

test('Süper Dost Live sends the approved selfie first and the SOCAR logo second', async () => {
  const selfie = new Blob(['synthetic'], { type: 'image/jpeg' });
  const logo = new Blob(['logo fixture'], { type: 'image/png' });
  let requests = 0, ready = 0, logoUnavailable = false;
  const context = toyHarness({
    API: { live: true }, CONFIG: { ai: { photoSize: { w: 896, h: 1120 } } },
    async resizeDataUrl(src, w, h) {
      assert.equal(src, 'approved-selfie');
      assert.deepEqual([w, h], [896, 1120]);
      return 'prepared';
    },
    dataUrlToBlob(src) { assert.equal(src, 'prepared'); return selfie; },
    async prepareStudioReference(src, label, { background }) {
      assert.equal(src, 'assets/socar-lockup-dark.png');
      assert.equal(background, '#14223e');
      if (logoUnavailable) throw new Error(`${label} hazırlanamadı.`);
      return logo;
    },
    MAI: { async edit(prompt, images, _signal, options) {
      requests++;
      assert.match(prompt, /polypropylene.*snap-fit torso panels.*contrasting color accents.*toy hovers/);
      assert.match(prompt, /Reference image 2 is the official SOCAR flame and wordmark/);
      assert.deepEqual(Array.from(images), [selfie, logo]);
      assert.ok(options.preparePhoto);
      options.onConnectionReady();
      return 'model-image';
    } },
    async composePhoto(src, brand) { assert.equal(src, 'model-image'); assert.equal(brand.partnerName, 'SOCAR Türkiye'); return 'finished-photo'; },
  });
  await assert.rejects(context.generateToyFriend(toyChoices), /fotoğrafını çek ve onayla/);
  await assert.rejects(context.generateToyFriend({ ...toyChoices, photo: 'approved-selfie' }, {
    signal: AbortSignal.abort(new Error('Photo screen closed')),
  }), /Photo screen closed/);
  logoUnavailable = true;
  await assert.rejects(context.generateToyFriend({ ...toyChoices, photo: 'approved-selfie' }), /SOCAR logosu hazırlanamadı/);
  assert.equal(requests, 0);
  logoUnavailable = false;
  const result = await context.generateToyFriend({ ...toyChoices, photo: 'approved-selfie' }, { onConnectionReady: () => ready++ });
  assert.equal(result.image, 'finished-photo');
  assert.equal(requests, 1);
  assert.equal(ready, 1);
});

test('kiosk, gallery and Copilot application scripts parse', () => {
  new vm.Script(engine);
  new vm.Script(sampleSource);
  new vm.Script(inventionSource);
  new vm.Script(fs.readFileSync(path.join(__dirname, 'kiosk-session.js'), 'utf8'));
  new vm.Script(fs.readFileSync(path.join(__dirname, 'podcast.js'), 'utf8'));
  new vm.Script(fs.readFileSync(path.join(__dirname, 'podcast-video.js'), 'utf8'));
  new vm.Script(fs.readFileSync(path.join(__dirname, 'podcast-music.js'), 'utf8'));
  new vm.Script(fs.readFileSync(path.join(__dirname, 'copilot', 'app.js'), 'utf8'));
  for (const name of ['index.html', 'samples.html', path.join('copilot', 'index.html')]) {
    const content = fs.readFileSync(path.join(__dirname, name), 'utf8');
    for (const match of content.matchAll(/<script>([\s\S]*?)<\/script>/g)) new vm.Script(match[1]);
  }
});

test('stopping a Copilot run aborts its in-flight Foundry request', async () => {
  const context = vm.createContext({
    AbortSignal,
    FormData,
    CONFIG: { ai: { endpoint: 'https://test.services.ai.azure.com', apiKey: 'test' } },
    fetch: (_url, { signal }) => new Promise((_, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }),
  });
  vm.runInContext(sourceBetween('const MAI = {', 'const Chat = {') + '\nglobalThis.mai = MAI;', context);
  const controller = new AbortController();
  const request = context.mai.request('images/generations', {}, undefined, controller.signal);
  controller.abort();
  await assert.rejects(request, { name: 'AbortError' });
});

test('Talk Me stays disabled until configured and opens valid destinations in a separate tab', () => {
  const warnings = [];
  const context = vm.createContext({
    URL,
    CONFIG: { talkMeUrl: '' },
    document: { baseURI: 'https://example.test/event/', createElement: tag => ({ tag }) },
    console: { warn: message => warnings.push(message) },
  });
  vm.runInContext(sourceBetween('function createTalkMeTab()', 'const Samples ='), context);
  const tab = context.createTalkMeTab();
  assert.equal(tab.textContent, 'Talk Me');
  assert.equal(tab.tag, 'button');
  assert.equal(tab.disabled, true);
  assert.equal(tab.href, undefined);
  assert.equal(warnings.length, 0);

  for (const [address, expected] of [
    ['./talk-me.html', 'https://example.test/event/talk-me.html'],
    ['https://example.test/talk', 'https://example.test/talk'],
  ]) {
    context.CONFIG.talkMeUrl = address;
    const link = context.createTalkMeTab();
    assert.equal(link.tag, 'a');
    assert.equal(link.href, expected);
    assert.equal(link.target, '_blank');
    assert.equal(link.rel, 'noopener noreferrer');
  }
  context.CONFIG.talkMeUrl = 'data:text/plain,example';
  assert.equal(context.createTalkMeTab().disabled, true);
  assert.equal(warnings.length, 1);
});

test('release-hidden experiences stay hidden without or with saved preferences', () => {
  for (const saved of [null, '[]']) {
    const context = vm.createContext({
      window: new EventTarget(),
      localStorage: { getItem: () => saved },
    });
    const choices = vm.runInContext(visibilitySource + '\nExperienceVisibility;', context);
    assert.equal(choices.isVisible('invention'), false);
    assert.ok(!choices.ids.includes('invention'));
    assert.equal(choices.isVisible('photo'), true);
    assert.equal(choices.isVisible('toy'), true);
    assert.throws(() => choices.setVisible('invention', true), /Invalid experience visibility change/);
  }
});

test('experience visibility persists across windows, updates both ways, and reports a failed save', () => {
  const preferences = new Map(), transitions = [];
  function open() {
    const window = new EventTarget();
    const store = {
      getItem: key => preferences.get(key) ?? null,
      setItem: (key, value) => preferences.set(key, value),
    };
    const context = vm.createContext({ console, window, localStorage: store });
    const choices = vm.runInContext(visibilitySource + '\nExperienceVisibility;', context);
    return { window, store, choices, receive(key) { window.dispatchEvent(Object.assign(new Event('storage'), { key })); } };
  }
  const kiosk = open();
  assert.equal(kiosk.choices.isVisible('photo'), true);
  kiosk.choices.subscribe(() => transitions.push(kiosk.choices.isVisible('photo')));
  kiosk.choices.setVisible('photo', false);
  const [key] = preferences.keys();
  const copilot = open();
  assert.equal(copilot.choices.isVisible('photo'), false);
  assert.equal(copilot.choices.isVisible('lab'), true);
  copilot.choices.setVisible('lab', false);
  kiosk.choices.setVisible('photo', true);
  copilot.receive(key);
  assert.equal(copilot.choices.isVisible('photo'), true);
  assert.equal(copilot.choices.isVisible('lab'), false);
  assert.deepEqual(transitions, [false, true]);
  copilot.store.setItem = () => { throw new Error('Storage denied'); };
  assert.throws(() => copilot.choices.setVisible('photo', false), /Storage denied/);
  assert.equal(copilot.choices.isVisible('photo'), true);
  preferences.clear();
  copilot.receive(null);
  assert.equal(copilot.choices.isVisible('lab'), true);
});

test('gallery shows only the latest visible attempts, then applies experience and search filters', () => {
  class Element {
    constructor(value = '') { this.value = value; this.children = []; }
    append(...nodes) { this.children.push(...nodes); }
    replaceChildren(...nodes) { this.children = nodes; }
    addEventListener() {}
    setAttribute() {}
  }
  const content = fs.readFileSync(path.join(__dirname, 'samples.html'), 'utf8');
  const nodes = Object.fromEntries(['kind', 'search', 'gallery', 'count', 'empty', 'demoReference']
    .map(id => [`#${id}`, new Element(id === 'kind' ? 'all' : '')]));
  const scripts = [...content.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  const context = vm.createContext({
    window: new EventTarget(), localStorage: { getItem: () => null, setItem() {} },
    document: {
      querySelector: selector => nodes[selector],
      createElement: () => new Element(),
    },
  });
  vm.runInContext(sampleSource + '\n' + visibilitySource, context);
  vm.runInContext(scripts.at(-1)[1], context);
  assert.equal(nodes['#demoReference'].href, vm.runInContext('SAMPLE_PHOTO_SOURCE', context));
  assert.equal(nodes['#gallery'].children.length, 9);
  assert.equal(nodes['#count'].textContent, '9 / 9 örnek');
  const memory = nodes['#gallery'].children.find(card => card.children[0].children.some(node => node.textContent === '2004 · Denizcilik · Liman ziyareti'));
  assert.ok(memory);
  const memoryLinks = memory.children[0].children.at(-1).children;
  assert.ok(memoryLinks.some(link => link.href === 'samples/podcast/enerji-anisi.mp4'));
  assert.ok(!memoryLinks.some(link => link.textContent === 'Ham PNG'));
  const paths = () => nodes['#gallery'].children.map(card => card.children[0].href);
  assert.equal(paths().filter(url => /^samples\/photo-/.test(url)).length, 7);
  assert.ok(paths().includes('samples/reference-photo/malzeme-modul.jpg'));
  assert.ok(!paths().some(url => url?.includes('samples/reference-photo/pack-')));
  nodes['#kind'].value = 'photo';
  context.render();
  assert.equal(nodes['#gallery'].children.length, 7);
  nodes['#search'].value = 'SOCAR Türkiye';
  context.render();
  assert.deepEqual(paths(), ['samples/photo-socar-blocky.jpg']);
  nodes['#search'].value = 'Lezzet 2.0';
  context.render();
  assert.deepEqual(paths(), []);
  nodes['#search'].value = '';
  nodes['#kind'].value = 'pack';
  context.render();
  assert.equal(nodes['#gallery'].children.length, 1);
  nodes['#search'].value = 'Polipropilen';
  context.render();
  assert.equal(nodes['#gallery'].children.length, 0);
  nodes['#search'].value = 'Modüla';
  context.render();
  assert.equal(nodes['#gallery'].children.length, 1);
  assert.equal(nodes['#empty'].hidden, true);
  nodes['#kind'].value = 'all';
  nodes['#search'].value = 'Reklam';
  context.render();
  assert.equal(nodes['#gallery'].children.length, 1);
  nodes['#kind'].value = 'podcast';
  context.render();
  assert.equal(nodes['#gallery'].children.length, 0);
  assert.equal(nodes['#empty'].hidden, false);
  nodes['#search'].value = '';
  context.render();
  assert.equal(nodes['#gallery'].children.length, 1);
  assert.equal(nodes['#empty'].hidden, true);
  nodes['#kind'].value = 'all';
  const attemptCount = vm.runInContext('SAMPLE_ATTEMPTS.length', context);
  context.render();
  const visibleCount = nodes['#gallery'].children.length;
  vm.runInContext("SAMPLE_ATTEMPTS.push({ id: 'lab', title: 'Malzeme Laboratuvarı', product: 'Newest test', kind: 'pack', path: 'samples/new-lab', prompt: 'samples/new-lab.json' });", context);
  context.render();
  assert.equal(nodes['#gallery'].children.length, visibleCount);
  assert.ok(paths().includes('samples/new-lab.jpg'));
  assert.ok(!paths().includes('samples/reference-photo/malzeme-modul.jpg'));
  assert.equal(vm.runInContext('SAMPLE_ATTEMPTS.length', context), attemptCount + 1);
});
