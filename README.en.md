# dsh-creator

[中文](README.md) | English

An **agentic video creation studio** natively built for **DeepSeek Harness (DSH)**. Rewritten from the QwenPaw Creator product concept on top of DSH's own Host services, `ctx.llm`, native agent tools and React slots — no Python backend, no iframe and no separate app server.

## Source and attribution

- **Design source**: the product concept and creation workflow (script confirmation gate, consistency anchors, decision tray, production confirmation cards, two creation paths) are inspired by **QwenPaw Creator** — `plugins/apps/qwenpaw-creator` in [agentscope-ai/QwenPaw](https://github.com/agentscope-ai/QwenPaw) ([README](https://github.com/agentscope-ai/QwenPaw/blob/main/plugins/apps/qwenpaw-creator/README_zh.md)), released under the **Apache License 2.0**, Copyright 2025 The QwenPaw Authors.
- **Independent rewrite**: every file in this repository was written from scratch against DeepSeek Harness native extension points (Host services, `ctx.llm`, agent tools, Client slots). **No code, prompts, templates or sample media** from the original project are copied. See [`docs/MIGRATION.md`](docs/MIGRATION.md) for the architecture mapping.
- **Names and trademarks**: "QwenPaw", "Creator" and related names belong to their respective owners and are used only to credit the design source. This plugin is **not affiliated with, endorsed by, or sponsored by** the QwenPaw / AgentScope maintainers.
- **Platform**: built on the plugin extension mechanism of [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). This is a **third-party community plugin**, not an official DeepSeek release, and it uses no official namespace.
- **Model capabilities and prices**: the bundled video/image/speech capability matrix and reference unit prices come from public provider documentation and are used only for pre-submit validation and local cost estimates; actual billing follows each provider.

See [`NOTICE.md`](NOTICE.md) for details.

## Highlights

- **Native DSH bundle**: pure Node ESM Host plugin + lazy client module registering a `sidebar.panellist` icon and a `main` panel, styled with `--dsw-alias-*` tokens and `ctx.locale`.
- **Two creation paths**: script-to-short-drama (script gate, character/scene anchors, storyboard images, t2v/i2v/r2v video, TTS narration) and footage editing (ffmpeg keyframes + VLM + ASR source intelligence, highlight detection and AI rough cut).
- **Human-in-the-loop gates**: version-bound script confirmation, downstream pause on manual regeneration, decision tray with media/text diffs and single or batch **Keep / Undo**, and paid **production confirmation cards** before any billable generation.
- **Model capability contracts**: validates t2v/i2v/r2v modes, durations, resolutions, aspect ratios and reference counts per exact model before submission; preserves R2V reference order `storyboard → lineup → character → scene → prop`.
- **ffmpeg rendering**: segment normalization, fades, clean transparent-background sans-serif subtitles, text overlays and voice/music mixing into MP4 with sidecar SRT.
- **8 DSH agent tools** shared with the UI: `creator_project`, `creator_script`, `creator_storyboard`, `creator_asset`, `creator_generate`, `creator_timeline`, `creator_review`, `creator_render`.

## Interface

Four views — **Blueprint / Workbench / Assets / Final cut** — with a persistent **Agent dock / Review / Tasks** rail:

- **Blueprint**: production guide, script stage gate, episodic script, storyboard grid, character and scene anchors, work graph.
- **Workbench**: real-time browser preview (clips, subtitles, motion text and audio in sync) and a multi-track timeline with drag to move or reorder, trim handles, snapping, zoom, split, an element inspector, undo/redo and keyboard shortcuts.
- **Assets**: drag-and-drop upload, path or URL import, search, and an understanding panel with VLM summaries, ASR transcripts and highlight segments.
- **Final cut**: playback and MP4/SRT download.

Selection is context: clicking a clip, subtitle, overlay, shot or asset attaches it to the Agent dock; time ranges, `@` mentions and quoted text are supported. Agent runs show live tool steps and streamed replies, the review tray supports single or batch Keep/Undo plus "Undo & send feedback", and paid calls wait on a production confirmation card.

## Install

Open **Plugins → Add plugin** in DeepSeek Harness and enter either spec:

```text
github:YaoGuaiLi/dsh-creator
https://github.com/YaoGuaiLi/dsh-creator.git
```

For non-desktop profiles you can also use the CLI:

```bash
dsh plugin --profile web add github:YaoGuaiLi/dsh-creator
```

Or clone the repository and add the local directory (linked install, hot-reloaded by HMR). After enabling, click the **Creator** icon in the left sidebar.

> The Electron `desktop` profile is managed exclusively by the desktop application: `dsh plugin --profile desktop …` is refused, so install from **Plugins → Add plugin** inside the app.

Run tests (unit + real ffmpeg render integration):

```bash
npm test
```

## Requirements

- DeepSeek Harness `^0.4.0-rc.1`
- `ffmpeg` and `ffprobe` on `PATH` (or `CREATOR_FFMPEG_PATH` / `ffmpegPath` setting)
- API keys in environment variables for external image/video/VLM/ASR/TTS providers

## Development

```bash
npm run build     # generate client.js from src/client/*.js
npm test          # 16 tests: backend logic, HTTP routes, real ffmpeg render, client render smoke
npm run verify    # client.js freshness check + syntax + all tests
```

`client.js` is a generated artifact; edit the fragments in `src/client/` and commit both.

## License

Released under the **MIT** license (see [`LICENSE`](LICENSE)). The design source, QwenPaw Creator, is Apache-2.0 licensed; the licenses are independent and this repository contains none of its code.
