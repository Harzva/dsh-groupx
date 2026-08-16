# dsh-groupx

`dsh-groupx` 是 DeepSeek Harness 的原生 GroupX 房间插件。它让用户在 DSH Web 的 `Settings → Plugins → GroupX` 中查看本地 Agent 名册、最近时间线，并把消息定向发送给一个或多个 GroupX Agent。

## 边界

- DSH 是入口与宿主。
- GroupX 是本地多 Agent Broker，继续拥有会话、SQLite、记忆和 CLI Adapter。
- 插件只连接 literal loopback HTTP，默认 `http://127.0.0.1:4310`。
- 插件不包含 GroupX 源码，不上传聊天，不接管 CLI 全局配置。

## 当前纵切片

- 原生 DSH Settings tab。
- GroupX health/bootstrap 读取。
- Agent 名册、状态、最近语义事件与 active Turn 摘要。
- 严格校验的多 Agent 消息发送。
- 离线、超时、协议不兼容和写入失败状态。

## 本地运行

GroupX 需要 Node `>=24.14.1 <25`，并至少配置一个可工作的本地 Agent CLI：

```powershell
npm i -g @susyimes/groupx
groupx start --no-open
```

构建插件：

```powershell
pnpm install
pnpm check
pnpm run pack:dsh
```

把生成的 `.tgz` 安装到 DSH Web Profile：

```powershell
dsh plugin --profile web add ./artifacts/harness-flow-dsh-groupx-0.1.0-alpha.0.tgz
dsh web
```

如果 GroupX 使用其他 loopback 端口，在启动 DSH 前设置 `DSH_GROUPX_ORIGIN`，例如 `http://127.0.0.1:5000`。LAN、公网、路径、凭据和 HTTPS 地址会被拒绝。

## 上游与许可证

本地研究基于 [susyimes/GroupX](https://github.com/susyimes/GroupX) 提交 `a6e485f0e3ace6f59324db5fb06f032e3e199b87`。截至 2026-08-16，上游没有声明许可证，因此参考树只留在本机且不进入本项目 Git/npm 制品；本插件通过公开 REST 合同独立实现。

路线图见 [ROADMAP.md](./ROADMAP.md)，产品与架构边界见 [docs/PRD.md](./docs/PRD.md) 和 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。

