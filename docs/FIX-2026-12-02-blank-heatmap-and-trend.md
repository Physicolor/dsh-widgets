# FIX-2026-12-02 — 热力图空白、今日用量停摆、套餐额度趋势两条线异常

三个现象，两个根因。热力图与额度预测的 今日用量 是**同一个 bug**；套餐额度趋势是**另一件事**，
与「号池接管了 Command Code 的全部流量」有关。

记录顺序按证据，不按现象报告顺序。

---

## 1. 现场（2026-12-02 16:32–17:40，本机）

| 现象 | 车主描述 | 实测 |
| --- | --- | --- |
| 热力图 | 缺失 | `/api/widgets-usage-daily` 返回 `available:false`，卡片退回浏览器本地计数（窗口内无历史） |
| 额度预测 今日用量 | 不显示数值 | 同上（同一路由的 `?provider=` 口径） |
| 套餐额度趋势 | 两条套餐线异常 | Sparxie 线 **0 个点**；Physicolor 线停在 11-12 后**成一条平线** |

关键证据：宿主实际返回的是

```
{"available":false,"reason":"Cannot read properties of undefined (reading 'memo')"}
```

**三种口径全都一样**（不带参数、`?provider=commandcode`、`?family=commandcode`）。索引本身是健康的：
同一时刻 `getFilters` 报 7 个 Command Code 组合，`getActivity` 当天 26.3M tokens。

---

## 2. 根因一：方法被从接收者上摘了下来（dsh-widgets）

`src/host/usage-daily.ts` 的 `readAuthoritativeDaily` 里写着

```ts
const readActivity = service.getActivity
```

而 dsh-usage-center 的每一个 `@Remote` 方法都用 `this.memo(...)` 读写自己的缓存
（`src/host/usage-service.ts` 里 18 个方法无一例外）。裸引用丢了 `this`，于是**每一次调用都抛**
`Cannot read properties of undefined (reading 'memo')`，又被同一函数里的 `try/catch` 兜成
`available: false` —— 从客户端看，和「用量中心没装」完全一样。

改前那一版是内联的 `service.getActivity(...)`，所以**只有 `?family=` 这次改写引入了回归**。

### 修法

```ts
const readActivity = (service.getActivity as ActivityReader).bind(service)
```

在调用点写明原因（同一个函数里家族口径与精确 provider 口径都用这个引用）。

### 为什么闸门没拦住

G8 的 fake `usageCenter` 是**对象字面量**，方法不读 `this`，所以「摘方法」在夹具里照样能跑。
夹具已改成 `class FakeUsageCenter`：缓存挂在实例上，每个方法经 `this.memo` 读——不绑定就会在
闸门里直接炸。

---

## 3. 根因二：号池接管后，Command Code 的账目断了三处（dsh-usage-center）

### 3.1 事实

自 **2026-11-18** 起，Command Code 的请求全部经 magpie 号池：

```
provider: 'magpie'    model: 'commandcode/deepseek/deepseek-v4.1-flash'
```

而价格表里只有 `commandcode` / `commandcode2` 作用域的规则。后果：

| 指标 | 实测 |
| --- | --- |
| 号池记录未定价 | **28,847** 条 `estimatedCost: null` |
| 号池记录总 token | 167.4M（2026-11-18 之后全部 CC 流量） |
| 直连记录（11-18 之后） | **0 条** |
| Physicolor 本账期可定价 | 0.45 credits（真实已用 **37.3**）⇒ 曲线被放大 **83 倍** |
| 直连日志最后一天 | 2026-11-12，而账期到 **2026-12-10**（28 天空档） |

### 3.2 车主裁决

> 「兼容 magpie，因为只是将 cc 的套餐交给 magpie 智能路由号池，本质价格仍然一样」

这条裁决可验证，而且**验证通过**：用 Command Code 自己的费率（含峰谷分档）复算 magpie 的
逐请求成本，**328/328 精确吻合**。所以号池不是转售商，是路由器。

### 3.3 三处改动

1. **价格别名**（`analytics/cost.ts` → `poolAliasOf`）
   表里priced 不了的路由，其 model id 若以「表里能定价的 provider」开头，则按该 provider 的内层
   模型定价。三个守卫缺一不可：
   - 上游必须可定价（否则凭空造出价格）；
   - 上游不能是记录自己的路由；
   - **记录自己的路由必须不可定价** —— Command Code 自己的模型名就带厂商斜杠
     （`deepseek/deepseek-v4.1-flash`），先别名会把 CC 流量按 DeepSeek 官方价计费。
   （这一条是被单元测试抓出来的，见 §5。）

2. **家族口径计入号池**（`host/usage-service.ts` → `commandCodeDailyByRoute`）
   号池记录计入 `'*'` 合计（进 pace、进面板），但**不进任何单路由条目**——它没有自己的路由可言。

3. **不得画假线**（`analytics/plan-trend.ts`）
   - 套餐线在「最后一条可定价记录落后时钟超过 `TREND_LOG_LAG_MS`（3 天）」时**不画线**，
     与「本账期没有任何可定价记录」同一条规则。原来会把 20 天没数据的账期画成一条平线
     ——那正是「花完了」的反面。
   - 号池支出通过 `PlanTrendInput.unattributed` 计入**池线**，绝不摊到某个套餐头上
     （否则号池每换一次 Key 就会在某条线上画出一个台阶）。
   - 卡片补 `trend.line.unattributed` 说明，让空图有解释而不是一片空白。

---

## 4. 验证

| 项 | 命令 | 结果 |
| --- | --- | --- |
| dsh-widgets 全闸门 | `node scripts/gates.mjs` | **13/13 PASS** |
| 已部署 bundle × 真实数据 | `.tmp-verify-deployed.mjs` | 三口径全 `available:true`；家族 26,279,266 = 整机（当天全部走号池）；精确口径 0 |
| 价格别名 × 真实索引 | `.tmp-verify-pool-pricing.mjs` | 号池 28,847 条全部定价（67.72 credits）；直连记录保持自己的规则 |
| 趋势模型 × 真实索引 | `.tmp-verify-trend.mjs` | 两条套餐线不再出现平线；池线 51 点 |
| usage-center 单元测试 | `npx vitest run` | **574/576**（2 个失败是既有的 `sidebar-button.spec.ts` CSS 期望，与本次无关） |
| 类型 / lint / 格式 | `tsc --noEmit` / `oxlint` / `prettier --check` | oxlint 0 error；tsc 只剩既有的 `invariant.ts` 一条 |

### 未完成 / 边界

- **宿主进程未重启**：桌面端 `DeepSeek Harness.exe`（PID 54372）启动于 11-29，仍加载旧模块。
  车仔面大王选择手动重开，因此线上路由此刻**仍返回旧错误**。重启后三条现象一并消失。
  复验命令：`node .tmp-verify-deployed.mjs`（在 `plugins/dsh-widgets` 下）。
- **`deepseek-v4.1-flash-fast` 在号池上保持未定价**（267 条）。实测它的费率与普通版不同
  （每 M 单位约 0.78 vs 0.15），而价格表里没有该变体的可信数字。按「不编数」规则留空。
- **套餐级归属无法恢复**：会话记录里没有「哪把 Key 服务了这次请求」，magpie 的 `providerKeyId`
  也没有进索引。因此两条套餐线现在**正确地不画**，池线照常画。要恢复套餐级曲线，需要把
  `providerKeyId` 投影进索引（另一个工程）。
