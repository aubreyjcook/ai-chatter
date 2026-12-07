# AI Chatter

Browser chat UI for an OpenAI-compatible Chat Completions API. The page is TypeScript and the DOM. [Vite](https://vite.dev/) serves it and proxies `POST /api/chat` so the API key never ships in the bundle.

Node.js 22.12 or newer and pnpm 11. The package manager is pinned in `package.json` (`packageManager`).

## Layout

```
index.html                 Browser entry. Loads /src/main.ts.
src/main.ts                Chat UI: state, render, send.
src/chat.ts                Client for POST /api/chat (SSE).
src/el.ts                  Small createElement helper.
src/style.css              Chat layout, imported from main.ts.
src/vite-env.d.ts          Types for import.meta.env.
vite.config.ts             Vite: @ alias, port, chat plugin.
chat-api-plugin.ts         Dev/preview POST /api/chat proxy.
tsconfig.json              Project references for the two configs below.
tsconfig.app.json          Typecheck src/ (browser, DOM).
tsconfig.node.json         Typecheck vite.config.ts and the plugin (Node).
.env.example               Tracked list of env variables.
package.json               Scripts and devDependencies.
```

`node_modules/`, `dist/`, and `.env` are gitignored. Copy `.env.example` to `.env` before the first run.

## Quick start

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
pnpm install
```

Set `OPENAI_API_KEY` in `.env`. Optionally set `OPENAI_BASE_URL` (default `https://api.openai.com/v1`) and `OPENAI_MODEL` (default `gpt-4o-mini`). `VITE_APP_TITLE` is the page heading.

```powershell
pnpm dev
```

Open http://localhost:5173. The Vite plugin handles `POST /api/chat` in `pnpm dev` and `pnpm preview`. A static host of `dist/` has no Node process, so the proxy is not there.

```powershell
pnpm typecheck   # tsc only
pnpm build       # typecheck, then write dist/
pnpm preview     # serve dist/ with the same /api/chat proxy
```

## Documentation

- [Initialization](docs/initialization.md) — prerequisites, copying this repo, and scaffolding with `pnpm create vite`.
- [Configuration](docs/configuration.md) — the TypeScript configs, Vite, the HTML entry, and env variables.
- [Setup](docs/setup.md) — install, scripts, the dev server, the production build, and the editor.
- [Layouts and UIs](docs/ui.md) — building the page from TypeScript and the DOM, laying it out with CSS, and when to reach for a framework.
