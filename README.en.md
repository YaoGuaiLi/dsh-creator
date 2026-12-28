# dsh-creator

[中文](README.md) | English

An **agentic video creation studio** natively built for **DeepSeek Harness (DSH)**. Rewritten from the QwenPaw Creator product concept on top of DSH's own Host services, `ctx.llm`, native agent tools and React slots — no Python backend, no iframe and no separate app server.

## Highlights

- **Native DSH bundle**: pure Node ESM Host plugin + lazy client module registering a `sidebar.panellist` icon and a `main` panel, styled with `--dsw-alias-*` tokens and `ctx.locale`.
- **Two creation paths**: script-to-short-drama (script gate, character/scene anchors, storyboard images, t2v/i2v/r2v video, TTS narration) and footage editing (ffmpeg keyframes + VLM + ASR source intelligence, highlight detection and AI rough cut).
- **Human-in-the-loop gates**: version-bound script confirmation, downstream pause on manual regeneration, decision tray with media/text diffs and single or batch **Keep / Undo**, and paid **production confirmation cards** before any billable generation.
- **Model capability contracts**: validates t2v/i2v/r2v modes, durations, resolutions, aspect ratios and reference counts per exact model before submission; preserves R2V reference order `storyboard → lineup → character → scene → prop`.
- **ffmpeg rendering**: segment normalization, fades, clean transparent-background sans-serif subtitles, text overlays and voice/music mixing into MP4 with sidecar SRT.
- **8 DSH agent tools** shared with the UI: `creator_project`, `creator_script`, `creator_storyboard`, `creator_asset`, `creator_generate`, `creator_timeline`, `creator_review`, `creator_render`.

## Install

Open **Plugins → Add plugin** in DeepSeek Harness and install from this GitHub repository URL or a local clone of it. After enabling, click the **Creator** icon in the left sidebar.

Run tests (unit + real ffmpeg render integration):

```bash
npm test
```

## Requirements

- DeepSeek Harness `^0.4.0-rc.1`
- `ffmpeg` and `ffprobe` on `PATH` (or `CREATOR_FFMPEG_PATH` / `ffmpegPath` setting)
- API keys in environment variables for external image/video/VLM/ASR/TTS providers

## License

MIT
