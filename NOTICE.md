# NOTICE

## dsh-creator

Copyright (c) 2026 YaoGuaiLi

This repository is released under the MIT License (see `LICENSE`).

## Design source

The product concept and creation workflow implemented here (script confirmation gate with
version binding, character and scene consistency anchors, storyboard image → reference/image/text
to video pipeline, source intelligence with keyframe VLM understanding and ASR transcripts,
decision tray for agent changes, paid production confirmation cards, multi-track timeline and
ffmpeg rendering) are inspired by:

**QwenPaw Creator**
- Repository: https://github.com/agentscope-ai/QwenPaw
- Path: `plugins/apps/qwenpaw-creator`
- Documentation: https://github.com/agentscope-ai/QwenPaw/blob/main/plugins/apps/qwenpaw-creator/README_zh.md
- License: Apache License, Version 2.0
- Copyright: 2025 The QwenPaw Authors

## Relationship to the original work

- The implementation in this repository is an independent rewrite for DeepSeek Harness (DSH).
  It is written against DSH native extension points: Host services, `ctx.llm`, agent tools and
  Client slots.
- No source code, prompt files, templates, example projects or media assets from QwenPaw Creator
  are copied or redistributed in this repository.
- Names such as "QwenPaw" and "Creator" are used only to credit the design source. This project
  is not affiliated with, endorsed by, or sponsored by the QwenPaw or AgentScope maintainers.

## Platform

Built on the plugin extension mechanism of DeepSeek Harness
(https://github.com/deepseek-ai/deepseek-harness). This is a third-party community plugin and not
an official DeepSeek release; it does not use the `@deepseek-ai` namespace or official branding.

## Third-party services

Model capability contracts and reference unit prices in `src/constants.js` are derived from
public provider documentation (DashScope / Alibaba Cloud Bailian, Volcengine Ark, Google Gemini,
MiniMax, Kling, Vidu, OpenAI). They are used for pre-submit validation and local cost estimates
only; actual billing follows each provider. No provider SDK is bundled.

Local media processing uses the `ffmpeg` and `ffprobe` executables installed on the host machine;
they are not distributed with this plugin.
