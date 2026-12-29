# dsh-creator

[English](README.en.md) | 中文

> 面向 **DeepSeek Harness (DSH)** 的原生 **Agentic 视频创作工作台**。由 QwenPaw Creator 的创作理念完整重写迁移：你负责提出目标、提供素材和把握方向，DSH Agent 团队负责编剧、分镜、素材理解、生成、剪辑与合成，并在关键节点把决定权交还给你。

![DSH plugin](https://img.shields.io/badge/DSH-dsh--plugin-blue)
![DSH version](https://img.shields.io/badge/engines.dsh-%5E0.4.0--rc.1-4B8BFF)
![License](https://img.shields.io/badge/license-MIT-green)

## 来源与致谢

- **设计来源**：本插件的产品理念与创作流程（剧本确认门禁、一致性锚点、决策托盘、生产确认卡、两条创作路径等）参考自 **QwenPaw Creator** —— [agentscope-ai/QwenPaw](https://github.com/agentscope-ai/QwenPaw) 仓库的 `plugins/apps/qwenpaw-creator`（[中文说明](https://github.com/agentscope-ai/QwenPaw/blob/main/plugins/apps/qwenpaw-creator/README_zh.md)），该项目以 **Apache License 2.0** 发布，版权归 **The QwenPaw Authors**（Copyright 2025）。
- **代码为独立重写**：本仓库代码针对 DeepSeek Harness 的原生扩展点（Host 服务、`ctx.llm`、Agent 工具、Client 插槽）全部重新编写，**未复制**原项目的 Python 后端、前端源码、提示词文件、模板素材或内置示例媒体。架构迁移对照见 [`docs/MIGRATION.md`](docs/MIGRATION.md)。
- **名称与商标**：「QwenPaw」「Creator」及原项目名称归其各自权利人所有，仅用于说明设计来源。本插件与 QwenPaw / AgentScope 官方**无隶属、无合作、无背书**关系。
- **平台**：基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的插件扩展机制开发。本插件是**第三方社区插件**，并非 DeepSeek 官方发布物，名称与标识未使用官方命名空间。
- **模型能力与价格**：内置的视频/图片/语音模型能力矩阵与参考单价来自各供应商公开文档，仅用于建单前校验与本地费用估算，实际计费以服务商账单为准。

详见 [`NOTICE.md`](NOTICE.md)。

## 特性概览

- **原生 DSH 架构（非 iframe 套壳）**：纯 Node.js ESM Host 插件 + DSH Client 模块 + 原生 `sidebar.panellist` 图标与 `main` 主面板，继承 `--dsw-alias-*` 主题令牌与 `ctx.locale`，无需 Python、Supervisord 或额外容器端口。
- **Agent 贯穿全程**：向所有 DSH 会话注册 8 个原生创作工具（`creator_project`、`creator_script`、`creator_storyboard`、`creator_asset`、`creator_generate`、`creator_timeline`、`creator_review`、`creator_render`）；工作台内置 AgentDock 支持多轮工具调用、`@` 引用对象与时间区间上下文。
- **两条创作路径**：
  - **短剧生成**：目标 → 分集剧本与角色/场景设定 → 角色锚点图与场景基准图 → 分镜图与参考/图生视频（t2v/i2v/r2v）→ 配音与字幕 → 时间线 → 成片。
  - **素材剪辑**：导入视频/音频/图片 → 关键帧 VLM 理解 + ASR 人声转写 + 高光片段推荐 → AI 剪辑导演生成时间线与字幕 → 人机精修 → 合成导出。
- **你始终掌舵（门禁与审阅）**：
  - 新短剧默认「先写剧本，确认后再生成图片／视频」，剧本版本绑定确认状态；改剧本稿自动暂停媒体制作，分镜拆分与说明调整不打断确认。
  - Agent 生成的媒体与修改的文本进入**决策托盘**，支持预览、前后对比、原文跳转、批量**保留 / 撤销**；手动编辑直接生效。
  - 付费图片/视频前展示**生产确认卡**（模型、参数、本地参考费用），点击「继续」才计费，可在配置中关闭。
- **模型能力矩阵**：内置常见视频模型（Wan3/Wan2.x、Seedance、Veo、MiniMax Hailuo/H3、Kling、Vidu、Sora 等）模式与参数契约，建单前校验非法时长/分辨率/画幅/参考图数量；R2V 参考图固定顺序 `storyboard → lineup → character → scene → prop`。
- **本地 `ffmpeg` 合成**：分段归一化、淡入淡出转场、简洁字幕（默认透明背景、无衬线字体、轻微描边阴影，不加气泡底板）、文字动效叠层、多路配音配乐混音，导出 MP4 与 SRT。

## 安装

### 方式一：从 GitHub 安装到 DSH

在 DSH 的 **Plugins（插件）→ Add plugin** 中填入以下任一规格：

```text
github:YaoGuaiLi/dsh-creator
https://github.com/YaoGuaiLi/dsh-creator.git
```

非桌面配置（web / tui 等）也可以用命令行：

```bash
dsh plugin --profile web add github:YaoGuaiLi/dsh-creator
```

安装并启用后，左侧边栏会出现 **Creator** 图标。

> 桌面版（Electron）的 `desktop` 配置由桌面应用独占管理，命令行 `dsh plugin --profile desktop …` 会被拒绝；请在应用内 **Plugins → Add plugin** 安装。

### 方式二：本地目录开发安装

```bash
git clone https://github.com/YaoGuaiLi/dsh-creator.git
cd dsh-creator
npm test        # 运行单元测试与真实 ffmpeg 端到端合成测试
```

在 DSH 的 **Plugins → Add plugin** 中选择该目录，或 `dsh plugin --profile <名称> add /path/to/dsh-creator`（link 安装，本地改动会被 HMR 热加载）。

## 快速上手

1. 点击左侧 **Creator** 图标进入工作台。
2. 打开右上角 **模型配置**：
   - LLM 默认直接复用 DSH 已配置模型。
   - 在模型矩阵中添加图片 / 视频 / VLM / ASR / TTS 模型配置，Key 用环境变量名引用（如 `DASHSCOPE_API_KEY`、`ARK_API_KEY`、`OPENAI_API_KEY`）。
3. 输入目标（或拖入素材），选择画幅与分辨率，点击 **启动 Agent**。
4. 在工作台顶部点击 **确认剧本并允许制作** 开放媒体生产，随后在工作台生成锚点图、分镜图与视频，或让右侧 Agent 代劳，审阅托盘确认保留，最后点击 **合成成片** 下载 MP4。

## 环境要求

- DeepSeek Harness `^0.4.0-rc.1`
- 本地 `ffmpeg` / `ffprobe`（用于探测、抽帧和合成；缺失时降级启动并通过健康接口报告）

## 仓库与标签

本仓库持续存储与更新此插件，并带有 GitHub 主题标签：`dsh-plugin`、`dsh`、`deepseek-harness`、`cordis`、`ai-video`、`video-editing`、`ffmpeg`。

架构迁移对照详见 [`docs/MIGRATION.md`](docs/MIGRATION.md)。

## License

本仓库代码以 **MIT** 许可发布（见 [`LICENSE`](LICENSE)）。设计来源 QwenPaw Creator 为 Apache-2.0，两者许可相互独立；本仓库不包含原项目代码。
