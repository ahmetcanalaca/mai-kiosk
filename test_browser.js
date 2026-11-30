const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const net = require('node:net');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { before, after, describe, test } = require('node:test');
const { chromium, webkit } = require('playwright');

const themes = ['snowglobe', 'adface', 'blocky', 'factory', 'space', 'popart'];
const platforms = [
  { name: 'desktop Chromium', browser: 'chromium', viewport: { width: 1440, height: 900 } },
  { name: 'touch mobile Chromium', browser: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: 'mobile WebKit', browser: 'webkit', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
];
const endpoint = 'https://kiosk-test.services.ai.azure.com';
const key = 'browser-regression-placeholder';
const operatorPassword = 'browser-settings-fixture-only';
const png = fs.readFileSync(path.join(__dirname, 'assets', 'ulker-logo.png')).toString('base64');
const concept = JSON.parse(fs.readFileSync(path.join(__dirname, 'samples', 'reference-photo', 'pack-cake.json'), 'utf8')).concept;
const podcastMP3 = () => fs.readFileSync(path.join(__dirname, 'samples', 'podcast', 'radio-memory.mp3'));
const podcastStory = { title: 'Paylaşılan küçük mutluluk', advertisementHeadline: 'Çikolatalı Gofret ile paylaşmanın tadı', contextLead: 'güneşli bir yaz gününde',
  memorySentence: 'O gün kahramanımız okul çıkışında gofretini arkadaşlarıyla bölüşmüş, eve giden yolu gülüşerek biraz uzatmıştı.',
  endingSentence: 'Yıllar sonra o günü hatırladığında, aklında çikolatanın tadı ve birlikte paylaşılan küçük mutlulukların sıcaklığı kalmıştı.',
  memoryVisual: 'Younger selfie person sharing a wafer at a schoolyard.', endingVisual: 'Same person, clothes and schoolyard, continuing the memory.' };
const browsers = {};
let server, baseURL;

before(async () => {
  const listener = net.createServer();
  await new Promise(resolve => listener.listen(0, '127.0.0.1', resolve));
  const port = listener.address().port;
  await new Promise(resolve => listener.close(resolve));
  baseURL = `http://localhost:${port}`;
  // Use the real handlers without loading workstation configuration or enabling live storage.
  server = spawn('python', ['-B', '-c', `
from functools import partial
from sys import argv
from local_server import LocalHandler, LocalServer
with LocalServer(("127.0.0.1", int(argv[1])), partial(LocalHandler, directory=argv[2])) as server:
    print("ready", flush=True)
    server.serve_forever()
`, String(port), __dirname], { cwd: __dirname, stdio: ['ignore', 'pipe', 'pipe'] });
  let errors = '';
  server.stderr.on('data', data => { errors = (errors + data).slice(-2000); });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.once('exit', code => reject(new Error(`Test server exited (${code}): ${errors}`)));
    server.stdout.once('data', resolve);
  });
  assert.equal((await fetch(baseURL)).status, 200);
}, { timeout: 120000 });

after(async () => {
  try {
    await Promise.allSettled(Object.values(browsers).map(async launch => (await launch).close()));
  } finally { server?.kill(); }
});

async function withPage(platform, task) {
  const { name, browser, ...options } = platform;
  const instance = await (browsers[browser] ??= browser === 'chromium' ? chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHROMIUM_CHANNEL } : {}),
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  }) : webkit.launch());
  const context = await instance.newContext({ ...options, reducedMotion: 'reduce', acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const state = { calls: [], photoProbes: 0, probeFailures: 0, errors: [], localFailures: [], failure: null, hasTouch: Boolean(options.hasTouch), windowsWebKit: process.platform === 'win32' && browser === 'webkit' };
  page.on('pageerror', error => state.errors.push(error.message));
  page.on('requestfailed', request => {
    if (request.url().startsWith(baseURL)) state.localFailures.push({ path: new URL(request.url()).pathname, error: request.failure()?.errorText });
  });
  await page.addInitScript(() => {
    window.cameraTest = { calls: 0, streams: [] };
    if (!navigator.mediaDevices) return;
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async constraints => {
      window.cameraTest.calls++;
      const stream = await original(constraints);
      window.cameraTest.streams.push(stream);
      return stream;
    };
  });
  await page.route('**/local-config', route => route.fulfill({ json: {} }));
  await page.route('**/samples/reference.jpeg', route => route.fulfill({ contentType: 'image/png', body: Buffer.from(png, 'base64') }));
  await page.route('https://**/*', async route => {
    const request = route.request();
    assert.ok(request.url().startsWith(endpoint + '/') || request.url() === 'https://api.microsoft.ai/v3/search/web', 'No real external service may be called by a regression test');
    if (request.method() === 'HEAD') {
      assert.equal(request.url(), endpoint + '/mai/v1/images/edits');
      assert.equal(request.headers()['api-key'], undefined);
      assert.equal(request.postDataBuffer(), null);
      state.photoProbes++;
      if (state.probeFailures > 0) { state.probeFailures--; return route.abort('failed'); }
      return route.fulfill({ status: 405 });
    }
    state.calls.push({ path: new URL(request.url()).pathname, key: request.headers()['api-key'] || request.headers()['ocp-apim-subscription-key'] || request.headers()['x-apikey'], body: request.postDataBuffer()?.toString('utf8'), bytes: request.postDataBuffer(), contentType: request.headers()['content-type'] });
    if (state.failure === 'hold') return;
    if (state.failure === 'network') return route.abort('failed');
    if (state.failure === 'unauthorized') return route.fulfill({ status: 401, json: { error: 'Test authorization failure' } });
    if (request.url() === 'https://api.microsoft.ai/v3/search/web') {
      assert.equal(request.headers()['x-apikey'], 'webiq-test-placeholder');
      return route.fulfill({ json: { webResults: state.failure === 'no-sources' ? [] : [
        { title: 'Intercepted test archive', url: 'https://example.test/school-calendar', content: 'Okullar 2004 yılında haziranda kapandı.' },
        { title: 'Intercepted test archive', url: 'https://example.test/school-calendar', content: 'Okullar 2004 yılında eylülde açıldı.' },
      ] } });
    }
    if (request.url().endsWith('/tts/cognitiveservices/v1')) {
      if (state.holdSpeech) return;
      if (state.failure === 'speech') return route.fulfill({ status: 503, body: 'Speech unavailable' });
      return route.fulfill({ contentType: 'audio/mpeg', body: state.failure === 'invalid-audio' ? Buffer.from('Not an MP3') : podcastMP3().subarray(0, 24000) });
    }
    const text = request.url().includes('chat/completions');
    if (text && request.postDataJSON().response_format?.json_schema?.name === 'podcast_age') return route.fulfill({ json: { choices: [{ message: { content: JSON.stringify(state.ageResponse || { hasSingleFace: true, estimatedAge: 80 }) } }] } });
    if (text && request.postDataJSON().response_format?.json_schema?.name === 'period_headlines') return route.fulfill({ json: { choices: [{ message: { content: JSON.stringify({ facts: [
      { text: 'Okullar 2004 yılında haziranda kapandı.', sourceIndex: 0 },
      { text: 'Okullar 2004 yılında eylülde açıldı.', sourceIndex: 1 },
    ] }) } }] } });
    if (!text && state.holdImage) return;
    if (text && state.failure === 'invalid-copy') return route.fulfill({ json: { choices: [{ message: { content: '{"name":""}' } }] } });
    await route.fulfill({ json: text
      ? { choices: [{ message: { content: JSON.stringify(state.copy || (request.postDataJSON().response_format?.json_schema?.name === 'radio_theater' ? podcastStory : concept)) } }] }
      : state.failure === 'missing-image' ? { data: [] } : { data: [{ b64_json: state.png || png }] } });
  });
  try {
    await task(page, state);
    assert.deepEqual(state.errors, [], `${name}: no uncaught browser exceptions`);
  } catch (error) {
    if (state.localFailures.length) console.error('Local asset failures:', JSON.stringify(state.localFailures));
    if (process.env.KIOSK_TEST_ARTIFACTS) {
      fs.mkdirSync(process.env.KIOSK_TEST_ARTIFACTS, { recursive: true });
      await page.screenshot({ path: path.join(process.env.KIOSK_TEST_ARTIFACTS, `failure-${browser}-${Date.now()}.png`), fullPage: true });
    }
    throw error;
  } finally {
    await context.close();
  }
}

async function submitSettingsPassword(surface) {
  await surface.locator('#settingsPassword').fill(operatorPassword);
  if (await surface.locator('#settingsConfirm').isVisible()) await surface.locator('#settingsConfirm').fill(operatorPassword);
  await surface.locator('#settingsUnlockButton').click();
}

async function applyTestConnection(surface) {
  const form = surface.locator('#connection:not([inert])');
  await form.locator('[name="endpoint"]').fill(endpoint);
  await form.locator('[name="key"]').fill(key);
  await form.locator('[name="webIQKey"]').fill('webiq-test-placeholder');
  await form.locator('[name="imageModel"]').fill('test-image');
  await form.locator('[name="labModel"]').fill('gpt-test-text');
  await surface.locator('#applyLaunch').click();
}

async function resumeSavedMode(page, ui) {
  const surface = ui === 'classic' ? page.frameLocator('.shared-settings-host iframe') : page;
  await surface.locator('#settingsLock[open]').waitFor();
  await submitSettingsPassword(surface);
  await surface.locator('#settings[open]').waitFor();
  await applyTestConnection(surface);
  await page.waitForFunction(() => API.live);
  if (ui === 'classic') await page.locator('.shared-settings-host').waitFor({ state: 'hidden' });
}

async function unlockSettings(surface) {
  await surface.locator('#settings[open], #settingsLock[open]').waitFor();
  if (await surface.locator('#settingsLock').isVisible()) await submitSettingsPassword(surface);
  await surface.locator('#settings[open]').waitFor();
}

async function settingsButton(page) {
  if (!await page.locator('#settings[open], #settingsLock[open]').count()) {
    if (await page.locator('#openSidebar').isVisible()) await page.locator('#openSidebar').click();
    await page.locator('[data-action="settings"]').click();
  }
  await unlockSettings(page);
  await page.locator('[data-settings-tab="connections"]').click();
}

async function initialize(page, state, ui, live, scheme = 'light', site = baseURL) {
  state.calls.length = 0;
  await page.goto(`${site}/${ui === 'classic' ? '' : 'copilot/'}?scoutTheme=${scheme}${ui === 'classic' ? '' : `&ui=${ui}`}`);
  const classic = ui === 'classic';
  const savedLive = await page.evaluate(() => FoundrySettings.loadMode() === 'live');
  if (savedLive) await resumeSavedMode(page, ui);
  if (live || savedLive) {
    if (classic) {
      await screenIs(page, 'home');
      await page.locator('.settings-fab').click();
    } else await settingsButton(page);
    const settings = classic ? page.frameLocator('.shared-settings-host iframe') : page;
    await unlockSettings(settings);
    if (live) {
      await settings.locator('[data-settings-tab="connections"]').click();
      await applyTestConnection(settings);
    } else {
      await settings.locator('[data-settings-tab="connections"]').click();
      await settings.locator('#launchDemo').click();
    }
    if (classic) {
      await page.waitForFunction(live => typeof API !== 'undefined' && API.live === live && !Settings.open, live);
    } else await settings.locator('#settings').waitFor({ state: 'hidden' });
  }
  await page.waitForFunction(live => API.live === live, live);
  await page.evaluate(() => { CONFIG.sound = false; CONFIG.ambientMotion = false; CONFIG.mock.speed = 0; });
}

describe('Copilot tabbed settings', () => {
  test('a new connection requires the actual Foundry image deployment name', () => withPage(platforms[0], async (page, state) => {
    await initialize(page, state, 'chat', false);
    await settingsButton(page);
    const form = page.locator('#connection:not([inert])'), model = form.locator('[name="imageModel"]');
    await form.locator('[name="endpoint"]').fill(endpoint);
    await form.locator('[name="key"]').fill(key);
    assert.equal(await model.inputValue(), '');
    await page.locator('#applyLaunch').click();
    assert.equal(await model.evaluate(input => input.validity.valueMissing), true);
    assert.equal(await page.evaluate(() => API.live), false);
    await model.fill('custom-image-deployment');
    await page.locator('#applyLaunch').click();
    await page.waitForFunction(() => API.live && CONFIG.ai.imageDeployment === 'custom-image-deployment');
    assert.equal(state.calls.length, 0, 'Saving connection settings does not start image generation');
  }));
  for (const platform of platforms.filter(platform => platform.browser === 'chromium')) {
    test(`${platform.name}: the operator password keeps Connections and Voice private until unlock`, { timeout: 35000 }, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'chat', true);
      assert.equal(await page.evaluate(() => API.live && OperatorVault.unlocked), true);
      await settingsButton(page);
      assert.equal(await page.locator('#settingsLock').isVisible(), false, 'Closing Settings does not lock the page');
      const form = page.locator('#connection:not([inert])');
      assert.equal(await form.locator('[name="key"]').inputValue(), key);
      await form.locator('[name="key"]').fill('unsaved-test-placeholder');
      await page.locator('#voiceTab').click();
      await page.locator('#voiceModel').fill('en-US-AvaMultilingualNeural');
      await page.locator('#voiceSettings [type="submit"]').click();
      await page.getByText('Voice saved.').waitFor();
      const saved = await page.evaluate(() => OperatorVault.read());
      assert.equal(saved.key, key, 'Voice saving cannot commit unsaved connection edits');
      assert.equal(saved.voice, 'en-US-AvaMultilingualNeural');
      assert.equal(await page.evaluate(plain => localStorage.getItem(FoundrySettings.storageKey).includes(plain), key), false);
      await page.reload();
      assert.equal(await page.evaluate(() => !API.live && !OperatorVault.unlocked && CONFIG.ai.apiKey === ''), true);
      assert.equal(await page.locator('#settings').isVisible(), false);
      assert.equal(await page.locator('#shell').isVisible(), false, 'A saved live connection does not open Demo on reload');
      await page.locator('#settingsLock[open]').waitFor();
      await page.locator('#settingsPassword').fill('incorrect-fixture-password');
      await page.locator('#settingsUnlockButton').click();
      await page.getByText('Parola yanlış veya ayar kasası açılamadı.').waitFor();
      assert.equal(await page.locator('#settings').isVisible(), false);
      assert.equal(await page.locator('#shell').isVisible(), false);
      await resumeSavedMode(page, 'chat');
      assert.equal(await page.locator('#shell').isVisible(), true);
      assert.equal(await page.locator('#settings').isVisible(), false, 'Applying credentials for a new session resumes Live');
      await settingsButton(page);
      assert.equal(await form.locator('[name="key"]').inputValue(), key);
      await page.locator('#voiceTab').click();
      assert.equal(await page.locator('#voiceModel').inputValue(), saved.voice);
      assert.equal(state.calls.length, 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }));
  }
});

describe('opening mode and interface choices', { concurrency: 3 }, () => {
  test('classic resumes the saved live connection on reload without falling back to Demo on cancel', { timeout: 35000 }, () => withPage(platforms[0], async (page, state) => {
    await initialize(page, state, 'classic', true);
    await page.reload();
    const host = page.locator('.shared-settings-host');
    const settings = page.frameLocator('.shared-settings-host iframe');
    await settings.locator('#settingsLock[open]').waitFor();
    assert.equal(await page.evaluate(() => !API.live && !OperatorVault.unlocked && CONFIG.ai.apiKey === ''), true);
    assert.equal(await page.locator('.exp-card').count(), 0);
    await settings.locator('[data-action="closeSettingsLock"]').click();
    await host.waitFor({ state: 'hidden' });
    assert.equal(await page.getByRole('heading', { name: 'Canlı mod kilitli' }).isVisible(), true);
    assert.equal(await page.locator('.exp-card').count(), 0);
    await page.getByRole('button', { name: 'Canlı modu aç', exact: true }).click();
    await resumeSavedMode(page, 'classic');
    await screenIs(page, 'home');
    assert.equal(await screen(page, '.exp-card').count(), 4);
    assert.equal(await screen(page, '.live-chip').isVisible(), false);
    assert.equal(state.calls.length, 0, 'Unlocking the saved connection does not start generation');
  }));
  for (const platform of platforms) {
    test(`${platform.name}: Home stays selected and Library previews samples without losing the chat`, { timeout: 45000 }, () => withPage(platform, async (page, state) => {
      for (const ui of ['chat', 'cowork']) {
        await initialize(page, state, ui, false);
        if (await page.locator('#openSidebar').isVisible()) await page.locator('#openSidebar').click();
        assert.equal(await page.locator('#homeTab').getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('#codeTab').isDisabled(), true);
        assert.deepEqual(await page.locator('#pinned [data-agent]').evaluateAll(cards => cards.map(card => card.dataset.agent)), ['photo', 'lab', 'podcast', 'invention']);
        await page.locator('#pinned [data-agent="photo"]').click();
        await page.locator('#conversation [data-action="start"]').click();
        const firstReply = await agentText(page);
        if (await page.locator('#openSidebar').isVisible()) await page.locator('#openSidebar').click();
        await page.locator('nav [data-action="library"]').click();
        assert.equal(await page.locator('#library').isVisible(), true);
        assert.equal(await page.locator('#conversation').isVisible(), false);
        assert.equal(await page.locator('#libraryGrid [data-sample]').count(), 12);
        await page.locator('[data-action="libraryFilter"]').click();
        await page.locator('#libraryKind').selectOption('photo');
        assert.equal(await page.locator('#libraryGrid [data-sample]').count(), 6);
        await page.locator('[data-action="librarySearch"]').click();
        await page.locator('#libraryInput').fill('unmatched-library-query');
        assert.equal(await page.locator('#libraryGrid [data-sample]').count(), 0);
        await page.locator('#libraryInput').fill('');
        await page.locator('#libraryKind').selectOption('podcast');
        await page.locator('[data-library-view="list"]').click();
        assert.equal(await page.locator('#libraryGrid').evaluate(node => node.classList.contains('list-view')), true);
        await page.locator('[data-library-view="grid"]').click();
        await page.locator('#libraryGrid [data-sample="0"]').click();
        assert.equal(await page.locator('#sampleDialog').evaluate(node => node.open), true);
        assert.ok((await page.locator('#sampleBody video').getAttribute('src')).endsWith('radio-theater.mp4'));
        await page.locator('[data-action="closeSample"]').click();
        if (await page.locator('#openSidebar').isVisible()) await page.locator('#openSidebar').click();
        await page.locator('#recent [data-thread]').first().click();
        assert.equal(await agentText(page), firstReply);
        assert.equal(await page.locator('#homeTab').getAttribute('aria-pressed'), 'true');
        assert.equal(await page.locator('#codeTab').isDisabled(), true);
        assert.equal(state.calls.length, 0, 'Browsing samples does not start generation');
      }
    }));
  }
  for (const platform of platforms) {
    test(`${platform.name}: the classic gear reuses unlock only within the current page`, { timeout: 35000 }, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'classic', false);
      await screenIs(page, 'home');
      const gear = page.locator('.settings-fab'), host = page.locator('dialog.shared-settings-host');
      const settings = page.frameLocator('dialog.shared-settings-host iframe');
      await gear.click();
      await settings.getByRole('heading', { name: 'Ayar parolası oluştur' }).waitFor();
      assert.equal(await settings.locator('#settings').isVisible(), false);
      await unlockSettings(settings);
      await settings.locator('[data-action="closeSettings"]').click();
      await host.waitFor({ state: 'hidden' });
      await gear.click();
      await settings.locator('#settings[open]').waitFor();
      assert.equal(await settings.locator('#settingsLock').isVisible(), false);
      await page.reload();
      await screenIs(page, 'home');
      assert.equal(await page.evaluate(() => OperatorVault.unlocked), false);
      await gear.click();
      await settings.locator('#settingsLock[open]').waitFor();
      assert.equal(await settings.locator('#settingsConfirm').isVisible(), false);
      await settings.locator('[data-action="closeSettingsLock"]').click();
      await host.waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => API.live), false);
      assert.equal(state.calls.length, 0);
    }));
  }
});

const screen = (page, selector = '') => page.locator(`.screen.is-in${selector ? ' ' + selector : ''}`);
const option = (page, index) => page.locator(`#messages [data-choice="${index}"]`);
const screenIs = (page, id, timeout = 15000) => page.waitForFunction(value => App.cur.id === value && App.cur.el.classList.contains('is-in'), id, { timeout });
const multipart = call => new Response(call.bytes, { headers: { 'Content-Type': call.contentType } }).formData();
const syntheticPhoto = (page, color = '#2c78b4') => page.evaluate(color => {
  const c = makeCanvas(448, 560);
  const g = c.getContext('2d');
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#f9df92';
  g.fillRect(160, 76, 128, 132);
  g.fillStyle = '#151820';
  g.fillRect(180, 118, 18, 18);
  g.fillRect(250, 118, 18, 18);
  return c.toDataURL('image/png');
}, color);
const photoFile = (data, name = 'test-selfie.png') => ({ name, mimeType: 'image/png', buffer: Buffer.from(data.split(',')[1], 'base64') });
async function startAgent(page, id) {
  await page.locator(`#cards [data-agent="${id}"]`).click();
  await page.locator('#conversation [data-action="start"]').click();
  await agentText(page);
  const offset = await page.locator('#messages .user-turn[data-message]').last().evaluate(node =>
    node.getBoundingClientRect().top - document.getElementById('scroll').getBoundingClientRect().top);
  assert.ok(Math.abs(offset - 16) < 2, `Last user input must stay aligned at the top: ${offset}`);
}
async function agentText(page, selector = '#messages .answer-text') {
  await page.waitForFunction(() => !document.querySelector('#messages .typing-response, #messages .streaming-answer'));
  return page.locator(selector).last().innerText();
}
async function approve(page, ui, live) {
  if (ui === 'cowork' || live) {
    assert.equal(await page.locator('.artifact').count(), 0);
    await page.locator('#messages [data-action="approve"]').click();
  }
  await page.locator('.artifact img').waitFor();
}
async function output(page, state, ui, live, samplePath) {
  const image = ui === 'classic' ? screen(page, '.res-img') : page.locator('.artifact img').last();
  await image.waitFor();
  await page.waitForFunction(selector => {
    const image = document.querySelector(selector);
    return image?.complete && image.naturalWidth > 0;
  }, ui === 'classic' ? '.screen.is-in .res-img' : '.artifact img');
  assert.equal((await image.getAttribute('src')).startsWith('data:image/jpeg;base64,'), true);
  if (!live) {
    assert.equal(state.calls.length, 0);
    const bytes = Buffer.from((await image.getAttribute('src')).split(',')[1], 'base64');
    assert.deepEqual(bytes, fs.readFileSync(path.join(__dirname, samplePath)));
    assert.equal(await page.evaluate(() => window.cameraTest.calls), 0);
  } else {
    assert.ok(state.calls.length > 0);
    assert.ok(state.calls.every(call => call.key === key));
    assert.deepEqual(await image.evaluate(node => [node.naturalWidth, node.naturalHeight]), [1080, 1350]);
  }
}

async function classicPhotoPose(page, theme, useSample = false, touch = false) {
  await screen(page, '[data-go="photo.quiz"]').click();
  await screen(page, '[data-pick]').first().click();
  await screen(page, '[data-go="photo.theme"]').click();
  assert.equal(await screen(page, '[data-act="next"]').isDisabled(), true);
  const card = screen(page, `button[data-theme="${theme}"] .theme-art`);
  await (touch ? card.tap() : card.click());
  if (useSample) await page.evaluate(() => {
    if (!navigator.mediaDevices) return;
    navigator.mediaDevices.getUserMedia = async () => {
      window.cameraTest.calls++;
      throw new DOMException('Camera permission denied for regression', 'NotAllowedError');
    };
  });
  const next = screen(page, '[data-act="next"]');
  await (touch ? next.tap() : next.click());
  await screenIs(page, 'photo.camera');
  assert.equal(await page.evaluate(() => STATE.photo.themeId), theme);
}

async function photoFlow(page, state, ui, live, index, setup, site = baseURL) {
  await initialize(page, state, ui, live, index % 2 ? 'dark' : 'light', site);
  if (setup) await setup();
  return generatePhoto(page, state, ui, live, index);
}

async function generatePhoto(page, state, ui, live, index) {
  const theme = themes[index];
  if (ui === 'classic') {
    await classicPhotoPose(page, theme, live, state.hasTouch);
    assert.equal(state.calls.length, 0, 'Opening the camera screen does not send a photo');
    if (live) {
      await page.waitForFunction(() => App.cur.el.dataset.state === 'error');
      assert.equal(await page.evaluate(() => STATE.photo.photo || null), null, 'No silent sample substitution');
      assert.equal(await screen(page, '[data-act="start"]').isVisible(), false);
      await screen(page, '[data-act="demo"]').click();
    } else {
      await screen(page, '[data-act="retake"]').click();
    }
    const approvePhoto = screen(page, '[data-act="start"]');
    await approvePhoto.waitFor();
    assert.equal(await page.evaluate(() => STATE.photo.photo), 'samples/reference.jpeg');
    assert.equal(state.calls.length, 0, 'Selecting an example is not consent to start generation');
    await approvePhoto.click();
    await screenIs(page, 'photo.result');
  } else {
    await startAgent(page, 'photo');
    assert.match(await agentText(page), /nasıl bir yıldızsın/);
    assert.equal(await option(page, 0).innerText(), 'Ortama güneş getiren');
    await option(page, 0).click();
    assert.match(await agentText(page), /hangi dünyada/);
    await option(page, index).click();
    assert.match(await agentText(page), live ? /kamerayı açıp/ : /Demo Modu/);
    assert.equal(state.calls.length, 0);
    await page.locator('#messages [data-choice]').filter({ hasText: 'Örnek fotoğrafı kullan' }).click();
    if (ui === 'cowork' || live) assert.equal(state.calls.length, 0, 'No generation before approval');
    await approve(page, ui, live);
  }
  await output(page, state, ui, live, `samples/photo-${theme}.jpg`);
  if (live) {
    assert.equal(state.calls.length, 1);
    assert.equal(state.calls[0].path, '/mai/v1/images/edits');
    const form = await multipart(state.calls[0]);
    const files = theme === 'space' ? ['ref1.jpg', 'ref2.png', 'ref3.png'] : ['ref1.jpg', 'ref2.png'];
    assert.deepEqual(form.getAll('image').map(file => file.name), files);
    assert.match(form.get('prompt'), /Reference image 2/);
  }
}

test('classic: six photo themes fill two desktop rows and lead to pose preview', () => withPage(platforms[0], async (page, state) => {
  await initialize(page, state, 'classic', false);
  await screen(page, '[data-go="photo.quiz"]').click();
  await screen(page, '[data-pick]').first().click();
  await screen(page, '[data-go="photo.theme"]').click();
  await screenIs(page, 'photo.theme');
  const cards = screen(page, '.theme-grid .theme-card');
  const layout = await cards.evaluateAll(nodes => nodes.map(node => [node.dataset.theme, node.offsetLeft, node.offsetTop]));
  assert.deepEqual(layout.map(([id]) => id), themes);
  const columns = layout.slice(0, 3).map(([, x]) => x);
  assert.equal(new Set(columns).size, 3);
  assert.deepEqual(layout.slice(3).map(([, x]) => x), columns);
  const [firstRow, secondRow] = [layout[0][2], layout[3][2]];
  assert.ok(firstRow < secondRow);
  assert.deepEqual(layout.map(([, , y]) => y), [firstRow, firstRow, firstRow, secondRow, secondRow, secondRow]);
  const next = screen(page, '[data-act="next"]');
  assert.equal(await next.isDisabled(), true);
  const blocky = screen(page, '.theme-grid button[data-theme="blocky"]');
  await blocky.click();
  assert.equal(await blocky.getAttribute('aria-pressed'), 'true');
  assert.match(await next.innerText(), /Poz vermeye geç/);
  await next.click();
  await screenIs(page, 'photo.camera');
  await screen(page, '[data-act="start"]').click();
  await screenIs(page, 'photo.result');
  await output(page, state, 'classic', false, 'samples/photo-blocky.jpg');
}));

for (const platform of platforms.filter(platform => platform.browser === 'chromium')) {
  test(`${platform.name}: the Yıldız Holding wordmark fits the header and appears in photo and packaging exports`, () => withPage(platform, async (page, state) => {
    await initialize(page, state, 'classic', false);
    await screenIs(page, 'home');
    const headerFits = async selector => {
      const logo = page.locator(selector);
      assert.equal(await logo.getAttribute('alt'), 'Yıldız Holding');
      assert.equal(await logo.evaluate(image => image.closest('.brand').textContent.trim()), 'Microsoft');
      const box = await logo.evaluate(async image => {
        await image.decode();
        const { left, right, width, height } = image.getBoundingClientRect();
        const header = image.closest('header');
        return {
          left, right, width, height, naturalRatio: image.naturalWidth / image.naturalHeight,
          stepsRight: header.querySelector('.steps')?.getBoundingClientRect().right ?? 0,
          gearLeft: header.querySelector('.settings-fab').getBoundingClientRect().left,
        };
      });
      assert.ok(box.width >= 48, 'The wordmark stays visible');
      assert.ok(Math.abs(box.width / box.height / box.naturalRatio - 1) < 0.02, 'The logo keeps its original proportions');
      assert.ok(box.left >= box.stepsRight && box.right <= box.gearLeft, 'The wordmark avoids the steps and settings button');
    };
    await headerFits('.screen.is-in .home-top .partner-logo');
    await screen(page, '[data-go="photo.quiz"]').click();
    await screenIs(page, 'photo.quiz');
    await headerFits('.topbar .partner-logo');

    const photo = await syntheticPhoto(page);
    const { signatures, hasSeparator } = await page.evaluate(async photo => {
      const prototype = CanvasRenderingContext2D.prototype, fillText = prototype.fillText;
      let hasSeparator = false, outputs;
      prototype.fillText = function (text, ...args) {
        hasSeparator ||= /^[×x]$/i.test(text.trim());
        return fillText.call(this, text, ...args);
      };
      try { outputs = await Promise.all([composePhoto(photo), composePack(photo, { name: 'Test', slogan: 'Test sloganı' })]); }
      finally { prototype.fillText = fillText; }
      const signatures = await Promise.all(outputs.map(async output => {
        const img = await loadImage(output);
        const g = makeCanvas(img.width, img.height).getContext('2d');
        g.drawImage(img, 0, 0);
        const pixels = g.getImageData(804, img.height - 101, 232, 26).data;
        let red = 0, white = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          const r = pixels[i], green = pixels[i + 1], b = pixels[i + 2];
          if (r > 140 && green < 75 && b < 115) red++;
          if (r > 155 && green > 155 && b > 155) white++;
        }
        return { width: img.width, height: img.height, red, white };
      }));
      return { signatures, hasSeparator };
    }, photo);
    assert.equal(hasSeparator, false, 'The image signature does not draw the separator');
    for (const { width, height, red, white } of signatures) {
      assert.deepEqual([width, height], [1080, 1350]);
      assert.ok(red > 20 && white > 150, `The export includes the red star and white wordmark (red: ${red}, white: ${white})`);
    }
    assert.equal(state.calls.length, 0);
  }));
}

test('Live blocky edits rebuild the selfie as a block character and foreground each exact wrapper', () => withPage(platforms[0], async (page, state) => {
  await initialize(page, state, 'classic', true);
  const photo = await syntheticPhoto(page);
  state.png = (await syntheticPhoto(page, '#d66c42')).split(',')[1];
  const result = await page.evaluate(photo => API.photo.generate({
    photo, product: byId(PRODUCTS, 'biskrem'), theme: byId(THEMES, 'blocky'), variation: 2,
  }), photo);
  assert.equal(state.calls.length, 1);
  assert.equal(state.calls[0].path, '/mai/v1/images/edits');
  const form = await multipart(state.calls[0]);
  assert.equal(form.get('model'), 'test-image');
  const prompt = form.get('prompt');
  assert.ok(prompt.length <= 2300);
  assert.match(prompt, /^Product first: reference image 2 is the hero.*legible wordmark and logo.*Do not pixelate the wrapper/);
  assert.match(prompt, /vertical 4:5.*front-facing on a low foreground grass step.*roughly half the frame width.*entire silhouette sharp, unobstructed/);
  assert.match(prompt, /Reference image 1 is for likeness only.*fully dressed 3D block character.*cuboid head.*square-pixel eyes.*stepped block hair.*block-shaped arms and hands/);
  assert.match(prompt, /No realistic human face, pasted selfie, flat portrait texture on the head or unconverted body parts/);
  assert.match(prompt, /beside the package.*both the face and the product sharp.*stepped cubic grass and soil.*cube-canopy trees/);
  assert.match(prompt, /Do not borrow game characters, skins, logos, UI or assets.*wrapper carries the only branding.*lowest 8%.*Variation 2/);
  assert.doesNotMatch(prompt, /Reference image 1 defines the person|chest level|points its index finger/);

  const files = form.getAll('image');
  assert.deepEqual(files.map(file => [file.name, file.type]), [['ref1.jpg', 'image/jpeg'], ['ref2.png', 'image/png']]);
  const expectedPhoto = await page.evaluate(photo => resizeDataUrl(photo, 896, 1120), photo);
  const first = Buffer.from(await files[0].arrayBuffer());
  const second = Buffer.from(await files[1].arrayBuffer());
  assert.ok(first.equals(Buffer.from(expectedPhoto.split(',')[1], 'base64')), 'The correct resized selfie is image 1');
  assert.deepEqual([second.readUInt32BE(16), second.readUInt32BE(20)], [1024, 1024]);
  const geometry = await page.evaluate(async ({ first, second, result }) => {
    const selfie = await loadImage('data:image/jpeg;base64,' + first);
    const reference = await loadImage('data:image/png;base64,' + second);
    const original = await loadImage(byId(PRODUCTS, 'biskrem').image);
    const full = makeCanvas(1024, 1024).getContext('2d');
    full.drawImage(reference, 0, 0);
    const native = makeCanvas(960, 367).getContext('2d', { alpha: false });
    native.fillStyle = '#fff';
    native.fillRect(0, 0, 960, 367);
    native.drawImage(original, 0, 0);
    const artwork = native.getImageData(0, 0, 960, 367).data;
    const centered = full.getImageData(32, 328, 960, 367).data;
    const output = await loadImage(result);
    const c = makeCanvas(output.width, output.height), g = c.getContext('2d');
    g.drawImage(output, 0, 0);
    const pixel = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3);
    return {
      selfie: [selfie.width, selfie.height], white: [...full.getImageData(8, 8, 1, 1).data],
      artworkPreserved: artwork.every((value, i) => value === centered[i]),
      output: [output.width, output.height], top: pixel(70, 200), bottom: pixel(70, 1345),
    };
  }, { first: first.toString('base64'), second: second.toString('base64'), result });
  assert.deepEqual(geometry.selfie, [896, 1120]);
  assert.deepEqual(geometry.white, [255, 255, 255, 255]);
  assert.equal(geometry.artworkPreserved, true, 'Image 2 keeps the native wrapper pixels without stretching or pixelation');
  assert.deepEqual(geometry.output, [1080, 1350]);
  assert.ok(geometry.top.every((x, i) => Math.abs(x - [214, 108, 66][i]) < 8), 'The returned scene is not replaced by a product overlay');
  assert.ok(geometry.bottom[0] < geometry.top[0] / 2, 'The kiosk footer is still composed');

  await page.evaluate(photo => API.photo.generate({ photo, product: {}, theme: byId(THEMES, 'blocky') }), photo);
  const withoutPack = await multipart(state.calls[1]);
  assert.equal(withoutPack.getAll('image').length, 1);
  assert.doesNotMatch(withoutPack.get('prompt'), /reference image 2/i);
  await assert.rejects(page.evaluate(photo => API.photo.generate({
    photo, product: { image: 'data:image/png;base64,YnJva2Vu' }, theme: byId(THEMES, 'blocky'),
  }), photo), /ambalaj görseli hazırlanamadı/);
  assert.equal(state.calls.length, 2, 'A broken configured reference never starts a paid edit');

  const expectedWrappers = await page.evaluate(async photo => {
    const theme = byId(THEMES, 'blocky'), hashes = [];
    for (const product of PRODUCTS.filter(product => product.id !== 'biskrem')) {
      await API.photo.generate({ photo, product, theme, variation: 2 });
      const wrapper = await cleanPhotoPackReference(product.image);
      const hash = await crypto.subtle.digest('SHA-256', await wrapper.arrayBuffer());
      hashes.push([...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join(''));
    }
    return hashes;
  }, photo);
  assert.equal(state.calls.length, 5);
  const actualWrappers = [];
  for (const call of state.calls.slice(2)) {
    const nextForm = await multipart(call), [nextSelfie, nextPack] = nextForm.getAll('image');
    assert.equal(nextForm.get('prompt'), prompt, 'All four wrappers use the same product-first prompt within the QA budget');
    assert.deepEqual(Buffer.from(await nextSelfie.arrayBuffer()), first);
    actualWrappers.push(createHash('sha256').update(Buffer.from(await nextPack.arrayBuffer())).digest('hex'));
  }
  assert.deepEqual(actualWrappers, expectedWrappers);
  assert.equal(new Set([...actualWrappers, createHash('sha256').update(second).digest('hex')]).size, 4);
}));

test('live snow globe and factory edits keep the selected package sealed and held in one hand', () => withPage(platforms[0], async (page, state) => {
  await initialize(page, state, 'classic', true);
  const photo = await syntheticPhoto(page);
  const products = ['gofret', 'halley', 'cocostar', 'biskrem'];
  const cases = ['snowglobe', 'factory'].flatMap(theme => products.map(product => ({ theme, product })));
  await page.evaluate(async ({ photo, cases }) => {
    for (const { theme, product } of cases) await API.photo.generate({ photo, product: byId(PRODUCTS, product), theme: byId(THEMES, theme), variation: 1 });
  }, { photo, cases });
  assert.equal(state.calls.length, cases.length);
  const packageDigests = new Map();
  for (const [i, { theme, product }] of cases.entries()) {
    assert.equal(state.calls[i].path, '/mai/v1/images/edits');
    const form = await multipart(state.calls[i]), prompt = form.get('prompt');
    assert.match(prompt, /vertical 4:5.*Reference image 1.*Reference image 2 is the exact selected snack package/);
    assert.match(prompt, /Preserve its proportions, orientation, colors, wrapper artwork, wordmark and logo/);
    assert.match(prompt, /wrapper fully sealed with its ends intact.*do not show any unwrapped snack/);
    assert.match(prompt, /holds the sealed package in one hand.*front facing the camera.*without covering the label or logo/);
    assert.match(prompt, /Variation 1: vary only the background lights; keep the same sealed package/);
    assert.doesNotMatch(prompt, /partly opened|open only one end|expose the end|points at the exposed snack/i);
    if (theme === 'snowglobe') assert.match(prompt, /clear crystal snow globe/);
    else assert.match(prompt, /copper tempering equipment.*production conveyor/);
    if (theme === 'factory' && product === 'cocostar') assert.match(prompt, /sunlit tropical glasshouse with tall coconut palms/);
    else assert.doesNotMatch(prompt, /tropical glasshouse/);
    const refs = form.getAll('image');
    assert.deepEqual(refs.map(file => file.name), ['ref1.jpg', 'ref2.png']);
    const wrapper = Buffer.from(await refs[1].arrayBuffer());
    assert.deepEqual([wrapper.readUInt32BE(16), wrapper.readUInt32BE(20)], [1024, 1024]);
    const digest = createHash('sha256').update(wrapper).digest('hex');
    if (theme === 'snowglobe') packageDigests.set(product, digest);
    else assert.equal(digest, packageDigests.get(product), 'Both themes use the same cleaned original wrapper for the selected product');
  }
  assert.equal(new Set(packageDigests.values()).size, 4, 'Each product uses its own image');
  for (const theme of ['snowglobe', 'factory']) {
    await assert.rejects(page.evaluate(({ photo, theme }) => API.photo.generate({
      photo, product: { id: 'gofret' }, theme: byId(THEMES, theme),
    }), { photo, theme }), /gerçek ambalaj görseli gerekli/);
  }
  assert.equal(state.calls.length, cases.length, 'No invented replacement when the reference is absent');
}));

test('Live space edits send the four-color Microsoft mark on a transparent third reference', () => withPage(platforms[0], async (page, state) => {
  await initialize(page, state, 'classic', true);
  const photo = await syntheticPhoto(page);
  const result = await page.evaluate(photo => API.photo.generate({
    photo, product: byId(PRODUCTS, 'cocostar'), theme: byId(THEMES, 'space'),
  }), photo);
  assert.match(result, /^data:image\/jpeg;base64,/);
  const form = await multipart(state.calls[0]), prompt = form.get('prompt');
  assert.match(prompt, /deep violet and cyan nebula.*ringed planet.*bright comet/);
  assert.match(prompt, /Reference image 2 is the snack package.*Reference image 3 is the four-color Microsoft symbol only/);
  assert.match(prompt, /upper left chest.*No background box, badge border or wordmark.*space scene remains fully rendered/);
  const files = form.getAll('image');
  assert.deepEqual(files.map(file => file.name), ['ref1.jpg', 'ref2.png', 'ref3.png']);
  const bytes = Buffer.from(await files[2].arrayBuffer());
  const mark = await page.evaluate(async reference => {
    const image = await loadImage('data:image/png;base64,' + reference);
    const g = makeCanvas(image.width, image.height).getContext('2d');
    g.drawImage(image, 0, 0);
    return { size: [image.width, image.height], pixels: [[0, 0], [512, 512], [350, 350], [650, 350], [350, 650], [650, 650]]
      .map(([x, y]) => [...g.getImageData(x, y, 1, 1).data]) };
  }, bytes.toString('base64'));
  assert.deepEqual(mark.size, [1024, 1024]);
  assert.deepEqual(mark.pixels, [[0, 0, 0, 0], [0, 0, 0, 0], [242, 80, 34, 255], [127, 186, 0, 255], [0, 164, 239, 255], [255, 185, 0, 255]]);
}));

test('Chat waits for both the first photo and a replacement before allowing Send', () => withPage(platforms[0], async (page, state) => {
  await initialize(page, state, 'chat', true);
  await startAgent(page, 'photo');
  await option(page, 0).click();
  await option(page, 2).click();
  await agentText(page);
  const first = await syntheticPhoto(page), second = await syntheticPhoto(page, '#994fb2');
  const expected = await page.evaluate(photo => resizeDataUrl(photo, 896, 1120), second);
  await page.evaluate(fixtures => {
    const decode = loadImage;
    window.finishPhotoRead = [];
    window.restorePhotoDecode = () => { loadImage = decode; };
    loadImage = src => fixtures.includes(src)
      ? new Promise(resolve => window.finishPhotoRead.push(resolve)).then(() => decode(src))
      : decode(src);
  }, [first, second]);
  const input = page.locator('#photoInput'), message = page.locator('#message'), send = page.locator('#send');
  for (const [index, photo] of [first, second].entries()) {
    const text = index === 0 ? 'Bu fotoğrafı kullan' : '';
    await message.fill(text);
    await input.setInputFiles(photoFile(photo));
    await page.waitForFunction(n => window.finishPhotoRead.length === n, index + 1);
    assert.equal(await send.isDisabled(), true, 'No Send with text alone or a stale attachment');
    assert.match(await page.locator('#attachment').innerText(), /Fotoğraf hazırlanıyor/);
    await message.press('Enter');
    await page.locator('#composer').evaluate(form => form.requestSubmit());
    assert.equal(await message.inputValue(), text);
    await page.evaluate(index => window.finishPhotoRead[index](), index);
    await page.waitForFunction(() => !document.getElementById('send').disabled);
  }
  // The actual edit must use the newer photo, not the previously ready attachment.
  await page.evaluate(() => window.restorePhotoDecode());
  await send.click();
  await page.locator('[data-action="approve"]').waitFor();
  assert.equal(state.calls.length, 0, 'No model call before approval');
  state.failure = 'unauthorized';
  await page.locator('[data-action="approve"]').click();
  await page.locator('#messages [data-choice]').filter({ hasText: 'Yeniden dene' }).waitFor();
  assert.match(await agentText(page), /MAI isteği başarısız.*401/);
  assert.equal(state.calls.length, 1, 'A Foundry error must not trigger an automatic paid retry');
  const form = await multipart(state.calls[0]);
  const actual = Buffer.from(await form.getAll('image')[0].arrayBuffer());
  assert.ok(actual.equals(Buffer.from(expected.split(',')[1], 'base64')), 'The edited selfie is the replacement');
}));

test('Cowork distinguishes local decode failure, then accepts the same filename on reselect', () => withPage(platforms[0], async (page, state) => {
  await initialize(page, state, 'cowork', true);
  await startAgent(page, 'photo');
  await option(page, 0).click();
  await option(page, 0).click();
  await agentText(page);
  const picked = page.waitForEvent('filechooser');
  await option(page, 1).click();
  await (await picked).setFiles({ name: 'test-selfie.png', mimeType: 'image/png', buffer: Buffer.from('not an image') });
  await page.locator('#notice').waitFor();
  assert.match(await page.locator('#notice').innerText(), /Fotoğraf açılamadı.*Foundry’ye gönderilmedi/);
  assert.equal(state.calls.length, 0);
  await page.locator('#photoInput').setInputFiles(photoFile(await syntheticPhoto(page)));
  await page.locator('#send:enabled').waitFor();
  assert.equal(await page.locator('#photoInput').inputValue(), '');
  await page.locator('#send').click();
  await page.locator('[data-action="approve"]').waitFor();
  assert.equal(state.calls.length, 0);
  await approve(page, 'cowork', true);
  assert.equal(state.calls.length, 1);
}));

for (const platform of [platforms[0], platforms[2]]) {
  test(`${platform.name}: Settings opens on the classic result and restores the gear focus`, { timeout: 45000 }, () => withPage(platform, async (page, state) => {
    const gear = page.locator('.settings-fab'), host = page.locator('dialog.shared-settings-host');
    const settings = page.frameLocator('dialog.shared-settings-host iframe');
    await photoFlow(page, state, 'classic', true, 0, async () => {
      await gear.click();
      await settings.locator('#settings[open]').waitFor();
      await settings.locator('[data-action="closeSettings"]').click();
      await host.waitFor({ state: 'hidden' });
    });
    const download = screen(page, 'a[download]');
    const result = await screen(page, '.res-img').getAttribute('src');
    await download.focus();
    // Click without moving browser focus first, as can happen with touch and WebKit.
    await gear.evaluate(button => button.click());
    const close = settings.locator('[data-action="closeSettings"]');
    await close.waitFor();
    assert.equal(await close.evaluate(button => button.ownerDocument.activeElement === button), true);
    await close.click();
    await host.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement === Settings.fab, null, { timeout: 2500 });
    assert.equal(await host.locator('iframe').count(), 0);
    await gear.press('Enter');
    await close.waitFor();
    await close.press('Escape');
    await host.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement === Settings.fab);
    assert.equal(await screen(page, '.res-img').getAttribute('src'), result);
  }));
}

test('Classic Settings stays guarded while generating but opens after a terminal image error', { timeout: 45000 }, () => withPage(platforms[0], async (page, state) => {
  await photoFlow(page, state, 'classic', true, 0);
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route(endpoint + '/mai/v1/images/edits', async route => {
    await pending;
    await route.fulfill({ status: 401, json: { error: 'Test authorization failure' } });
  });
  const gear = page.locator('.settings-fab'), host = page.locator('dialog.shared-settings-host');
  try {
    await screen(page, '[data-act="regen"]').click();
    await screenIs(page, 'photo.gen');
    await gear.click();
    assert.match(await page.locator('.toast').innerText(), /Devam eden işlemi/);
    assert.equal(await host.isVisible(), false);
  } finally { release(); }
  await screen(page, '.gen-error.show').waitFor();
  await gear.click();
  await host.waitFor({ timeout: 2500 });
  assert.match(await screen(page, '.gen-error .lead').innerText(), /MAI isteği başarısız.*401/);
}));

test('Classic photo after sleep warms the connection and only manual retry resends a failed edit', { timeout: 45000 }, () => withPage(platforms[0], async (page, state) => {
  const targets = [];
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/images/edits')) targets.push(request.url());
  });
  await photoFlow(page, state, 'classic', true, 0);
  assert.equal(state.photoProbes, 1);
  await page.evaluate(() => {
    const now = Date.now.bind(Date);
    Date.now = () => now() + 30 * 60_000;
  });
  await page.getByRole('button', { name: 'Devam ediyorum' }).click();
  state.probeFailures = 2;
  state.failure = 'network';
  await screen(page, '[data-act="regen"]').click();
  await screen(page, '.gen-title').filter({ hasText: 'Foundry bağlantısı bekleniyor' }).waitFor();
  assert.equal(await screen(page, '[role="progressbar"]').getAttribute('aria-valuenow'), '0');
  assert.equal(state.calls.length, 1, 'The next photo is held while the network is still reconnecting');
  await screen(page, '.gen-error.show .lead').filter({ hasText: 'tarayıcı yanıt alamadı' }).waitFor();
  assert.equal(state.photoProbes, 4, 'Only the credentialless connection check was retried');
  assert.equal(state.calls.length, 2, 'No automatic retry after a transport failure');
  state.failure = null;
  await screen(page, '[data-act="gen-retry"]').evaluate(button => { button.click(); button.click(); });
  await screenIs(page, 'photo.result');
  assert.equal(state.calls.length, 3, 'Even a double click restarts only one generation');
  assert.deepEqual(targets, Array(3).fill(endpoint + '/mai/v1/images/edits'), 'All photo attempts go directly to Foundry, even on localhost');
  const [failed, retried] = await Promise.all(state.calls.slice(1).map(multipart));
  assert.equal(failed.get('prompt'), retried.get('prompt'));
  const refs = async form => Promise.all(form.getAll('image').map(async file => createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('hex')));
  assert.deepEqual(await refs(failed), await refs(retried));
}));

describe('Copilot output history', () => {
  test('a saved output from the retired route agent still previews and downloads', () => withPage(platforms[0], async (page, state) => {
    await initialize(page, state, 'cowork', false);
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1"/></svg>';
    await page.evaluate(async svg => {
      await OutputLibrary.list();
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('mai-kiosk-outputs');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('outputs', 'readwrite');
          transaction.oncomplete = () => { db.close(); resolve(); };
          transaction.onabort = () => { db.close(); reject(transaction.error); };
          transaction.objectStore('outputs').add({
            id: 'legacy-demo-photo', createdAt: Date.now(), agentId: 'season-route', agentName: 'Mevsim Rotası',
            title: 'Archived demo', image: new Blob([svg], { type: 'image/svg+xml' }), video: null, live: false,
          });
        };
      });
    }, svg);
    await page.locator('nav [data-action="library"]').click();
    await page.locator('[data-library-tab="recents"]').click();
    await page.locator('#libraryGrid [data-sample]').filter({ hasText: 'Archived demo' }).click();
    assert.equal(await page.locator('#sampleBody img').evaluate(async img => { await img.decode(); return img.naturalWidth; }), 1);
    const download = page.waitForEvent('download');
    await page.locator('#sampleBody a[download]').click();
    const file = await download;
    assert.equal(file.suggestedFilename(), 'output.svg');
    assert.equal(fs.readFileSync(await file.path(), 'utf8'), svg);
    await page.locator('#sampleBody [data-agent="photo"]').click();
    assert.match(await page.locator('#conversation [data-action="start"]').innerText(), /Bir Ülker portresi hazırlayalım/);
  }));
  test('Completed output history survives reload, is shared with Cowork and keeps only the latest 20 outputs', { timeout: 60000 }, () => withPage(platforms[0], async (page, state) => {
    await photoFlow(page, state, 'chat', false, 0);
    const initial = await page.evaluate(async () => {
      const records = await OutputLibrary.list();
      return records.map(record => ({ agentId: record.agentId, live: record.live, type: record.image.type, size: record.image.size }));
    });
    assert.equal(initial.length, 1, 'A completed generation saves its output');
    assert.deepEqual(initial[0], { agentId: 'photo', live: false, type: 'image/jpeg', size: fs.statSync(path.join(__dirname, 'samples', 'photo-snowglobe.jpg')).size });
    await page.evaluate(async png => {
      const image = dataUrlToBlob(`data:image/png;base64,${png}`);
      for (let i = 0; i < 21; i++) {
        await OutputLibrary.save({
          agentId: 'lab', agentName: 'Lezzet Laboratuvarı', title: `Son çıktı ${i}`, description: 'Örnek slogan', image, live: true,
          photo: 'source-photo-must-not-be-stored', apiKey: 'test-placeholder-must-not-be-stored', share: { url: 'must-not-be-stored' },
        });
        await new Promise(resolve => setTimeout(resolve, 1));
      }
    }, png);
    await page.goto(`${baseURL}/copilot/?ui=cowork`);
    await page.locator('nav [data-action="library"]').click();
    await page.locator('[data-library-tab="recents"]').click();
    await page.waitForFunction(() => document.querySelectorAll('#libraryGrid [data-sample]').length === 20);
    assert.match(await page.locator('#libraryGrid [data-sample]').first().innerText(), /Lezzet Laboratuvarı · Son çıktı 20 · Örnek slogan/);
    assert.equal(await page.locator('#libraryGrid .agent-lab').count(), 20);
    const recordKeys = await page.evaluate(async () => (await OutputLibrary.list()).map(record => Object.keys(record).sort()));
    for (const keys of recordKeys) assert.deepEqual(keys, ['agentId', 'agentName', 'createdAt', 'description', 'id', 'image', 'live', 'title', 'video']);
    await page.locator('#libraryGrid [data-sample]').first().click();
    await page.waitForFunction(() => document.querySelector('#sampleBody img')?.naturalWidth > 0);
    const previewURL = await page.locator('#sampleBody img').getAttribute('src');
    await page.evaluate(() => {
      const input = document.getElementById('libraryInput');
      input.value = 'Son çıktı 20';
      input.dispatchEvent(new Event('input'));
    });
    assert.equal(await page.locator('#sampleBody img').getAttribute('src'), previewURL, 'Grid refresh does not revoke the open preview');
    const download = page.waitForEvent('download');
    await page.locator('#sampleBody a[download]').click();
    const file = await download;
    assert.equal(file.suggestedFilename(), 'output.png');
    assert.deepEqual(fs.readFileSync(await file.path()), Buffer.from(png, 'base64'));
    assert.equal(state.calls.length, 0);
  }));
  test('Storage failure is an agent message and leaves the completed output and its actions available', { timeout: 60000 }, () => withPage(platforms[0], async (page, state) => {
    await photoFlow(page, state, 'chat', false, 0, () => page.evaluate(() => {
      OutputLibrary.save = async () => { throw new DOMException('Storage quota exceeded', 'QuotaExceededError'); };
    }));
    await agentText(page);
    assert.match(await page.locator('#messages').innerText(), /tarayıcı hafızasına kaydedilemedi/);
    assert.equal(await page.locator('.artifact a[download]').isVisible(), true);
    const change = page.locator('.artifact [data-action="change"]');
    assert.equal(await change.isEnabled(), true);
    await change.click();
    assert.match(await agentText(page), /nasıl bir yıldızsın/);
    assert.equal(await page.evaluate(async () => (await OutputLibrary.list()).length), 0);
  }));
});

async function stubPrivateShare(page, { failFirst = false, localOnly = false, pages = false } = {}) {
  const uploads = [];
  const token = 'a'.repeat(32), sharePath = '/s/' + token;
  const url = localOnly ? sharePath : pages ? `https://kiosk.example.test/mai-kiosk/foto/#${token}` : 'https://photos.example.test' + sharePath;
  await page.route('**/api/share/status', route => route.fulfill({ json: { available: true, localOnly } }));
  await page.route('**/api/share', async route => {
    uploads.push(route.request());
    if (failFirst && uploads.length === 1) return route.fulfill({ status: 502, json: { code: 'storage_permissions' } });
    await route.fulfill({ status: 201, json: { url, expires: new Date(Date.now() + 900000).toISOString(), localOnly } });
  });
  return { url: new URL(url, baseURL).href, uploads };
}

describe('Private Python photo sharing', { concurrency: 2 }, () => {
  for (const ui of ['classic', 'chat', 'cowork']) {
    test(`${ui}: explicit private upload, retry and short download link`, { timeout: 60000 }, () => withPage(platforms[0], async (page, state) => {
      const { uploads, url } = await stubPrivateShare(page, { failFirst: true, pages: ui === 'classic' });
      await photoFlow(page, state, ui, true, 0);
      assert.equal(uploads.length, 0, 'Generation alone does not upload a personal image');
      const image = ui === 'classic' ? screen(page, '.res-img') : page.locator('.artifact img');
      const original = await image.getAttribute('src');
      const button = ui === 'classic' ? screen(page, '[data-act="publish"]') : page.locator('#messages [data-action="publish"]');
      await button.click();
      await page.getByText(/Read ve Create veya Write/).waitFor();
      if (ui !== 'classic') {
        assert.match(await page.locator('#messages .answer .answer-text[role="alert"]').last().innerText(), /Read ve Create veya Write/);
        assert.equal(await page.locator('#messages .artifact [role="alert"]').count(), 0);
      }
      assert.equal(await image.getAttribute('src'), original);
      assert.equal(await button.isEnabled(), true);
      await button.click();
      const root = ui === 'classic' ? screen(page) : page.locator('#messages .artifact');
      await root.locator('.qr-box svg[aria-label="QR kod"]').waitFor();
      if (ui !== 'classic') {
        const qr = await root.locator('.qr-box svg').evaluate(node => ({
          width: node.getBoundingClientRect().width,
          height: node.getBoundingClientRect().height,
          boxWidth: node.parentElement.getBoundingClientRect().width,
        }));
        assert.ok(qr.width >= 180);
        assert.ok(Math.abs(qr.width - qr.boxWidth) < 1 && Math.abs(qr.width - qr.height) < 1);
      }
      assert.equal(uploads.length, 2);
      assert.equal(uploads[1].url(), `${baseURL}/api/share`);
      assert.equal(uploads[1].method(), 'POST');
      assert.equal(uploads[1].headers()['content-type'], 'image/jpeg');
      assert.deepEqual(uploads[1].postDataBuffer(), Buffer.from(original.split(',')[1], 'base64'));
      const shared = ui === 'classic' ? await page.evaluate(() => STATE.lastShare.url) : await root.locator('a[target="_blank"]').getAttribute('href');
      assert.equal(shared, url);
      assert.equal(await root.locator('[name="blobSas"]').count(), 0, 'The result screen never contains the operator’s SAS field');
    }));
    test(`${ui}: without private sharing Live still generates and Demo links open the static file`, { timeout: 60000 }, () => withPage(platforms[0], async (page, state) => {
      await photoFlow(page, state, ui, true, 0);
      await page.getByText(/Python sunucusunda yapılandırılmamış/).waitFor();
      if (ui === 'classic') {
        assert.equal(await screen(page, '.qr-box svg').count(), 1, 'Info icon rather than a fabricated QR');
        assert.equal(await page.evaluate(() => STATE.lastShare), null);
        assert.equal(await screen(page, 'a[download]').count(), 1);
      } else {
        assert.equal(await page.locator('.artifact .qr-box').count(), 0);
      }
      await photoFlow(page, state, ui, false, 5);
      const shared = ui === 'classic' ? await page.evaluate(() => STATE.lastShare.url) : await page.locator('.artifact a[target="_blank"]').getAttribute('href');
      assert.equal(shared, `${baseURL}/samples/photo-popart.jpg`);
      const download = ui === 'classic' ? screen(page, 'a[download]') : page.locator('.artifact a[download]');
      assert.equal(await download.getAttribute('href'), shared);
      assert.equal((await page.request.get(shared)).status(), 200);
    }));
  }
});

async function stubStaticPages(page, site) {
  const projectPath = new URL(site).pathname;
  await page.route(`${site}/**`, async route => {
    const path = new URL(route.request().url()).pathname.slice(projectPath.length);
    assert.ok(!path.startsWith('/api/share'), 'Pages never receives the photo upload');
    const response = await fetch(baseURL + path);
    return route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: Buffer.from(await response.arrayBuffer()) });
  });
}

describe('shared Kiosk/Copilot tab session', { concurrency: 2 }, () => {
  for (const entry of ['classic', 'cowork']) {
    test(`${entry}: one saved connection enables Foundry and QR after switching interfaces`, { timeout: 60000 }, () => withPage(platforms[0], async (page, state) => {
      const site = entry === 'classic' ? 'https://kiosk.example.test/mai-kiosk' : baseURL;
      if (entry === 'classic') await stubStaticPages(page, site);
      const container = 'https://kiosktest.blob.core.windows.net/results';
      const grant = new URLSearchParams({
        sr: 'c', sp: 'c', spr: 'https', sv: '2023-11-03', se: new Date(Date.now() + 86_400_000).toISOString(),
        sig: Buffer.alloc(32, 217).toString('base64'),
      }).toString();
      const value = `${container}?${grant}`;
      const cors = { 'access-control-allow-origin': new URL(site).origin };
      let upload;
      await page.route(`${container}/**`, async route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() === 'OPTIONS') return route.fulfill({
          status: 204, headers: { ...cors, 'access-control-allow-methods': 'PUT', 'access-control-allow-headers': request.headers()['access-control-request-headers'] },
        });
        assert.equal(request.method(), 'PUT');
        assert.equal(url.search === '?' + grant, true);
        assert.equal(upload, undefined, 'Only the consented result is uploaded');
        upload = { url: url.origin + url.pathname, bytes: request.postDataBuffer() };
        return route.fulfill({ status: 201, headers: cors });
      });

      await initialize(page, state, entry, true, 'light', site);
      const timeOrigin = await page.evaluate(() => performance.timeOrigin);
      const classic = entry === 'classic';
      const settings = classic ? page.frameLocator('.shared-settings-host iframe') : page;
      if (classic) {
        await page.locator('.settings-fab').click();
        await unlockSettings(settings);
        await settings.locator('#connectionsTab').click();
      } else {
        await settingsButton(page);
      }
      const sharing = settings.locator('#photoShareSettings:not([inert])');
      await sharing.getByLabel('Azure Blob container SAS URL (optional)').fill(value);
      await sharing.getByRole('button', { name: 'Paylaşımı kaydet', exact: true }).click();
      await settings.getByRole('status').filter({ hasText: 'Fotoğraf paylaşım ayarları kaydedildi.' }).waitFor();
      if (classic) {
        await settings.locator('[data-settings-tab="general"]').click();
        await settings.getByRole('button', { name: 'Copilot UI', exact: true }).click();
      } else {
        await settings.locator('[data-action="closeSettings"]').click();
        await page.getByRole('button', { name: 'Open Kiosk UI' }).click();
      }

      const destination = classic ? 'chat' : 'classic';
      const frameSelector = `iframe.kiosk-session-view[data-session-view="${classic ? 'chat' : 'kiosk'}"]`;
      const panel = page.locator(frameSelector);
      await panel.contentFrame().locator(classic ? '#catalog h1' : '.exp-card').first().waitFor();
      const view = await (await panel.elementHandle()).contentFrame();
      assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin, 'The same parent document owns the tab session');
      assert.equal(await view.evaluate(() => OperatorVault === parent.OperatorVault), true, 'Both interfaces use the same in-memory vault');
      assert.equal(await view.evaluate(({ key, value }) =>
        API.live && CONFIG.ai.apiKey === key && CONFIG.ai.webIQApiKey === 'webiq-test-placeholder' && OperatorVault.read()?.blobSas === value,
      { key, value }), true);
      assert.equal(await view.locator('#settingsLock[open], .shared-settings-host[open]').count(), 0, 'No unlock dialog on interface switching');
      assert.equal(await page.evaluate(({ key, value }) => {
        const entries = [location.href, ...[...document.querySelectorAll('iframe')].map(frame => frame.src),
          ...Object.values(localStorage), ...Object.values(sessionStorage)];
        return entries.some(entry => entry.includes(key) || entry.includes(value) || entry.includes('sig='));
      }, { key, value }), false);

      await generatePhoto(view, state, destination, true, 0);
      const result = classic ? view.locator('.artifact') : screen(view);
      const image = result.locator(classic ? 'img' : '.res-img');
      assert.equal(upload, undefined, 'No upload on switch or generation');
      await result.locator(classic ? '[data-action="publish"]' : '[data-act="publish"]').click();
      await result.locator('.qr-box svg[aria-label="QR kod"]').waitFor();
      const publicLink = await result.locator('a[target="_blank"]').getAttribute('href');
      assert.equal(publicLink, upload.url);
      assert.equal(new URL(publicLink).search, '');
      assert.deepEqual(upload.bytes, Buffer.from((await image.getAttribute('src')).split(',')[1], 'base64'));

      if (classic) {
        const separate = await page.context().newPage();
        try {
          await separate.route('https://**/*', route => route.abort());
          await stubStaticPages(separate, site);
          await separate.goto(`${site}/copilot/?ui=chat`);
          await separate.locator('#settingsLock[open]').waitFor();
          assert.equal(await separate.evaluate(() => !API.live && !OperatorVault.unlocked && CONFIG.ai.apiKey === ''), true);
        } finally { await separate.close(); }
        await view.getByRole('button', { name: 'Open Kiosk UI' }).click();
        const returned = page.locator('iframe.kiosk-session-view[data-session-view="kiosk"]');
        await returned.contentFrame().locator('.exp-card').first().waitFor();
        assert.equal(await (await (await returned.elementHandle()).contentFrame()).evaluate(() => API.live && PhotoSharing.blobStatus()?.available), true);
      }
      await page.reload();
      const resumed = page.frameLocator('.shared-settings-host iframe');
      await resumed.locator('#settingsLock[open]').waitFor();
      await submitSettingsPassword(resumed);
      const form = resumed.locator('#connection:not([inert])');
      await form.waitFor();
      assert.equal(await form.locator('[name="key"]').inputValue(), '');
      assert.equal(await form.locator('[name="webIQKey"]').inputValue(), '');
      assert.equal(await page.evaluate(() => !API.live && !OperatorVault.read()?.blobSas), true, 'New document has no former session credentials');
      assert.equal(state.calls.length, 1, 'No generation while switching or reopening');
    }));
  }
});

describe('Public Blob QR', { concurrency: 2 }, () => {
  for (const [ui, expiredServer] of [['classic', false], ['chat', false], ['cowork', false], ['chat', true], ['cowork', true]]) {
    test(`${ui}: ${expiredServer ? 'an expired server SAS can be replaced for the same output' : 'Connections alone enables an unsigned phone QR after approval'}`, { timeout: 60000 }, () => withPage(platforms[0], async (page, state) => {
      const site = expiredServer ? baseURL : 'https://kiosk.example.test/mai-kiosk';
      const container = 'https://kiosktest.blob.core.windows.net/results';
      const uploadQuery = new URLSearchParams({
        sr: 'c', sp: 'c', spr: 'https', sv: '2023-11-03', se: new Date(Date.now() + 2 * 24 * 60 * 60_000).toISOString(),
        sig: Buffer.alloc(32, 255).toString('base64'),
      }).toString();
      const cors = { 'access-control-allow-origin': new URL(site).origin };
      const release = Promise.withResolvers();
      let uploaded;
      if (expiredServer) {
        await page.route('**/api/share/status', route => route.fulfill({ json: { available: false, code: 'storage_sas_time' } }));
        await page.route('**/api/share', () => assert.fail('The expired server must not receive the photo'));
      } else {
        await stubStaticPages(page, site);
      }
      await page.route(`${container}/**`, async route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() === 'OPTIONS') return route.fulfill({
          status: 204, headers: { ...cors, 'access-control-allow-methods': 'PUT', 'access-control-allow-headers': request.headers()['access-control-request-headers'] },
        });
        if (request.method() === 'PUT') {
          assert.equal(url.search === '?' + uploadQuery, true, 'Only the upload request carries a SAS');
          assert.match(url.pathname, /^\/results\/[0-9a-f-]{36}\.jpg$/);
          assert.equal(request.headers()['if-none-match'], '*');
          assert.equal(uploaded, undefined, 'The output is uploaded once');
          uploaded = { url: url.origin + url.pathname, bytes: request.postDataBuffer() };
          await release.promise;
          return route.fulfill({ status: 201, headers: cors });
        }
        assert.equal(request.method(), 'GET');
        assert.equal(request.url() === uploaded?.url, true, 'The phone opens the blob without an upload grant');
        assert.equal(request.headers()['authorization'], undefined);
        return route.fulfill({ status: 200, contentType: 'image/jpeg', body: uploaded.bytes });
      });
      await photoFlow(page, state, ui, true, 0, null, site);
      const classic = ui === 'classic';
      const root = classic ? screen(page) : page.locator('#messages .artifact');
      const publish = root.locator(classic ? '[data-act="publish"]' : '[data-action="publish"]');
      const image = root.locator(classic ? '.res-img' : 'img'), original = await image.getAttribute('src');
      await root.getByText(expiredServer ? /Sunucudaki Azure SAS’ın süresi dolmuş/ : /Connections bölümünde Azure Blob yükleme SAS/).waitFor();
      assert.equal(await publish.isVisible(), false);
      assert.equal(await root.locator('a[download]').isVisible(), true);

      const settings = classic ? page.frameLocator('.shared-settings-host iframe') : page;
      if (classic) {
        await page.locator('.settings-fab').click();
        await unlockSettings(settings);
        await settings.locator('#connectionsTab').click();
      } else {
        await root.getByRole('button', { name: 'Configure sharing' }).click();
        await unlockSettings(settings);
      }
      assert.deepEqual(await settings.getByRole('tab').allTextContents(), ['General', 'Connections', 'Voice']);
      assert.equal(await settings.getByRole('button', { name: 'Azure Blob SAS / QR', exact: true }).count(), 0);
      const form = settings.locator('#settingsConnections #photoShareSettings:not([inert])');
      const field = form.getByLabel('Azure Blob container SAS URL (optional)');
      assert.equal(await form.locator('textarea').count(), 0);
      await field.fill(`${container}?${uploadQuery}`);
      await form.getByRole('button', { name: 'Paylaşımı kaydet', exact: true }).click();
      await settings.getByRole('status').filter({ hasText: 'Fotoğraf paylaşım ayarları kaydedildi.' }).waitFor();
      assert.equal(await field.inputValue(), '');
      await settings.locator('[data-action="closeSettings"]').click();
      await root.getByText(await page.evaluate(() => PhotoSharing.publicNotice), { exact: true }).waitFor();
      await publish.waitFor();
      assert.equal(await image.getAttribute('src'), original, 'The same output can be shared without regenerating it');
      assert.equal(state.calls.length, 1, 'Changing sharing settings does not call Foundry');
      assert.equal(uploaded, undefined, 'Saving settings does not upload');

      const upload = page.waitForRequest(request => request.method() === 'PUT' && request.url().startsWith(container + '/'));
      const link = root.locator('a[target="_blank"]');
      try {
        await publish.click();
        await upload;
        assert.equal(await link.isVisible(), false, 'No QR link before Azure confirms creation');
      } finally { release.resolve(); }
      const qr = root.locator('.qr-box svg[aria-label="QR kod"]');
      await qr.waitFor();
      assert.equal(await link.getAttribute('href'), uploaded.url);
      assert.equal(await qr.evaluate((node, url) => node.isEqualNode(new DOMParser().parseFromString(QR.svg(url), 'text/html').body.firstElementChild), uploaded.url), true);
      assert.doesNotMatch(await root.innerText(), /Bitiş:|Link expires:|Invalid Date/);
      assert.deepEqual(uploaded.bytes, Buffer.from(original.split(',')[1], 'base64'));
      if (classic) {
        await page.reload();
        const resume = page.frameLocator('.shared-settings-host iframe');
        await unlockSettings(resume);
        await resume.locator('#connection:not([inert])').waitFor();
        assert.equal(await page.evaluate(() => !!OperatorVault.read()?.blobSas), false);
      }
      assert.equal((await page.goto(uploaded.url)).status(), 200);
    }));
  }
});

async function inventionChoices(page, picks, beforeFlavorContinue) {
  await screen(page, '[data-go="invention.base"]').click();
  for (const [step, id, count] of [['base', picks.base, 4], ['flavor', picks.flavor, 12], ['power', picks.power, 3]]) {
    await screenIs(page, `invention.${step}`);
    const root = screen(page);
    assert.equal(await root.locator('[data-invention-choice]').count(), count);
    const next = root.locator('[data-act="invention-next"]');
    assert.equal(await next.isDisabled(), true);
    await root.locator(`[data-invention-choice="${id}"]`).click();
    if (step === 'flavor' && beforeFlavorContinue) await beforeFlavorContinue(root);
    assert.equal(await root.locator('[data-invention-choice][aria-pressed="true"]').getAttribute('data-invention-choice'), id);
    await next.click();
  }
  await screenIs(page, 'invention.camera');
}

async function stubInventionCamera(page, photos) {
  await page.evaluate(images => {
    Camera.start = async video => {
      cameraTest.calls++;
      const stream = new MediaStream();
      Camera.stream = video.srcObject = stream;
      Camera.video = video;
      return stream;
    };
    Camera.ready = async () => {};
    Camera.capture = () => images[cameraTest.calls - 1];
  }, photos);
}

describe('Lezzet 2.0 invention', { concurrency: 2 }, () => {
  test('classic Live invention: starts the camera automatically and recovers sharing from an expired SAS', { timeout: 65000 }, () => withPage(platforms[0], async (page, state) => {
    const container = 'https://kiosktest.blob.core.windows.net/inventions';
    const query = new URLSearchParams({
      sr: 'c', sp: 'c', spr: 'https', sv: '2023-11-03', se: new Date(Date.now() + 86400000).toISOString(),
      sig: Buffer.alloc(32, 219).toString('base64'),
    }).toString();
    const cors = { 'access-control-allow-origin': new URL(baseURL).origin };
    let upload;
    await page.route('**/api/share/status', route => route.fulfill({ json: { available: false, code: 'storage_sas_time' } }));
    await page.route('**/api/share', () => assert.fail('Do not upload to the expired server SAS'));
    const blobCreated = Promise.withResolvers();
    await page.route(`${container}/**`, async route => {
      const request = route.request(), url = new URL(request.url());
      if (request.method() === 'OPTIONS') return route.fulfill({
        status: 204, headers: { ...cors, 'access-control-allow-methods': 'PUT', 'access-control-allow-headers': request.headers()['access-control-request-headers'] },
      });
      assert.equal(request.method(), 'PUT');
      assert.equal(url.search === '?' + query, true);
      assert.equal(upload, undefined, 'Only one upload');
      upload = { bytes: request.postDataBuffer(), url: url.origin + url.pathname };
      await blobCreated.promise;
      return route.fulfill({ status: 201, headers: cors });
    });
    await initialize(page, state, 'classic', true, 'dark');
    const captured = await syntheticPhoto(page, '#915cc2');
    const replacement = await syntheticPhoto(page, '#d2803e');
    await stubInventionCamera(page, [captured, replacement]);
    await inventionChoices(page, { base: 'bar', flavor: 'hcevizi', power: 'flight' }, async root => {
      await root.locator('[data-invention-choice="cilek"]').click();
      await root.locator('[data-invention-choice="hcevizi"]').click();
    });
    await screen(page, 'video').waitFor();
    assert.equal(await page.evaluate(() => cameraTest.calls), 1);
    assert.equal(await screen(page, 'video').evaluate(video => video.srcObject instanceof MediaStream), true);
    assert.equal(await screen(page).getByRole('button', { name: 'Kamerayı aç' }).count(), 0);
    assert.equal(await screen(page, '.cam-frame > svg').count(), 0, 'No scene art before capture');
    assert.equal(await screen(page, 'input[type="file"]').count(), 0);
    assert.equal(await screen(page).getByRole('button', { name: 'Fotoğraf yükle' }).count(), 0);
    await screen(page, '[data-act="shoot"]').click();
    await screen(page, '[data-act="start"]').waitFor();
    assert.equal(await screen(page, '.cam-shot').getAttribute('src'), captured);
    assert.equal(state.calls.length + state.photoProbes, 0);
    await screen(page, '[data-act="retake"]').click();
    assert.equal(await screen(page, '[data-act="start"]').isVisible(), false);
    await screen(page, '[data-act="shoot"]').click();
    await screen(page, '[data-act="start"]').waitFor();
    assert.equal(await screen(page, '.cam-shot').getAttribute('src'), replacement);
    const reference = await page.evaluate(async source => (await resizeDataUrl(source, CONFIG.ai.photoSize.w, CONFIG.ai.photoSize.h)).split(',')[1], replacement);
    const logo = await page.evaluate(async () => [...new Uint8Array(await (await packagingLogoReference()).arrayBuffer())]);
    assert.equal(state.calls.length + state.photoProbes, 0, 'No probe or POST before approval');

    const release = Promise.withResolvers();
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.route(endpoint + '/mai/v1/images/edits', async route => {
      if (route.request().method() === 'POST') await release.promise;
      return route.fallback();
    });
    try {
      await screen(page, '[data-act="start"]').click();
      await screenIs(page, 'invention.gen');
      const canvas = screen(page, '.gen-portal .gen-canvas');
      await canvas.waitFor();
      assert.ok(await canvas.evaluate(node => node.width >= 40 && node.height >= 50));
      assert.equal(await screen(page, '.invention-machine').count(), 0);
    } finally { release.resolve(); }
    await screenIs(page, 'invention.result');
    await output(page, state, 'classic', true);
    const result = screen(page);
    assert.equal(await result.locator('h2').innerText(), 'Kokoro Pervane');
    assert.match(await result.locator('.res-side .lead').innerText(), /Çikolata Bar · Hindistan Cevizi · Süper güç: Uçma/);
    assert.equal(await result.locator('video').count(), 0);
    const [frameEffect, sheenEffect] = await result.locator('.res-frame').evaluate(node => {
      const frame = getComputedStyle(node), sheen = getComputedStyle(node, '::after');
      return [[frame.animationName, frame.animationDuration], [sheen.animationName, sheen.animationDuration, sheen.animationDelay]];
    });
    assert.deepEqual(frameEffect, ['resIn', '0.45s']);
    assert.deepEqual(sheenEffect, ['sheen', '0.8s', '0.15s']);
    assert.equal(state.calls.length, 1);
    const form = await multipart(state.calls[0]);
    assert.match(form.get('prompt'), /inventor stands on the right.*FLIES at upper left.*waves.*molded chocolate bar.*shredded coconut.*official Ülker.*front of the chocolate torso/);
    assert.deepEqual(form.getAll('image').map(file => file.name), ['ref1.jpg', 'ref2.png']);
    assert.deepEqual(Buffer.from(await form.get('image').arrayBuffer()), Buffer.from(reference, 'base64'));
    assert.deepEqual(Buffer.from(await form.getAll('image')[1].arrayBuffer()), Buffer.from(logo));
    const card = result.locator('.qr-card-compact');
    const trigger = card.locator('[data-share-action]');
    await card.getByRole('status').filter({ hasText: /Sunucudaki Azure SAS’ın süresi dolmuş/ }).waitFor();
    assert.equal(await trigger.innerText(), 'Paylaşım ayarlarını aç');
    assert.equal(await card.locator('.qr-box').isVisible(), false);
    assert.equal(await result.locator('a[download]').isVisible(), true);
    const [cardHeight, buttonHeight] = await trigger.evaluate(button => [button.closest('.qr-card').offsetHeight, button.offsetHeight]);
    assert.ok(cardHeight < 180 && buttonHeight >= 44, 'The unavailable card is compact while the button is touch-friendly');
    await trigger.click();
    const settings = page.frameLocator('.shared-settings-host iframe');
    await unlockSettings(settings);
    const formSettings = settings.locator('#settingsConnections #photoShareSettings:not([inert])');
    await formSettings.getByLabel('Azure Blob container SAS URL (optional)').fill(`${container}?${query}`);
    await formSettings.getByRole('button', { name: 'Paylaşımı kaydet', exact: true }).click();
    await settings.getByRole('status').filter({ hasText: 'Fotoğraf paylaşım ayarları kaydedildi.' }).waitFor();
    await settings.locator('[data-action="closeSettings"]').click();
    await card.getByRole('button', { name: 'Yükle ve QR oluştur' }).waitFor();
    assert.equal(await trigger.evaluate(button => button === document.activeElement), true);
    assert.equal(upload, undefined, 'Changing settings does not publish the photo');
    const pending = page.waitForRequest(req => req.method() === 'PUT' && req.url().startsWith(`${container}/`));
    try {
      await trigger.click();
      await pending;
      assert.equal(await card.locator('.qr-link').isVisible(), false);
    } finally { blobCreated.resolve(); }
    const qr = card.locator('.qr-box svg[aria-label="QR kod"]');
    await qr.waitFor();
    const qrWidth = await qr.evaluate(svg => svg.getBoundingClientRect().width);
    assert.ok(qrWidth >= 128 && qrWidth <= 145, 'The QR retains a readable white square');
    const openLink = card.getByRole('link', { name: 'Bağlantıyı aç' });
    const link = await openLink.getAttribute('href');
    assert.equal(await openLink.isVisible(), true);
    assert.match(link, /\/inventions\/[a-f0-9-]{36}\.jpg$/);
    assert.equal(link, upload.url);
    const jpeg = (await result.locator('.res-img').getAttribute('src')).split(',')[1];
    assert.deepEqual(upload.bytes, Buffer.from(jpeg, 'base64'));
    await page.setViewportSize({ width: 390, height: 844 });
    const portrait = await card.evaluate(node => {
      const box = node.getBoundingClientRect(), action = node.querySelector('.qr-link').getBoundingClientRect();
      return { fit: box.left >= 0 && box.right <= innerWidth && action.right <= box.right, height: action.height };
    });
    assert.ok(portrait.fit && portrait.height >= 44, 'The QR and open button also fit on a narrow portrait screen');
  }));

  test('portrait kiosk invention Demo: no camera or remote call and a downloadable result', { timeout: 45000 }, () => withPage(platforms[1], async (page, state) => {
    await initialize(page, state, 'classic', false);
    await inventionChoices(page, { base: 'biskuvi', flavor: 'visne', power: 'ice' });
    assert.equal(await screen(page, 'input[type="file"]').count(), 0);
    await screen(page, '.invention-demo-guide').getByText('Demo Modu').waitFor();
    await screen(page, '[data-act="start"]').click();
    await screenIs(page, 'invention.result');
    const result = screen(page);
    assert.equal(await result.locator('h2').innerText(), 'Vişnella Kırağı');
    await result.getByText('Bisküvi · Vişne · Süper güç: Buz').waitFor();
    const img = result.locator('.res-img');
    assert.deepEqual(await img.evaluate(async node => { await node.decode(); return [node.naturalWidth, node.naturalHeight]; }), [1080, 1350]);
    assert.match(await result.locator('a[download]').getAttribute('href'), /^data:image\/jpeg;base64,/);
    assert.equal(await result.locator('.qr-card, video').count(), 0);
    const skies = await page.evaluate(async () => {
      const colors = [];
      for (const power of ['flight', 'gravity', 'ice']) {
        const { image } = await Invention.generate({ base: 'biskuvi', flavor: 'visne', power }, { fast: true });
        const canvas = makeCanvas(1, 1), g = canvas.getContext('2d');
        g.drawImage(await loadImage(image), 40, 40, 1, 1, 0, 0, 1, 1);
        colors.push([...g.getImageData(0, 0, 1, 1).data].join(','));
      }
      return colors;
    });
    assert.equal(new Set(skies).size, 3, 'All three Demo scenes have different rendered backgrounds');
    assert.equal(state.calls.length + state.photoProbes + await page.evaluate(() => cameraTest.calls), 0);
  }));

  for (const ui of ['chat', 'cowork']) {
    test(`${ui} Live invention: camera only, standard progress and image-only history`, { timeout: 65000 }, () => withPage(platforms[0], async (page, state) => {
      await initialize(page, state, ui, true);
      await startAgent(page, 'invention');
      const messages = page.locator('#messages');
      const choose = name => messages.getByRole('button', { name, exact: true }).click();
      await choose('Bisküvi');
      const options = messages.locator('.invention-copilot-options');
      await options.getByRole('button', { name: 'Fındık', exact: true }).waitFor();
      assert.equal(await options.getByRole('button').count(), 12);
      if (ui === 'chat') {
        await page.locator('#message').fill('Çilek ve fındık');
        await page.locator('#send').click();
        await messages.getByText(/yalnızca birini seç/).waitFor();
        await page.locator('#message').fill('Tuzlu Karamel');
        await page.locator('#send').click();
      } else {
        await choose('Tuzlu Karamel');
      }
      const power = ui === 'chat' ? 'Buz' : 'Yerçekimi kontrolü';
      await options.getByRole('button', { name: power, exact: true }).waitFor();
      assert.deepEqual(await options.getByRole('button').allTextContents(), ['Uçma', 'Yerçekimi kontrolü', 'Buz']);
      await choose(power);
      await messages.getByText(/kamerayı açıp selfie çek/).waitFor();
      const photo = await syntheticPhoto(page, '#994084');
      await stubInventionCamera(page, [photo]);
      assert.equal(await page.locator('#attachButton').isVisible(), false);
      assert.equal(await messages.getByRole('button', { name: 'Fotoğraf yükle' }).count(), 0);
      await page.locator('#photoInput').setInputFiles(photoFile(photo));
      assert.equal(await page.locator('#attachment .pill').count(), 0);
      await choose('Kamerayı aç');
      const dialog = page.locator('#photoDialog');
      await dialog.locator('#cameraShot').waitFor();
      assert.equal(await dialog.getByRole('button', { name: 'Choose file' }).isVisible(), false);
      await dialog.locator('#cameraShot').click();
      await page.locator('#send').click();
      const approve = messages.getByRole('button', { name: 'Approve and start' });
      await approve.waitFor();
      assert.equal(state.calls.length + state.photoProbes, 0);
      const release = Promise.withResolvers();
      await page.route(endpoint + '/mai/v1/images/edits', async route => {
        if (route.request().method() === 'POST') await release.promise;
        return route.fallback();
      });
      try {
        await approve.click();
        const progress = messages.locator('details[data-job]');
        await progress.locator('.timeline').waitFor();
        assert.equal(await progress.locator('.invention-machine, .invention-wait, canvas').count(), 0);
      } finally { release.resolve(); }
      const result = messages.locator('.artifact');
      await result.waitFor();
      const title = `Tuzlu Karamelo ${ui === 'chat' ? 'Kırağı' : 'Yörünge'}`;
      assert.equal(await result.locator('figcaption strong').innerText(), title);
      assert.ok((await result.locator('figcaption').innerText()).includes(`Tuzlu Karamel · Süper güç: ${power}`));
      assert.equal(await result.locator('video').count(), 0);
      assert.equal(state.calls.length, 1);
      const form = await multipart(state.calls[0]);
      assert.match(form.get('prompt'), /round chocolate-coated biscuit sandwich.*salted caramel as the only featured flavor.*sea salt crystals/);
      assert.match(form.get('prompt'), ui === 'chat' ? /Galata Bridge.*snow covers the street/ : /inventor FLOATING.*small objects float separately.*robot stays ON THE FLOOR/);
      assert.match(form.get('prompt'), /official Ülker wordmark.*front of the chocolate torso/);
      const refs = form.getAll('image');
      assert.deepEqual(refs.map(file => file.name), ['ref1.jpg', 'ref2.png']);
      const logo = await page.evaluate(async () => [...new Uint8Array(await (await packagingLogoReference()).arrayBuffer())]);
      assert.deepEqual(Buffer.from(await refs[1].arrayBuffer()), Buffer.from(logo));
      assert.equal(await result.getByRole('button', { name: 'Configure sharing' }).isVisible(), true);
      await page.locator('nav [data-action="library"]').click();
      await page.locator('[data-library-tab="recents"]').click();
      await page.locator('#libraryGrid [data-sample]').filter({ hasText: title }).click();
      assert.equal(await page.locator('#sampleBody a[download]').getAttribute('download'), 'output.jpg');
      assert.equal(await page.locator('#sampleBody [data-agent]').getAttribute('data-agent'), 'invention');
    }));
  }

  test('Cowork invention Demo: approved illustrated photo stays local', { timeout: 45000 }, () => withPage(platforms[0], async (page, state) => {
    await initialize(page, state, 'cowork', false);
    await startAgent(page, 'invention');
    const messages = page.locator('#messages');
    for (const name of ['Kek', 'Vişne', 'Yerçekimi kontrolü', 'Demo icadımı göster', 'Approve and start']) {
      await messages.getByRole('button', { name, exact: true }).click();
    }
    const result = messages.locator('.artifact');
    await result.getByText('Kek · Vişne · Süper güç: Yerçekimi kontrolü').waitFor();
    assert.match(await result.locator('a[download]').getAttribute('href'), /^data:image\/jpeg;base64,/);
    assert.equal(await result.locator('.blob-share, video').count(), 0);
    assert.equal(state.calls.length + state.photoProbes + await page.evaluate(() => cameraTest.calls), 0);
  }));
});

for (const [ui, localOnly] of [['classic', true], ['chat', false]]) {
  test(`${ui}: ${localOnly ? 'a local-only link has no phone QR' : 'a QR failure retains the link without another upload'}`, { timeout: 60000 }, () => withPage(platforms[0], async (page, state) => {
    const { uploads, url } = await stubPrivateShare(page, { localOnly });
    await photoFlow(page, state, ui, true, 2);
    const root = ui === 'classic' ? screen(page) : page.locator('.artifact');
    const publish = root.locator(ui === 'classic' ? '[data-act="publish"]' : '[data-action="publish"]');
    if (!localOnly) await page.evaluate(() => { QR.svg = () => { throw new Error('test QR failure'); }; });
    await publish.click();
    const link = root.locator('a[target="_blank"]');
    await link.waitFor();
    assert.equal(await link.getAttribute('href'), url);
    assert.equal(await root.locator('.qr-box svg[aria-label="QR kod"]').count(), 0);
    if (!localOnly) assert.equal(await root.getByText('QR oluşturulamadı. Doğrudan bağlantıyı aç.').isVisible(), true);
    assert.equal(await publish.isVisible(), false);
    assert.equal(uploads.length, 1);
    const downloading = page.waitForEvent('download');
    await root.locator('a[download]').click();
    assert.match((await downloading).suggestedFilename(), /\.jpg$/);
  }));
}

test('the Pages /foto/ route opens a single photo in a project subdirectory and keeps old links working', () => withPage(platforms[0], async page => {
  const site = 'https://kiosk.example.test/mai-kiosk';
  const origin = 'https://photos.example.test', token = 'a'.repeat(32), expired = 'b'.repeat(32);
  const html = fs.readFileSync(path.join(__dirname, 'foto', 'index.html'), 'utf8');
  const requests = [];
  await page.route(`${site}/share.html`, route => route.fulfill({ path: path.join(__dirname, 'share.html') }));
  await page.route(url => url.origin + url.pathname === `${site}/share-page.js`, route => route.fulfill({ path: path.join(__dirname, 'share-page.js') }));
  await page.route(`${site}/foto/`, route => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: html.replace('name="kiosk-share-backend" content=""', `name="kiosk-share-backend" content="${origin}"`),
  }));
  await page.route(`${origin}/s/**`, route => {
    const request = route.request();
    requests.push(request);
    if (request.url() === `${origin}/s/${expired}`) return route.fulfill({ status: 404 });
    return route.fulfill({ contentType: 'image/png', body: Buffer.from(png, 'base64') });
  });
  await page.goto(`${site}/share.html#${token}`);
  await page.waitForURL(`${site}/foto/#${token}`);
  await page.locator('#photo img').waitFor();
  assert.equal(requests[0].url(), `${origin}/s/${token}`);
  assert.equal(requests[0].method(), 'GET');
  assert.equal(requests[0].headers().referer, undefined);
  await page.evaluate(() => { location.hash += '/invalid'; });
  await page.getByText('Geçerli bir görsel bağlantısı bulunamadı.').waitFor();
  assert.equal(requests.length, 1, 'Invalid fragments must not make any image request');
  await page.evaluate(token => { location.hash = token; }, expired);
  await page.getByText(/Görsel açılamadı/).waitFor();
  assert.equal(await page.locator('#photo img').count(), 0);
  assert.equal(requests[1].url(), `${origin}/s/${expired}`);
  await page.goto(`${site}/foto/`);
  await page.getByText('Geçerli bir görsel bağlantısı bulunamadı.').waitFor();
  assert.equal(requests.length, 2, 'The directory itself does not list or load any photos');
}));

async function labFlow(page, state, ui, live, index) {
  await initialize(page, state, ui, live);
  const rdNote = index % 2 ? 'Fıstık tadı öne çıksın; ambalajda "sade" bir görünüm olsun.' : '';
  const picks = await page.evaluate(index => ({
    base: LAB_BASES[index % LAB_BASES.length].id,
    flavors: LAB_FLAVORS.slice(index * 2, index * 2 + 2).map(item => ({ id: item.id, name: item.name })),
    moment: LAB_MOMENTS[index].id,
  }), index);
  if (ui === 'classic') {
    await screen(page, '[data-go="lab.base"]').click();
    await screen(page, `[data-base="${picks.base}"]`).click();
    for (const flavor of picks.flavors) await screen(page, `[data-flavor="${flavor.id}"]`).click();
    assert.match(await screen(page, '.pick-count').innerText(), /2 \/ 2/);
    await screen(page, '[data-act="next"]').click();
    await screen(page, `[data-moment="${picks.moment}"]`).click();
    await screen(page, '[data-act="next"]').click();
    await screenIs(page, 'lab.note');
    assert.equal(await screen(page).getByRole('heading', { name: 'Ar-Ge ekibine özel bir notunuz var mı?' }).count(), 1);
    assert.equal(state.calls.length, 0);
    if (rdNote) {
      await screen(page, '[data-note-choice="custom"]').click();
      const input = screen(page, '.lab-note-entry'), generate = screen(page, '[data-act="generate"]');
      assert.equal(await generate.isDisabled(), true);
      await input.fill('   ');
      assert.equal(await generate.isDisabled(), true);
      await input.fill(rdNote);
      if (await screen(page, '.kbd').isVisible()) {
        await screen(page, '[data-key="x"]').click();
        assert.equal(await input.inputValue(), rdNote + 'x');
        await screen(page, '[data-key="back"]').click();
        assert.equal(await input.inputValue(), rdNote);
      }
      assert.equal(await generate.isEnabled(), true);
      await generate.click();
    } else await screen(page, '[data-note-choice="trust"]').click();
    await screenIs(page, 'lab.result');
  } else {
    await startAgent(page, 'lab');
    await option(page, index % 4).click();
    for (const [ingredientIndex, flavor] of picks.flavors.entries()) {
      assert.match(await agentText(page), ingredientIndex ? /İkinci malzeme/ : /İlk malzemeni/);
      await page.locator('#message').fill(flavor.name);
      await page.locator('#send').click();
    }
    await option(page, index).click();
    assert.equal(state.calls.length, 0);
    assert.match(await agentText(page), /Ar-Ge ekibine özel bir notunuz var mı/);
    await option(page, rdNote ? 1 : 0).click();
    if (rdNote) {
      await page.locator('#message').fill(rdNote);
      await page.locator('#send').click();
    }
    await approve(page, ui, live && ui === 'cowork');
  }
  await output(page, state, ui, live, 'samples/reference-photo/pack-cake.jpg');
  if (live) {
    assert.deepEqual(state.calls.map(call => call.path), ['/openai/v1/chat/completions', '/mai/v1/images/edits']);
    const text = JSON.parse(state.calls[0].body);
    assert.equal(text.model, 'gpt-test-text');
    assert.equal(text.response_format.type, 'json_schema');
    for (const flavor of picks.flavors) assert.ok(text.messages.at(-1).content.includes(flavor.name));
    assert.equal(JSON.parse(text.messages.at(-1).content).rdNote, rdNote);
  }
}

describe('complete kiosk, Chat and Cowork scenario matrix', { concurrency: 3 }, () => {
  for (const platform of platforms) for (const ui of ['classic', 'cowork', 'chat']) for (const live of [false, true]) {
    const label = `${platform.name} / ${ui} / ${live ? 'Live (intercepted)' : 'Demo'}`;
    for (const [name, flow, count] of [['six photo themes', photoFlow, 6], ['twelve flavors, six moments and four bases', labFlow, 6]]) {
      test(`${label}: ${name}`, { timeout: 180000 }, () => withPage(platform, async (page, state) => {
        for (let i = 0; i < count; i++) await flow(page, state, ui, live, i);
      }));
    }
  }
});

describe('laboratory sequential ingredient questions', { concurrency: 3 }, () => {
  for (const platform of platforms) for (const ui of ['chat', 'cowork']) {
    test(`${platform.name} / ${ui}: separate ingredient prompts reject duplicates and allow one ingredient`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, ui, false);
      const names = await page.evaluate(() => LAB_FLAVORS.map(flavor => flavor.name));
      await page.evaluate(() => {
        const concept = API.lab.concept;
        API.lab.concept = function (values, opts) {
          window.selectedLabFlavors = values.flavors.map(flavor => flavor.name);
          return concept.call(this, values, opts);
        };
      });
      await startAgent(page, 'lab');
      await option(page, 0).click();
      assert.match(await agentText(page), /İlk malzemeni/);
      await page.locator('#message').fill(names.slice(0, 2).join(' ve '));
      await page.locator('#send').click();
      assert.match(await agentText(page), /bu adımda tek bir malzeme/);
      await option(page, 0).click();
      assert.match(await agentText(page), /İkinci malzeme/);
      assert.equal((await page.locator('#messages [data-choice]').allTextContents()).includes(names[0]), false);
      await page.locator('#message').fill(names[0]);
      await page.locator('#send').click();
      assert.match(await agentText(page), /zaten seçtin/);
      await page.locator('#messages [data-choice]').filter({ hasText: 'Tek malzemeyle devam et' }).click();
      assert.match(await agentText(page), /hangi anda/);
      await option(page, 0).click();
      await option(page, 0).click();
      await approve(page, ui, false);
      await output(page, state, ui, false, 'samples/reference-photo/pack-cake.jpg');
      assert.deepEqual(await page.evaluate(() => window.selectedLabFlavors), [names[0]]);
      assert.equal(state.calls.length, 0);
    }));
  }
});

async function podcastFlow(page, state, ui, live, index = 0) {
  await initialize(page, state, ui, live, index % 2 ? 'dark' : 'light');
  const eraIndex = index % 6, momentIndex = index % 5;
  const memory = 'Okul çıkışı arkadaşlarımla gofretimi paylaşırdım.';
  if (ui === 'classic') {
    await screen(page, '[data-go="podcast.product"]').click();
    await screenIs(page, 'podcast.product');
    await screen(page, 'button[data-product]').nth(index % 6).click();
    await screenIs(page, 'podcast.era');
    await screen(page, 'button[data-era]').nth(eraIndex).click();
    if (eraIndex === 5) {
      await screenIs(page, 'podcast.date');
      await screen(page, '#podcast-input').fill('31.02.2004');
      await screen(page, '[type="submit"]').click();
      assert.ok((await screen(page, '.podcast-input-error').innerText()).length > 0);
      await screen(page, '#podcast-input').fill('');
      if (!state.hasTouch) {
        for (const digit of '2004') await screen(page, `.key[data-key="${digit}"]`).click();
        assert.equal(await screen(page, '#podcast-input').inputValue(), '2004');
      } else await screen(page, '#podcast-input').fill('2004');
      await screen(page, '[type="submit"]').click();
    }
    await screenIs(page, 'podcast.moment');
    await screen(page, 'button[data-moment]').nth(momentIndex).click();
    if (momentIndex === 4) {
      await screenIs(page, 'podcast.other');
      await screen(page, '[data-go="podcast.moment"]').click();
      await screenIs(page, 'podcast.moment');
      await screen(page, 'button[data-moment]').nth(4).click();
      await screenIs(page, 'podcast.other');
      await screen(page, '#podcast-input').fill('Yaz tatilinin ilk günü');
      await screen(page, '[type="submit"]').click();
    }
    await screenIs(page, 'podcast.camera');
    if (live && !state.windowsWebKit) {
      await screen(page, '[data-act="shoot"]').click();
      await page.waitForFunction(() => document.querySelector('.screen.is-in')?.dataset.state === 'review');
    } else if (live) await screen(page, '[data-act="demo"]').click();
    await screen(page, '[data-act="start"]').click();
    if (state.windowsWebKit && live) { await screenIs(page, 'podcast.age'); await screen(page, '.podcast-age-error').filter({ hasText: 'canlı video oluşturmayı desteklemiyor' }).waitFor(); return; }
    await screenIs(page, 'podcast.memory');
    assert.equal(await screen(page, '.kbd .key').first().isVisible(), !state.hasTouch);
    assert.equal(await screen(page, '[type="submit"]').isDisabled(), true);
    await screen(page, '#podcast-input').fill('Bir anı. İkinci anı.');
    await screen(page, '[type="submit"]').click();
    assert.match(await screen(page, '.podcast-input-error').innerText(), /tek bir cümle/);
    await screen(page, '#podcast-input').fill(memory);
    const submit = screen(page, '[type="submit"]');
    await submit.scrollIntoViewIfNeeded();
    await submit.click();
  } else {
    await startAgent(page, 'podcast');
    await option(page, index % 6).click();
    await option(page, eraIndex).click();
    if (eraIndex === 5) {
      await page.locator('#message').fill('31.02.2004');
      await page.locator('#send').click();
      await page.locator('#messages').filter({ hasText: /geçerli bir yıl veya tarih/ }).waitFor();
      await page.locator('#message').fill('2004');
      await page.locator('#send').click();
    }
    await option(page, momentIndex).click();
    if (momentIndex === 4) {
      await page.locator('#podcastBack').click();
      await option(page, 4).click();
      await page.locator('#message').fill('Yaz tatilinin ilk günü');
      await page.locator('#send').click();
    }
    await page.getByRole('button', { name: 'Örnek fotoğrafı kullan', exact: true }).click();
    if (state.windowsWebKit && live) { await page.locator('#messages').filter({ hasText: 'canlı video oluşturmayı desteklemiyor' }).waitFor(); return; }
    await page.locator('#messages').filter({ hasText: 'Anını tek cümleyle anlat.' }).waitFor();
    await page.locator('#message').fill('Bir anı. İkinci anı.');
    await page.locator('#send').click();
    await page.locator('#messages').filter({ hasText: /tek bir cümle/ }).waitFor();
    await page.locator('#message').fill(memory);
    await page.locator('#send').click();
    if (ui === 'cowork' || live) {
      assert.ok(state.calls.every(call => call.path.endsWith('/chat/completions') && JSON.parse(call.body).response_format?.json_schema?.name === 'podcast_age'), 'Only separately consented selfie analysis may run before final generation consent');
      await page.locator('#messages [data-action="approve"]').click();
    }
  }
}

async function podcastResult(page, state, ui, live) {
  if (live && state.windowsWebKit) {
    await (ui === 'classic' ? screen(page, '.podcast-age-error') : page.locator('#messages').filter({ hasText: 'canlı video oluşturmayı desteklemiyor' })).waitFor();
    assert.equal(state.calls.length, 0, 'Unsupported recording must fail before paid services are called');
    return;
  }
  if (ui === 'classic') await screenIs(page, 'podcast.result', live ? 45000 : 15000);
  const root = ui === 'classic' ? screen(page, '.podcast-output') : page.locator('.artifact .podcast-output').last();
  await root.waitFor({ timeout: live ? 45000 : 15000 });
  const audio = root.locator('video');
  assert.equal(await audio.getAttribute('autoplay'), null);
  assert.equal(await audio.evaluate(node => node.paused), true);
    await page.waitForFunction(() => {
      const audio = [...document.querySelectorAll('.podcast-output video')].at(-1);
      return Number.isFinite(audio?.duration) && audio.duration > 0;
    });
    await audio.evaluate(node => node.play());
    await page.waitForFunction(() => [...document.querySelectorAll('.podcast-output video')].at(-1).currentTime > 0.05);
    await audio.evaluate(node => node.pause());
  const size = await audio.evaluate(node => ({ width: node.videoWidth, height: node.videoHeight }));
  assert.ok(size.width > 0 && size.height > 0);
  assert.ok(Math.abs(size.width / size.height - .8) < .005);
  // Windows WebKit reports its scaled decoding size rather than the coded dimensions.
  if (!state.windowsWebKit) assert.deepEqual(size, { width: 720, height: 900 });
  if (ui === 'classic') {
    if (ui === 'classic') {
      assert.equal(await root.locator('details').count(), 3);
      await root.locator('summary').first().click();
      assert.ok(await root.locator('li a').count() >= 2);
      assert.match(await root.innerText(), /Hayal edilen sahne/);
    } else {
      await page.locator('#workspaceButton').click();
      const references = page.locator('#workspaceBody');
      assert.ok(await references.locator('.podcast-citations li a').count() >= 2);
      assert.equal(await references.locator('.reference-output details').count(), 2);
      await references.locator('.reference-output summary').first().click();
      assert.match(await references.innerText(), /Imagined scene/);
      await page.locator('#workspace [data-action="workspace"]').click();
    }
  } else {
    assert.equal(await root.locator('details').count(), 0);
    assert.doesNotMatch(await root.innerText(), /Gazete ve Ülker ilanı yeniden tasarlanmıştır|Geçmişteki yüz görünümü yaratıcı bir canlandırmadır/);
    await page.locator('#messages [data-action="sources"]').last().click();
    const panel = page.locator('#workspace');
    assert.equal(await panel.isVisible(), true);
    assert.ok(await panel.locator('.podcast-citations a').count() >= 2);
    assert.match(await panel.innerText(), /Citations/);
    assert.match(await panel.innerText(), /Outputs/);
    assert.match(await panel.innerText(), /Imagined scene/);
    assert.match(await panel.innerText(), /Narration/);
    await panel.locator('header [data-action="workspace"]').click();
  }
  const download = page.waitForEvent('download');
  await root.locator('a[download]').click();
  assert.match((await download).suggestedFilename(), /^bir-isirikla-o-yila-don\.(mp4|webm)$/);
  const bytes = fs.readFileSync(await (await download).path());
  assert.ok(bytes.length > 1024);
  if (ui !== 'classic') {
    const saved = await page.evaluate(async () => {
      const record = (await OutputLibrary.list()).find(entry => entry.agentId === 'podcast');
      return { live: record.live, type: record.video.type, size: record.video.size };
    });
    assert.equal(saved.live, live);
    assert.match(saved.type, /^video\/(?:mp4|webm)$/);
    assert.equal(saved.size, bytes.length);
  }
  if (!live) assert.equal(createHash('sha256').update(bytes).digest('hex'), createHash('sha256').update(fs.readFileSync(path.join(__dirname, 'samples', 'podcast', 'radio-theater.mp4'))).digest('hex'));
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  if (!live) assert.equal(state.calls.length, 0);
  for (const call of state.calls) assert.equal(call.key, call.path === '/v3/search/web' ? 'webiq-test-placeholder' : key);
  if (live) {
    assert.equal(state.calls.filter(call => call.path.endsWith('/responses')).length, 0);
    assert.equal(state.calls.filter(call => call.path === '/v3/search/web').length, 1);
    assert.equal(state.calls.filter(call => call.path.endsWith('/tts/cognitiveservices/v1')).length, 3);
    assert.equal(state.calls.filter(call => call.path.endsWith('/images/edits')).length, 3);
    const speech = state.calls.find(call => call.path.endsWith('/tts/cognitiveservices/v1'));
    assert.ok(speech.body.includes('en-US-Harper:MAI-Voice-2-Flash'));
    assert.equal(speech.contentType, 'application/ssml+xml');
    for (const call of state.calls.filter(call => call.path === '/v3/search/web')) {
      assert.ok(!call.body.includes('arkadaşlarımla'));
      assert.ok(!call.body.includes('Yaz tatilinin ilk günü'));
    }
  }
}

describe('nostalgia visual choices', { concurrency: 3 }, () => {
  for (const platform of platforms) for (const ui of ['classic', 'cowork', 'chat']) {
    test(`${platform.name} / ${ui}: product choices fit the viewport with compact Copilot buttons`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, ui, false);
      if (ui === 'classic') {
        await screen(page, '[data-go="podcast.product"]').click();
        await screenIs(page, 'podcast.product');
      } else await startAgent(page, 'podcast');
      const container = ui === 'classic' ? screen(page) : page.locator('#messages .choice-answer').last();
      const buttons = container.locator(ui === 'classic' ? '.podcast-options button' : '.choice-option');
      assert.equal(await buttons.count(), 6);
      for (const name of ['Hanımeller', 'Çokoprens']) assert.equal(await container.getByRole('button', { name, exact: true }).count(), 1);
      const geometry = await container.evaluate((el, classic) => {
        const root = el.getBoundingClientRect();
        const boxes = [...el.querySelectorAll(classic ? '.scr-head,.podcast-options' : '.answer-header,.answer-text,.pills')].map(child => child.getBoundingClientRect());
        const choices = [...el.querySelectorAll(classic ? '.podcast-options button' : '.choice-option')].map(button => {
          const rect = button.getBoundingClientRect();
          return { height: rect.height, left: rect.left, right: rect.right };
        });
        return { centerOffset: Math.abs((Math.min(...boxes.map(b => b.top)) + Math.max(...boxes.map(b => b.bottom))) / 2 - (root.top + root.bottom) / 2), choices, viewport: innerWidth };
      }, ui === 'classic');
      if (ui === 'classic') assert.ok(geometry.centerOffset < 40, `Question and choices center offset: ${geometry.centerOffset}`);
      assert.ok(geometry.choices.every(button => (ui === 'classic' ? button.height >= 120 : button.height >= 36 && button.height <= 56) && button.left >= 0 && button.right <= geometry.viewport));
      if (process.env.KIOSK_TEST_ARTIFACTS) await page.screenshot({ path: path.join(process.env.KIOSK_TEST_ARTIFACTS, `nostalgia-choices-${ui}-${platform.browser}-${platform.viewport.width}.png`), fullPage: true });
      if (ui !== 'classic') {
        assert.equal(await buttons.locator('img').count(), 6);
        await buttons.first().click();
        const era = page.locator('#messages .choice-answer').last();
        assert.equal(await era.locator('.choice-option img, .choice-option svg').count(), 0);
        assert.equal(await era.locator('.choice-option').first().evaluate(node => getComputedStyle(node).fontSize === getComputedStyle(document.body).fontSize), true);
      }
      assert.equal(state.calls.length, 0);
    }));
  }
});

describe('podcast flow, sources and native video matrix', { concurrency: 3 }, () => {
  for (const [platformIndex, platform] of platforms.entries()) for (const [uiIndex, ui] of ['classic', 'cowork', 'chat'].entries()) for (const live of [false, true]) {
    test(`${platform.name} / ${ui} / ${live ? 'Live (intercepted)' : 'Demo'}: podcast choices, consent, sources and video`, { timeout: 60000 }, () => withPage(platform, async (page, state) => {
      await podcastFlow(page, state, ui, live, platformIndex * 6 + uiIndex * 2 + Number(live));
      await podcastResult(page, state, ui, live);
      assert.equal(await page.evaluate(() => window.cameraTest.calls), ui === 'classic' && live && !state.windowsWebKit ? 1 : 0);
      if (process.env.KIOSK_TEST_ARTIFACTS) await page.screenshot({ path: path.join(process.env.KIOSK_TEST_ARTIFACTS, `podcast-${ui}-${platform.browser}-${platform.viewport.width}-${live ? 'live' : 'demo'}.png`), fullPage: true });
    }));
  }
});

async function podcastVideoHash(page) {
  return page.locator('.podcast-output video').evaluate(async node => {
    const bytes = await (await fetch(node.src)).arrayBuffer();
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  });
}

describe('podcast errors, retry, cancellation and retained output', { concurrency: 3 }, () => {
  for (const platform of platforms.filter(platform => platform.name !== 'touch mobile Chromium')) for (const ui of ['classic', 'cowork', 'chat']) {
    test(`${platform.name} / ${ui}: podcast research failure, Speech cancellation, retry and previous-result preservation`, { timeout: 120000 }, () => withPage(platform, async (page, state) => {
      state.failure = 'no-sources';
      await podcastFlow(page, state, ui, true, 5);
      if (state.windowsWebKit) { await podcastResult(page, state, ui, true); return; }
      if (ui === 'classic') await screen(page, '.gen-error.show').waitFor();
      else await page.locator('#messages').filter({ hasText: 'WebIQ en az iki' }).waitFor();
      assert.equal(state.calls.some(call => call.path.includes('images') || call.path.includes('/tts/')), false);
      state.failure = null;
      const retry = async () => {
        if (ui === 'classic') await screen(page, '[data-act="gen-retry"]').click();
        else {
          await page.getByRole('button', { name: 'Yeniden dene', exact: true }).click();
          await page.locator('#messages [data-action="approve"]').click();
        }
      };
      await retry();
      if (ui === 'classic') await screenIs(page, 'podcast.result', 45000);
      await page.locator('.podcast-output video').waitFor({ timeout: 45000 });
      await page.locator('.podcast-output video').evaluate(node => {
        window.previousPodcastAudio = node;
        if (document.querySelector('.screen[data-screen="podcast.result"]')) window.previousPodcastResult = STATE.podcast.result;
        return node.play();
      });
      const oldVideo = await podcastVideoHash(page);
      state.holdSpeech = true;
      const speechRequest = page.waitForRequest(request => request.url().endsWith('/tts/cognitiveservices/v1'));
      if (ui === 'classic') await screen(page, '[data-act="regen"]').click();
      else await retry();
      await page.waitForFunction(() => window.previousPodcastAudio.paused);
      await speechRequest;
      if (ui === 'classic') await screen(page, '[data-act="cancel-revision"]').click();
      else await page.locator('#stop').click();
      if (ui === 'classic') await screenIs(page, 'podcast.result');
      else await page.locator('#messages').filter({ hasText: 'İşlem durduruldu' }).waitFor();
      assert.equal(await podcastVideoHash(page), oldVideo);
      if (ui !== 'classic') assert.equal(await page.locator('.artifact').count(), 1);
      state.holdSpeech = false;
      state.failure = 'speech';
      if (ui === 'classic') await screen(page, '[data-act="regen"]').click();
      else await retry();
      if (ui === 'classic') await screen(page, '.gen-error.show').waitFor();
      else await page.locator('#messages').filter({ hasText: 'Seslendirme başarısız (HTTP 503)' }).waitFor();
      if (ui === 'classic') assert.equal(await page.evaluate(() => STATE.podcast.result === window.previousPodcastResult), true);
      if (ui !== 'classic') assert.equal(await page.locator('.artifact').count(), 1);
      state.failure = null;
      await retry();
      if (ui === 'classic') await screenIs(page, 'podcast.result', 45000);
      else await page.locator('.artifact').nth(1).waitFor({ timeout: 45000 });
    }));
  }
});

describe('podcast keyboard back and recording interruptions', { concurrency: 2 }, () => {
  for (const platform of [...platforms, { name: 'short landscape Chromium', browser: 'chromium', viewport: { width: 844, height: 390 } }]) {
    test(`${platform.name}: Other keyboard Back remains reachable after scrolling and retains its draft`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'classic', false);
      await screen(page, '[data-go="podcast.product"]').click();
      await screen(page, 'button[data-product]').first().click();
      await screen(page, 'button[data-era]').first().click();
      await screen(page, 'button[data-moment]').nth(4).click();
      await screenIs(page, 'podcast.other');
      await screen(page, '#podcast-input').fill('Yaz tatilinin ilk günü');
      await screen(page, '[type="submit"]').scrollIntoViewIfNeeded();
      const back = screen(page, '[data-go="podcast.moment"]');
      assert.equal(await back.isVisible(), true);
      assert.equal(await back.evaluate(node => {
        const rect = node.getBoundingClientRect();
        return rect.top >= 0 && rect.bottom <= innerHeight && document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2)?.closest('button') === node;
      }), true);
      await back.click();
      await screenIs(page, 'podcast.moment');
      await screen(page, 'button[data-moment]').nth(4).click();
      assert.equal(await screen(page, '#podcast-input').inputValue(), 'Yaz tatilinin ilk günü');
    }));
  }
  test('Chromium: abort and a hidden tab reject actual video encoding and release media tracks', { timeout: 30000 }, () => withPage(platforms[0], async (page, state) => {
    await initialize(page, state, 'classic', false);
    const audio = podcastMP3().subarray(0, 24000).toString('base64');
    for (const interruption of ['abort', 'hidden']) {
      const result = await page.evaluate(async ({ audio, interruption, image }) => {
        const controller = new AbortController(), tracks = [], frames = [];
        const drawFrame = PodcastVideo.drawFrame;
        PodcastVideo.drawFrame = function (...args) {
          frames.push(args[2]);
          return drawFrame.apply(this, args);
        };
        const capture = HTMLCanvasElement.prototype.captureStream;
        HTMLCanvasElement.prototype.captureStream = function (...args) {
          const stream = capture.apply(this, args);
          const add = stream.addTrack.bind(stream);
          tracks.push(...stream.getTracks());
          stream.addTrack = track => { tracks.push(track); add(track); };
          return stream;
        };
        const session = PodcastVideo.prepare(controller.signal);
        const music = await PodcastMusic.load({ start: 2004 }, controller.signal);
        const scenes = ['context', 'memory', 'ending'].map(kind => ({ kind, audio: 'data:audio/mpeg;base64,' + audio, image: 'data:image/png;base64,' + image }));
        const render = PodcastVideo.render({ scenes, signal: controller.signal, session, music });
        const timer = setTimeout(() => {
          if (interruption === 'abort') controller.abort(new Error('Test recording cancelled'));
          else {
            Object.defineProperty(document, 'hidden', { configurable: true, value: true });
            document.dispatchEvent(new Event('visibilitychange'));
          }
        }, 900);
        let error;
        try { await render; } catch (failure) { error = failure.message; }
        finally {
          clearTimeout(timer); await session.dispose();
          HTMLCanvasElement.prototype.captureStream = capture;
          PodcastVideo.drawFrame = drawFrame;
          delete document.hidden;
        }
        return { error, tracks: tracks.map(track => track.readyState), context: session.context.state, frames: frames.length };
      }, { audio, interruption, image: png });
      assert.match(result.error || '', interruption === 'abort' ? /cancelled/ : /sekme/);
      assert.ok(result.tracks.length >= 2);
      assert.ok(result.tracks.every(track => track === 'ended'));
      assert.equal(result.context, 'closed');
      assert.ok(result.frames > 1, 'Film frames must actually render before encoding is interrupted');
    }
  }));
});

test('Chromium: three decoded speech clips produce three timed, distinct movie frames', { timeout: 30000 }, () => withPage(platforms[0], async (page, state) => {
  await initialize(page, state, 'classic', false);
  const result = await page.evaluate(async () => {
    const wave = seconds => {
      const count = Math.round(seconds * 24000), bytes = new Uint8Array(44 + count * 2), view = new DataView(bytes.buffer);
      const text = (offset, value) => [...value].forEach((char, i) => { bytes[offset + i] = char.charCodeAt(0); });
      text(0, 'RIFF'); view.setUint32(4, bytes.length - 8, true); text(8, 'WAVE'); text(12, 'fmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
      view.setUint32(24, 24000, true); view.setUint32(28, 48000, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
      text(36, 'data'); view.setUint32(40, count * 2, true);
      for (let i = 0; i < count; i++) view.setInt16(44 + i * 2, Math.sin(i * 2 * Math.PI * 440 / 24000) * 3000, true);
      return 'data:audio/wav;base64,' + btoa(String.fromCharCode(...bytes));
    };
    const images = ['red', 'lime', 'blue'].map(color => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
      const g = canvas.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 1, 1); return canvas.toDataURL();
    });
    const scenes = ['context', 'memory', 'ending'].map((kind, i) => ({ kind, image: images[i], audio: wave([.32, .48, .64][i]) }));
    const session = PodcastVideo.prepare(), observations = [], draw = PodcastVideo.drawFrame;
    PodcastVideo.drawFrame = function (...args) { observations.push({ index: images.indexOf(args[1].src), time: args[2] }); return draw.apply(this, args); };
    let url, player;
    try {
      const output = await PodcastVideo.render({ scenes, session, music: await PodcastMusic.load({ start: 2004 }) });
      url = URL.createObjectURL(output.video); player = document.createElement('video'); player.muted = true;
      await new Promise((resolve, reject) => { player.onloadedmetadata = resolve; player.onerror = () => reject(new Error('Encoded movie cannot be decoded')); player.src = url; });
      const colors = [];
      for (const time of [.25, .9, 1.5]) {
        await new Promise((resolve, reject) => { player.onseeked = resolve; player.onerror = () => reject(new Error('Encoded frame cannot be decoded')); player.currentTime = time; });
        const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
        const g = canvas.getContext('2d'); g.drawImage(player, 0, 0, 1, 1); colors.push([...g.getImageData(0, 0, 1, 1).data].slice(0, 3));
      }
      return { starts: output.sceneStartTimes, duration: output.videoDuration, observations, colors };
    } finally {
      PodcastVideo.drawFrame = draw; await session.dispose();
      if (player) { player.pause(); player.removeAttribute('src'); player.load(); }
      if (url) URL.revokeObjectURL(url);
    }
  });
  for (const [index, expected] of [0, .48, 1.12].entries()) {
    assert.ok(Math.abs(result.starts[index] - expected) < .002);
    const first = result.observations.find(frame => frame.index === index);
    assert.ok(first && first.time >= expected && first.time < expected + .25, 'A distinct frame must appear at its decoded clip boundary');
  }
  assert.ok(Math.abs(result.duration - 1.76) < .002);
  const brightness = result.colors.map(color => color.reduce((sum, value) => sum + value, 0));
  assert.ok(brightness[1] > brightness[0] + 40 && brightness[0] > brightness[2] + 40, 'The encoded movie, not only the canvas, must contain the three different frames');
}));

describe('podcast automatic selfie processing before memory', { concurrency: 2 }, () => {
  for (const platform of platforms.filter(platform => platform.browser === 'chromium')) for (const ui of ['classic', 'cowork', 'chat']) {
    test(`${platform.name} / ${ui}: a before-birth era automatically continues without an age question`, { timeout: 30000 }, () => withPage(platform, async (page, state) => {
      state.ageResponse = { hasSingleFace: true, estimatedAge: 40 };
      await initialize(page, state, ui, true);
      if (ui === 'classic') {
        await screen(page, '[data-go="podcast.product"]').click(); await screenIs(page, 'podcast.product');
        await screen(page, '[data-product]').first().click(); await screenIs(page, 'podcast.era');
        await screen(page, '[data-era]').first().click(); await screenIs(page, 'podcast.moment');
        await screen(page, '[data-moment]').first().click(); await screenIs(page, 'podcast.camera');
        await screen(page, '[data-act="shoot"]').click();
        await page.waitForFunction(() => document.querySelector('.screen.is-in')?.dataset.state === 'review');
        await screen(page, '[data-act="start"]').click();
        await screenIs(page, 'podcast.memory');
        assert.equal(await page.evaluate(() => STATE.podcast.age.age), 10);
      } else {
        await startAgent(page, 'podcast'); await option(page, 0).click(); await option(page, 0).click(); await option(page, 0).click();
        await page.getByRole('button', { name: 'Örnek fotoğrafı kullan', exact: true }).click();
        await page.locator('#messages').filter({ hasText: 'Anını tek cümleyle anlat.' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Tahmini onayla', exact: true }).count(), 0);
      }
      assert.equal(state.calls.length, 1, 'Preparing the selfie must not start public research');
    }));
  }
});

describe('podcast narrator settings across interfaces', { concurrency: 2 }, () => {
  for (const platform of platforms.filter(platform => platform.name !== 'touch mobile Chromium')) {
    test(`${platform.name}: podcast voice changes persist across classic, Cowork and Chat without replacing the key`, { timeout: 45000 }, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'classic', true);
      await page.locator('.settings-fab').click();
      const settings = page.frameLocator('dialog.shared-settings-host iframe');
      await unlockSettings(settings);
      await settings.locator('#voiceTab').click();
      await settings.locator('#voiceModel').fill('invalid voice');
      await settings.locator('#voiceSettings [type="submit"]').click();
      await settings.getByText('Enter a valid Speech voice name.').waitFor();
      assert.equal(await page.evaluate(() => CONFIG.ai.speechVoice), 'en-US-Harper:MAI-Voice-2-Flash');
      await settings.locator('#voiceModel').fill('en-US-AvaMultilingualNeural');
      await settings.locator('#voiceSettings [type="submit"]').click();
      await settings.getByText('Voice saved.').waitFor();
      await initialize(page, state, 'cowork', true);
      assert.equal(await page.evaluate(() => CONFIG.ai.speechVoice), 'en-US-AvaMultilingualNeural');
      assert.equal(await page.evaluate(() => OperatorVault.read().key), key);
      await settingsButton(page);
      await page.locator('#voiceTab').click();
      assert.equal(await page.locator('#voiceModel').inputValue(), 'en-US-AvaMultilingualNeural');
      await page.locator('#voiceModel').fill('en-US-Harper:MAI-Voice-2-Flash');
      await page.locator('#voiceSettings [type="submit"]').click();
      await page.getByText('Voice saved.').waitFor();
      await page.locator('[data-action="closeSettings"]').click();
      await initialize(page, state, 'chat', true);
      assert.equal(await page.evaluate(() => CONFIG.ai.speechVoice), 'en-US-Harper:MAI-Voice-2-Flash');
      assert.equal(await page.evaluate(() => OperatorVault.read().key), key);
    }));
  }
});

async function openLabRevision(page, ui) {
  if (ui === 'classic') {
    await screen(page, '[data-act="revise"]').click();
    await screenIs(page, 'lab.revision');
  } else await page.locator('#messages [data-action="revise"]').click();
}

async function submitLabRevision(page, ui, instruction) {
  if (ui === 'classic') {
    await screen(page, '#lab-revision').fill(instruction);
    await screen(page, '[data-act="submit-revision"]').click();
  } else {
    await page.locator('#message').fill(instruction);
    await page.locator('#send').click();
    if (ui === 'cowork') await page.locator('#messages [data-action="approve"]').click();
  }
}

describe('laboratory design revisions', { concurrency: 3 }, () => {
  const instruction = 'Arka planı sadeleştir; ürün adı ve slogan aynı kalsın.';
  const currentImage = (page, ui) => ui === 'classic' ? screen(page, '.res-img').getAttribute('src') : page.locator('.artifact img').last().getAttribute('src');
  const waitForRevision = async (page, ui) => {
    if (ui === 'classic') await screenIs(page, 'lab.result');
    else await page.waitForFunction(() => document.querySelectorAll('#messages .artifact').length === 2 && !document.getElementById('send').hidden);
  };
  const useDifferentImage = async (page, state) => {
    state.png = await page.evaluate(() => {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
      canvas.getContext('2d').fillRect(0, 0, 64, 64);
      return canvas.toDataURL('image/png').split(',')[1];
    });
  };
  for (const platform of platforms) for (const ui of ['classic', 'cowork', 'chat']) {
    test(`${platform.name} / ${ui}: typed revision uses the current image and preserves previous output`, { timeout: 90000 }, () => withPage(platform, async (page, state) => {
      await labFlow(page, state, ui, true, 0);
      const previous = await currentImage(page, ui);
      const expectedReference = await page.evaluate(async image => (await resizeDataUrl(image, 896, 1120)).split(',')[1], previous);
      await page.evaluate(() => {
        // WebKit interception omits blob bytes; also inspect the real outgoing FormData.
        window.revisionForms = [];
        const request = MAI.request.bind(MAI);
        MAI.request = async (path, body, ...args) => {
          if (path === 'images/edits') window.revisionForms.push({
            prompt: body.get('prompt'),
            images: await Promise.all(body.getAll('image').map(blob => new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(reader.result.split(',')[1]);
              reader.onerror = reject;
              reader.readAsDataURL(blob);
            }))),
          });
          return request(path, body, ...args);
        };
      });
      await openLabRevision(page, ui);
      if (ui === 'classic') {
        assert.equal(await screen(page, '.kbd').isVisible(), platform.viewport.width > 640);
        assert.equal(await screen(page, '[data-act="submit-revision"]').isDisabled(), true);
        await screen(page, '#lab-revision').fill('   ');
        assert.equal(await screen(page, '[data-act="submit-revision"]').isDisabled(), true);
        await screen(page, '#lab-revision').fill(instruction);
        if (await screen(page, '.kbd').isVisible()) {
          await screen(page, '[data-key="x"]').click();
          assert.equal(await screen(page, '#lab-revision').inputValue(), instruction + 'x');
          await screen(page, '[data-key="back"]').click();
        }
        await page.waitForFunction(() => App.cur.el.classList.contains('is-settled'));
      }
      if (process.env.KIOSK_TEST_ARTIFACTS) {
        fs.mkdirSync(process.env.KIOSK_TEST_ARTIFACTS, { recursive: true });
        await page.screenshot({ path: path.join(process.env.KIOSK_TEST_ARTIFACTS, `revision-${ui}-${platform.browser}-${platform.viewport.width}.png`) });
      }
      await useDifferentImage(page, state);
      await submitLabRevision(page, ui, instruction);
      await waitForRevision(page, ui);
      const updated = await currentImage(page, ui);
      assert.notEqual(updated, previous);
      assert.deepEqual(state.calls.map(call => call.path), ['/openai/v1/chat/completions', '/mai/v1/images/edits', '/openai/v1/chat/completions', '/mai/v1/images/edits']);
      const copyRequest = JSON.parse(state.calls[2].body);
      assert.equal(JSON.parse(copyRequest.messages.at(-1).content).instruction, instruction);
      assert.equal(JSON.parse(copyRequest.messages.at(-1).content).previousCopy.name, concept.name);
      const request = state.calls[3], form = await new Response(request.bytes, { headers: { 'Content-Type': request.contentType } }).formData();
      const references = form.getAll('image');
      assert.equal(references.length, 2);
      const hash = bytes => createHash('sha256').update(bytes).digest('hex');
      if (platform.browser !== 'webkit') assert.equal(hash(Buffer.from(await references[0].arrayBuffer())), hash(Buffer.from(expectedReference, 'base64')));
      const outgoing = await page.evaluate(() => window.revisionForms[0]);
      assert.equal(outgoing.images.length, 2);
      assert.equal(hash(Buffer.from(outgoing.images[0], 'base64')), hash(Buffer.from(expectedReference, 'base64')));
      assert.match(form.get('prompt'), /Reference image 2 contains only the official Ülker logo/);
      assert.match(form.get('prompt'), /12-15% of the package front width/);
      assert.ok(state.calls.every(call => call.key === key));
      if (ui !== 'classic') assert.equal(await page.locator('.artifact img').first().getAttribute('src'), previous);
      const latestReference = await page.evaluate(async image => (await resizeDataUrl(image, 896, 1120)).split(',')[1], updated);
      await openLabRevision(page, ui);
      await submitLabRevision(page, ui, 'Fıstıkları sağa taşı.');
      if (ui === 'classic') await screenIs(page, 'lab.result');
      else await page.waitForFunction(() => document.querySelectorAll('#messages .artifact').length === 3 && !document.getElementById('send').hidden);
      const second = state.calls[5], secondForm = await new Response(second.bytes, { headers: { 'Content-Type': second.contentType } }).formData();
      if (platform.browser !== 'webkit') assert.equal(hash(Buffer.from(await secondForm.getAll('image')[0].arrayBuffer())), hash(Buffer.from(latestReference, 'base64')));
      const nextOutgoing = await page.evaluate(() => window.revisionForms[1]);
      assert.equal(hash(Buffer.from(nextOutgoing.images[0], 'base64')), hash(Buffer.from(latestReference, 'base64')));
      if (ui === 'cowork') {
        await option(page, 1).click();
        assert.match(await agentText(page, '#messages .approval'), /Foundry önce ürün adını/);
        await page.locator('#messages [data-action="cancelPlan"]').click();
      }
    }));
    test(`${platform.name} / ${ui}: Demo explains why revision is unavailable`, { timeout: 60000 }, () => withPage(platform, async (page, state) => {
      await labFlow(page, state, ui, false, 0);
      const button = ui === 'classic' ? screen(page, '[data-act="revise"]') : page.locator('#messages [data-action="revise"]');
      assert.equal(await button.isDisabled(), true);
      assert.match(await (ui === 'classic' ? screen(page) : page.locator('#messages')).innerText(), ui === 'classic' ? /Revizyon için Demo Modunu kapat/ : /Turn off Demo Mode to request a revision/);
      if (ui !== 'classic') {
        const controls = page.locator('#messages .artifact .artifact-controls');
        assert.equal(await controls.locator('[data-action="revise"]').count(), 1);
        await controls.getByRole('button', { name: 'Change selections', exact: true }).click();
        assert.match(await agentText(page), /Ürünün temeli ne olsun/);
      }
      assert.equal(state.calls.length, 0);
    }));
  }
  for (const ui of ['classic', 'cowork', 'chat']) {
    test(`desktop Chromium / ${ui}: failed revision preserves the old design and retries safely`, { timeout: 90000 }, () => withPage(platforms[0], async (page, state) => {
      await labFlow(page, state, ui, true, 0);
      const previous = await currentImage(page, ui);
      await openLabRevision(page, ui);
      state.failure = 'invalid-copy';
      await submitLabRevision(page, ui, instruction);
      if (ui === 'classic') {
        await screen(page, '.gen-error.show').waitFor();
        assert.equal(await screen(page, '.gen-error [data-act="cancel-revision"]').isVisible(), true);
      }
      else await page.getByText('Metin modeli eksik bir konsept döndürdü: name', { exact: true }).waitFor();
      assert.equal(state.calls.length, 3, 'Invalid copy cannot trigger an image request');
      if (ui === 'classic') assert.equal(await page.evaluate(() => STATE.lab.result), previous);
      else assert.equal(await page.locator('.artifact img').last().getAttribute('src'), previous);
      state.failure = null;
      await useDifferentImage(page, state);
      if (ui === 'classic') await screen(page, '[data-act="gen-retry"]').click();
      else {
        await page.getByRole('button', { name: 'Yeniden dene', exact: true }).click();
        if (ui === 'cowork') await page.locator('#messages [data-action="approve"]').click();
      }
      await waitForRevision(page, ui);
      assert.notEqual(await currentImage(page, ui), previous);
      assert.equal(state.calls.length, 5);
    }));
    test(`desktop Chromium / ${ui}: cancelling an image revision keeps the previous design`, { timeout: 90000 }, () => withPage(platforms[0], async (page, state) => {
      await labFlow(page, state, ui, true, 0);
      const previous = await currentImage(page, ui);
      await openLabRevision(page, ui);
      state.holdImage = true;
      await submitLabRevision(page, ui, instruction);
      await page.waitForFunction(() => document.body.dataset.screen === 'lab.revision.gen' || !document.getElementById('stop')?.hidden);
      const deadline = Date.now() + 15000;
      while (state.calls.length < 4 && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
      assert.equal(state.calls.length, 4, 'Revision reaches the image edit before cancellation');
      if (ui === 'classic') {
        const preview = screen(page, '.gen-preview');
        assert.equal(await preview.getAttribute('src'), previous);
        assert.equal(await preview.evaluate(async image => { await image.decode(); return image.naturalWidth; }), 1080);
        await screen(page, '.scr-foot [data-act="cancel-revision"]').click();
        await screenIs(page, 'lab.result');
      } else {
        await page.locator('#stop').click();
        await page.getByText('İşlem durduruldu. İstersen yeniden deneyebilir veya seçimleri değiştirebilirsin.', { exact: true }).waitFor();
      }
      assert.equal(await currentImage(page, ui), previous);
      if (ui !== 'classic') assert.equal(await page.locator('.artifact').count(), 1);
    }));
  }
});

describe('laboratory Ar-Ge note', { concurrency: 3 }, () => {
  for (const platform of platforms) for (const ui of ['classic', 'cowork', 'chat']) for (const live of [false, true]) {
    test(`${platform.name} / ${ui} / ${live ? 'Live (intercepted)' : 'Demo'}: trust and custom notes complete the flow`, { timeout: 90000 }, () => withPage(platform, async (page, state) => {
      for (const index of [0, 1]) await labFlow(page, state, ui, live, index);
    }));
  }
  for (const ui of ['classic', 'cowork', 'chat']) {
    test(`desktop Chromium / ${ui}: trusting the team discards an unfinished custom note`, () => withPage(platforms[0], async (page, state) => {
      await initialize(page, state, ui, true);
      if (ui === 'classic') {
        await page.evaluate(() => {
          STATE.lab = { baseId: LAB_BASES[0].id, flavorIds: [LAB_FLAVORS[0].id], momentId: LAB_MOMENTS[0].id };
          App.go('lab.note');
        });
        await screen(page, '[data-note-choice="custom"]').click();
        await screen(page, '.lab-note-entry').fill('Bu taslağı kullanma.');
        await screen(page, '[data-note-choice="trust"]').click();
        await screenIs(page, 'lab.result');
      } else {
        await startAgent(page, 'lab');
        for (let i = 0; i < 3; i++) await option(page, 0).click();
        await page.getByRole('button', { name: 'Yeniden dene', exact: true }).click();
        await page.locator('#message').fill('Bu taslağı kullanma.');
        await option(page, 0).click();
        await approve(page, ui, ui === 'cowork');
        await output(page, state, ui, true);
      }
      assert.equal(state.calls.length, 2);
      assert.equal(JSON.parse(JSON.parse(state.calls[0].body).messages.at(-1).content).rdNote, '');
    }));
  }
});

describe('laboratory note layout', { concurrency: 3 }, () => {
  for (const platform of [
    ...platforms,
    { name: 'short landscape Chromium', browser: 'chromium', viewport: { width: 812, height: 375 } },
  ]) {
    test(`${platform.name}: choices are vertically centered until the editor opens`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'classic', false);
      await page.evaluate(() => {
        STATE.lab = { baseId: LAB_BASES[0].id, flavorIds: [LAB_FLAVORS[0].id], momentId: LAB_MOMENTS[0].id };
        App.go('lab.note');
      });
      await page.waitForFunction(() => App.cur.el.classList.contains('is-settled'));
      const measure = () => page.evaluate(() => {
        const el = App.cur.el, bounds = el.getBoundingClientRect(), css = getComputedStyle(el);
        const head = el.querySelector('.scr-head').getBoundingClientRect();
        const choices = el.querySelector('.lab-note-options').getBoundingClientRect();
        const top = bounds.top + parseFloat(css.paddingTop), bottom = bounds.bottom - parseFloat(css.paddingBottom);
        return { contentCenter: (top + bottom) / 2, choicesCenter: (head.top + choices.bottom) / 2, headTop: head.top + el.scrollTop, top };
      });
      const before = await measure();
      assert.ok(Math.abs(before.contentCenter - before.choicesCenter) < 1, 'Question and choices are centered below the top bar');
      assert.equal(await screen(page, '.lab-note-entry').isVisible(), false);
      if (process.env.KIOSK_TEST_ARTIFACTS) {
        fs.mkdirSync(process.env.KIOSK_TEST_ARTIFACTS, { recursive: true });
        const file = `centered-note-${platform.name.toLowerCase().replaceAll(' ', '-')}.png`;
        await page.screenshot({ path: path.join(process.env.KIOSK_TEST_ARTIFACTS, file) });
      }
      await screen(page, '[data-note-choice="custom"]').click();
      const after = await measure();
      assert.ok(Math.abs(after.headTop - after.top) < 1, 'Opening the editor restores the top-aligned layout');
      assert.equal(await screen(page, '.lab-note-entry').isVisible(), true);
      assert.equal(await screen(page, '.kbd').isVisible(), platform.viewport.width > 640);
      await screen(page, '.lab-note-entry').fill('Sade bir ambalaj olsun.');
      assert.equal(await screen(page, '[data-act="generate"]').isEnabled(), true);
    }));
  }
});

describe('home card layout', { concurrency: 3 }, () => {
  for (const platform of [
    ...platforms,
    { name: 'wide desktop Chromium', browser: 'chromium', viewport: { width: 1920, height: 1080 } },
    { name: 'short landscape Chromium', browser: 'chromium', viewport: { width: 812, height: 375 } },
    { name: 'short portrait Chromium', browser: 'chromium', viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true },
  ]) {
    test(`${platform.name}: compact cards with outer spacing and consistent scenario order`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'classic', false);
      await page.waitForFunction(() => App.cur.el.classList.contains('is-settled'));
      const measure = () => page.evaluate(() => {
        const cards = [...App.cur.el.querySelectorAll('.exp-card')].map(card => {
          const bounds = card.getBoundingClientRect();
          const art = card.querySelector('.exp-art').getBoundingClientRect();
          const cta = card.querySelector('.exp-cta').getBoundingClientRect();
          const copy = card.querySelector('p').getBoundingClientRect();
          return {
            height: bounds.height, artHeight: art.height, inset: art.left - bounds.left,
            rightInset: bounds.right - art.right, topInset: art.top - bounds.top,
            ctaBottom: bounds.bottom - cta.bottom, ctaVisible: cta.bottom <= bounds.bottom,
            contentFits: copy.bottom <= cta.top + 1, route: card.dataset.go,
          };
        });
        const hint = App.cur.el.querySelector('.tap-hint'), bounds = hint.getBoundingClientRect();
        const group = App.cur.el.querySelector('.exp-cards').getBoundingClientRect();
        const hero = App.cur.el.querySelector('.home-hero').getBoundingClientRect();
        return {
          cards, center: bounds.left + bounds.width / 2, viewport: innerWidth,
          font: parseFloat(getComputedStyle(hint).fontSize), bottom: bounds.bottom, viewportHeight: innerHeight,
          notice: App.cur.el.textContent.includes('Fotoğrafların ve bilgilerin'),
          group: { left: group.left, right: group.right, top: group.top, bottom: group.bottom, height: group.height },
          heroBottom: hero.bottom, vmin: Math.min(innerWidth, innerHeight) / 100,
          portrait: matchMedia('(orientation: portrait)').matches,
        };
      });
      const check = data => {
        assert.equal(data.cards.length, 4);
        assert.ok(Math.max(...data.cards.map(card => card.height)) - Math.min(...data.cards.map(card => card.height)) < 1);
        assert.ok(Math.max(...data.cards.map(card => card.artHeight)) - Math.min(...data.cards.map(card => card.artHeight)) < 1);
        assert.ok(Math.max(...data.cards.map(card => card.ctaBottom)) - Math.min(...data.cards.map(card => card.ctaBottom)) < 1);
        for (const card of data.cards) {
          assert.ok(card.inset < 2 && card.topInset < 2, 'Spacing surrounds the cards, not their thumbnails');
          if (!data.portrait) assert.ok(card.rightInset < 2);
          assert.equal(card.ctaVisible, true);
          assert.equal(card.contentFits, true, 'Card copy must not overlap its action');
        }
        assert.deepEqual(data.cards.map(card => card.route), ['photo.quiz', 'lab.base', 'podcast.product', 'invention.base']);
        assert.ok(data.group.left >= 8.9 * data.vmin);
        assert.ok(data.viewport - data.group.right >= 8.9 * data.vmin);
        assert.ok(data.group.top - data.heroBottom >= 6 * data.vmin);
        assert.ok(data.group.height <= (data.portrait ? 126 : 50) * data.vmin + 1);
        assert.ok(data.viewportHeight - data.group.bottom >= 10 * data.vmin);
        assert.ok(Math.abs(data.center - data.viewport / 2) < 1);
        assert.ok(data.font >= 14);
        assert.ok(data.bottom <= data.viewportHeight - 8 * data.vmin);
        assert.equal(data.notice, false);
      };
      check(await measure());
      if (process.env.KIOSK_TEST_ARTIFACTS) {
        fs.mkdirSync(process.env.KIOSK_TEST_ARTIFACTS, { recursive: true });
        const name = platform.name.toLowerCase().replaceAll(' ', '-');
        await page.screenshot({ path: path.join(process.env.KIOSK_TEST_ARTIFACTS, `home-${name}.png`) });
      }
      await page.waitForTimeout(3700);
      check(await measure());
      await screen(page, '[data-go="photo.quiz"]').click();
      await screenIs(page, 'photo.quiz');
      for (const ui of ['cowork', 'chat']) {
        await initialize(page, state, ui, false);
        assert.deepEqual(await page.locator('#cards [data-agent]').evaluateAll(cards => cards.map(card => card.dataset.agent)), ['photo', 'lab', 'podcast', 'invention']);
      }
    }));
  }
});

describe('camera, approval and failure regressions', { concurrency: 3 }, () => {
  for (const platform of platforms.filter(platform => platform.browser === 'chromium')) {
    test(`${platform.name}: classic pose sends only the approved preview and shows the result without a finish delay`, { timeout: 45000 }, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'classic', true);
      await classicPhotoPose(page, 'snowglobe', false, state.hasTouch);
      const editUrl = endpoint + '/mai/v1/images/edits';
      const posted = Promise.withResolvers(), answer = Promise.withResolvers();
      let posts = 0;
      await page.route(editUrl, async route => {
        const request = route.request();
        if (request.method() !== 'POST') return route.fallback();
        posts++;
        posted.resolve(request);
        await answer.promise;
        await route.fulfill({ json: { data: [{ b64_json: png }] } });
      });
      const shutter = page.getByRole('button', { name: 'Fotoğrafı çek', exact: true });
      const approve = page.getByRole('button', { name: 'Tasarımı başlat', exact: true });
      await page.waitForFunction(() => App.cur.el.dataset.state === 'live');
      await shutter.evaluate(button => { button.click(); button.click(); });
      assert.equal(posts, 0, 'Nothing is sent before the countdown ends');
      await approve.waitFor();
      assert.equal(await page.evaluate(() => App.cur.id), 'photo.camera');
      assert.equal(await approve.getAttribute('aria-describedby'), 'photo-capture-consent');
      assert.equal(posts, 0, 'The first capture stays on the device');
      assert.equal(state.photoProbes, 0, 'No Foundry request during review');
      await page.getByRole('button', { name: 'Tekrar çek', exact: true }).click();
      await page.waitForFunction(() => App.cur.el.dataset.state === 'live');
      assert.equal(await page.evaluate(() => STATE.photo.photo), null);
      await shutter.click();
      await approve.waitFor();
      assert.equal(posts, 0, 'A retake still requires approval');
      assert.equal(state.photoProbes, 0);
      const approvedBytes = await page.evaluate(async () => {
        const preview = App.cur.el.querySelector('.cam-shot').src;
        const { w, h } = CONFIG.ai.photoSize;
        return (await resizeDataUrl(preview, w, h)).split(',')[1];
      });
      await approve.evaluate(button => { button.click(); button.click(); });
      await screenIs(page, 'photo.gen');
      const request = await posted.promise;
      assert.equal(posts, 1);
      assert.equal(request.headers()['api-key'], key);
      const form = await multipart({ bytes: request.postDataBuffer(), contentType: request.headers()['content-type'] });
      const selfie = form.getAll('image')[0];
      assert.equal(selfie.name, 'ref1.jpg');
      assert.deepEqual(Buffer.from(await selfie.arrayBuffer()), Buffer.from(approvedBytes, 'base64'));
      assert.deepEqual(await page.evaluate(() => ({
        hasCapturedImage: STATE.photo.photo.startsWith('data:image/jpeg;base64,'),
        stopped: window.cameraTest.streams.every(stream => stream.getTracks().every(track => track.readyState === 'ended')),
      })), { hasCapturedImage: true, stopped: true });
      await page.evaluate(() => {
        const render = composePhoto;
        window.photoTimings = {};
        composePhoto = async raw => {
          const image = await render(raw);
          window.photoTimings.ready = performance.now();
          return image;
        };
        const go = App.go;
        App.go = function (id, params) {
          if (id === 'photo.result') window.photoTimings.result = performance.now();
          return go.call(this, id, params);
        };
      });
      answer.resolve();
      await screenIs(page, 'photo.result');
      const transitionMs = await page.evaluate(() => window.photoTimings.result - window.photoTimings.ready);
      assert.ok(Number.isFinite(transitionMs) && transitionMs < 300, `Result was delayed ${transitionMs} ms after the image was ready`);
      assert.equal(posts, 1, 'The transition does not generate a second photo');
    }));
    for (const ui of ['cowork', 'chat']) {
      test(`${platform.name} / ${ui}: video capture with a synthetic device requires approval and stops the stream`, { timeout: 45000 }, () => withPage(platform, async (page, state) => {
        await initialize(page, state, ui, true);
        await startAgent(page, 'photo');
        await option(page, 0).click();
        await option(page, 0).click();
        await option(page, 0).click();
        await page.locator('#cameraShot').waitFor();
        await page.evaluate(() => {
          const preview = document.getElementById('cameraPreview');
          const nativeReady = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'readyState').get;
          let delayed = true;
          Object.defineProperty(preview, 'readyState', { get: () => delayed ? 1 : nativeReady.call(preview) });
          window.releaseFrame = () => { delayed = false; };
        });
        await page.locator('#cameraShot').click();
        assert.equal(await page.locator('#cameraShot').isDisabled(), true, 'An early tap must wait for image data');
        await page.evaluate(() => window.releaseFrame());
        await page.locator('#photoDialog').waitFor({ state: 'hidden' });
        assert.equal(await page.locator('#photoDialog').isVisible(), false);
        assert.match(await page.locator('#attachment').innerText(), /Kamera fotoğrafı/);
        await page.locator('#send').click();
        assert.equal(state.calls.length, 0);
        await page.locator('[data-action="approve"]').click();
        await output(page, state, ui, true);
        assert.ok(await page.evaluate(() => window.cameraTest.calls > 0));
        assert.equal(await page.evaluate(() => window.cameraTest.streams.every(stream => stream.getTracks().every(track => track.readyState === 'ended'))), true);
      }));
    }
    test(`${platform.name}: closing Cowork camera cancels late permission`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'cowork', true);
      await page.evaluate(() => {
        const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
          window.resolveCamera = async () => resolve(await original({ video: true, audio: false }));
        });
      });
      await startAgent(page, 'photo');
      await option(page, 0).click();
      await option(page, 0).click();
      await option(page, 0).click();
      await page.locator('[data-action="closePhoto"]').click();
      await page.evaluate(() => window.resolveCamera());
      await page.waitForFunction(() => window.cameraTest.streams.length === 1 &&
        window.cameraTest.streams[0].getTracks().every(track => track.readyState === 'ended'));
      assert.equal(await page.locator('#photoDialog').isVisible(), false);
      assert.equal(await page.locator('#cameraPreview').evaluate(video => video.srcObject), null);
      assert.equal(state.calls.length, 0);
    }));
    test(`${platform.name}: a failed camera snapshot releases the device and allows reopening`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'cowork', true);
      await startAgent(page, 'photo');
      await option(page, 0).click();
      await option(page, 0).click();
      await option(page, 0).click();
      await page.locator('#cameraShot').waitFor();
      await page.evaluate(() => { Camera.capture = () => { throw new Error('Snapshot regression failure'); }; });
      await page.locator('#cameraShot').click();
      await page.waitForFunction(() => !document.getElementById('cameraStart').disabled);
      assert.match(await page.locator('#cameraStatus').innerText(), /Snapshot regression failure/);
      assert.equal(await page.locator('#cameraPreview').isVisible(), false);
      assert.equal(await page.evaluate(() => window.cameraTest.streams.every(stream => stream.getTracks().every(track => track.readyState === 'ended'))), true);
      assert.equal(state.calls.length, 0);
    }));
  }
  for (const platform of platforms) {
    test(`${platform.name}: direct navigation and reload require fresh session credentials`, { timeout: 35000 }, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'classic', true);
      await page.goto(`${baseURL}/copilot/?ui=cowork`);
      assert.equal(await page.evaluate(() => OperatorVault.unlocked), false);
      await page.locator('#settingsLock[open]').waitFor();
      await submitSettingsPassword(page);
      const field = page.locator('#connection:not([inert]) [name="key"]');
      await field.waitFor();
      assert.equal(await field.inputValue(), '');
      assert.equal(await page.evaluate(() => API.live), false);
      await applyTestConnection(page);
      await page.locator('#settings').waitFor({ state: 'hidden' });
      await page.reload();
      assert.equal(await page.evaluate(() => OperatorVault.unlocked), false);
      await resumeSavedMode(page, 'cowork');
      assert.equal(state.calls.length, 0);
    }));

    for (const failure of ['unauthorized', 'missing-image', 'network']) {
      test(`${platform.name}: Cowork ${failure} is visible and retry works`, () => withPage(platform, async (page, state) => {
        await initialize(page, state, 'cowork', true);
        await startAgent(page, 'photo');
        await option(page, 0).click();
        await option(page, 0).click();
        await option(page, 2).click();
        state.failure = failure;
        await page.locator('[data-action="approve"]').click();
        await page.locator('#messages [data-choice="1"]').waitFor();
        assert.equal(await page.locator('.artifact').count(), 0);
        assert.match(await agentText(page), failure === 'network' ? /bağlantısı kurulamadı/ : failure === 'missing-image' ? /görsel yok/ : /401/);
        state.failure = null;
        await option(page, 1).click();
        await page.locator('[data-action="approve"]').click();
        await output(page, state, 'cowork', true);
        assert.equal(state.calls.length, 2);
      }));
    }
    test(`${platform.name}: invalid Lab copy prevents image generation`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'cowork', true);
      await startAgent(page, 'lab');
      await option(page, 0).click();
      await option(page, 0).click();
      assert.match(await agentText(page), /İkinci malzeme/);
      await option(page, 1).click();
      await option(page, 0).click();
      await option(page, 0).click();
      state.failure = 'invalid-copy';
      await page.locator('[data-action="approve"]').click();
      await page.locator('#messages [data-choice="1"]').waitFor();
      assert.equal(await page.locator('.artifact').count(), 0);
      assert.deepEqual(state.calls.map(call => call.path), ['/openai/v1/chat/completions']);
    }));
    test(`${platform.name}: cancel, upload, download and changing selections`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'cowork', true);
      await startAgent(page, 'photo');
      await option(page, 0).click();
      await option(page, 0).click();
      await page.locator('#photoInput').setInputFiles(photoFile(await syntheticPhoto(page)));
      await page.locator('#send').click();
      await page.locator('[data-action="cancelPlan"]').click();
      assert.equal(state.calls.length, 0);
      await option(page, 1).click();
      await page.locator('[data-action="approve"]').click();
      await output(page, state, 'cowork', true);
      const download = page.waitForEvent('download');
      await page.locator('.artifact a[download]').click();
      assert.equal((await download).suggestedFilename(), 'copilot-photo.jpg');
      await option(page, 0).click();
      assert.match(await agentText(page), /nasıl bir yıldızsın/);
    }));
    test(`${platform.name}: stopping a generation restores composer without an output`, () => withPage(platform, async (page, state) => {
      await initialize(page, state, 'cowork', true);
      await startAgent(page, 'photo');
      await option(page, 0).click();
      await option(page, 0).click();
      await option(page, 2).click();
      state.failure = 'hold';
      await page.locator('[data-action="approve"]').click();
      await page.waitForFunction(() => document.getElementById('stop').hidden === false);
      await page.locator('#stop').click();
      await page.locator('#messages [data-choice="1"]').waitFor();
      assert.match(await agentText(page), /İşlem durduruldu/);
      assert.equal(await page.locator('.artifact').count(), 0);
      assert.equal(await page.locator('#message').getAttribute('readonly'), null);
    }));
  }
});
