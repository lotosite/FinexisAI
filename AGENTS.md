This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Project constraints — read before writing any code

These are hard requirements for this repository. Do not change them unless the user explicitly asks.

1. **Plain JavaScript only.** Every source file is `.js`. There is no TypeScript, no `.ts`/`.tsx`, no `tsconfig.json`, and no type annotations. Do not add them.
2. **No SQL and no backend.** All persistence goes through `@react-native-async-storage/async-storage` as JSON, wrapped by `src/storage.js`. Do not add SQLite, WatermelonDB, Realm, Prisma, or a server.
3. **One AI model, one function.** `src/aiService.js` loads exactly one GGUF (`qwen2.5-1.5b-instruct-q4_k_m.gguf`) into a single module-scope `LlamaContext`. Every feature calls `askFinexisAI(roleInstruction, userData, maxTokens)`; behaviour changes only by swapping the system prompt. Never load a second model or add a second inference path. When `EXPO_PUBLIC_OPENROUTER_API_KEY` is set, that same function calls OpenRouter first and falls back to the GGUF — still one entry point, still one set of role prompts.
4. **The AI never does arithmetic.** All money math lives in `src/mathEngine.js` as pure functions. Screens and prompts consume pre-computed numbers. Do not compute balances inline in a screen or ask the model to add up totals.
5. **Every AI feature must degrade gracefully.** If the model file or a native module is missing, the app must still render and stay usable via the deterministic fallbacks in `src/aiService.js`. Never make a screen depend on the model being loaded.
6. **Navigation is React Navigation, not Expo Router.** Tabs are defined in `App.js` with `@react-navigation/bottom-tabs`. There is no `src/app/` directory and no `expo-router` dependency.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npm run lint                # eslint App.js src  (there is no typecheck step — this is plain JS)
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
npx expo run:android        # native dev build (required — see below)
```

Run `npm run lint` before declaring any task done. There is no `tsc --noEmit` step because the project is plain JavaScript.

## Native build is required

`llama.rn`, `@react-native-ml-kit/text-recognition`, and `expo-speech-recognition` contain native code and are **not** in Expo Go. The app must run as a development build:

```bash
npx expo run:android   # or: npx expo run:ios
```

`npx expo start` alone will boot the UI but the model, OCR, and speech modules will be unavailable (the app falls back to demo mode).

## Architecture map

| File | Responsibility |
| --- | --- |
| `App.js` | Root component, bottom tab navigator, theme wiring |
| `src/theme.js` | Design tokens (colors, spacing, radius, typography) |
| `src/mathEngine.js` | Pure deterministic money math — the only place arithmetic happens |
| `src/storage.js` | AsyncStorage JSON persistence + seeded demo data |
| `src/DataContext.js` | Global data provider and `useData()` hook |
| `src/aiService.js` | Single unified AI engine, model lifecycle, 4 role prompts, fallbacks (local GGUF or OpenRouter) |
| `src/hooks/useVoice.js` | Speech-to-text and text-to-speech |
| `src/components/` | Shared UI primitives (`Screen`, `ui`, `buttons`) |
| `src/screens/` | The five tab screens |

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
- Keep new screens consistent with the existing dark theme by importing from `src/theme.js` rather than hardcoding hex values.
