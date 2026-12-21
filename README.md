# MAI Kiosk

A browser-based event kiosk for energy-themed portraits, material concepts,
Time Travel radio-story videos, Lezzet 2.0 portraits with a chocolate robot,
and Oyun Arenası mini-games. Choose Dark Kiosk or Copilot Chat.
**Demo Mode** uses saved examples without credentials, camera access, or model
calls. **Live mode** uses your own services.

**Privacy notice:** In Live mode, user photos are processed by Microsoft MAI models.

The home screen and **Enerji Anı Stüdyosu** use Microsoft and SOCAR Türkiye
branding. Studio topics are based on the official [Petkim catalog](https://www.petkim.com.tr/urunler),
[STAR Rafineri catalog](https://www.starrafineri.com.tr/urun-katalogu), and
[SOCAR Ticaret](https://www.socar.com.tr/faaliyet-alanlari/socar-ticaret).
The header uses the supplied color SOCAR flame and white lettering on a
transparent background, aligned with Microsoft. The kiosk header and the
photo and video signatures use the [original white Microsoft lockup](https://github.com/microsoft/opensource.microsoft.com/blob/main/src/assets/images/Microsoft-logo-white.svg)
from a local SVG, not font-rendered lettering. The output signature is
applied after generation rather than drawn by MAI. Copilot's sidebar shows SOCAR
with the AI Kiosk subtitle, without a brand logo. Its catalog describes
each experience in Turkish, and the Studio chat lists the selected sector's
products and services separately.
**Malzeme Laboratuvarı** uses Petkim material families and visitor design
choices to visualize fictional prototypes, not commercial products.
**Zaman Yolculuğu** uses the same four energy sectors as the Studio; its
fictional period settings do not imply that present-day products or
services existed at the selected date.

The Classic Studio home card shows three theme photos in instant-photo frames.
Studio theme and sector photos, other Classic covers, and Lab material
examples are stored as optimized WebP files in `assets\previews`. The Studio's
rounded character cards show illustrated badges and character names, centered
vertically with the heading and selection shortcut when space permits. After
selection, all sector photos fill the same 3:2 frame with a rotating entrance,
gentle float, rays and sparkles. Product details and the direct selection
shortcut are unchanged.
The Lab's rounded material cards show a photo, name, and description without
numbering or a separate call to action. Lab photos illustrate typical forms,
not specific Petkim grades. Card photos are not sent to MAI. While the Lab
revises a design, the waiting screen animates the current output, or shows
it as a still when reduced motion is enabled. Cancelling keeps the old design.

## Run on GitHub Pages

In **Settings → Pages**, choose **Deploy from a branch → `kiosk-cleanup` → `/(root)`**.
Keep `index.html` and `.nojekyll` at the repository root. Open the
[published kiosk](https://ahmetcanalaca.github.io/mai-kiosk/) or
[Copilot Chat](https://ahmetcanalaca.github.io/mai-kiosk/copilot/?ui=chat).

To enable the **Talk Me** tab below **Samples** in Classic Kiosk, set
`talkMeUrl` at the top of `kiosk-engine.js`. Use a full HTTPS URL or a
kiosk-relative path such as `./talk-me.html`. Save and reload the kiosk.
The link opens in a new tab; an empty value leaves **Talk Me** disabled.

## Live setup

### 1. Microsoft Foundry

1. In Azure Portal, [create a Microsoft Foundry resource](https://learn.microsoft.com/en-us/azure/ai-services/multi-service-resource)
   or reuse one. Choose a subscription, resource group, and region that supports
   the models you need. Open a Foundry project on that resource.
2. In [Microsoft Foundry](https://ai.azure.com/), go to **Build → Catalog → Model Catalog**.
   Select each model, choose **Deploy**, and copy its deployment name from **Build → Models** (for example, **MAI-Image-2.7**).

   | Connections field | What to deploy on the same resource |
   |---|---|
   | **Image model deployment** | An [MAI model that supports image generation and edits](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-mai-image), such as `MAI-Image-2.7` where available. |
   | **Text model deployment** | For Lab and Time Travel, a GPT chat deployment with image input and structured JSON output, such as `gpt-5.4-mini` where available. |

3. In Azure Portal, open the Foundry resource's **Keys and Endpoint** page.
   Copy a key into **Foundry API key**. For **Foundry endpoint**, use the
   resource URL `https://<resource-name>.services.ai.azure.com`, not a project
   or Playground URL. Time Travel also needs Speech access on this resource;
   choose a supported narrator under **Settings → Voice**.

### 2. Microsoft Web IQ (Time Travel only)

In Azure Portal, [create a **Microsoft Web IQ** resource](https://learn.microsoft.com/en-us/web-iq/get-started/deploy-azure-portal)
in a paid subscription. Open the [Web IQ Developer Portal](https://webiq.microsoft.ai/),
select **Get Started**, and link the same subscription and resource.
In [Profile Management](https://webiq.microsoft.ai/profiles), select that app
profile and create an API key. Paste the key, not the AppID or Foundry key, in
**WebIQ API key**.

Time Travel searches for period culture, arts, sport, science, technology,
and daily-life stories. It excludes political titles, URLs, and source extracts
before headline selection and checks the selected text again. If no suitable
headline remains, the fictional newspaper shows the date and the fictional
energy feature without inventing replacement news.

### 3. Azure Blob Storage (optional QR sharing)

In Azure Portal, create or open a **Storage Account**. Under **Data storage →
Containers**, use a dedicated output container approved for [anonymous **Blob** reads](https://learn.microsoft.com/en-us/azure/storage/blobs/anonymous-read-access-configure).
Anyone with the unsigned QR link can view the file. If public reads are not
approved, leave direct Blob QR sharing off.

In the **same Storage Account**, open **Resource sharing (CORS) → Blob service**
and save this rule:

| Setting | Value |
|---|---|
| Allowed origins | `https://ahmetcanalaca.github.io` for the published kiosk above |
| Allowed methods | `PUT` |
| Allowed headers | `content-type,if-none-match,x-ms-blob-type,x-ms-blob-cache-control,x-ms-version` |
| Exposed headers | `x-ms-error-code` |
| Max age (seconds) | `300` |

Use your deployment's exact origin without a repository path or trailing
slash. If the browser's `OPTIONS` request returns 403, check that the rule
is on the Storage Account named in the SAS URL.

Open **Data storage → Containers → your container → … → Generate SAS**.
Under **Permissions**, select **Create only** (no Read, Write, List, or Delete).
Set **HTTPS only**, a start time that is already valid, and a short expiry.
Select **Generate SAS token and URL** and copy the full **Blob SAS URL** into
**Azure Blob container SAS URL**.
Generate it for the container, not a single blob or the whole account.

Photos and videos upload only when the visitor chooses to share. The QR never
contains the SAS. Use a lifecycle rule to limit retention.

### 4. Launch the kiosk

Open **Settings → Connections**, enter the values above, and select
**Apply & Launch**. Enter the fixed PIN **2760**. The first Settings visit is
PIN-free; after launch, reopening Settings in that tab requires the PIN.
Leave the SAS blank to run without direct Blob QR sharing.

**Settings → General → Preferred Interface** switches interfaces without
losing the in-tab connection. Keys and SAS stay in that tab and are cleared
on reload. The PIN is not authentication. Never commit keys, SAS URLs, or `.env`.

**Settings → Experiences** controls which experiences appear in Dark Kiosk
and Copilot in this browser. For example, turning off **Lezzet 2.0** also
hides **İcat Stüdyosu** in Copilot. Hidden experiences and their examples
are removed from the catalogs and Library without deleting outputs or scores.
The switch takes effect immediately, survives a reload, and does not change
the Arena server settings or disable existing share links.

## Demo assets

In Classic Enerji Anı Stüdyosu, each theme shows a 4:5 example made from
the artwork on its card. The pose preview, result, download and QR use
the same file in `samples\studio-themes`. Demo does not use a camera,
the selected sector, or a model. In Live mode the card's setting,
composition, palette and lighting guide the prompt. In Blok Dünyası,
Petrokimya uses a magnifying glass and a cube-and-rod molecule model in
a sunlit materials lab. Kara Ulaşımı holds a map overlooking a coastal
highway at sunset. Havacılık raises a model plane on a public airport
terrace at sunset. Denizcilik looks through twin-barrel binoculars held
level at eye height toward the harbor horizon, never down at the deck.
Cinematic Portrait places the live Petrokimya portrait on Baku's Caspian
waterfront with the Flame Towers. Üretim Dünyası places it in a sunlit
production hall with clear film and stacked sheets. Both use a lab coat,
magnifying glass and clear molecule model, and a person-free scene crop
from the supplied artwork. Geleceğin Şehri shows a film swatch and magnifier
overlooking a fictional future Baku; Enerji Afişi presents the same props in
a text-free pop-art advertisement. Kış Portresi uses a magnifying glass and
a clear cube-and-rod molecule model against a snowy Baku waterfront. Only
the selfie provides the visitor's likeness. The standard previews and demos
are unchanged.

All six live themes have character-specific compositions. Rotayı Çizen
uses an unfolded map, Ufku Aşan supports a small model airplane, and
Denizlerin Rehberi looks toward the horizon through level binoculars.
The waiting screen shows the theme photo or attached scene reference and,
in Live mode, the selected sector name. It does not show a generated portrait.

The Copilot demo still uses its labeled Petrokimya · Blok Dünyası example.
Past portrait demos are labeled as earlier-event examples. **Modüla** is a fixed material
concept example. **Limanda Bir Gün** is a fixed three-scene Time Travel
example with Turkish narration rendered locally with eSpeak NG. Only
publish media you intend to make available on the site.

## Checks

Run `npm test` with Node.js 22+ for the local unit checks. No Foundry or Azure
credentials are needed.

## Oyun Arenası

Open **Oyun Arenası** from the home screen, pick a mascot and a display name,
then slice six shapes of PVC pipes and fittings in **Malzeme Kesici**,
stack ribbed panels in **Modül Kulesi**, or collect lights in **Işık Koşusu**.
The Tower's lobby and intro loop the same short, silent recording made
from the game, including in performance mode. Reduced motion uses a
static illustration. In Işık Koşusu,
the ball uses the mascot's color, while the mascot icon stays in the player
badge. Each game has its own leaderboard. Open `#/arena/tv` to display today's leaders.

On GitHub Pages, scores stay in the current browser and are not shared across
devices. Arena's display names are independent of its existing game links and
score identifiers.

To hide an inappropriate entry or export scores, open
**Settings → Oyun Arenası → Yönetim panelini aç** and enter **2760**. This
PIN is for local kiosk controls only and does not require a `.env` file.
