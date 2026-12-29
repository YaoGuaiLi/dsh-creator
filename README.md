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

## 界面与交互

工作台采用与原版 Creator 同类的「蓝图 → 工作台 → 资产库 → 成片」四视图，右侧常驻 Agent 协作 / 审阅 / 任务三页签：

| 视图 | 做什么 | 关键交互 |
|---|---|---|
| **首页** | 目标 + 素材 + 规格的一次性输入，模板与灵感示例，我的项目 | 拖拽/上传/路径/链接添加素材；模型就绪徽标；项目卡片悬停预览、复制、导出、删除 |
| **蓝图** | 制作向导、剧本阶段门禁、分集剧本、分镜网格、角色/场景一致性锚点、制作工作图 | 划选剧本文本「加入对话」；分镜卡片一键出图/出片（t2v/i2v/r2v 可选）；工作图节点定位与显式重做 |
| **工作台** | 实时预览播放器 + 多轨时间线 + 元素详情 | 浏览器内实时合成预览（视频片段、字幕、动效、配音配乐同步播放）；时间线片段拖拽移动/排序、左右手柄修剪、吸附、缩放、分割；撤销/重做；键盘快捷键 |
| **资产库** | 素材导入、检索、理解面板 | 拖拽上传、路径/链接导入；VLM 摘要、ASR 人声、高光片段一键加入时间线；标签与名称编辑 |
| **成片** | 合成结果预览与导出 | 播放、下载 MP4 / SRT、删除记录 |

人机协作要点：

- **选中即上下文**：点击时间线片段、字幕、叠层、分镜或资产，会自动关联到 AgentDock 输入区上方；支持时间点区间引用、输入框 `@` 引用与划选文本引用。
- **Agent 实时反馈**：AgentDock 展示工具步骤状态与流式回复，可随时停止。
- **决策托盘**：媒体与文本改动带预览与前后对比，支持单项/批量保留或撤销，以及「撤销并反馈」让 Agent 改进后重新提交。
- **生产确认卡**：固定在右侧顶部，列出对象、模型、参数与本地估算费用，点击「继续」才计费。
- **快捷键**：空格播放/暂停，←/→ 逐帧，S 分割，Delete 删除，Esc 取消选择，Ctrl/⌘+Z 撤销，Ctrl/⌘+Shift+Z 重做。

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

## 开发

```bash
npm run build     # 由 src/client/*.js 生成单文件 client.js（DSH 加载的浏览器模块）
npm test          # 16 项测试：后端逻辑、HTTP 路由、真实 ffmpeg 合成、客户端渲染冒烟
npm run verify    # 校验 client.js 是否最新 + 语法检查 + 全部测试
```

前端源码位于 `src/client/`（`00-head.js` … `99-tail.js`，按文件名顺序拼接），请修改片段后运行 `npm run build`；`client.js` 是生成产物，需一并提交。

## 仓库与标签

本仓库持续存储与更新此插件，并带有 GitHub 主题标签：`dsh-plugin`、`dsh`、`deepseek-harness`、`cordis`、`ai-video`、`video-editing`、`ffmpeg`。

架构迁移对照详见 [`docs/MIGRATION.md`](docs/MIGRATION.md)。

## License

本仓库代码以 **MIT** 许可发布（见 [`LICENSE`](LICENSE)）。设计来源 QwenPaw Creator 为 Apache-2.0，两者许可相互独立；本仓库不包含原项目代码。
