# Creator video studio

A native agentic video creation plugin for DeepSeek Harness, rewritten from the QwenPaw Creator concept on top of DSH Host services, agent tools, `ctx.llm` and native React slots. No iframe, no separate Python process.

## Getting started

1. Enable the plugin and click the **Creator** icon in the left sidebar.
2. Open **Model settings**:
   - Scriptwriting and the AgentDock brain reuse DSH's configured models by default. You can also set an OpenAI-compatible base URL and API key environment variable.
   - Add **Image**, **Video** (e.g. DashScope `wan3.0-video` / `wan2.7`, Volcengine Seedance, Kling, Vidu), **VLM**, **ASR** and **TTS** profiles. Keys are referenced by environment variable name (such as `DASHSCOPE_API_KEY`, `ARK_API_KEY`, `OPENAI_API_KEY`) and never stored in config.
3. Describe your goal, add footage (files, local paths or URLs), choose short drama / footage edit / general and aspect ratio, then click **Launch Agent**.
4. Short dramas default to **script first, media after confirmation**:
   - Click **Confirm script & allow production** at the top to unlock media generation.
   - Editing episode titles, logline, synopsis or script text invalidates confirmation and pauses media production until re-confirmed.
   - Storyboard splits and shot note edits never invalidate script confirmation.
   - Manually regenerating a shot's image or video pauses its downstream nodes; resume them explicitly or via **Continue production**.

## Features

The studio has four views — **Blueprint / Workbench / Assets / Final cut** — with a persistent **Agent dock / Review / Tasks** rail on the right.

- **Blueprint**: production guide with live progress, script stage gate (confirm or return to script), episodic script editing and AI writing, character and scene consistency anchors, a storyboard grid (per-shot image, video, prompts and references) and a work graph with node status, hold reasons, locate and explicit redo.
- **Workbench**: real-time browser preview (video clips play sequentially with subtitles, text motion and voice/music in sync) and a multi-track timeline with drag to move or reorder, left/right trim handles, snapping, zoom, split and delete, an element inspector for duration, source in, volume, transitions, motion and subtitle style, plus undo/redo and keyboard shortcuts.
- **Assets**: drag-and-drop upload, path or URL import, filter and search; the understanding panel shows VLM summaries, ASR transcripts and highlight segments that can be added to the timeline in one click.
- **Final cut**: playback of rendered results, MP4 and SRT downloads, record management.
- **Capability contract**: t2v / i2v / r2v modes, durations, resolutions, aspect ratios and reference-image counts are validated per exact model before submission. R2V reference order is fixed to `storyboard → lineup → character → scene → prop`; the full matrix is available in Model settings.
- **Selection is context**: select clips, subtitles, overlays, shots or assets to attach them to AgentDock, add precise time ranges, type `@` mentions or quote selected text.
- **Review tray**: agent-generated media and text edits land in the tray with preview, before/after diffs, locator jump, single or batch **Keep / Undo**, and "Undo & send feedback".
- **Production confirmation cards**: paid image/video calls display model, parameters and a local reference cost estimate and only submit after you click **Continue** (can be disabled in settings).
- **Render & export**: ffmpeg multi-segment normalization, fades, clean subtitles (transparent background, sans-serif font, light outline/shadow, no boxes/bubbles), text overlays and voice/music mixing, exporting MP4 and SRT, plus project JSON archive import/export and custom templates.

## Agent tools

All DSH sessions gain `creator_project`, `creator_script`, `creator_storyboard`, `creator_asset`, `creator_generate`, `creator_timeline`, `creator_review` and `creator_render`.

User-only authority: script confirmation, production-card approval and review keep/undo stay human-only in the UI.

## Requirements

- Local `ffmpeg` and `ffprobe` on `PATH` (or set `CREATOR_FFMPEG_PATH` / `ffmpegPath` in Model settings). Without them the plugin runs in degraded mode and reports missing tools via `/dsh-creator/health`.
- External generation/ASR/TTS providers require valid API keys in the referenced environment variables.

## Source

The design is inspired by QwenPaw Creator (agentscope-ai/QwenPaw, Apache-2.0, Copyright 2025 The QwenPaw Authors). This plugin is an independent rewrite for DeepSeek Harness, contains none of the original project's code, and is not affiliated with or endorsed by its maintainers. See `NOTICE.md` and `docs/MIGRATION.md` in the repository.
