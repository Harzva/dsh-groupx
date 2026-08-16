# dsh-groupx Roadmap

目标：把 GroupX 的透明多 Agent 协作能力作为原生插件接入 DeepSeek Harness，并保持本地、可恢复、可升级的边界。

## 规则

- `[x]` 只表示已有代码与测试证据。
- 上游无许可证期间，不复制、修改或重新发布 GroupX 源码。
- 所有写操作只经 DSH 同源 Host API，并由 GroupX Broker 分配 actor provenance。
- GroupX 离线或不兼容不得阻断 DSH Web。

## M0：边界与本地参考

- [x] 拉取 GroupX 本地参考副本并记录精确提交。
  - 证据：`vendor-reference/GroupX` 对应 `a6e485f0e3ace6f59324db5fb06f032e3e199b87`；参考树不保留 `.git`，并由 `.gitignore` 阻止进入 dsh-groupx 仓库。
- [x] 冻结无许可证时的接口集成策略。
  - 证据：`docs/REFERENCE.md` 与 `docs/ARCHITECTURE.md`。
- [x] 定义 DSH、Host bridge 与 GroupX Broker 三层边界。
  - 证据：`docs/PRD.md` 与 `docs/ARCHITECTURE.md`。

## M1：原生只读与消息纵切片

- [x] 创建 DSH bundle、Host route 与原生 Settings tab。
  - 证据：`pnpm check` 6/6；`pnpm run verify:dsh-offline` 在真实 DSH `0.1.0-rc.6` 隔离 Profile 中返回 Web 200、GroupX 离线桥 503、Client Module 200，且未触碰用户 Profile。
- [x] 只允许 literal loopback GroupX origin。
  - 证据：合同测试允许 `127.0.0.1`/`::1`，拒绝 localhost、LAN、公网、HTTPS、凭据和路径。
- [x] 读取 health/bootstrap 并过滤 `cwd`、`runtimeKey` 等私有字段。
  - 证据：协议夹具通过 `groupx.runtime/1` 与 `groupx.bootstrap/0.1`，投影中不含 `cwd` 与 `runtimeKey`。
- [x] 从 DSH UI 选择 Agent 并提交严格消息合同。
  - 证据：本地 HTTP 夹具收到精确 `clientCommandId/to/content` 并返回 HTTP 202 queued Turn；Client 仅调用 DSH 同源 route。
- [x] 拒绝 `from/actor/provenance` 和未知字段。
  - 证据：合同测试拒绝 sender spoofing、非法 actor ID、重复 targets 与未知字段。
- [ ] 在真实 DSH `0.1.0-rc.6` 与真实 GroupX `0.1.13` 中完成浏览器端到端验证。
  - 当前阻断：本机只有 Node `v25.2.0`，GroupX `0.1.13` 要求 `>=24.14.1 <25`，且尚未安装 `groupx` 命令；不以不兼容运行时伪造 E2E。汇总见 `evidence/m1-local-contract-2026-08-16.json`。

## M2：实时协作

- [ ] 代理 SSE durable cursor，支持断线续传与事件去重。
- [ ] 显示 reasoning/tool progress，但不把它们混入聊天正文。
- [ ] 支持 Turn 取消、Agent 重启、上下文用量与手动压缩。
- [ ] GroupX 离线后自动恢复读取，不自动重放消息。

## M3：生命周期与发布

- [ ] 用户确认后启动 GroupX，并只关闭插件自己启动的进程。
- [ ] 建立 DSH current/previous 与 GroupX current/previous 兼容矩阵。
- [ ] 发布预构建 npm bundle 和签名 `.tgz`。
- [ ] 上游补充许可证后重新评估可选依赖或更深集成；许可证未明确前保持 HTTP 边界。
