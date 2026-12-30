# FIX-2026-12-02 (2) — fast 模型价格、三处数值口径、以及数字不实时的真因

接 [FIX-2026-12-02-blank-heatmap-and-trend.md](./FIX-2026-12-02-blank-heatmap-and-trend.md)。
那一轮解决了热力图空白 / 今日用量停摆。这一轮处理车仔面后续的三点：

1. `deepseek-v4.1-flash-fast` 在 Command Code 有公开价格，要检索并**持续更新**价格表；
2. 额度预测的今日用量、热力图的数值、「每个池子」的数值对不上；
3. 有任务在跑、任务完成时要**实时**更新，不要延迟。

以及一个在排查中撞出来的、比三者都严重的问题。

---

## 0. 先说最严重的：一个月的修复从未进入产物

`dsh-usage-center` 的构建链是 `tsc`（转译 + 声明）→ `tsdown`（打包），因为 `@Remote` 是标准
方法装饰器，没有打包器会转译它。但 `src/host/invariant.ts` 里 `ctx.invariants` 一行**不能通过
类型检查**，于是：

```
npm run build
  → build:source = tsc -p tsconfig.json   ← 报 TS2339，exit 1
  → (tsdown 根本没跑)
```

`lib/index.js` 因此停在旧版本。实测：2026-12-02 18:05 时它还是 **11 月 1 日** 的构建，而我上一轮
声称「已部署」的号池定价与趋势修复**一行都不在里面**。

### 根因不是拼写，是两套依赖

```
node_modules/@deepseek-ai/cordis          → _npx/63d4cff4…/node_modules/@deepseek-ai/cordis
node_modules/@deepseek-ai/dsh-invariants  → _npx/7eff65a5…/node_modules/@deepseek-ai/dsh-invariants
```

`dsh-invariants` 的 `declare module '@deepseek-ai/cordis'` 增强写在**它自己那条**实体上，而本程序
看到的是另一条实体，所以 `Context.invariants` 永远不存在。另有 17 个包也在 `_npx/7eff65a5…` 里。

### 处理

- 只把**实际用到的那一个成员**在本地命名（`InvariantContext`），并在注释里写明：真正的修法是合并两套
  实体，那是 360 个包的依赖布局变更，不是这一轮该顺手做的事。
- 结果：`npm run build` 现在完整跑通，`lib/index.js` 才真正包含本轮全部修复。

### 教训

「构建成功」必须以**产物里有标记**为准，不能以命令退出码或「tsdown Build complete」为准。

---

## 1. `deepseek-v4.1-flash-fast` 的价格

### 官方来源

[commandcode.ai/models/deepseek-v4-1-flash-fast](https://commandcode.ai/models/deepseek-v4-1-flash-fast)（2026-12-02 读取）：

| 档位 | 时段 | 输入 $/M | 输出 $/M | 缓存读 $/M |
| --- | --- | --- | --- | --- |
| 非峰 | 17h/天 | 0.16 | 0.58 | 0.02 |
| 峰 | 01–04 & 06–10 UTC，周一至周五 | 0.32 | 1.16 | 0.03 |

### 但网页的峰时缓存读是四舍五入的

用号池**实际计费的 327 条峰时请求**反解（最小二乘，残差 median/p95/min/max 全为 1.0000）：

| 桶 | 反解值 |
| --- | --- |
| 输入 | $0.3200 /M |
| 缓存读 | **$0.0320 /M** |
| 输出 | $1.1600 /M |

三项里两项与网页一致，缓存读网页写 $0.03、实际按 $0.032 计费。**以计费为准**——这正是
`pricing.json` 头部那句「Every amount the panel shows is an estimate」该做的事：估计要贴着真实账单。

### 落表

新增 2 条规则（`commandcode` / `commandcode2` 各一），峰时窗口**复用**表里既有的 Command Code
规则，不重新手打。落表后：

| provider \| model | 记录数 | 已定价 | 未定价 |
| --- | --- | --- | --- |
| magpie \| commandcode/…flash-fast | 476 | **476** | 0 |
| commandcode \| deepseek/…flash-fast | 539 | 539 | 0 |

### 持续更新

价格表是**数据文件**（`storages/usage-center/pricing.json`），不是源码：规则带 `source` /
`sourceType` / `verifiedAt` / `notes` 四个来源字段，改价只需改数据、不需发版，按
`docs/PROVIDERS.md`「Changing a rate」直接改 + 按「重新获取」即可。本轮写入的是
`verifiedAt: 2026-12-02`，`notes` 里记了「峰时缓存读按账单为 0.032，网页四舍五入为 0.03」。

为了让「持续更新」有可执行入口，新增 `npm run verify:pricing`（`scripts/pricing-coverage.mjs`）：

1. **哪些 (provider, model) 组合还没有价格**——按 token 从多到少，带请求数；
2. **哪些费率超过 N 天没复核**（默认 30 天，`--stale-days` 可调）——只警告，因为旧价可能仍然对；
3. **哪些规则在本索引里一条流量都没覆盖**——该清的死规则，也是「规则写的时候路由拼法不同」的信号。

有真实流量的组合仍无价格时 exit 1，可直接挂定时任务或 CI。号池记录走与插件相同的别名解析
（`magpie` + `commandcode/…` → Command Code 的卡），并标 `(via pool alias)`，避免把「上游没价」误判成
「别名没生效」。

本轮据此把 `commandcode` / `commandcode2` 的 V4.1 Flash 规则**从 `fallback` 升级为 `reseller`**：
那条规则自己的注释写着「等 Command Code 发布自己的价目就替换」，现在官网数字与表内完全一致
（$0.15/$0.60/$0.003，峰时 ×2），所以只改来源与 `verifiedAt`，**一个数字都没动**。

> 仍然留空的：`gpt-5.6-luna` / `gpt-5.6-sol` 各 1 条（没有可信价目，按「不编数」原则留空）。
> 报告同时暴露了既有缺口：`workbuddy` 1024M tokens、`opencode-go` 多个模型等 14 个组合无价，
> 那是历史遗留，本轮不动。

---

## 2. 三处数值为什么「对不上」

先给出结论：**不是算错，是三件不同的事，加上一处真缺陷**。

| 卡片 | 读哪份数据 | 回答的问题 |
| --- | --- | --- |
| 热度图 | `usageDaily`（整机口径） | 这台机器今天用了多少 token（所有 provider） |
| 额度预测 / 套餐总览 | `commandCodeDaily`（Command Code 家族口径） | 这个套餐今天用了多少 token |
| 套餐总览的「每个池子」 | `commandCode` 的账户载荷 | 该号池成员的 5h/周/月**配额**占用，单位是 credits |

### 真缺陷：两个「今日」印出两个数

两份都是宿主折算、滞后量相同，但只有整机口径在采集器里被**浏览器本地逐步计数补上当天增量**
（`mergeToday`）。于是任务正在跑、或刚跑完时，同一批流量出现两个数。

修法在 `runtime/live-stats.ts`（两张卡的数字都从这里组装）：家族口径的今天若高于整机口径，压到整机口径；
**只压不抬**——家族本来就可能只是整机的子集（那天还有别的 provider 在跑），而浏览器那份计数是整机口径的，
不能拿来抬高一个子集。三条契约由 `verify-preview-merge.mjs` 固定。

### 不是缺陷：那次看到的 1.28M 差

排查中曾看到「家族 121.52M vs 整机 120.24M」。逐条追踪后确认是**不同调用时刻的快照差**：
索引在持续增长，两次 `getActivity` 之间又折进了 7 条请求。同一时刻实测时两者**完全相等**
（均为 143,533,905）。这类瞬时差不是 bug，但会误导判断——所以它也写进了这里。

---

## 3. 数字不实时：真因找到了

### 现象

- 每轮扫描 **227–290 秒**，而触发周期是 **30 秒** —— 索引几乎一直处于「扫描中」；
- 每轮都重折 **343–344** 个会话；
- 而磁盘上 30 分钟内真正改过的会话只有 **5 个**。

### 根因：跳过判定用了全量指纹

`scan()` 用 `existing.revision === snapshot.revision` 判断是否跳过。但实测（跨一个完整周期对比索引文件）：

- 1,285 个会话里 **941 个 revision 不变、344 个每次都变**；
- 这 344 个的 **size / mtime / 事件数完全没变**；
- 且 344 个**共享同一个新哈希**——末段是**整库指纹**（任一会话增长它就变），不是单会话指纹。

于是跳过判定对这批会话永远不成立，每轮全量重读重折。

### 修法

`SessionIndexEntry` 新增 `logSignature`（= 该会话日志产物自己的 `version:size:mtime`，
也就是 `RawLogRef.token` 已经在算的那个），跳过改为比较**它**。它只在**该会话追加**时变，正是要问的问题。

- 旧条目 `logSignature: null` → 多折一次，之后正常跳过；
- 没有 raw-log 源时回退到 revision（保持原行为，不会退化成每轮全折）。

### 验证

新增 3 条用例（`tests/host/session-indexer.spec.ts`）：

1. revision 每轮都变、日志不变 → **必须跳过**（读次数保持 1）；
2. 日志签名真的变了 → 重新折叠一次；
3. 无 raw-log 源 → 仍按 revision 判定。

### 尚未验证的部分（如实说明）

线上宿主仍是旧进程（PID 41532，17:47 启动），此刻仍报 `folded 344 / 285625ms`。**修复要重启后
才能观测到效果**，我没有把它当成已验证。

---

## 4. 本轮验证

| 项 | 结果 |
| --- | --- |
| dsh-widgets 全闸门 | **13/13 PASS** |
| `verify-preview-merge`（含新增今日一致性用例） | 15 PASS / 1 FAIL |
| usage-center 单元测试 | **577/579** |
| oxlint | 0 warnings, 0 errors |
| 两插件产物含本轮标记 | widgets `hostFamilyToday`×2；usage-center `logSignature`×7，诊断路由 0 |

两处 FAIL 均为**既有**、与本轮无关，且都不在我改动的文件里：

- `verify-preview-merge` 的「环形圆头」用例：`cappedArcInk(1.2, …)` 返回 `c×1.2`，用例期望闭环值。
  `donut.tsx` 的调用点自己做了超额处理，函数契约与用例预期不一致。
- `tests/client/sidebar-button.spec.ts` 两条：CSS 期望 `4px -4px 4px`，实际 `4px 0 4px -4px`。

---

## 5. 需要车仔面做的

**重启桌面端一次**，让两处宿主修改生效：

- `dsh-usage-center` 的扫描跳过修复（数字实时性的根因）；
- `dsh-widgets` 的今日口径对齐 + 上一轮 `?family=` 修复。

重启后可直接观测：`folded` 应从 344 降到个位数、`lastScanMs` 从数十万毫秒降到秒级。
