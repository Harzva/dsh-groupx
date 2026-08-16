# dsh-groupx 架构

```text
DSH Web / GroupX tab
        │ same-origin
        ▼
dsh-groupx Host bridge
  ├─ strict input validation
  ├─ private-field projection
  └─ loopback-only adapter
        │ HTTP 127.0.0.1
        ▼
GroupX Broker
  ├─ REST / SSE
  ├─ SQLite / WAL
  └─ Codex · Claude · Kimi · Grok · Hermes
```

## 决策

1. GroupX 作为外部 Broker 运行。插件不导入 `@susyimes/groupx`，避免 Node 版本、原生 SQLite ABI 和生命周期耦合。
2. 首版使用 GroupX 文档化的 `groupx.runtime/1`、`groupx.bootstrap/0.1`、`/api/health`、`/api/bootstrap`、`/api/messages`。
3. Client 永远只访问 DSH 同源 `/dsh-groupx/api`；GroupX origin 只在 Host 中存在且必须是 literal loopback HTTP。
4. Host 不返回 `cwd`、`runtimeKey` 或未知 health 字段；不记录消息正文。
5. 首版不托管 GroupX 进程。后续若增加启动功能，只能关闭由当前插件启动且持有句柄的进程。

## 兼容边界

- 已研究上游：`susyimes/GroupX@a6e485f0e3ace6f59324db5fb06f032e3e199b87`，包版本 `0.1.13`。
- 上游当前未声明 LICENSE，因此仅做本地参考和公开协议集成。
- DSH 首个验证目标：`0.1.0-rc.6`。
- GroupX 首个验证范围：`>=0.1.13 <0.2.0`；运行时以协议字段为最终门。

