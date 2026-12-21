const TOY_FEATURE_DETAILS = {
  modular: { name: 'Modüler gövde', note: 'Birbirine takılan gövde parçaları', en: 'snap-fit torso panels with clear seams between modules' },
  color: { en: 'contrasting color accents, with warm orange on selected joints and one small chest panel' },
  window: { name: 'Şeffaf detay', note: 'İçini gösteren şeffaf parça', en: 'a translucent chest window revealing a simple molded core' },
  rounded: { name: 'Yuvarlak hatlar', note: 'Yumuşak geçişli köşeler', en: 'broad, smoothly rounded head and body contours' },
};
const TOY_FEATURES = LAB_FEATURES
  .filter(({ id }) => id !== 'nested' && id !== 'dividers')
  .map(feature => ({ ...feature, ...TOY_FEATURE_DETAILS[feature.id] }));

const TOY_MATERIALS = {
  aype: { finish: 'a milky aqua, softly translucent shell that scatters light along thin edges', light: '#b3f8f0', dark: '#479baa', opacity: .87 },
  yype: { finish: 'an opaque blue shell with thicker molded walls and a waxy satin finish', light: '#abdafa', dark: '#426dba', opacity: 1 },
  pp: { finish: 'a turquoise molded shell with crisp parting lines and a soft satin sheen', light: '#68e8d9', dark: '#22768e', opacity: 1 },
  pvc: { finish: 'a smooth lavender vinyl shell with dense-looking surfaces and gentle reflections', light: '#ddc3ff', dark: '#7353ac', opacity: 1 },
};
const TOY_BADGE_COLOR = '#14223e';

const TOY_POWERS = [
  {
    id: 'flight', name: 'Uçma', icon: 'plane', color: '#81e9dd',
    desc: 'Dostun omuz hizanda süzülür ve sana el sallar.',
    scenes: ['a glass-roofed design studio overlooking the Caspian waterfront at golden hour', 'an airy waterfront workshop with tall arched windows in violet dusk'],
  },
  {
    id: 'gravity', name: 'Yerçekimi kontrolü', icon: 'globe', color: '#c4aaff',
    desc: 'Sen ve küçük nesneler süzülürken dostun yere basar.',
    scenes: ['an indigo materials lab with a gridded floor and circular testing rings', 'a bright circular test room with a cream floor and teal light strips'],
  },
  {
    id: 'ice', name: 'Buz', icon: 'sparkle', color: '#9adaff',
    desc: 'Dostun karlı sahilde dokunduğu yerde buz desenleri oluşturur.',
    scenes: ['a snowy Caspian waterfront promenade in Baku at winter sunrise', 'a snow-covered Baku promenade at blue hour with amber lamps'],
  },
];

function selectedToyFeatures(ids) {
  if (!Array.isArray(ids) || ids.length !== 2 || ids[0] === ids[1]) return [];
  const features = Array.from(ids, id => byId(TOY_FEATURES, id));
  return features.every(Boolean) ? features : [];
}

function toyPicks({ materialId, featureIds, powerId }) {
  const material = byId(LAB_MATERIALS, materialId);
  const features = selectedToyFeatures(featureIds);
  const power = byId(TOY_POWERS, powerId);
  if (!material || features.length !== 2 || !power) {
    throw new Error('Bir Petkim malzemesi, iki farklı tasarım özelliği ve bir süper güç seç.');
  }
  return { material, features, power };
}

function toyRedirect(limit = 3) {
  const { materialId, featureIds, powerId } = STATE.toy;
  if (!byId(LAB_MATERIALS, materialId)) return 'toy.base';
  if (limit > 1 && selectedToyFeatures(featureIds).length !== 2) return 'toy.features';
  if (limit > 2 && !byId(TOY_POWERS, powerId)) return 'toy.power';
  return null;
}

function buildToyPrompt({ material, features, power }, variation = 0) {
  const view = variation % power.scenes.length;
  const personSide = view ? 'right' : 'left';
  const toySide = view ? 'left' : 'right';
  const setting = power.scenes[view];
  const actions = {
    flight: `In ${setting}, frame the visitor waist up on the ${personSide}. The toy hovers freely at shoulder height on the ${toySide}, with a visible gap below both feet. It waves one open hand at the visitor; the visitor smiles toward it in three-quarter view, face still clearly visible. Use small translucent airflow arcs below the toy, not a stand or a hand holding it.`,
    gravity: `In ${setting}, use an oblique, low front angle. On the ${personSide}, the visitor floats with knees gently bent and both feet visibly off the floor, looking toward camera. A few small plastic test pieces drift with visible gaps. On the ${toySide}, the toy stays grounded in the near foreground, with both feet planted and a tight contact shadow. Both subjects are sharp and the floor is visible under them.`,
    ice: `In ${setting}, keep the Flame Towers small in the distance, with snow along the path and railing and cold light on both subjects. Show the visitor in a winter coat on the ${personSide}, looking toward the toy with their face unobstructed. The toy walks beside them on the ${toySide} and touches the railing; a delicate trail of ice crystals spreads from its hand. Keep the toy's original plastic shell visible; the toy itself is not made of ice.`,
  };
  return [
    'Create one cinematic vertical 4:5 photograph with exactly one real visitor and one original toy companion in the same continuous scene. No collage.',
    'Use the selfie (image 1) only for the visitor’s likeness. Preserve recognizable facial features, apparent age, skin tone, hair and glasses if present. Repose them naturally without copying the selfie background or covering their face.',
    `The friend is a small, non-edible plastic toy about 35 cm tall, inspired by ${material.en}: ${TOY_MATERIALS[material.id].finish}. Give it a friendly face, short articulated limbs and a coherent molded body. It should read as a toy, not a full-size robot, snack, or plastic container.`,
    `Show both selected design features on the toy itself: (1) ${features[0].en}; (2) ${features[1].en}. Use the selected surface treatment in preference to any default sheen. Make both features distinct and readable under the scene light.`,
    actions[power.id],
    'Reference image 2 is the official SOCAR flame and wordmark, for the toy only. Reproduce the colored flame and white SOCAR lettering with their exact shapes and proportions, once, on a small dark navy inset badge on the upper chest, below the face. Make it about one third of the torso width. Keep the chest turned toward the camera and the badge sharp, legible, unmirrored and clear of arms, glare and power effects. Do not obscure either selected design feature or copy the reference background.',
    'Keep both faces and the toy’s front and limbs sharp and clear, with coherent perspective, shadows and scale. Separate their silhouettes so neither hides the other. No other people, food, packaging, characters from existing franchises, or additional lettering, labels or logos. Do not put the badge on the visitor or in the background. Leave a quiet lower margin for the kiosk signature.',
  ].join(' ');
}

function toyFigure({ material, features, power }, id, transform, { badge = STUDIO_BRAND.partnerLogo, mirrored = false } = {}) {
  const { light, dark, opacity } = TOY_MATERIALS[material.id];
  const has = name => features.some(feature => feature.id === name);
  const accent = has('color') ? '#ffae61' : dark;
  const rounded = has('rounded') ? 23 : 10;
  const raised = power.id !== 'gravity';
  return `<g transform="${transform}">
    <defs><linearGradient id="${id}" x2=".83" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
    <path d="M-20 30-24 49h-10m54-19 4 19h10M-30 3-45 14-51 8${raised ? 'm81-5 15-8 6-17' : 'm81-5 15 11 6 14'}" fill="none" stroke="${accent}" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="-32" y="-9" width="64" height="48" rx="${rounded}" fill="url(#${id})" fill-opacity="${opacity}" stroke="${light}" stroke-width="2"/>
    ${has('modular') ? `<path d="M-30 13h20l4 6H6l4-6h20m-42 19h24" fill="none" stroke="${dark}" stroke-width="2"/><path d="M-29 5h8m42 0h8" stroke="${accent}" stroke-width="4"/>` : ''}
    ${has('color') ? '<rect x="-9" y="4" width="18" height="5" rx="2.5" fill="#ffae61"/>' : ''}
    ${has('textured') ? `<path d="M-24 24v8m5-8v9m5-8v9m33-9v9m5-10v8" fill="none" stroke="${dark}" stroke-opacity=".9" stroke-width="2"/>` : ''}
    ${has('window') ? `<rect x="-11" y="16" width="22" height="16" rx="5" fill="#c3fff6" fill-opacity=".65" stroke="#eaffff"/><circle cy="24" r="4" fill="${accent}"/>` : ''}
    <path d="M0-41v-9" stroke="${accent}" stroke-width="5" stroke-linecap="round"/><circle cy="-53" r="5" fill="${accent}"/>
    <rect x="-37" y="-43" width="74" height="42" rx="${rounded}" fill="url(#${id})" fill-opacity="${opacity}" stroke="${light}" stroke-width="2"/>
    <rect x="-28" y="-35" width="56" height="26" rx="12" fill="#14223e"/>
    <path d="M-17-23q4-5 8 0m18 0q4-5 8 0m-21 5q4 4 8 0" fill="none" stroke="#d5fbf4" stroke-width="2.4" stroke-linecap="round"/>
    ${has('matte') ? '' : '<path d="M-26-39h37m-35 44h15" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2" stroke-linecap="round"/>'}
    <g${mirrored ? ' transform="scale(-1 1)"' : ''}>
      <rect x="-16" y="-7" width="32" height="11" rx="3" fill="${TOY_BADGE_COLOR}"/>
      <image href="${badge}" x="-14" y="-5.75" width="28" height="8.5"/>
    </g>
  </g>`;
}

function toyFriendArt() {
  const design = toyPicks({ materialId: 'pp', featureIds: ['modular', 'color'], powerId: 'flight' });
  const id = nextUid('toy');
  return `<svg viewBox="0 0 480 240" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><radialGradient id="${id}room"><stop stop-color="#3d8c97"/><stop offset="1" stop-color="#151735"/></radialGradient></defs>
    <rect width="480" height="240" fill="url(#${id}room)"/>
    <ellipse cx="240" cy="199" rx="96" ry="16" fill="#0d1730" opacity=".55"/>
    <path d="M109 149q70 51 219 5M153 173q79 42 180-8" fill="none" stroke="#a4f7e8" stroke-opacity=".5" stroke-width="2"/>
    <path d="M128 65v20m-10-10h20m231 43v16m-8-8h16m-43-77v12m-6-6h12" stroke="#ddf9fb" stroke-linecap="round"/>
    ${toyFigure(design, id, 'translate(240 119) rotate(-7) scale(1.45)')}
  </svg>`;
}

async function toyDemoUrl(design, variation = 0) {
  const logo = await loadImage(STUDIO_BRAND.partnerLogo).catch(error => {
    throw new Error('Figür için SOCAR logosu yüklenemedi.', { cause: error });
  });
  // SVG used as a canvas image must embed the badge rather than link to another file.
  const badgeWidth = 192, badgeHeight = Math.round(badgeWidth * logo.naturalHeight / logo.naturalWidth);
  const badgeCanvas = makeCanvas(badgeWidth, badgeHeight), g = badgeCanvas.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(logo, 0, 0, badgeWidth, badgeHeight);
  const badge = badgeCanvas.toDataURL('image/png');
  const { power } = design, id = nextUid('toy');
  const flight = power.id === 'flight', floating = power.id === 'gravity';
  const scene = flight ? ['#284261', '#e8bb98', '#41627d'] :
    floating ? ['#241d4e', '#776abc', '#384774'] : ['#345672', '#c2dae9', '#a4c9dc'];
  const sky = `<linearGradient id="${id}sky" x1="0" x2="0" y2="1"><stop stop-color="${scene[0]}"/><stop offset="1" stop-color="${scene[1]}"/></linearGradient>`;
  const backdrop = flight ? '<path d="M27 373V157q0-94 213-94t213 94v216ZM240 63v310M28 226h424" fill="none" stroke="#d8f0eb" stroke-width="8" opacity=".55"/><path d="M0 368 119 311l58 30 54-41 54 24 49-35 146 78v81H0Z" fill="#476e8c" opacity=".65"/>'
    : floating ? '<path d="M0 121h480M0 206h480M96 0v434m96-434v434m96-434v434m96-434v434" stroke="#afabe8" opacity=".27"/><ellipse cx="254" cy="225" rx="162" ry="84" transform="rotate(-22 254 225)" fill="none" stroke="#d5c8ff" opacity=".42" stroke-dasharray="7 12" stroke-width="3"/>'
      : '<path d="M52 353q26-10 38-94 22 34 16 94m14 0q23-19 35-115 26 29 20 115m14 0q22-17 31-79 19 34 15 79M286 350v-43h34v43m12 0v-28h51v28m21 0v-63h35v63" fill="#708eaa"/><path d="M0 405h480m0-27H0m28 0v70m85-70v70m85-70v70m85-70v70m85-70v70m85-70v70" fill="none" stroke="#ecf9ff" stroke-width="4"/>';
  const motion = flight ? '<path d="M274 353q47 17 98 0m-85 14q37 13 71 0" fill="none" stroke="#d3fff7" stroke-width="3" stroke-linecap="round"/>'
    : floating ? '<g fill="#d8caff"><circle cx="103" cy="236" r="6"/><rect x="274" y="201" width="13" height="12" rx="3" transform="rotate(20 280 207)"/><rect x="341" y="276" width="14" height="10" rx="3"/></g>'
      : '<path d="M351 404h27m-13-13v26m-9-22 18 18m0-18-18 18m42-29h15m-7-7v14" stroke="#ebfeff" stroke-width="2.5" stroke-linecap="round"/>';
  const personY = flight ? 343 : floating ? 278 : 389;
  const toyY = flight ? 278 : floating ? 457 : 445;
  const mirrored = variation % 2 !== 0;
  const facing = mirrored ? 'translate(480) scale(-1 1)' : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="600" viewBox="0 0 480 600">
    <defs>${sky}</defs><rect width="480" height="600" fill="url(#${id}sky)"/>
    <g transform="${facing}">
      ${backdrop}
      <path d="M0 444Q240 419 480 444v156H0Z" fill="${scene[2]}"/>
      <ellipse cx="154" cy="${flight ? 541 : 518}" rx="56" ry="10" fill="#15243b" opacity=".35"/>
      ${flight ? '' : '<ellipse cx="334" cy="514" rx="45" ry="9" fill="#182945" opacity=".32"/>'}
      <g transform="translate(154 ${personY})">
        <path d="${floating ? 'M-19 53l-12 44 25 22m25-66 17 38 23 2' : 'M-19 53v65h-11m49-65v65h12'}" fill="none" stroke="#223049" stroke-width="20" stroke-linecap="round"/>
        <path d="M-40 57V-1q3-29 40-29 30 0 42 18L55 7l21-11 7 12-29 20-15-12v41Z" fill="${flight ? '#bf714c' : floating ? '#5678bb' : '#386e83'}" stroke="#d9e5f2" stroke-opacity=".6" stroke-width="2"/>
        <circle cx="82" cy="1" r="7" fill="#e8ae87"/>
        <ellipse cy="-51" rx="26" ry="30" fill="#d99c76"/>
        <path d="M-24-47q-15-35 12-37 28-8 37 19-15 2-23-9-8 20-26 27" fill="#302538"/>
        <path d="M9-51h4m-10 11q6 4 12 0" fill="none" stroke="#442a38" stroke-width="2.2" stroke-linecap="round"/>
      </g>
      ${motion}
      ${toyFigure(design, id, `translate(334 ${toyY}) rotate(${flight ? -10 : 4}) scale(1.13)`, { badge, mirrored })}
    </g>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

async function generateToyFriend(values, { signal, onConnectionReady, onDemoArt, variation = 0 } = {}) {
  const design = toyPicks(values);
  signal?.throwIfAborted();
  let raw;
  if (API.live) {
    if (!values.photo) throw new Error('Dostunu oluşturmak için fotoğrafını çek ve onayla.');
    const { w, h } = CONFIG.ai.photoSize;
    let reference;
    try {
      reference = dataUrlToBlob(await resizeDataUrl(values.photo, w, h));
      if (!reference.size) throw new Error('Fotoğraf verisi boş.');
    } catch (error) {
      throw new Error('Fotoğraf hazırlanamadı; Foundry’ye istek gönderilmedi. Fotoğrafını yeniden çek.', { cause: error });
    }
    signal?.throwIfAborted();
    const logo = await prepareStudioReference(STUDIO_BRAND.partnerLogo, 'SOCAR logosu', { background: TOY_BADGE_COLOR });
    signal?.throwIfAborted();
    raw = await MAI.edit(buildToyPrompt(design, variation), [reference, logo], signal, { preparePhoto: true, retryThrottled: true, onConnectionReady });
  } else {
    raw = await toyDemoUrl(design, variation);
    signal?.throwIfAborted();
    onDemoArt?.(raw);
  }
  signal?.throwIfAborted();
  const image = await composePhoto(raw, STUDIO_BRAND);
  signal?.throwIfAborted();
  return { image, design };
}

SCREENS['toy.base'] = {
  exp: 'toy', step: 1, title: 'Malzeme ailesi',
  render() {
    return `<div class="scr-head">
      <div class="eyebrow acc rise">Adım 1 · Malzemeni seç</div>
      <h2 class="rise" style="--i:1">Dostuna hangi malzeme ilham versin?</h2>
      <p class="lead rise" style="--i:2">Petkim’in kataloğundaki malzeme ailelerinden birini seç.</p>
    </div>
    ${materialChoiceGrid(STATE.toy.materialId)}
    <div class="scr-foot"><p class="fine">${icon('flask')} Çıktı gerçek bir ürün değil, seçtiğin malzemeden ilham alan dijital bir oyuncak konseptidir.</p></div>`;
  },
  mount(el, ctx) { mountMaterialChoices(el, ctx, STATE.toy, 'toy.features'); },
};

SCREENS['toy.features'] = {
  exp: 'toy', step: 2, title: 'Tasarım özellikleri',
  guard: () => toyRedirect(1),
  render() {
    return `<div class="scr-head">
      <div class="eyebrow acc rise">Adım 2 · Dostunu tasarla</div>
      <h2 class="rise" style="--i:1">İki tasarım özelliği seç</h2>
      <p class="lead rise" style="--i:2">İki özellik de oyuncak dostunun üzerinde görünecek.</p>
    </div>
    ${designFeatureChoices(TOY_FEATURES, STATE.toy.featureIds)}
    <div class="scr-foot between">
      <button type="button" class="btn btn-glass" data-act="back">Geri</button>
      <div class="pick-count" aria-live="polite"><i></i><i></i><span>0 / 2 seçildi</span></div>
      <button type="button" class="btn btn-lg btn-primary" data-act="next" disabled>Devam et ${icon('arrowRight')}</button>
    </div>`;
  },
  mount(el, ctx) { mountDesignFeatureChoices(el, ctx, STATE.toy, 'toy.power', { required: 2, back: 'toy.base' }); },
};

SCREENS['toy.power'] = {
  exp: 'toy', step: 3, title: 'Süper güç',
  guard: () => toyRedirect(2),
  render() {
    const chosen = STATE.toy.powerId;
    return `<div class="scr-head">
      <div class="eyebrow acc rise">Adım 3 · Süper güç</div>
      <h2 class="rise" style="--i:1">Dostunun süper gücü ne olsun?</h2>
      <p class="lead rise" style="--i:2">Seçtiğin güç portrenin sahnesini ve ikinizin pozunu değiştirir.</p>
    </div>
    <div class="invention-grid invention-grid-power">
      ${TOY_POWERS.map((power, i) => `<button type="button" class="choice invention-option rise${chosen === power.id ? ' is-selected' : ''}" style="--i:${3 + i};--option-color:${power.color}" data-power="${power.id}" aria-pressed="${chosen === power.id}">
        <span class="check">${icon('check')}</span><span class="invention-choice-art">${icon(power.icon)}</span>
        <strong>${esc(power.name)}</strong><small>${esc(power.desc)}</small>
      </button>`).join('')}
    </div>
    <div class="scr-foot between">
      <button type="button" class="btn btn-glass" data-act="back">Geri</button>
      <button type="button" class="btn btn-lg btn-primary" data-act="next"${byId(TOY_POWERS, chosen) ? '' : ' disabled'}>Fotoğraf adımına geç ${icon('arrowRight')}</button>
    </div>`;
  },
  mount(el, ctx) {
    const buttons = $$('[data-power]', el), next = $('[data-act="next"]', el);
    el.addEventListener('click', event => {
      if (!ctx.alive) return;
      const choice = event.target.closest('[data-power]');
      if (choice && byId(TOY_POWERS, choice.dataset.power)) {
        STATE.toy.powerId = choice.dataset.power;
        buttons.forEach(button => {
          button.classList.toggle('is-selected', button === choice);
          button.setAttribute('aria-pressed', String(button === choice));
        });
        next.disabled = false;
        Sound.select();
      } else if (event.target.closest('[data-act="back"]')) {
        Sound.tap(); App.go('toy.features');
      } else if (event.target.closest('[data-act="next"]') && !next.disabled) {
        Sound.tap(); App.go('toy.camera');
      }
    });
  },
};

SCREENS['toy.camera'] = createCameraScreen('toy', {
  redirect: toyRedirect,
  describe(values) {
    const { material, power } = toyPicks(values);
    return { material: material.name, power: power.name };
  },
  heading: 'Dostunla poz vermeye hazır mısın?',
  poseHint: 'Dostun, seçtiğin süper gücün sahnesinde yanına eklenecek.',
  approve: 'Dostumu oluştur', demoApprove: 'Demo dostumu göster',
});

const toyStages = power => ['Portre hazırlanıyor', 'Oyuncak dostun tasarlanıyor', `${power.name} sahnesi kuruluyor`, 'Son rötuşlar yapılıyor'];

SCREENS['toy.gen'] = {
  exp: 'toy', step: 5, title: 'Dostun hazırlanıyor', noIdle: true,
  guard: () => toyRedirect() || (API.live && !STATE.toy.photo ? 'toy.camera' : null),
  render(ctx) {
    const { power } = toyPicks(STATE.toy);
    ctx.tips = tipsFor('toy');
    return genViewHTML({ stages: toyStages(power), etaSec: API.live ? 20 : 2, tips: ctx.tips, preparingTitle: API.live ? PHOTO_CONNECTION_LABEL : '' });
  },
  mount(el, ctx) {
    const state = STATE.toy, design = toyPicks(state), { material, power } = design;
    const controller = new AbortController();
    let connecting = API.live;
    ctx.cleanup(() => controller.abort());
    const preview = src => ParticlePortrait($('.gen-canvas', el), ctx, { src, palette: [power.color, ...material.colors, '#ffae61'] });
    if (connecting) preview(state.photo);
    runGenView(el, ctx, {
      stages: toyStages(power), estimateMs: API.live ? 20000 : 2000, tipsCount: ctx.tips.length,
      onRetry: () => App.go('toy.gen'), isPreparing: connecting ? () => connecting : undefined,
      task: () => generateToyFriend(state, { signal: controller.signal, variation: state.variation, onDemoArt: preview, onConnectionReady: () => { connecting = false; } }),
    }).then(result => {
      if (!ctx.alive) return;
      state.result = result;
      App.go('toy.result');
    }, () => { /* runGenView displays the failure. */ });
  },
};

SCREENS['toy.result'] = {
  exp: 'toy', step: 5, title: 'Dostun hazır',
  guard: () => STATE.toy.result ? null : 'toy.base',
  render() {
    const { image, design: { material, features, power } } = STATE.toy.result;
    return resultViewHTML({
      img: image, alt: `${power.name} gücüne sahip oyuncak dost portresi`, step: 5, showShare: API.live,
      demoNote: 'Demo: Seçimlerine göre çizilmiş temsili sahne. Kamera kullanılmadı ve kişisel portre üretilmedi.',
      title: 'Süper dostun hazır!', text: esc(`${material.name} · ${features.map(feature => feature.name).join(' · ')} · ${power.name}`),
    });
  },
  mount(el, ctx) {
    const state = STATE.toy, { image, design } = state.result;
    mountResult(el, ctx, {
      exp: 'toy', img: image, colors: [design.power.color, ...design.material.colors], showShare: API.live,
      onRegen: () => { state.variation = (state.variation || 0) + 1; App.go('toy.gen'); },
    });
  },
};
