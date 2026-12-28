# 从 QwenPaw Creator 迁移到 DeepSeek Harness 的架构对照

本项目不是把 QwenPaw Creator 的 Python FastAPI 服务和 iframe 前端打包塞入 DSH，而是按照 DSH 原生扩展模型对创作平台做的完整重写。

| 维度 | QwenPaw Creator（原形态） | dsh-creator（本插件） |
|---|---|---|
| Agent 大脑 | 自带 Python `file_agent_runtime` 驱动循环、独立模型上下文压缩与 session 管理 | 复用 DSH 宿主 Agent 工具调用与 `ctx.llm.stream`；工作台内 AgentDock 使用同一套 `CreatorService` 执行多轮工具调用 |
| 专业 Specialist | 独立子代理运行时 + system 提示词文件 | 统一收敛到原生工具契约（`creator_script`、`creator_storyboard`、`creator_asset`、`creator_timeline`）与导演系统提示词；按需执行、上下文预算受控 |
| 后端形态 | 独立 Python 后端进程、Supervisord、Docker、独立路由 `/api/qwenpaw-creator/*` | 纯 Node.js ESM 模块，通过 `ctx.webServer.register` 挂载在 DSH 自带 WebServer 上（`/dsh-creator/*`），认证由 DSH Connection Peer 承担 |
| 前端形态 | 独立 Vite React 应用、iframe/独立端口、自有主题和 locale store | DSH Client 模块（`window.__ModuleLoader__.load`），注册原生 `sidebar.panellist` 图标与 `main` 面板，使用 `--dsw-alias-*` 主题令牌与 `ctx.locale` |
| 数据持久化 | 文件存储 + 事务日志 + jq 转换 + 快照恢复 | `CreatorStore` 原子 JSON 快照 + 项目媒体仓库目录（位于 `~/.dsh/creator` 或 `dataDir`），无需 jq |
| 剧本确认门禁 | `production_stage.py` + 版本绑定 | `requireScriptConfirmation` + `scriptVersion` / `confirmedScriptVersion` 绑定，改剧本稿自动暂停，分镜说明改动不影响确认 |
| 手动重做暂停 | `manual_regeneration_hold.py` | `_pauseDownstreamOfShot` 标记后续分镜与时间线/合成节点为暂停，`continueProduction` 清除 hold 并在提交时重读最新提示词与参考图 |
| R2V 引用合同 | 固定顺序 storyboard → lineup → character → scene → prop | `orderedShotReferenceAssets` 按同一桶顺序去重保序；提交前 `validateVideoRequest` 校验模式/时长/分辨率/画幅/参考图数量 |
| 审阅托盘 | `review.py` / `review_admission.py` | 轻量 `reviews` 表 + 逆操作补丁（`undoPatch`），媒体保留/撤销、文本前后对比、批量保留/撤销、定位跳转；手动修改免审 |
| 生产确认与价格 | 付费前确认卡 + 本地价格表 | `confirmations` 卡 + `pricing.js` 参考单价表，确认权仅在 UI 人类用户，Agent 工具返回确认卡信息并停止重复提交 |
| 上下文预算 | `CREATOR_MODEL_CONTEXT_TOKENS`、`media_clamp_ratio`、媒体降级阶梯 | `applyContextBudget` 实现 `min(4096, 5%)` 回复预留、媒体占比钳制与降级阶梯、历史轮次压缩，支持窗口 Token 配置 |
| 本地媒体与合成 | Python 调用 ffmpeg / jq | Node 原生 `spawn` 调用 `ffmpeg` / `ffprobe`，分段归一化（缩放填充/帧率/淡入淡出）→ 拼接 → ASS 简洁字幕 + 文字动效叠层 + 多路音频混音，支持取消与进度上报 |
| 健康检查 | `GET /api/qwenpaw-creator/health` | `GET /dsh-creator/health` + UI 顶部降级提示 |
