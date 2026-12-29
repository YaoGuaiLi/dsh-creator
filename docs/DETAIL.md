# Creator 视频创作工作台

面向 DeepSeek Harness 的原生 Agentic 视频创作插件（由 QwenPaw Creator 创作理念全面重写迁移，采用 DSH 原生 Host 服务、Agent 工具、模型服务与 React 插槽构建，无 iframe、无独立 Python 进程）。

## 使用方式

1. 启用插件后，点击左侧边栏的 **Creator** 图标打开创作工作台。
2. 首次使用建议在首页右上角 **模型配置** 中：
   - 剧本与对话大脑默认直接复用 DSH 当前模型；也可填写自定义 OpenAI 兼容 Base URL 与 Key 环境变量名。
   - 在「生成与理解模型矩阵」中添加 **Image**、**Video**（如 DashScope `wan3.0-video` / `wan2.7`、火山引擎 Seedance、可灵、Vidu 等）、**VLM**、**ASR**、**TTS** 配置。API Key 通过环境变量名引用（如 `DASHSCOPE_API_KEY`、`ARK_API_KEY`、`OPENAI_API_KEY`），不写入配置文件。
3. 在首页描述目标、添加素材（文件、本地路径、链接）、选择短剧 / 素材剪辑 / 通用创作与画幅分辨率，点击 **启动 Agent**。
4. 新短剧默认遵循 **先写剧本，确认后再生成图片／视频**：
   - 在顶部点击 **确认剧本并允许制作** 后开放媒体生成。
   - 之后修改分集标题、梗概、简介或剧本稿会自动暂停媒体制作并递增剧本版本，需重新确认。
   - 分镜拆分与镜头说明调整不会打断剧本确认状态。
   - 手动重新生成图片或视频会暂停其后续节点，可显式重做下一节点或点击 **继续制作** 恢复。

## 工作台能力

- **剧本与一致性蓝图**：梗概、简介、角色外貌锚点图、场景基准图、分集剧本编辑与 AI 生成。
- **分镜与模型能力契约**：t2v / i2v / r2v 模式、时长、分辨率、画幅与参考图数量在提交前按精确模型校验；R2V 参考图顺序固定为 `storyboard → lineup → character → scene → prop`。
- **素材理解与高光剪辑**：ffmpeg 抽帧、VLM 画面理解、ASR 人声转写、标签摘要检索，AI 剪辑导演自动挑选精彩时刻生成时间线与字幕。
- **选中即上下文**：点击时间线片段、字幕、叠层、分镜或资产会自动关联到 AgentDock；支持时间点区间引用与输入框 `@` 引用；也可直接在时间线上手动精修（时长、源起点、音量、转场、分割、前移、字幕与动效文字）。
- **决策托盘**：Agent 生成的图片/视频与修改的文本进入托盘，支持预览、查看原文位置、单项或批量 **保留 / 撤销**；你的手动修改直接生效。
- **生产确认卡**：付费生成前展示对象、模型、参数与本地参考估算费用，只有点击 **继续** 才提交计费任务（可在模型配置中关闭）。
- **成片合成与导出**：使用 `ffmpeg` 合成多段画面、简洁字幕（默认透明背景、无衬线字体、轻微描边阴影，不加气泡底板）、文字动效与多路配音配乐混音，导出 MP4 与 SRT 字幕文件，并支持工程包 JSON 导入导出和自定义模板。

## Agent 工具

安装后所有 DSH 会话均可调用以下工具：`creator_project`、`creator_script`、`creator_storyboard`、`creator_asset`、`creator_generate`、`creator_timeline`、`creator_review`、`creator_render`。

安全约定：确认剧本、生产确认卡「继续 / 取消」、决策托盘「保留 / 撤销」均为用户专属操作，Agent 只能引导与说明，不能越权确认付费或代替用户拍板。

## 运行环境与边界

- 媒体处理依赖本机 `ffmpeg` / `ffprobe`（可用 `CREATOR_FFMPEG_PATH` 环境变量或模型配置中的 `ffmpegPath` 指定）。缺失时插件以降级模式启动，界面顶部会给出提示，`/dsh-creator/health` 返回缺失项。
- 图片、视频、ASR、TTS 等付费能力需要你在模型配置中添加对应供应商配置并保证环境变量中存在有效 API Key。
- 长会话上下文预算支持窗口 Token 上限、内联媒体占比限制与超限媒体降级阶梯；URL 形式的远端媒体不计入本地预算。

## 来源

设计理念参考自 QwenPaw Creator（agentscope-ai/QwenPaw，Apache-2.0，Copyright 2025 The QwenPaw Authors）；本插件为面向 DeepSeek Harness 的独立重写，未包含原项目代码，与原项目官方无隶属或背书关系。详见仓库 `NOTICE.md` 与 `docs/MIGRATION.md`。
