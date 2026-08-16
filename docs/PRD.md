# dsh-groupx PRD

## 产品承诺

在 DeepSeek Harness 原生设置界面中进入 GroupX 本地协作室，选择一个或多个 Agent、发送任务并查看共享时间线；不要求用户在 DSH 与独立 GroupX 网页之间来回切换。

## 用户与核心任务

- 用户：已经使用 DSH，并希望让 Codex、Claude、Kimi、Grok、Hermes 等本地 CLI 讨论同一个问题的人。
- 核心任务：从 DSH 选择 GroupX Agent，提交一条显式路由消息，确认它已经进入 GroupX Turn 队列。
- 成功指标：DSH Web 不离开当前页面即可读取房间、选择 Agent、发送消息；GroupX 离线时 DSH 仍正常启动并给出恢复说明。

## MVP

- DSH 原生 `Settings → Plugins → GroupX` 页面。
- 通过 Host 侧 loopback 适配器读取 GroupX health/bootstrap。
- 显示 Agent 名册、状态、最近语义事件与 active Turns。
- 发送严格校验的 `clientCommandId/to/content/replyToEventId` 消息。
- GroupX 离线、协议不兼容、超时和写入失败的可恢复状态。

## v1

- SSE durable cursor 代理与实时增量时间线。
- Turn 取消、Agent 重启、上下文用量和手动压缩。
- 在 DSH 中配置 GroupX 名册，但仍由 GroupX 保存其配置。
- 经用户确认后启动 GroupX；只管理插件自己启动的子进程。

## 非目标

- 不复制或 fork GroupX 源码。
- 不把 GroupX SQLite 搬进 DSH Profile。
- 不增加第二套 Agent 权限或审批系统。
- 不把聊天、记忆、工作目录或诊断上传到 Hub Registry。
- 不在插件内安装或更新 Codex、Claude、Kimi、Grok、Hermes。

## 验收

- GroupX 在线时，名册和房间游标可读取，合法消息得到 HTTP 202。
- `from/actor/provenance` 等发送者字段被插件拒绝。
- GroupX 离线或返回未知协议时，插件只显示离线/不兼容，不阻断 DSH Web。
- 目标地址只能是 literal loopback HTTP，不接受凭据、路径、LAN 或公网地址。
- npm 制品不包含 `vendor-reference/GroupX`。

