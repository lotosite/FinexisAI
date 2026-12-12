# Finexis AI

An offline-first personal finance co-pilot for Android and iOS. Scan a receipt, get a structured expense, and let a single on-device language model explain your budget, find cheaper alternatives, and suggest 1-to-1 product swaps — with no network calls and no cloud.

Built with **Expo SDK 58**, **plain JavaScript** (no TypeScript), and **AsyncStorage** (no SQL).

---

## Quick start

```bash
npm install
npx expo run:android      # or: npx expo run:ios
```

> **A native build is required.** `llama.rn`, `@react-native-ml-kit/text-recognition`, and `expo-speech-recognition` ship native code that Expo Go does not include. `npx expo start` alone will boot the UI, but the model, OCR, and speech modules stay unavailable and the app runs in demo mode.

The app is fully usable the moment it launches: `src/storage.js` seeds realistic receipts, subscriptions, price alerts, and a budget on first run, and every AI feature has a deterministic fallback. Download the model from the **Co-Pilot** tab when you want real inference.

### Downloading the model

Open the **Co-Pilot** tab and tap **Download model**. It fetches `qwen2.5-1.5b-instruct-q4_k_m.gguf` (~1066 MB) from Hugging Face into the app's document directory, shows progress, and can be cancelled or deleted at any time. Once present, the same tab loads it into memory and the "Demo" badges across the app switch to "On-device".

### Using a hosted model instead (no download)

The Co-Pilot tab also works without the GGUF. Put an OpenRouter key in `.env.local` (gitignored) and the same four roles run against a hosted model:

```bash
EXPO_PUBLIC_OPENROUTER_API_KEY=sk-or-v1-...
EXPO_PUBLIC_OPENROUTER_MODEL=anthropic/claude-haiku-5.5
```

Restart `npx expo start` (or rebuild) so Metro inlines the values, then reload the app. The Co-Pilot tab gains a **Cloud** card above the local model card, and every AI badge reads "Cloud". The local model stays available as the fallback: if a request fails, `askFinexisAI` falls through to the GGUF and then to the deterministic heuristics, so no screen ever depends on the network.

> `EXPO_PUBLIC_*` values are inlined into the JS bundle in plain text. Use a key scoped to this app and rotate it if the bundle is shared.

---

## How the AI works

There is exactly **one** model and **one** entry point:

```js
askFinexisAI(roleInstruction, userData, maxTokens)
```

A single `LlamaContext` is kept in module scope for the lifetime of the app. Behaviour changes only by swapping the system prompt, so switching tabs never reloads weights:

| Mode | Called from | Returns |
| --- | --- | --- |
| Receipt parser | Scanner | Structured JSON: merchant, date, total, category, line items |
| Financial advisor | Home, Co-Pilot | Two spoken/written sentences of advice |
| Cost reduction | Alternatives | Recurring-cost audit with ranked actions |
| Cheaper swaps | Cheaper Products | 1-to-1 product replacements and store comparisons |

**The model never does arithmetic.** Every balance, allowance, projection, and saving is computed by the pure functions in `src/mathEngine.js` and handed to the model as already-finished facts. That keeps the numbers exact and makes them unit-testable.

If the model file is missing, still downloading, or the native module is absent, each mode falls back to a deterministic heuristic so the UI never breaks.

When `EXPO_PUBLIC_OPENROUTER_API_KEY` is set, `askFinexisAI` calls OpenRouter first and only falls back to the GGUF if that request fails. The role prompts, the JSON contracts, and the "no arithmetic in the model" rule are identical either way — only the transport changes.

---

## Project layout

```
App.js                     Bottom tab navigator (5 tabs) + theme wiring
app.json                   Expo config, permissions, config plugins
src/
  theme.js                 Design tokens — colors, spacing, radius, typography
  mathEngine.js            Pure money math (the only place arithmetic happens)
  storage.js               AsyncStorage JSON persistence + seeded demo data
  DataContext.js           Global data provider and useData() hook
  aiService.js             Single unified AI engine, model lifecycle, 4 role prompts
  hooks/useVoice.js        Speech-to-text (expo-speech-recognition) + TTS (expo-speech)
  auth.js                  Account sign-up/sign-in (remote with local fallback)
  remoteAuth.js            Optional cross-device account backend client
  priceSync.js             kolkostruva.bg open-data price sync + offline cache
  i18n.js                  Bulgarian strings, category labels, formatters
  profile.js               Onboarding choices and labels
  components/
    Screen.js              SafeArea + ScrollView shell
    ui.js                  Card, SectionHeader, Pill, Divider, EmptyState, ProgressBar
    buttons.js             PrimaryButton, GhostButton, IconButton, SegmentedControl
  screens/
    HomeScreen.js          Budget hero, AI insight, 7-day chart, categories, goal
    ScannerScreen.js       Camera/library capture, ML Kit OCR, AI parse, editable draft
    AIMenuScreen.js        Model management, quick prompts, chat, voice
    AlternativesScreen.js  Recurring-cost audit and cut-back scenarios
    CheaperProductsScreen.js  Swap cards and store price comparison
```

---

## The five tabs

1. **Home** — what is left to spend, a safe daily allowance, a 7-day spend chart, category breakdown, savings goal, and recent receipts. The insight card can read advice aloud.
2. **Scan** — take a photo or pick one from the library, run on-device OCR, then let the model structure it into merchant, date, category, and line items. Everything is editable before saving. A sample receipt is included so you can test without a camera.
3. **Co-Pilot** — download/load/delete the model, then chat with it. Three quick prompts each exercise a different system prompt. Replies can be spoken.
4. **Alternatives** — rolls up subscriptions and habits, flags anything unused for 30+ days, and lets you model cutting optional spend by 10–50%.
5. **Swaps** — 1-to-1 cheaper replacements for items on your receipts, plus a cheapest-first store price table with price-change arrows.

---

## Data and privacy

Receipts, subscriptions, price alerts, swaps, chat history, and settings are JSON blobs in AsyncStorage under `@finexis/*` keys. Inference runs on the device; the only network requests the app makes are the model download you trigger yourself and the daily price archive from kolkostruva.bg.

### Accounts

Accounts work in two modes:

- **Local (default)** — with no server configured, users live in AsyncStorage and passwords are salted SHA-256 digests. Signing in only works on that device.
- **Cross-device** — set `EXPO_PUBLIC_FINEXIS_API_URL` and accounts are created and verified on that server, so the same email/password works on every phone. If the server is unreachable the app falls back to the local account, so it never becomes unusable offline.

A dependency-free reference server lives in [`server/index.js`](./server/index.js):

```bash
node server/index.js                                  # listens on :4000
PORT=4000 DATA_FILE=./server/data.json node server/index.js
```

Then start the app with the URL of the machine running it:

```bash
EXPO_PUBLIC_FINEXIS_API_URL=http://192.168.1.20:4000 npx expo start
```

Passwords are hashed with scrypt and sessions are opaque bearer tokens. Only the account record (name, email, onboarding flag) is stored server-side — receipts, photos, and budgets never leave the device.

---

## Development

```bash
npm run lint          # eslint App.js src
npx expo-doctor       # dependency and config diagnostics
npx expo prebuild --clean
```

There is no typecheck step — the project is plain JavaScript by design. See [AGENTS.md](./AGENTS.md) for the architectural constraints that keep it that way.
