# MAI Kiosk

A browser-based Microsoft and SOCAR Türkiye event kiosk. Create themed
portraits in **Enerji Anı Stüdyosu**, design fictional prototypes in
**Malzeme Laboratuvarı**, make radio-story videos in **Zaman Yolculuğu**,
or play **Oyun Arenası**. **Süper Dost Atölyesi** in Classic Kiosk replaces
Lezzet 2.0 with a portrait alongside a custom toy companion.

**Demo Mode** runs without credentials, camera access, or model calls.
In **Live mode**, visitor photos are processed by Microsoft MAI models.

## Run

Start the local server with Python 3.10+:

```powershell
python local_server.py --port 8000
```

For GitHub Pages, choose **Settings → Pages → Deploy from a branch**, then
select **`mai-socar`** and **`/(root)`**. Keep `index.html` and `.nojekyll`
at the repository root. Changing the source replaces the current site
at the same address.

- [Classic Kiosk](https://ahmetcanalaca.github.io/mai-kiosk/)
- [Copilot Chat](https://ahmetcanalaca.github.io/mai-kiosk/copilot/?ui=chat)

Use HTTPS or localhost for Live mode and camera access. To configure **Talk Me**
in Classic Kiosk, set `talkMeUrl` in `kiosk-engine.js` to an HTTPS URL or a
kiosk-relative path. Leave it blank to disable the tab.

## Oyun Arenası

Choose a mascot and display name, then slice PVC shapes in **Malzeme Kesici**,
stack panels in **Modül Kulesi**, or collect lights in **Işık Koşusu**.
Each game has its own leaderboard. Open `#/arena/tv` for today's leaders.

On GitHub Pages, scores stay in the current browser and are not shared across
devices. To hide entries or export scores, open **Settings → Oyun Arenası →
Yönetim panelini aç** and use the kiosk PIN.

## Live setup

### 1. Microsoft Foundry

1. Create or reuse a [Microsoft Foundry resource](https://learn.microsoft.com/en-us/azure/ai-services/multi-service-resource)
   and open a project on it.
2. In [Microsoft Foundry](https://ai.azure.com/), deploy the models from the
   **Model Catalog**. Use the deployment names from **Build → Models**.

   | Connections field | Model to deploy |
   |---|---|
   | **Image model deployment** | An [MAI model that supports generation and edits](https://learn.microsoft.com/en-us/azure/foundry/foundry-models/how-to/use-foundry-models-mai-image), such as `MAI-Image-2.7`. |
   | **Text model deployment** | For the Lab and Zaman Yolculuğu, a GPT chat model with image input and structured JSON output, such as `gpt-5.4-mini`. |

3. From the resource's **Keys and Endpoint** page, copy a key into
   **Foundry API key**. For **Foundry endpoint**, enter
   `https://<resource-name>.services.ai.azure.com`, not a project URL.
   Zaman Yolculuğu also needs Speech access; choose a narrator in **Settings → Voice**.

### 2. Microsoft Web IQ (Zaman Yolculuğu only)

[Create a Web IQ resource](https://learn.microsoft.com/en-us/web-iq/get-started/deploy-azure-portal)
and link it in the [Web IQ Developer Portal](https://webiq.microsoft.ai/).
Generate a key in [Profile Management](https://webiq.microsoft.ai/profiles).
Paste that key, not the AppID or Foundry key, into **WebIQ API key**.

### 3. Azure Blob Storage (optional QR sharing)

Use a dedicated output container approved for [anonymous Blob reads](https://learn.microsoft.com/en-us/azure/storage/blobs/anonymous-read-access-configure).
Anyone with the QR link can view the file. If public reads aren't approved,
leave direct Blob QR sharing off.

In the same Storage Account, open **Resource sharing (CORS) → Blob service**:

| Setting | Value |
|---|---|
| Allowed origins | `https://ahmetcanalaca.github.io` for GitHub Pages |
| Allowed methods | `PUT` |
| Allowed headers | `content-type,if-none-match,x-ms-blob-type,x-ms-blob-cache-control,x-ms-version` |
| Exposed headers | `x-ms-error-code` |
| Max age (seconds) | `300` |

Use the exact origin without a repository path or trailing slash. Add
`http://localhost:8000` separately for direct Blob uploads from localhost.

From the container's **Generate SAS** menu, choose **Create only** and
**HTTPS only**, with a start time that is already valid and a short expiry.
Paste the full container SAS URL into **Azure Blob container SAS URL**.

The kiosk uploads photos or videos to Blob only when the visitor chooses to
share. The QR never contains the SAS. Set a lifecycle rule to limit retention.
The local Python `/s/` sharing route is separate and does not run on GitHub Pages.

### 4. Launch the kiosk

Enter the values in **Settings → Connections**, then select **Apply & Launch**
and enter PIN **2760**. Leave the SAS blank if you don't use direct Blob sharing.
The first Settings visit is PIN-free; after launch, reopening Settings in that
tab requires the PIN. The PIN is not authentication.

Use **Settings → General → Preferred Interface** to switch interfaces without
losing the connection. Keys and SAS stay in the tab and clear on reload.
Never commit keys, SAS URLs, or `.env`. **Settings → Experiences** hides
experiences in both interfaces without deleting outputs or scores.
The legacy **Lezzet 2.0** (**İcat Stüdyosu** in Copilot) stays hidden
regardless of browser preferences.

## Demo assets

In Classic Demo Mode, the Studio preview, result, download, and QR use the same
saved photo for each theme in `samples\studio-themes`. Demo results don't
change with the visitor's photo or sector. The Lab and Zaman Yolculuğu also
use saved examples. Only publish media approved for public use.

In **Süper Dost Atölyesi**, select a Petkim material family, exactly two
design features, and one superpower. Demo draws a scene based on those
choices without using a photo. Live mode creates the portrait after selfie
approval. The toy wears a small SOCAR chest badge in both modes; Live mode
uses the official lockup as a separate reference. The toy is a digital
concept, not a manufactured product.

## Checks

Run `npm test` with Node.js 22+ for the local unit checks. No Foundry or Azure
credentials are needed.
