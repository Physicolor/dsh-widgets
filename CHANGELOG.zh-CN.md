# 变更日志

[`dsh-widgets`](https://github.com/Physicolor/dsh-widgets) 的全部重要变更，最新在前。功能发布记为 minor 版本号递增，纯修复发布记为 patch 递增；只 bump 过版本号、从未真正发布的版本不单独列出——它的改动并入真正发布它的那一版。

各类细节分别放在哪里：

| 层级 | 回答什么 | 位置 |
| --- | --- | --- |
| README | 插件是什么、如何安装、当前版本一览 | [`README.md`](README.md) · [`README.zh-CN.md`](README.zh-CN.md) |
| 本文件 | 每一次发布，逐条列出，并附每项改动背后的实测数据 | [`CHANGELOG.md`](CHANGELOG.md) · [`CHANGELOG.zh-CN.md`](CHANGELOG.zh-CN.md) |
| GitHub Releases | 同一条目作为 release notes，锚定到发布它的那次提交（tag） | 仓库 → Releases |
| `docs/` | 原始证据：CDP 探针脚本、截图、JSON 凭证、逐次事故的修复记录 | [`docs/`](docs/) |

## v1.9.6

- 增加 0.4.0-rc.2/0.4.1-alpha.1 的兼容区间，通过 keyed ChatNodeStore 转换实际提交的消息、工具和记录的时间，使用稳定空值与记忆化转换，避免循环渲染。独立用量支持两种未缓存输入字段名，每个已提交步骤仅计一次；不代表提供方失败尝试的账单。
- 真实隔离 0.3/0.4 预发布宿主验证摘要联动、长对话、流式及精确增量统计；未知 0.4 样式保持原生。
- 日程变动从 Remote 根服务订阅，暂停和结束的任务不算 active；实际目录变化驱动刷新。


- 摘要开合时，组件区平滑上下移动。连续模式立即点亮光标下的卡片，并在空闲时逐张准备图层。对话轨迹在支持的浏览器中改用平移和缩放。
- 在「外观与布局 → 与宿主界面」增加「优化长对话排版」。仅匹配已验证的宿主样式时生效，关闭后恢复。详见[实测方法和结果](docs/FIX-2026-12-26-motion.md)。

- 在 Harness 0.3 中，原生会话摘要位于组件上方。两个开关独立，共用一次右侧占位。展开长列表时，摘要和卡片可分别滚动。拖动正文宽度时优先保留阅读宽度。
- 波峰放大使用一次动画帧回调更新位置，保留实时和分档模式。摘要高度改变时，静止指针下的卡片也会接过波峰。修复末行未满时放错卡片、关闭「仅完整卡片」后整栏消失、右侧文件栏收起后首次悬浮无反应的问题。
- 移除一条让设备图表插入触发全页样式计算的旧版定位规则，改用两个 CSS 锚点逐级回退。并发硬件请求共用一次采样，缓存从采样完成后算一秒。
- 用量柱状图按每列的可用宽度分配柱宽和留白，日期行单独占位。修复数字时钟边缘裁切和设置导航的双图标。
- 切换会话时清除旧会话的整段统计并丢弃晚到响应。单独安装工具调用卡也能获取完整计数。压缩记录缺少时间时仍显示可用数字。
- 补齐独立组件包需要的导出、注册校验、卸载清理与延迟恢复。新增[独立示例](examples/steps-per-turn/)和[隔离复测脚本](scripts/probe-rail-session.cjs)。

<details>
<summary>开发记录 · 已被上述上下布局取代的早期互斥方案</summary>


> DSH `0.3.0-rc.1` 新增了「显示会话面板」：一张 300–360px 的卡片停靠在会话帧的末端，
> 通过 `--dsh-chat-end-reserve` 预留 348px，并画在 Chat 帧**内部**
> （`conversation.chat.aside` 层，z-index 9）。那条 reserve 正好就是面板自己的占地，
> 普通窗口旁边根本剩不下能放组件栏的空隙；而面板又画在组件栏 body 级 fixed 层之下，
> 所以组件栏盖住面板、面板行的悬浮卡反过来盖住组件。

- 两边改成**按状态轮换，不做测量**：组件栏打开期间（`body.dsx-stats-active`）官方会话面板
  保持不可见（`body.dsx-stats-active [data-session-panel] { visibility: hidden }`）；
  组件栏一关就把末端交还，面板回来。面板自己的开关与持久状态一律不动；用 `visibility`
  而不是 `display`，面板的盒仍然可测。
- 组件栏开着时按面板自己的按钮，现在会**把末端交还**，而不是去翻一个谁也看不见的开关：
  捕获阶段的点击先收起组件栏，面板（本来已 dock，或由这次点击打开）随即显示并保持；
  面板本来就是开的时候，这次点击被吞掉，避免把它关掉。
- 早先试过每帧测量「正文到面板的空隙」让组件栏停在面板左边。这个空隙在普通窗口下约等于 0，
  于是两边按帧互抢：面板冒出来几秒、下一次测量又把它藏回去，而接管的额外 padding 还把
  面板的锚点往左挤到了正文上。这条路径已删除。
- `scripts/probe-official-panel-coexist.cjs` 保留现场测量脚本和它的限制记录
  （第二个浏览器客户端能连上，但打不开会话）。
- 已验证：`tsc --noEmit`、`probe:geometry:offline`（14/14）、`npm run build`；实机在桌面窗口上
  组件栏完整打开、面板不再闪出，组件栏打开期间面板不出现。

</details>

### 合并未发布的 1.9.5 — 承认 0.3 这一线，而不是被它拒绝

> DSH `0.3.0-rc.1` 以 `incompatible-version` 拒绝了本 bundle：插件没有声明 `engines.dsh`，于是每个
> `@deepseek-ai/dsh-*` peer 范围都必须匹配，而 `@deepseek-ai/dsh-client-ui-primitives` 与
> `-ui-slots` 只到 `^0.2.0-rc.1`，0.3 客户端发的却是 `0.3.0-rc.1`。插件根本没被要求加载——
> 它的 row 直接没有被组合。

- 两个 client 包的 `peerDependencies` 现在也接受 `^0.3.0-rc.1`，并新增 `engines.dsh`
  （`>=0.1.0-rc.6 <0.4.0-0`）声明支持线，避免以后某个 `0.3.x` 再被 peer 范围挡下。
- 已按该版本自带的升级指南（`v0.2.2-rc.5` … `v0.3.0-alpha.1`）审计：客户端没有使用 React 19
  移除的 API（无 `ReactDOM.render`、`findDOMNode`、`defaultProps`、字符串 ref）；client 包按包根
  import——0.3 的模块表仍提供这种写法；注册的 slot 也没有被指南改名（`settings.general.item`
  的新增贡献仍受支持）。宿主半使用的 `sessionPersistence`/`webServer`/`credentials` 在 0.3 仍在挂载。
- 重启后仍需实机确认（要用到新客户端）：`0.2.3-alpha.2` 引入的 `[data-slot-item]`/factory 根元素
  多了一层 `display: contents` 父节点，`conversation.composer.dock` 上唯一一条直接子元素选择器
  （`primitives.module.css:268`）可能改为命中该行根；另外 devDependencies 仍按 React 18 的声明
  做类型检查，而运行时是 React 19。这两项属于渲染层检查，不阻塞加载。

### 合并未发布的 1.9.4 — 整段日志通道改读宿主真正持有的那份日志

> v1.9.3 把「上下文压缩」「缓存趋势」的折算搬到了宿主，但那条路由读的是
> `ctx.get('sessions').get(id).events`。当前宿主里这个服务是 SessionRegistry：`get(id)`
> 只对**本进程内存中**的会话作答，而 `Session` 的日志访问器是 `snapshotEvents()`，根本没有
> `events` 属性。2026-12-12 实测：所有 `/api/widgets-cache-turns?session=…` 探测都返回
> `session-not-loaded`（连屏幕上正在开的那个会话也是），而两个被探测会话的落盘日志里分别有
> **3** 次和 **4** 次压缩。于是每张卡都退回自己「已加载窗口」的折算，只印出真实次数的一小部分
> ——正是这条通道本来要终结的那个问题。不是卡片的数字算错，是通道从上线那天起就没通过。

### 修复 — 「上下文压缩」「工具调用」按落盘日志计数，与浏览器加载了多少无关

- `host/session-cache.ts` 改走 `ctx.get('sessionPersistence')`（`/export` 用的同一个服务）：
  `open(id, 'read')` → 每次 `read(offset, 2500)` → `close()`。它从 seq 0 返回连续且已校验的
  日志，不论浏览器是否翻过页，也从不取得写所有权。
- 折算结果落进一份**持久账本**（`$DSH_HOME/dsh-widgets-session-fold.json`，tmp+rename 原子写，
  400 个会话 LRU），按会话与已读到的 seq 记录：一次压缩只要落过盘，就跨刷新、跨重启、跨
  「只加载了尾部」永远算数。`stat()` 报告日志未变（`eventCount` 或 `revision` 相同）时直接用
  账本作答、不解码任何东西；否则只读新增的尾部。晚到的 `compaction/summary` 仍会补上它那次
  压缩的数字（次数本来就对，只是两个求和要动）。
- 整段日志的**工具折算**搭同一趟车：`tool/call` 计调用与去重工具名，`tool/result` 计失败，
  作为 `tools` 随载荷下发，由 `runtime/live-stats.ts` 优先采用。`slowest` / `running` 有意
  留在已加载窗口——它们描述的是"此刻正在发生"。
- 旧宿主的 `sessions` 回退路径保留，但改成读 Session 真正的访问器（`snapshotEvents()`，或
  `events` 函数），不再读一个不存在的属性。
- 对真实落盘日志的离线验证：`recorded-session` 折出 **3** 次压缩（655,837 tokens / 2,767 项）、
  **2,158** 次工具调用 / **33** 个工具名 / **41** 次失败、139 轮；`recorded-session` 折出
  **4** 次压缩（2,502,307 tokens / 1,493 项）。第二次轮询：**0** 次读日志；新压缩落盘后：从
  上次 `lastSeq` 起只读一次。
- G8 现在用 `sessionPersistence` fixture（真实契约）驱动这条路由，同时保留一个返回空 `.events`
  的旧 `sessions` 假实现——当前宿主真实暴露的就是这个形状，任何人改回去都会让门禁失败，而不是
  像 v1.9.3 那样在真实故障期间保持全绿。门禁同时钉住工具折算与载荷的 `source`。
- 有意不改：轨迹 / 轨迹统计仍是窗口化的实时条带，不是累计记录——它属于同一类"只有已加载窗口"，
  但那张卡讲的是当下的节奏，整段会话的节拍列表反而是错的形状。会话概览 / tokens / 成本本来就读
  宿主持久化的投影（`sessionStats`、`tokenUsage`），从来不受加载窗口影响。

## v1.9.3 — 两张卡改读整段日志，一个套餐的 token 找回自己的池

> `recorded-session` 一共压缩过两次（seq 2547 与 5017）。在宿主侧折算日志的 dsh-context 读到
> **2**，而「上下文压缩」卡片印出 **0**：客户端对话是分页的（`PAGE_MESSAGES = 50`，那个会话已加载
> 的尾页从 seq 6745 起），所以对 `useChat().legacy.nodes` 的折算两个检查点一个都看不到。同一会话里
> 「额度预测」的 今日用量 也冻住了：2026-11-18 起每一次 Command Code 请求都记成 `provider: 'magpie'`、
> 模型 `commandcode/…`，它原来的 `provider=commandcode` 作用域什么都没匹配到。2026-11-23 在本机
> 索引上实测：精确 provider 作用域最新一行停在 2026-11-12（当天根本没有行），而同一天的 Command Code
> **家族**合计 217.1M tokens。

### 修复——上下文压缩统计每一次折叠，而不只是已加载的那一页

- `host/session-cache.ts` 改为在会话存储的**全量**日志上折算已落地的自动压缩，并与每轮缓存行一起下发
  （`compactions`）。定义沿用客户端自己的那一套：每次自动压缩算一个已落地检查点（`compact-checkpoint`，
  或更早的 `{ kind: 'plugin', plugin: 'compact' }` 写法），`reclaimed`/`items` 取自对应的
  `compaction/summary`，手动 `/compact` 排除在外——它的检查点带着命令身份，命令卡片已经报过它。
- `families/session/adapter.ts` 同时声明两个读者（`consumerWidgets: ['cache-trend', 'context']`），
  只放压缩卡片的组件栏同样会拉这份折算。拉取节奏不变（挂载 + 回合结束 + 15 秒兜底）。
- `runtime/live-stats.ts` 优先用宿主折算；旧宿主（`available: false`）或本进程未持有的会话仍回落到
  已加载窗口的折算。`normalizeCompactions` 守住线缆值：卡片绝不能印出一行说不清发生时间的记录。
- 对真实会话日志离线验证：2 次折叠、回收 **547,483** tokens、折叠 **1,194** 项——而客户端当时已加载
  的那一页折算结果是 0。
- G8 现在用同时包含两种检查点写法与一次手动压缩的夹具钉住这些数字，G11 钉住「任一卡片单独安装即可
  启动该数据源」。

### 修复——额度预测的 今日用量 跟着套餐走，包含号池

- `/api/widgets-usage-daily` 新增 `?family=commandcode`：从 usage-center 的筛选词表里找出该套餐的
  (provider, model) 组合——直连的 `commandcode*` 路由，以及模型 id 以 `commandcode/` 开头的号池路由
  ——再把它们各自的按日表相加。`?provider=<route>` 行为不变，整机口径（用量日历读的那份）也不受影响。
- `families/cc/adapter.ts` 改请求家族口径，同时仍带上 `provider=commandcode`：不认识 `family` 的旧宿主
  保持原有行为（看不见号池，但作用域仍然正确），不会掉到整机口径上去。
- 对本机索引离线实测：家族口径给出当天 217,084,593 个 Command Code tokens（7 个组合，混入的其他套餐
  token 为 0），而精确 provider 作用域当天没有行。G8 用「外部套餐同一天另有 9,999 tokens」的夹具断言
  了合计值与排除项。

### 修复——`?family=` 上线后每个口径都答 `available: false`（热力图与 今日用量 一起变空）

> 2026-12-02 实机：`/api/widgets-usage-daily`（不带参数）、`?provider=commandcode`、
> `?family=commandcode` 三种请求**全部**返回 `{"available":false,"reason":"Cannot read properties
> of undefined (reading 'memo')"}`。热力图两张卡片因此退回浏览器本地计数（窗口里没有历史），
> 额度预测的 今日用量 停在最后一次好值上。索引本身是健康的：同一时刻 `getFilters` 报 7 个
> Command Code 组合，`getActivity` 当天 26.3M tokens。

- 根因是把方法**从接收者上摘了下来**：`readAuthoritativeDaily` 里写成
  `const readActivity = service.getActivity`，而 dsh-usage-center 的 `@Remote` 方法全都用
  `this.memo(...)` 读写自己的缓存。裸引用丢了 `this`，于是每一次调用都抛 `reading 'memo'`，
  被同一个 `try/catch` 兜成 `available: false`——看起来像「用量中心没装」。改前那一版是内联的
  `service.getActivity(...)`，所以只有这次改写引入了回归。
- 修法是 `.bind(service)` 一行，并在原位写明原因（同一个函数里两个作用域都用这个引用）。
- G8 的 fake `usageCenter` 原来是对象字面量、方法不读 `this`，所以**闸门在真实故障期间一直是绿的**。
  现已改成 `class FakeUsageCenter`，缓存放在实例上、每个方法都经 `this.memo` 读——不绑定就会在
  闸门里直接炸，而不是只在车主机器上炸。
- 对**已部署的** `lib/index.js` 用真实数据复验：整机 26,279,266 / 家族 26,279,266（当天全部流量都走
  号池）/ 精确 `provider=commandcode` 为 0；`refresh=1` 同样可用。修前这三种请求全是 `available:false`。

### 修复——热度图与额度预测的「今日」印出两个数

> 车仔面 2026-12-02：「额度预测这里的今日用量的数值和热力图里面的数值，每个池子的数值也对不上」。
> 两张卡印的是**同一批流量**，却是两个数。

- 两张卡读两份宿主折算：热度图读整机口径，额度预测/套餐总览读 Command Code 家族口径。两份都以用量中心
  的扫描为准，因此**都会滞后同样多**；但只有整机口径在采集器里被浏览器本地逐步计数补上当天增量
  （`mergeToday`），家族口径没有。于是每次任务正在跑、刚跑完的那段时间，同一个「今日」出现两个数。
- 修法放在 `runtime/live-stats.ts`——两张卡的数字都从这里组装：家族口径的今天若**高于**整机口径，
  就压到整机口径。只压不抬：家族本来就可能只是整机的一个子集（那天还有别的 provider 在跑），
  浏览器那份计数是整机口径的，不能拿它去抬高一个子集。
- `verify-preview-merge.mjs` 新增用例钉住三条契约：家族超前则对齐整机、家族偏小则不动、家族缺失仍为
  `null`（卡片印 `—` 而不是 `0`）。

## v1.9.2 — 组件市场在「内容高度」宿主里不再塌成空白

> DS Bot 0.3.5 把 DSH 的 `settings.section` 挂进它自己的设置页：外壳是 `.bt-dsh-section`，一个
> **高度 auto** 的块，于是我们 `height: 100%` 的页面根节点拿不到确定高度。组件市场的两层都是
> `position: absolute; inset: 0`（左右推拉动画要求两层堆叠），因此 `.dsx-mkt` **自身没有内容
> 高度**——它完全靠父级 flex 拉伸得到高度。2026-11-13 在 1600x1000 实测，只改一个变量：
> 内容高度宿主里 `.dsx-mkt` 为 **0px**（tab 栏可见，搜索框与所有卡片被 `overflow: hidden` 裁掉，
> 也就是车主说的「组件市场不显示内容」），官方设置弹窗里 585px，加下限后 360px。

### 修复——市场盒子给一个可读下限

- `styles/market.module.css` 把 `.dsx-mkt` 的 `min-height` 由 `0` 改为 `360px`，原因写在原位。
  会拉伸的宿主（官方设置弹窗、组件栏的加号面板）解析高度远高于它，那两处布局一点没动；按内容
  测量高度的宿主现在能看到搜索框与列表，超出部分在盒子内滚动。
- 这是老问题，不是 1.9.1 引入的：推拉动画上线后市场就只有绝对定位层，任何这种宿主都会让该 tab
  空白；在 DS Bot 的设置页出现之前，只测过 DSH 自己的设置弹窗。
- v1.9.1 的抽屉 portal（`rail/rail-view.tsx`）与此无关：两种宿主里组件栏都锚在视口上。

## v1.9.1 —— 组件栏重新锚回窗口

> DSH 0.2.2 给会话的输入区 seat 加了 `will-change: transform`，于是那张卡片成了 **`position: fixed`
> 后代的包含块**；而组件栏注册在 `conversation.input.overlay` 里，正好就是那张卡片内部。车主
> 2026-11-12 的截图和这套盒子算术完全对得上：组件栏和置顶摘要一起落进输入条，正文却仍按一条
> 已经不存在的右栏留白。1600x1000 同一页面、只动一个变量：rail 盒子 `[673, 912, 460, 93]` →
> `[1140, 44, 460, 956]`。

### 修复 —— 抽屉挂到 `<body>` 上，不再待在输入卡片里

- `rail/rail-view.tsx` 把抽屉（rail + 放大层 + 缩放层）portal 到 `<body>` 上一个 `display: contents`
  宿主（`drawerLayerHost`）。`position: fixed` 重新对窗口生效，而注册位置仍是
  `conversation.input.overlay`：绘制顺序不变，因为抽屉自身不带 `z-index` —— 置顶摘要卡片（8）、
  会话头（21）、右侧面板（40）照旧压在它上面。
- 用 portal 而不是 `appendChild`：React 18 把事件委托挂在 root 容器上，被挪走的 React 节点会丢掉
  全部 handler（放大波与折叠都靠 `onMouseEnter`/`onMouseMove`）。宿主每个文档只建一次，切会话
  不会堆出多个。
- 置顶摘要从来不是第二个 bug：它的 `right` 由 `rail.getBoundingClientRect()` 反推
  （`dsh-pinned-summary` 的 `card.js`），所以跟着偏了同一个 477px，也随 rail 一起回来。
- `scripts/verify-rail-anchor.cjs` —— 长期断言：宿主只有一个、抽屉确实挂在里面、rail 右沿与底边
  贴视口、栏宽没被压、toggle 仍能触发 React。`PASSED 10/10`。
- 同一个坑没有在这里修：其他把 fixed 浮层放进 `conversation.input.overlay` 的插件仍在同一个包含块里。

### 修复 —— 热力图预览改成真实的一周

- `widgets/heatmap` 的 `previewStats` 原先用取模算术生成，出来是棋盘格（车主原话「一格深一格浅」）。
  现在改为哈希抖动的真实一周：周末接近空、近期更重、日间抖动约 2.6 倍。这份数据就是组件市场与
  gallery 预览展示的数据，因此两处一起变；`docs/architecture/baseline/render-snapshot.json` 已重建
  （346 次渲染），13 条 gate 全绿。

## v1.9.0 — 展开方式多了「左右平移」，卡片也从「瞬变」改成「会动」

> 「逐个落入」之所以看起来像**锚在整个窗口的某个绝对位置上**，是因为它把整栏的缩放映射逐张复制给了卡片：卡片的纵向起点偏移是 `(1 − 起始缩放) × 卡片到锚点的距离`，默认 88% 即 **12%** —— 离栏顶 700px 的卡片就从 **84px 高处**落下，越靠下掉得越高。这是对整块映射的忠实复制，但作为组件区的动画是错的那种忠实。第三条路径 `'slide'` 保留级联的全部机制（共享时间轴、rank 阶梯、反转续播、可见带过滤），只留下一根通道：每张卡只做 `translateX`，不缩放、不读锚点、纵向偏移恒为 0。

### 新增 —— `openShape: 'slide'`（新的默认）

- `deck-cascade.ts` 新增 `CascadePath`（`'drop'` = 原来的两条通道，`'slide'` = 只平移）。`planCascade` 接受 `path`，`'slide'` 下**不做 `deck.getBoundingClientRect()`** —— 那是一次强制布局，而它得到的 `vx`/`vy` 正是这条路径用不到的数；`foldTransformAt` 在 `'slide'` 下返回 `translate(x, 0)`，不写 `scale()`。
- 设置 → 组件 → 外观与布局 → **展开方式** 三选一，默认改为「左右平移」；已存的偏好不受影响（`normalizePrefs` 照旧保留合法的旧值），想回旧观感就在那一行切回「逐个落入」。
- 设置瓦片：`'slide'` 下不再借它的 `transform-origin`（纯平移与原点无关），只借 `transition`。
- 关键帧采样：一条单调通道用 **32** 个样本，对连续曲线的最大偏差 **0.187px**（两条通道的旧路径仍是 48 样本 / **0.133px**）。没有因为"能少采样"而牺牲那条断言——两者都固定在四分之一像素以内。

### 修正 —— 锚点到底在哪：文档一直写错

`deck-cascade.ts` 的头部注释、以及两份 README，都还写着锚点是「视口自身的右上角，1578px 0px」。实际从 2026-10-08 起 `rail-view.tsx` 给抽屉写的是 `transform-origin: right var(--dsx-rail-top, 0px)`，即**组件栏自身的右上角**（距窗口顶约 44px）。三处文档已改，并把逐卡纵向偏移的公式写进了注释——**这个公式正是「看起来锚在窗口绝对坐标上」的来源**，不是锚点读错了。

### 闸门 —— G13 加了第三条路径

`scripts/verify-deck-cascade-unit.mjs` 新增 J 段：每张卡起点恰好等于一个行程、任意时刻 `y` 恒为 0、没有任何样本带 `scale()`、打开端 `x` 为 0、`x` 单向单调、`'drop'` 路径的纵向分量仍然存在（两条路径确实分开），以及 32 样本的曲线误差。

**还没做的**：实机 A/B（同一会话、同一次开合，对比 `'slide'` 与 `'drop'` 的 rAF 帧间隔与 Long Animation Frame）尚未跑，因此这一版只声称**结构性收益**——少一次强制布局、少每卡一次 `transform-origin` 写入、无缩放导致的重新栅格化——不声称一个实测的帧率数字。

### 新增 —— 数据动效：卡片会「动」，不再「重画」

> 此前每个图表都是**重画**：环图从 40% 直接跳到 92%，泳道色块一出现就是终宽，缓存趋势的折线整条换形——而那张卡只有一轮时，还在本该显示数据的位置印一句「等待更多轮次」。车主 2026-11-12 的反馈把两半都点到了：「现在 dsh-widgets 的所有组件在组件内部都没有平滑的动画效果，都是直接瞬间改变状态」，以及「百分比数字放在左下角……等到轮次增加后，百分比数字平滑向上移动，同时图表自然出现」。这一版补上动效层，并重做那个首轮状态。

- `render/motion.ts` —— CSS 给不了的两件原语：`useTweenNumbers`（给唯一没有可动画 CSS 属性的图表——折线——逐帧缓动采样，`null` 缺口仍然是缺口）与 `useEnteringTail`（返回「本次渲染比上一次新到」的起始下标，让新进泳道色块生长进来、已画的那些平滑滑动）。
- `card.module.css` —— 一个只走合成器的数据动效块：`dsx-arc`（环图 / 头部环的 `stroke-dasharray`，只动墨量）、`dsx-bar`（`bars` / `barsV` 的高度）、`dsx-seg`（占比条各段宽度）、`dsx-lane-seg`（`left` / `width` / `opacity`——时长模式下这个滑动本身就是数据）、`dsx-heat-cell`、`dsx-quota-cell`，外加三条一次性规则：`dsx-lane-seg-enter`、`dsx-chart-enter`、`dsx-figure-move`。
- **按构造就不会在挂载时重播**：CSS 过渡只在属性**变化**时发生，而那两条会在插入时启动的规则只由卡片内的真实变化挂上、绝不在挂载时挂上——所以悬停放大层重建卡片不会重播动画（`dsx-figure-drop` 早就记过这个坑）。
- `headAfter.dock: 'bottom'`（新契约字段）—— 缓存趋势的单轮状态：百分比停在卡片左下角的内容边缘，「整体」保留占位但不上墨（只有一轮时它和主数字是同一个数），「等待更多轮次」删除。等第一条真正的折线到达，`CardBody` 把**同一个**图钉行 FLIP 到标题下的阶梯，图表同时上浮最后几个像素归位。
- `prefers-reduced-motion` 下整层关闭（过渡与入场动画都为 `none`），卡片读起来与这一版之前完全一致。

同一个 Chromium 里用新增的 `scripts/probe-motion.cjs` 实测（34 项断言全绿）：

- 停靠图钉上移 **79.0px**，采样到 **27 个中间帧**，单向不回弹；「整体」在移动过程中从 **0 淡入到 1**；图表的入场类被挂上又按时清除；
- 头部环的弧线墨量从 **23.9px 插值到 119.3px**，中间 **92** 个逐帧值；
- 折线经过 **84** 个中间帧完成变形（这是 CSS 属性做不到的那一个）；
- 泳道从 **3 段** 变成 **5 段**，新到的拍子被标记并生长进来，已画色块从 **39.4px 重塑到 22.8px**，中间 **86** 个宽度值；
- 减少动态偏好下：弧线过渡时长 **0s**，全场 **0** 个中间帧 / 中间墨量值。

### 闸门 —— `pnpm probe:motion`，以及两条按预期刷新的基线

`scripts/probe-motion.cjs` 是长期断言而非一次性探针：它先重建离线渲染闭包（保证 widget 那一半量的是源码而不是过期的 `.tmp-snapshot`），再用一次 gallery 构建 + 一个浏览器把 `CardBody` 拖过构造函数页面。整站 gallery 冒烟也在里面（144 张卡、零页面报错）。G4 的渲染基线只多一个字段（`headAfter.dock`，两行），G5 的 CSS 基线按规矩重写；`pnpm check` / `pnpm build` / `pnpm test` **13/13 全绿**。

### 并入 —— 从未单独发布的 v1.8.6

v1.8.6（折叠搬到合成器）当时 bump 了却从未发布，本版把它一并送出。它的记录保留在下面（只是标注为「并入」），它属于 `1.9.0` 真正推到 npm 的内容。

## v1.8.6 — 折叠搬到合成器，而且起得更早（从未单独发布——并入 v1.9.0）

> 组件栏的开/合折叠，是这个插件最后一段用 `requestAnimationFrame` 逐帧驱动的动画。现在它是**一组由合成器执行的 Web Animations**：主线程忙的时候卡片仍按显示器刷新率运动；同时删掉了「发布折叠标记」带来的整栏额外 React 渲染。在车主舞台上实测（240Hz 面板、1707×1067 @DSF1.5、最长会话 11,654 节点、14 张卡）：打开时**点击 → 首个运动帧 62–85ms → 23–26ms**；**CPU 降速 4×** 时折叠墙钟原本被拉长到 **711–985ms**，现在 **293–347ms**（设计值 300ms）。观感没有变化：同样的曲线、同样的错峰顺序、同样的两个终点；实机逐帧路径断言仍然要求卡片落在整组的映射上。完整数据与压力矩阵见 [`docs/architecture/FOLD-2026-10-21.md`](docs/architecture/FOLD-2026-10-21.md)。

### 改动 —— 折叠的驱动

- `rail/wave/deck-cascade.ts`：共享时间轴仍由本模块持有（方向翻转时 CSS transition 无法从当前进度续上）。每张参与卡现在是一个 `element.animate()`，关键帧是本模块映射的**按卡片进度均匀采样**——整段行程 48 个样本，对连续公式的最大偏差 **0.133px**（单测量出来的）。反转时读回运行中动画的 `currentTime`，取消并从该状态重发反向动画，中断连续性由构造保证。
- 删掉了常驻的 `will-change: transform`（抽屉开着就为每张卡保持一个合成层）：transform 动画只在运行时被提升，打开且静止的 deck 现在不持有任何层。
- `rail-view.tsx` 把 `data-deck-anim` 直接写到 deck（ref，不再走 state）：以前每次折叠要多渲染两遍整个组件栏，而每次渲染都会调用每个已装组件的 `render()`。`RailWave` 改为用 MutationObserver 从 DOM 读这个标记，不再接 prop；「折叠期间暂停重排波」的行为完全一致。
- 关闭端仍然把卡片停在自己的起点偏移上直到抽屉退役，打开端仍然是单位变换——抽屉的退役时机没变。

### 新增 —— 折叠的离线闸门

- **G13 `fold-math`**（`scripts/verify-fold-math.mjs`）把折叠引擎测试与缓动测试接进 CI。引擎测试现在驱动一份**确定性的假 Web Animations 实现**：时间轴长度、rank 表、可见带参与、两个终点、不许跳变的反转、中途换计划必须被拒、release/jump、设置瓦片的样式借还，以及采样关键帧对连续映射的误差（断言小于四分之一像素）。

### 新增 —— 压力探针

- `scripts/probe-fold-stress.cjs`：在指定的 CPU 降速、软件光栅、满卡或 A/B CSS 注入下跑开/关/连点，逐轮记录 **onset**、折叠自身墙钟、rAF 帧间隔、CDP 计数与 Long Animation Frame。

### 修复 —— 折叠时对话区只让位一次，不再逐帧重排

「展开和收起组件区域很卡顿，对话区域的平移动画也很卡顿」的真因是**一个布局属性**：阅读栏的
`padding-right`（右栏占住的那条让位带）走在 shell 的 `padding-right` 曲线上，于是整段对话在
0.3s 里**每帧重排一次**；而折叠期间所有「边动边量」的同住插件又会各自把这份布局再强制算一遍
（`dsh-pinned-summary` 的 `railHost()` 来自它自己的 layout 循环：一次关闭 22 次
`getBoundingClientRect`，110ms；本插件的 `measuredRightbarWidth`；`dsh-ui-harmonizer` 的
材质刷新）。主线程被这些布局占满，所以即使折叠本身已经是合成器动画，看上去仍然顿。

- `rail/fold-inset.ts` + `rail.module.css` 的一条规则：折叠开始时**先**把 `transition: none`
  武装好，再翻转改值的 class（已经在跑的 transition 在层叠里高于事后写入的任何声明——实测
  inline `padding-right: 888px !important` 读回来仍是动画中的值）。
- **位移本身搬回合成器**（2026-10-28 跟进）。只做「一次落地」修掉了成本，却也删掉了对话区那段平移：
  文字瞬移，只有组件栏自己滑进来。现在抑制期间每帧读一次计算 `padding-right`，每次变化就让**阅读栏的
  两个占位者一起**从**旧值所在的位置**走到新位置、走 shell 本来会给这条声明的**同一时长与曲线**
  （`composite: 'add'`：同住插件折叠中途的写入、反转、同一个手势里的两次写入都各自叠加而不是互相覆盖；
  `fill: 'none'`：结束后什么都不留）：
  - 文字窗格（`[data-slot="conversation.session"] [class$="_viewArea"]`）→ 合成器 `translateX`；
  - 输入框卡片（`[data-composer-seat] [data-composer-card]`）→ 相对定位的 `left`（**输入框也是对话区域
    的一部分**，车主同日补充）。两者都在内容盒里居中，让位变化 `+Δ` 对应位移 `−Δ/2`，
    于是整个手势只算一次布局。上一轮的关闭方向**钉值**随之删除——平移本来就从旧位置出发。
- **平移与让位落在同一帧**（2026-10-28 第二轮报告：「抖动」）。原先「下一帧再读」，于是每个折叠的第一帧
  都画在**新位置且没有偏移**，下一帧再跳回旧位置开始滑——文字和输入框一起闪一下，而且两个方向闪的时机
  不同（开=本插件翻类，关=置顶摘要晚一步的写入），看起来就是「抖」+「展开/收起不一致」。现在
  `index.ts` 在翻 `dsx-stats-active` 之后**同步**调 `syncFoldInset()`；同住插件的写入由窗格上的
  `ResizeObserver` 接住（layout 之后、paint 之前），rAF 轮询只作兜底。三者共用同一个 `lastPad`，
  同一次变化只平移一次。`probe-fold-inset.cjs` 已加断言：第一个带新让位取值的采样帧必须已经带着偏移。
- 车主舞台实测（1707×1067 @DSF 1.5，2,807 节点会话，26 张卡，live GUI）：修复前 close 采到
  `pad 300px` 而 `tx 0`、下一帧才 `tx -84.9`；修复后落地那帧就是 `pad 300px · tx -135px`，之后从那里滑。
  CDP `Performance.getMetrics`（一次折叠窗口）：加输入框平移前后布局次数都是 **27–28**、
  `LayoutDuration` 0.075–0.104s、`RecalcStyleDuration` 0.19–0.25s——`left` 不额外触发布局。
- 平移的目标是**窗格 + 输入框卡片，绝不是滚动容器**：本插件把抽屉 portal 进编辑器卡片里的
  `[data-composer-overlay]`，它在 `[data-conversation-scroll]` 内部；给 `position: fixed` 元素的祖先加
  `transform` 会改掉它的包含块，整条组件栏会被拖着走。编辑器卡片正是那条 portal 的祖先，所以它改用
  相对定位的 `left`——绘制期偏移，既不重排文字列，也不会成为 fixed 抽屉的包含块。探针会断言组件栏
  自身 x 在整段折叠里不变（x=1137），以及输入框卡片与窗格走同样的半量。
- 只在会真正跑折叠时武装（`stagger` 形状、非 reduced-motion、有会话）；`zoom` 形状、右侧面板
  开合与宽度拖拽的曲线一律不动。
- 车主舞台实测（1707×1067 @DSF 1.5，2,807 节点会话，26 张卡，live GUI）：旧 tween 的折叠窗口
  p95 帧间隔是 **关闭 56.1ms / 打开 36.1ms**；一次落地 + 平移后为 **12.5ms / 20.8ms**，
  超 50ms 帧 2 / 1；整个窗口里让位只有两个取值、没有任何 `paddingRight` transition 在跑、
  窗格按半量平移并回落到新布局、输入框卡片同步走半量（x 315 ↔ 450）、组件栏全程 x=1137。
  同版本 A/B（只把窗格的 `animate()` 打桩）：打开 **14.7/29.2ms vs 29.1/25.1ms**、
  关闭 **12.6/29.3ms vs 16.6/12.4ms**——合成器平移没有可测成本；输入框的 `left` 走主线程绘制偏移
  （A/B：关闭 41.5/28.2 vs 28.1/28.1，打开 138.9/48.4 vs 55.5/41.7，第一轮含页面预热），
  而唯一的替代是「输入框完全不动」。
  归属与收据见 [`docs/architecture/FOLD-2026-10-27-inset.md`](docs/architecture/FOLD-2026-10-27-inset.md)
  与 [`docs/architecture/FOLD-2026-10-28-pan.md`](docs/architecture/FOLD-2026-10-28-pan.md)。
- `dsh-pinned-summary` 自己的折叠是同一个病（它的 `--dps-right-space` 写的是同一条声明）：现在也
  一次落地并对同一窗格与输入框平移；本插件的折叠窗口拥有它时（`dsx-fold-inset`）、宽度拖拽进行中
  （`dsx-live-width`）或写入是连续流时让路。已用卡片自己的 `verify-yield-and-fold.cjs`（A–I 全通过）
  与 `probe-inset-pan.cjs`（两个方向、半量、零残留）验证。
- `scripts/probe-fold-inset.cjs` 是这条路径的 live 收据：每个方向最多两个让位取值、折叠期间没有
  运行中的 `paddingRight` transition、窗格确实按半量平移并回落、输入框卡片走同样的半量、组件栏
  不被带走、结束后没有 `dsx-fold-inset*` 或 `transform` 残留（帧率只报告，不断言）。

### 修正 —— 三处过期的 live 断言与一条既有宿主条件

- `verify-deck-cascade-live.cjs` 一直从**内联样式**读折叠的逐帧变换，而合成动画不写内联样式；改为读计算后的矩阵（两种实现答案一致）。
- 折叠中段帧改成按**进度**选，而不是按墙钟选（慢舞台会把采样点落到最后一档已经到位之后）。
- 它的 E 段驱动的是插件自制的设置面板，而该面板在 **2026-10-20 已被封存**（瓦片改为打开官方设置页）；它保护的「换形状不留残留」改为经持久化状态检查，回弹幅度的行为仍由折叠自身的过冲断言覆盖。
- 当同住插件在折叠起点移动整个 deck 时（`dsh-pinned-summary` 的 98px `padding-top` 补间），两条「绝对映射」断言改为**报告**而不是断言；改动前的构建在同一位置读数完全相同（49.00px / 46.10px），因此记为宿主条件，写进审计文件。

### 修复 —— Command Code 账户池跟着模型配置走，不再猜环境变量名

- **第二个订阅一直没进池子。** 池子只按 `COMMANDCODE_API_KEY_2` 找备键，而模型配置里真正的第二个订阅放在 `COMMANDCODE2_API_KEY`（provider `commandcode2`，显示名 `GOATⅡ`）。于是卡片里的第二个成员是留在旧名字下的废弃键，四个端点**全部 401**：它的视图是一个空白的 `Key 2`；又因为 AllUser 的月额度是**各成员月额度之和**，一个读不出来的成员就把整池的月窗口变成未知——`用量环形图` 的第三个环、额度卡的 `月限额` 行、月窗口卡全都显示 `-`。2026-10-29 实测：`keys: [Physicolor(…vJim), Key 2(…ssV8)]`，第二个成员 `{whoami, usage, credits, subscription: null}`，AllUser 月额度 `-`，而活着的那把键本身已用 48.6%。
- **池子现在直接来自模型配置。** `resolvePool` 读 `settings.describe()`，取所有 `baseURL` 指向 `api.commandcode.ai` 的 `llm-pi-ai` provider（也就是 `GOAT` / `GOATⅡ` 这一对），用它们各自声明的 `apiKeyEnv` 作为凭据名。某个 provider 改指向另一把钥匙，卡片跟着改；挂在别的端点上的 provider（或者名字里带 commandcode 但打的是别的主机）永远不会混进来。环境变量名列表退化为没有 settings 服务时的兜底，并继续**跳过与前面重复的同一把钥匙**，避免同一账户在 AllUser 里算两遍。
- **被上游明确拒绝的凭据不再是池成员。** 切片仓库保留每次尝试的 HTTP 状态，因此 `401`/`403`（键已失效，不是瞬时故障）可以和网络故障区分开；一个所有已应答切片都被拒绝的成员会被移出 `keys`，并记入新增的 `dropped` 字段。整池都被拒绝时仍保留原来的降级答案，不会把路由变成空载荷。
- `docs/probe-cc-pool.mjs` 现在两条来源都跑，并补上本该拦住这次问题的断言：池里不允许有「什么都不应答」的成员，`dropped` 里的 ref 不允许再出现在 `keys` 里。模型配置那条断言池子恰好是 `[COMMANDCODE_API_KEY, COMMANDCODE2_API_KEY]`（GOAT / GOATⅡ，另一个端点的 provider 被过滤掉），env 兜底那条断言废弃的 `…_API_KEY_2` 被认出来并排除；两条都读到 `keys: [Physicolor(…vJim), Sparxie(…Dxow)]`、AllUser 月额度 **45.7%**（Σ已用 $63.97 / Σ额度 $140），98/98 断言通过。新的 host 路由需要重启 DSH 才加载；产物已重新构建。

## v1.8.5 — 五张会走的卡、一份数据源契约，和一条会读「同住者」的组件栏

> 组件库开放以来内容最多的一次：**六个新单元**——时钟、接入 DSH 原生定时任务的日历、任务计时器、秒表、倒计时，以及 DeepSeek 官方余额卡——把注册表从 55 推到 **61**；同时每张卡背后的数据搬到了一纸声明式契约上（单元在 `manifest.json` 里声明自己读哪些源，一个通用轮询器替所有人应答）。这些之下，是同两周里车主真正撞到的四个缺陷：**同住者把组件栏压下去之后，悬浮命中整整偏了一行**（45 项里 25 项 FAIL）、**会话头部的锚点在 shell 换节点后冻结**、**整卡规则与滚轮终点一直在「盲画」**（`paneH` 从来没被量到过），以及 **nvidia-smi 的 MiB 被当成字节直接透传**。随它们一起进来的还有两件面向构建的东西：一套**离线闸门**（`node scripts/gates.mjs`，G1–G12）接进新的 CI workflow，以及下面两次 Review 事故催生的**卡片标题**与**主体姿态**两份标准。按车主指定以 **patch** 发布，和 v1.8.1 一样：内容够得上 feature，版本号不是重点。

### 新增 —— 时间族五张卡：时钟、日历、任务计时器、秒表、倒计时

- **五个单元，order 31–35**，各自走完整条生产流程，逐单元留档在 `docs/workflow/records/2026-10-14-*.json`（四份记录都停在 `INTEGRATION`，各有 2–4 轮 REWORK）：
  - `clock`（2×2）——指针或数字表盘，六个时区，秒针是真的在跳；
  - `calendar`（2×2 / 2×4）——本月月历，今日高亮、周末或法定节假日染色，**有 DSH 定时任务的日子打点**，2×4 右侧列出临近日程；它声明 `reads: ["schedule"]`，在没有定时任务子系统的部署里退回纯月历；
  - `task-timer`（2×2 / 2×4）——本回合已运行多久、此刻在等什么（工具调用还是模型步），取会话既有的投影，回合运行中每秒推进；
  - `stopwatch`（2×2）——开始 / 暂停 / 继续 / 复位，读数自己走，状态存在实例配置里，刷新或换浏览器都不丢；
  - `countdown`（2×2）——时长胶囊（1 / 3 / 5 / 10 分钟，其中一格可自定义）**或** 盯住最近的 DSH 定时任务。
- **REWORK 的几轮才是重点**（下面两份标准就是从它们写出来的）：倒计时首版漏了 `reads: ["schedule"]`、还留着一个死的 `done` 字段；日历的日程画反了方向、`when` 列一直截断，直到给到 64px；秒表的初版表盘整体重做为 `HH:MM:SS.cc` + 圆形控件；任务计时器把工具计数叫成 "calls"，改名 `tools`，并把 2×2 的副行让给并行调用数。
- **共享机制，不是五份拷贝**：`src/client/lib/clock-face.ts` + `timer-state.ts`、富渲染 `src/client/render/rich/{clock-face,month-grid,timer-face}.tsx`、一个 `CardBody` 富区块、以及组件栏的计时派发。新增这五张不需要动这四处之外 + 五个单元目录之外的任何文件。
- **它们撞到的上游限制如实记下、而不是绕过去**（`docs/research/TIME-CARDS-INTEGRATION.md`，对照 0.2.0-rc.2）：`schedule.create` 没有 `@Remote` 面，卡片**建不了**提醒（list / catalog / history / update / delete 都可以）；`todos` 既没有 id 也没有日期，且 `turn/start` 会清空；`jobsBySession` 并不存在（真实 API 是 `ctx.jobs`），所以后台任务卡的「本会话」数字在该部署里**恒为 null**；而「会走」的读数只能落在渲染器自带的 tick 上。

### 新增 —— DeepSeek 余额，以及它读的那条 host 路由

- **`deepseek-balance`**（2×2，order 68，group `deepseek`，`source: deepseek`）：官方账户余额，旁边是账本推导出的当日花费。
- 它是第一个需要**自己那条 host 路由**的单元：`src/host/deepseek.ts` 发布 `/api/deepseek-balance`（十个字段——`available` / `currency` / `day` / `granted` / `hasBalance` / `sampledAt` / `spentToday` / `toppedUp` / `total`），路由表、客户端契约与 bridge 快照（`bridge.deepseekBalance` 及其 error 兄弟）一并扩展。
- 推导出的「当日」在**离线、对着构建产物**折叠验证：`scripts/verify-deepseek-balance.mjs` 跑 17 条断言，覆盖账本折叠与路由可能回出的**每一个错误码**（闸门 **G12**）。

### 新增 —— v1.11 数据源契约，和一个替所有人应答的轮询器

- 单元不再自己去取数，而是**声明**（`reads: ["schedule"]`、`source: "deepseek"`、骨架屏），由客户端应答。落地在 `src/client/data/sources.ts` + `source-contract.ts` + `source-poller.tsx`，六个家族把 fetch/parse 两半搬进 `src/client/families/<family>/adapter.ts`，`scripts/gen-registry.mjs` 现在会在声明与单元漂移时**直接让构建失败**（`node scripts/verify-source-contract.mjs --prove`，闸门 **G9**）。
- **G11**（`scripts/verify-source-resolution.mjs`）回答再往下一层的问题——某次安装到底会轮询哪些源、哪些实例喂它、节奏如何——以纯规则的形式**实际执行**，而不是写在文档里。
- 这里刻意**没有**新增 host 路由：各家族继续用原有端点，所以这是一次纯客户端的重新接线，`docs/architecture/baseline/host-routes.json` 不因它变化。

### 修复 —— 悬浮命中与波峰开始读同住者的推动量（2026-10-08）

- **`dsh-pinned-summary` 通过给组件栏写 `padding-top` 把自己的卡片安在 deck 上方**（`!important` 内联长写；车主 GUI 上实测 `135px = 4 + 131`）。栏的 `clientHeight` 一点都不变，于是 deck 在栏内整体下移 131px——而**指针→deck 映射的两半都在减那个常量 4px**：每个指针位置都恰好落偏一行（行距 140），波峰因此在指针**下面**那张卡上激活（悬停 #0 → 聚焦 #3，#1 → #4），而当偏移后的点落进卡片间隙时，刚进入悬浮态的卡会立刻被松开，就是车主报的「组件区域偶发：鼠标悬浮后组件进入悬浮态又立刻停止」。
- inset 现在**从栏上实测**（`readTopInset`，`padding-top` 就在命中判定本已付出代价的那次强制布局里读），命中判定、波峰与整卡规则三者共用。`scripts/verify-rail-interaction.cjs`：**45 项，25 FAIL → 45/45 PASS**。
- 整卡判定带与滚轮终点在那一轮被**刻意留在写死的 4px 上**——只改它们会让 deck 最后一张卡永远消失，因为终点计算也用同一个常量，并会得出「不需要滚动」。这笔债在本版下面还清。

### 修复 —— 会话头部锚点不再冻结（2026-10-09）

- 组件栏顶部锚点（`--dsx-rail-top`）靠一个挂在会话头部上的 `ResizeObserver` 复测——可它观察的槽位是 **`display: contents`，盒子高度恒为 0，观察器永远不回调**。锚点因此停在旧值，deck 首行被头部盖住约 20px。现在观察真实的 `[class$="_header"]` 元素（实测 50px），并在 shell 换节点时重新绑定。`scripts/verify-rail-hover-alignment.cjs`：**47 项全 PASS**——首行 50 对头部底边 50，跨插件边界一致。未能复现的是「会话头部变高」，作为该探针的 limitation 记录。

### 修复 —— 整卡判定带与滚轮终点同读实测 inset（2026-10-14）

- 在被推动过的组件栏上，判定带的底边比栏的真实底边低了整整一个**推动量**，于是被底边切掉一角的卡——最多差一整行——会被判为完整，连同探出屏幕的那半截一起画出来（车主截图里最底下那排）。现在 `topInset` 同时喂给 `bandOf` / `syncWholeCards` / `overlayBand` **和**终点（`lastRow = ⌈(contentBottom + inset − RAIL_ROW_SEAT − paneH) / pitch⌉`），因此绘制、命中与可达性在构造上一致：判定带藏起来的卡，恰好是滚轮还能滚到的那张。没有同住者时 inset 就是写死的 4px，未推动的几何与从前逐像素相同。
- **推动量是原地动画的**（约 260ms 内逐帧写内联样式），它移动 deck 却不让任何既有观察者看见尺寸变化，所以改为观察栏的 `style` 属性（rAF 合并；值没变则由 `Object.is` 直接跳过）。这里选的是通用钩子，而不是某个同住者的私有变量名。
- **藏在它背后的更深缺陷：`paneH` 从来没被量到过。** 那个 `ResizeObserver` 挂在一次性的 `setTimeout(…, 0)` 里，读到空 ref 就**永久放弃**；在车主 GUI 上从 fiber 树读出，屏幕上是 956px 高的组件栏，而 RailWave 的 props 是 `{ paneH: 0, topInset: 4 }`——整卡规则被 `paneH <= 0` 直接跳过、滚动终点为 0、滚轮根本推不动 deck。现在元素靠自愈解析（查 DOM 后写回共享 ref，和 RailWave 自己的 `railElement()` 同一种做法），并用一个 body 级 `childList` 观察器在抽屉晚一帧到达或被重建时重新挂载。
- 实时验证（`scripts/verify-whole-cards-co-tenant.cjs`，**9/9**，对着车主 GUI、且置顶摘要真的停靠着）：实测推动量 **79px**，写死 4px 时那张卡曾被画出栏底 **19px**；修复后每张卡都恰好在「探出可视盒」时被隐藏；滚轮滚到终点后 `scrollTop 152` 让最深的组件完整落在栏内（`bottom 823 ≤ 956`），再滚不动；另外用一个合成的 131px 推动量把同样三条性质按需复现。

### 变更 —— 「设置」齿轮改为打开产品自己的设置窗口

- 底部那颗齿轮以前打开插件自造的浮层。现在它打开 **设置 → 组件**——全应用唯一安装、排序、调尺寸组件的地方——做法是替用户点两下：侧栏底部的设置触发行，然后是我们的导航行；定位沿用 `settings-nav-glyph.ts` 自己已经在用的 `[class$="_settingsArea"]` / `[class$="_navList"]` / `data-dsx-nav` 约定，窗口需要先打开时就等导航行出现。
- 插件自造的面板（组件配置 / 组件市场 / 组件设置三个 tab、可拖宽）**保留在代码里作为本机备用**，只有 `localStorage['dsx-addpanel-local'] = '1'` 时才重新接管；它已经不在发布路径上。实时探针两个方向都断言：点击打开的是官方窗口的组件页、且**不是**自造面板；设了标志位后自造面板仍能打开。
- 同一个探针还坚持组件栏必须是**打开**状态，否则这些检查毫无意义：退休状态的抽屉会按设计把同一个 element 对象交回给 React，整棵子树因此冻结——所以探针先断言 `data-retired` / `aria-pressed` 再测量。

### 变更 —— 新单元照着评审的两份卡片标准

- **`docs/design/CARD-BODY-POSTURE.md`**（新）：主体只有一行的 2×4 必须**贴底**。`task-timer@2x4` 首版顶部对齐，卡底留了 **51.6px** 空带（阈值 `36 × scale`）——它过了当时所有闸门与一次 Review，正因如此这条要求现在是机器断言（`scripts/probe-geometry.cjs` 里的 `POSTURE` / `INNER-FIT` / `PHASE3`）。改完之后，全部 24 张 2×4 里最大空带是 **26px**（`sys-disk@2x4`）；秒表的拟合——在 150 / 190 / 285 三档曾溢出 **3.6–11.7px**——改成按内容宽度算（`width − 2·pad − 2·inset`），三档全绿。
- **`docs/design/CARD-TITLE-STANDARD.md`**（新）：只有在 **C1**（主体自述它是什么）与 **C2**（主体填满卡片）同时成立时才允许去掉标题——`clock`、`calendar`、`quote` 满足。时钟表盘从 **96 → 120px**，好让去掉标题后仍满足 `2·pad + box ≤ unit`（12 + 120 + 12 = 144 ≤ 150）；视觉审计现在覆盖 **58 个单元**。
- `docs/workflow/03-specification.md` 把这两项加为**必填** spec 输入（`referenceCard`、`bodyPosture`），并把那次事故写成理由：缺一项按 REWORK 处理，不是判断题。

### 新增 —— 离线闸门套件，以及跑它的 CI

- `scripts/gates.mjs`：**G1** registry · **G2** units · **G3** types（对已记录基线）· **G4** render（zh + en 逐字节快照）· **G5** css（编译后样式表对基线——需先构建）· **G7** published-types · **G8** host-routes · **G9** source-contract（`--prove`）· **G10** external-review · **G11** source-resolution · **G12** balance-fold。入口是 `pnpm test` / `pnpm test:list`。
- **`.github/workflows/ci.yml`** 在每次 push 到 `main` 与每个 PR 上跑 `pnpm run build` 再跑 `pnpm test`，与本地流程逐字一致（G5 读的是编译产物），所以「CI 绿」与「本地绿」含义相同。在此之前仓库只有 `pages` 与 `publish` 两个 workflow——也就是说一个 PR 可以带着过期注册表、漂移的渲染结果或新的类型错误合并进去。
- 基线随之刷新——`docs/architecture/baseline/*.json`——卡片画廊也重拍了一遍（`docs/preview/cards/*.png`）。

### 修复 —— nvidia-smi 的 MiB 不是字节

- `src/host/sysinfo.ts` 把驱动报的内存数字直接透传，于是 GPU 卡上的「5.9 GB」其实是 nvidia-smi 单位下的 5.9 MiB。改为在边界处换算。

### 变更 —— 0.2 线无需豁免即可安装

- `peerDependencies` 放宽为 `^0.1.0-rc.6 || ^0.2.0-rc.1`（`@deepseek-ai/dsh-client-ui-primitives` 与 `…-ui-slots` 各一份），0.2 的 rc 因此不需要 profile 里的 `compatibility.json` 豁免即可加载（v1.8.1 条目里那条待办到此关闭）。

### 验证 —— 跑了什么，以及没有声称什么

- `node scripts/gates.mjs`：发布提交上 **11/11 全绿**（G1–G12，无 G6）。`node website/verify.mjs`：**88/88**，其中包含发布文案断言——页面上每一处版本串对 `package.json`、每一处文案里的数量对单元目录，而站点自己的单元数是从 `src/widgets/` 推导的，不是写死的。
- `scripts/probe-geometry.cjs`：**11/11**，已带上上面那条姿态与内拟合断言；2026-10-14 的四个单元各自按 `gates 11/11 + probe-geometry 11/11 + 实时通过` 复验过一遍，留有生产记录。
- **未声称**：日历与倒计时里依赖日程的那半，只和 DSH `schedule` 服务一样新（见上文上游缺口）；姿态标准覆盖的是催生它的「2×4 单行主体」这一类，不是全部版式；站点自己的 `verify.mjs` 需要 Chrome/Edge 并要起浏览器，因此它留在发版时与 CI 里，不进 `pnpm test`。

## v1.8.4 — 让位效果扛得住重载，折叠不再逐帧重排整页

> 一次以修复为主的补丁版，处理 v1.8.3 之后仍然存在的三类投诉：**shell 重建 frame 之后，吞噬/让位会悄悄失效**；**折叠动画每一帧都在同步强制布局**；以及**右侧边栏开合时，组件区的卡片会先缩进去、再长回来**。前者看不出来 —— 动画曲线正常、帧率也不掉 —— 只有事件日志与 DevTools trace 能看见；后者看得见，但看不出是谁在动它。后续又补上了第四类：**组件区在未激活状态下切换工作区对话后会整片画到会话上**。共十八处改动，全部落在插件内部，没有动官方 shell 一个字节。
>
> 关于「对话区平移卡顿」：这一版把插件自己的成本压到侧栏开合手势里采样 CPU 的 **4.9%**（V8 profile，3 次真实 toggle），trace 里最热的五个 JS 帧已经全部是官方 shell 自己（ReactDOM 的提交阶段与调度器工作循环）。那个主体在插件边界之外，**本版不声称修好了它** —— 详见下方「验证」一节的「不做声称」。

### 修复 — shell 重建 frame 后，「同步让位」就死了

- **监听器绑在一个已经不存在的元素上。** 组件栏「与网格过渡同拍、同步让位」的路径监听 AppFrame 上的 `transitionrun`，该元素缓存在模块级 `frameEl` 里，只在*右栏网格列*断开时重绑。当 shell 换掉 frame 节点却没有断开那一列时，旧监听器挂在一个已脱离文档的节点上：`transitionrun(grid-template-columns)` 再也到不了我们这里，让位于是静默退化成 240ms + 520ms 的轮询兜底 —— 这正是车主说的「过几次重载就失效」。现在改成托管在 `document` 捕获阶段的单一监听器，靠类名后缀（`_frame`）识别 frame，而不是靠一个可能失效的元素引用（`src/client/rail/measure.ts` 的 `install()` 与 disposer）。实测 `scripts/diag-yield-beat.cjs --rounds 4`，连续四轮重载：让位延迟 **1ms / 0ms / 0ms / 0ms**（预算 120ms），且对照轮报 `transitionrun=null`（事件确实在我们之上被吞掉，兜底确实就是原先在干活的那条路径）。
- **`data-yielded` 每帧都在写。** `updateRailBudget` 每轮都无条件 setAttribute；`dsh-ui-harmonizer` 在该抽屉上挂着 MutationObserver，任何属性变更都会重跑 `refreshMaterial`（单次 12–27ms，折叠 trace 里 10 次）。现在只在值真正翻转时才写。
- **一次 `:root` 变量写夹在两次布局读取之间。** `measureRailTop` 还没读完自己的矩形就先写了 `--dsx-rail-top`；`:root` 上的自定义属性写会让整个文档的样式失效，于是此后每一次读取都变成一次全文档强制重排 —— 这是插件自身最大的一处强制布局来源。该函数已改为「先读后写」（`// ── READS FIRST, WRITES LAST ──`），四处写入集中在函数尾部；节流分支补写 `--dsx-rightbar-w`，避免延后重测漏掉宽度变化。

### 修复 — 折叠动画逐帧强制布局与样式

- **`syncWholeCards` 在读 `rail.scrollTop` 与 `rail.clientHeight`。** 它每次 `useLayoutEffect` 都重新测量组件栏来算可见带，于是车主最常连续播放的这段动画每帧都付一次同步布局。现在改为接收参数、用组件已持有的值算带；该 effect 的依赖数组原本基于对象身份，而 `wave-geometry.ts` 每次渲染都重建 `staticLayout`，因此改用数值指纹守卫。**trace 实证，前后对照**（`--what=fold`，headful 1707×1067 @ DSF 1.5）：`bandOf ← syncWholeCards` 由 **9 次强制布局 + 14 次强制样式降为 0**。剩余的强制布局来源全部在本插件之外（inline `check`/`raf`、官方 shell React `merged-chunk:21638`、`dsh-ui-harmonizer` 自己的 `refreshMaterial`、产品自绘的命中目标）。
- **13 张卡各自让自己样式失效一次。** `CardBody` 的 `useLayoutEffect` 每一轮都调 `setAttribute` / `removeAttribute` 写 `data-dsx-overflow`，不管溢出状态变没变；任意属性变更都会让该节点局部样式失效，于是一次折叠多付 13 次样式重算（该 effect self-time 44.2ms）。现在用 ref 守卫，只在翻转时动 DOM。
- **三个组件栏变量每帧写入且无等值短路**，其中 `--dsx-rail-overshoot` 在全仓库没有任何读取者。现在全部走带短路的 `setRailVar`，死变量删除；`setRailPaneH` 也不再使用函数式 updater —— 那个 updater 每次 commit 都要读一次 `rail.clientHeight`，是侧栏关闭帧里最大的自有耗时项（130.9ms）。
- **组件栏高度被两套算法各推一遍。** `.dsx-stats-rail` 是 `position: fixed; top: var(--dsx-rail-top); bottom: 0; box-sizing: border-box`，所以 `clientHeight = window.innerHeight − --dsx-rail-top` 是恒等式 —— 但 `rowFitSide` 仍在重读 `rail.clientHeight`（一次强制布局），`readChatMeasure` 仍在为一个本已内联写出的变量重跑 `getComputedStyle`。现在组件栏顶点通过旁路通道发布（`noteRailTop` / `clearRailTop`）并从那里读取，chat measure 先走内联快路径。

- **折叠波峰的自有时钟每帧都在重读主题。** `groupDurationMs()` 把 `--ds-transition-duration-slow` 缓存 250ms，靠一个 `MutationObserver` 观察 `<html>` 的 `class` / `style` / `data-theme` 来失效。问题是**组件栏自己就在往同一个 `<html>` 上写内联自定义属性**（`--dsx-rail-top` / `--dsx-rail-w` / `--dsx-rail-pad` / `--dsx-input-bottom` / `--dsx-rightbar-w` / `--dsx-rail-scroll`），因此锚点每写一次，缓存就被当成主题切换打掉一次，`getPropertyValue` 随即重跑 —— 是我们在弄脏自己。现在观察器只在**新旧 `style` 值真的提到那个 token** 时失效缓存（`class` / `data-theme` 仍无条件失效，并开启 `attributeOldValue` 以看见「主题撤销内联覆盖」）。配对 V8 profile：`getPropertyValue` 自耗时 **41.2ms → 1.4ms（−97%）**，强制布局榜单里 `refreshGroupDurationMs` 由 7 次降为 0 次。
- **一次真实的侧栏手势里，13 张卡各自付一次整文档强制布局。** `CardBody` 的溢出检测每次 commit 都要读 `scrollHeight` / `clientHeight` 来判定 `data-dsx-overflow`。原先的 ref 守卫只挡「结果没变」，挡不住「读本身」；现在改成**读前指纹门**（`out` 对象身份、`unit`、`boxW`、`pinBox`、`pinnedByChart` 全等才跳过），只在几何或内容真的换了才触到 DOM。折叠期间每张卡都会拿到新的 `boxW`（那是动画本身），所以门会正常打开 —— 这是刻意的精确，不是启发式。强制布局次数由 **19 次降为 9 次**，`data-dsx-overflow` 的语义与「每次翻转一次 `console.warn`」完全不变。
- **让位节拍里的一次裸矩形读。** `measureRailTop` 在拿不到宽度提示时会读一次 `rightbarEl.getBoundingClientRect()`；observe/rebind 时机是布局树干净的时刻，现在在那里把宽度播种进 `entryRightbarW`，于是无提示路径不必再付那次强制布局（2026-10-03 V8 profile 实测 49.0ms 自耗时）。

### 修复 — 右侧边栏开合时，组件区的卡片会先缩进去、再长回来

- **被吞的窗口里，几何是从「用户偏好」重推的，而不是从「正在画的东西」。** `resolveRailSpace` 在 `layout.constrained` 时用 `prefs.cardSide` / `prefs.columns` 当作卡片边长与列数。但那是**基准**：一个已经自动长到 3×140px 的 deck，会在被吞期间被快照成用户的 3×120px 基准，于是每张卡都缩进去、关闭后再长回来 —— 车主看到的「异常缩小和放大」正是这一段，而 `dsx-wave-run` 并未参与（它不是波峰动画的问题）。现在把最后一次**未被覆盖**时解析出的几何记在 `heldDeck` 里（键为 `列数:基准边长:内边距`），被吞窗口内重放它：卡片保持自己的格子，只由抽屉的 `translate` 带出、再带回来，任何一帧都不重新求解尺寸。**实测（`scripts/diag-sidebar-deck-zoom.cjs --cycles=1`，13 卡，headful 1707×1067 @ DSF 1.5）：一次开合内 slot 宽度的不同取值由 17 个（`140 → 119.302 → 119.99 → 120 → … → 140px`）降为 1 个（恒 140px），`dsx-wave-run` 类变更 0 次，slot 变换的不同取值 1 个（`none`）。**

### 变更 — 组件抽屉改骑产品自身的过渡 token

- `panel.module.css` 原先写死 `0.28s`；现在抽屉使用 `var(--ds-transition-duration-slow)` 与 `var(--ds-ease-in-out)` —— 与官方侧边栏轨道动画完全相同的那条曲线 —— 于是吞噬与面板是同一个手势，而不是两个相邻的手势。

### 修复 — 组件区跳回页面顶部（排查中补上的两处锚点兜底）

> 这一节是排查「组件区在未激活时切换工作区对话会跑到页面顶部」时顺手补的**防御性**改动：`--dsx-rail-top` 缺席确实会让两个固定层落到 `top: 0`，但它**不是车主那一次复现的触发路径**（真正的原因见下一节）。留着是因为它关掉的是一条真实存在的静默失效路径。

- **`--dsx-rail-top` 在首次测量时根本没被写出来，而这条变量一旦缺席，两个固定层就会画在页面顶部。** 组件栏与放大层都是 `position: fixed; top: var(--dsx-rail-top, 0px)`；这条变量**没有任何 CSS 侧定义**，唯一写入者是 `measure.ts`。而 `measureRailTop()` 有三条「只写 `--dsx-rightbar-w`、提前 return」的捷径（仅横向的 RO tick、宽度变化 tick、250ms 纵向节流），它们之所以成立，前提是**锚点已经发布过一次**；`install()` 的第一次调用恰好总是命中其中一条（此时 `rightbarEl` 尚未重绑，`rightbarW` 解析为 `0`，而 `lastRightbarW` 仍是 `-1`，`rightbarW !== lastRightbarW` 必然成立），于是锚点只能等一个被延后的 tick 才出现。新增 `anchorPublished` 门：在首次写出 `--dsx-rail-top` 之前，三条捷径全部不生效，每次 pass 都跑完整的纵向探针。实测（`scripts/verify-rail-anchor-guard.cjs`）首次命中组件栏的那一帧即已是 `railTop="44px"` / `y=44`。
- **disposer 会把锚点删掉。** `measure.ts` 的清理段调用 `removeProperty('--dsx-rail-top')`，而 shell 重建 frame 会让插件根重挂载：旧实例删掉变量、新实例的第一次测量又命中上面的捷径 —— 中间只要有一帧画到了已挂载的组件栏，整片组件区就落在页面顶部。现在清理段**不再移除**这条变量（陈旧但真实的锚点最多差几个像素，缺失的锚点是一整页的跳变），并同时重置 `anchorPublished` / `lastRightbarW` / `lastVerticalProbeAt`，使下一次 install 的首个 pass 一定走完整探针。
- **兜底：没有锚点就不许画。** `rail.module.css` 增加 `html:not([style*='--dsx-rail-top'])` 三重选择器（组件栏 / 放大层 / 设置抽屉），在锚点未发布时把这三层设为 `visibility: hidden` —— 因为此时它们唯一可能取到的位置就是错的。同一 commit 内 `measure.ts` 就会写出内联变量，所以正常会话下这条规则永不匹配。`.dsx-stats-addpanel` 与放大层同样消费这条变量，一并覆盖。
- 顺带修掉一个同源缺口：宽度解析为 `0` 可能是「右栏真的关着」，也可能是「还没绑定 `[class$='_rightbarCol']`」。新增 `widthMeasured` 判定，只有前者才允许写 `--dsx-rightbar-w`，否则会用一个假的 `0px` 覆盖掉回退链里给旧版安装准备的 `--dsh-sidebar-width`。

### 修复 — 未激活时切换工作区对话，整片组件区画到会话上（真正的触发路径）

- **触发与锚点无关：切换对话会让 React 把整棵已挂载的抽屉卸掉、再重新挂上。** 组件区的「会话存在」信号来自 composer collector 的挂载 / 卸载（`src/client/index.ts` 的 `conversation.composer.dock` 注册）；切换对话时它有若干帧处于卸载状态，`snap.hasSession` 短暂为 false，于是 `src/client/rail/rail-view.tsx` 的 `keepMounted = retired && snap.hasSession && (everOpenRef.current || prewarm)` 变为 false，紧接着 `if (retired && !keepMounted) return null` 让整棵抽屉卸载。hasSession 回来后，新实例的 `everOpenRef` 重新是 false，2.5s 的 `prewarm` 定时器再把抽屉挂回来 —— 但这是一副**从未折叠过**的 deck：13 个槽位带着 inline `transform: none` 落在静止网格（x1257 / 1407 / 1557，y50 / 200 / … / 650），正是车主看到的「组件区出现在页面顶部」。实测（`scripts/.tmp-who-clears.cjs`，包装 `CSSStyleDeclaration.prototype.transform` 的 setter 并给每个节点打标记）：切换后 13 个槽位在同一时刻成批出生，`[transform writes on deck slots SINCE the switch] 0` —— 不是谁清掉了折叠位移，是新节点从来就没有过位移。「只切对话、指针不动」也稳定复现，因为这条路径完全不经过悬浮 / 放大状态。
- **它们之所以真的被画出来，是 `rail.module.css` 里一条刻意的 `visibility: visible`。** 波峰覆盖层必须在静默中换牌，所以 `.dsx-wave-deck .dsx-stats-card-slot, .dsx-wave-deck .dsx-stats-add { visibility: visible }` 必须显式声明；同处注释写明这里**刻意不用 `opacity: 0`**（实测每次进入会多付 50–68ms 纯绘制停顿，且 style/layout 约 1ms）。而**子元素显式 `visibility: visible` 会压过祖先继承来的 `hidden`，与 `!important` 无关** —— 于是这张牌穿过 hidden 的 deck → rail → surface → drawer-zoom → drawer 一路画到会话上。实测（`scripts/.tmp-closed-rest.cjs`）关闭态下 `.dsx-stats-card-slot` 自身为 `vis=visible`，而它上面整整七层祖先全是 `hidden`。现在抽屉处于 parking（`[data-retired]`）或会话消失（`body.dsx-stats-no-session`）时，用同文件末尾顺序更靠后的规则把这份显式 `visible` 收回：
  ```css
  .dsx-stats-drawer[data-retired] .dsx-stats-card-slot,
  .dsx-stats-drawer[data-retired] .dsx-stats-add,
  body.dsx-stats-no-session .dsx-stats-drawer .dsx-stats-card-slot,
  body.dsx-stats-no-session .dsx-stats-drawer .dsx-stats-add { visibility: hidden !important }
  ```
  被 portal 到 `<body>` 的放大覆盖层不在 `.dsx-stats-drawer` 之下，因此正常悬浮换牌不受影响（`scripts/verify-rail-covered-hover.cjs` 仍然全过）。

### 验证 — 测了什么，以及没有声称什么

- **覆盖几何**（`scripts/verify-swallow-20.cjs`，9/9）：开启过程 83 帧里组件栏右缘全程钉在 1920，右栏轨道逐帧插值 0 → 397 → 864，抽屉以运动离场（`translateX` 采样 `[…, 498, 591, 621, 631, 637, 641, 641, …]`）并最终完全离屏于 `[1950, 2551]`，关闭时回到 `[1309, 1910]`，全程从未跳进对话列。
- **帧预算**（`scripts/diag-anim-perf.cjs`，headful 1707×1067 @ DSF 1.5）：冷折叠、关闭、热折叠、指针扫过波峰四个场景的 p50 16.7 / p95 16.8 前后不变，折叠类场景 26ms 以上帧为 0。侧栏开/关场景里插件自身的份额下降 —— LoAF `FrameRequestCallback` **48ms → 12–14ms**，`ontransitionrun` 的工作从 `DIV.ontransitionrun`（77ms 记在插件内的一个 DIV 上）移到了 `#document.ontransitionrun`（52–61ms，document 捕获阶段），正是新的绑定位置 —— 同时开启场景的最坏帧由 100.2ms 降到 83.4–83.5ms。
- **插件自身份额**（`scripts/diag-cpu-profile.cjs`，`CYCLES=3`，同一会话按标题 pin 并证明）：三次真实侧栏开合、采样 CPU 1280ms 中插件自耗 **63ms（4.9%）**；同一条 `--what=sidebar` trace 里最热的五个 JS 帧已全部是官方 shell（`index-5SrrfWpU.js:56:34474` ReactDOM 提交 36×922ms、`:41:1926` 调度器 28×234ms、官方 combo `:73005` 40×140ms），插件条目退出榜单。强制布局榜单里插件只剩 `CardBody` 的溢出读（9×）与 `measuredRightbarWidth` 的 `shellRead`（6×）。
- **锚点守卫**（`scripts/verify-rail-anchor-guard.cjs`）：在同一任务内 `removeProperty('--dsx-rail-top')` 后立刻读 —— 组件栏与放大层的 computed `top` 确实回落到 `0px`，但 `visibility` 已是 `hidden`（兜底生效，不会被画到页面顶）；600ms 后变量恢复为 `44px`；随后一次真实右栏开合采样 **157 帧，锚点为空的帧数 0，y<40 的可见固定层 0 个**。重载路径（`.tmp-rail-boot-top.cjs --mode=reload`，633 帧）与 hero→会话的 SPA 重挂载路径（`--mode=switch`，908 帧）复算后同样为 **0 个真实可疑帧**（此前探针报的 452 个「可疑帧」全部是 `inset:0` 的 drawer/zoom 包装层 —— 它们的 `box.top` 恒为 0，纳入判据即假阳性）。
- **关闭态切换对话不泄漏**（`scripts/verify-closed-switch-leak.cjs`）：先把组件栏关到 parking（并断言 drawer 确实 retired、rail 元素 `visibility: hidden` —— 早期几轮探针都在「栏已打开」的状态下测，量错了对象），再点进另一个工作区的会话，然后逐帧统计。判据必须是**祖先感知**的 `el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })`：元素自身的 `visibility: visible` / `opacity: 1` 并不代表被画出来 —— opacity 不继承，而放大覆盖层是在**图层级**用 opacity 把自己的槽位子树压掉的。实测 **519 帧全清白（0 帧画出组件区），y<40 的 0 帧，无页面错误**，并先断言「整段窗口内组件栏一次都没有被重新点亮」，否则过滤条件会把要找的帧正好排除掉。同一判据的反向灵敏度也已核对：栏开着时它能看见 **13 个槽位 @ y50**（不是「什么都看不见所以恒过」）。
- **同一测试的负向对照**（`scripts/.tmp-leak-negative.cjs`，一次性）：注入一条特异性更高的规则（`.dsx-stats-drawer[data-retired] .dsx-wave-deck .dsx-stats-card-slot { visibility: visible !important }`）把修复压回去，同样的流程立刻复现 **786 / 1053 帧泄漏**（槽位 `1257x50 140`、`1407x50 140`、`1557x50 140` …）—— 所以上面那个 0 是真的被这条 CSS 挡住的，不是判据失灵。人工截图亦核对：修复后截图右侧整片空白，修复前同位置是完整的 11 张卡片。
- **不做声称**：折叠的 fps 未被声称改善（同一条五轮 trace 下 52.2 → 49.7 fps，即在噪声内持平）；侧栏场景的 p95 也**不**声称改善：那些帧间隔被量化到 vsync 的整数倍（16.7 → 33.4 → 50.1），同一份产物重复跑会同时落在 33.4 与 50.2 上。该动画的 p95 由官方 `grid-template-columns` 轨道过渡本身决定 —— 那是主线程布局，插件改不了。**「对话区域平移延迟/卡顿」同样不被声称修复**：把组件数从 13 砍到 3 后，shell 提交的**单次**成本反而从 55.82ms 升到 90.05ms/call，说明那个成本与我们的卡数无关，它由官方 React 的提交阶段决定，位于插件边界之外。含全部重复跑的完整前后数字见 `docs/verify-report3/perf-before-after.json`，推理过程与业界依据见 `docs/reports/sidebar-animation-performance.md`。

## v1.8.3 — 右侧边栏在 DSH 0.2 上重新吞掉组件栏，插件列表也终于认得出我们

> 一次以修复为主的补丁版，同时把仓库里一直未发布的 DSH 0.2 适配一并送出：组件栏按 0.2 的层叠与轨道语义重新对齐，OpenCode 数据链路改为按需拉取，插件在 DSH 自己的插件列表里终于有了图标、名称与简短的中文说明。

### 修复 — 右侧边栏吞掉组件区域的效果在 DSH 0.2 上消失

- **根因是轨道语法**。DSH 0.2 把 AppFrame 的 inline 轨道从 `280px minmax(0px, 1fr) 720px` 改成 `… minmax(0px, 864px)`，而组件栏「轨道正朝哪个宽度去」的读取只认最后一段纯 px token，于是 `readTargetColumnWidth` 与 `readTargetRightbarWidth` 双双返回 `null`，`predictRailBudget` 随之失效，让位退化成 240ms + 520ms 的防抖：组件栏先跳进让出来的对话列，约 500ms 后才跳回右缘被面板盖住。实测（1920×1080，点一次「打开右侧边栏」）：修复前 grid 一帧从 1640px 到 776px、frame 上没有任何 transitionrun/start/end；修复后 11–13 个中间宽度逐帧插值、事件齐全，组件栏右缘全程钉在 1920（`scripts/verify-swallow-20.cjs`，9 项断言）。
- **设置抽屉（组件区域）跟着一起被吞**。它的 `right` 声明被后加载的 `panel.module.css` 用原始 `--dsx-rightbar-w` 覆盖（同特异性、导入在后），于是不再跟随组件栏；又因为它 portal 到 `<body>`（z-index 30），会浮在官方 0.2 右栏（自身没有 z-index）之上。现在它骑同一个变量，并把「被吞」表达成运动 —— 与侧边栏同一条 0.3s 曲线滑出右缘。

### 变更 — OpenCode 链路改为按需拉取

- **没有组件就不请求**。collector 此前无条件拉取全部数据源：一台没装 OpenCode 组件、key 也已删除的机器上，`/api/opencode-usage` 每轮都回 503，浏览器控制台因此常驻一行红字，而那是用户从未设置过的功能。现在 `hasConsumer(source)` 先看已安装组件声明的 `source`（usage / cc / sys / github），只有真的有组件渲染它才发请求；单 key 路由也不再单独请求（多 key 路由恒 200，且已经带着主键的数据）。
- **host 不再用 5xx 表达「未配置」**：`503 { error }` 改为 `200 { configured: false }` —— 可选 key 缺席是可预期状态，不该让每个客户端都记一条错误。

### 新增 — 插件列表里的图标、名称与中文说明

- `icon.svg`：36×36 viewBox、蓝→靛线性渐变、纯填充几何，留白按官方规范（内容占格子 50–60%，与内置实验性包一致），配色取自「智能体团队」（青 `#45D9E7`、橙 `#F2AF63`、主蓝渐变、浅蓝 `#7CB7FF`）。
- `locale/zh.json` + `locale/en.json`（`meta.title = 组件系统`）与 `exports["./locale/*.json"]`，README front-matter 作为第二条渠道；`package.json.description` 同时改成一句简短中文 —— 它是 `link:` 安装下唯一能解析到的文案渠道。
- 浅色 / 深色两版 App Icon（`docs/icon/app-icon-{light,dark}.svg`）。

### 变更 — 随本版一并发布的 DSH 0.2 适配（此前未发布）

- 放大浮层改为垂直裁剪，滚动时不再把卡片画到会话头与顶部菜单栏之上；turn navigator 归还产品自身的 z-index 7（不再 9 越级）；composer dock 的信息条不再被隐藏。
- 更早一轮的卡片与设置/配置页重做随本版首次发布。

## v1.8.2 — 插件在 DSH 0.2 上重新装得上

> 一次兼容性发布。DSH 0.1.7 起在**安装与启动**两道关口加了 peer 校验：插件声明的 `@deepseek-ai/dsh-*` peer 范围若不接受当前运行时，就直接被拒绝。本插件此前声明的是 `@deepseek-ai/dsh-client-ui-slots: ^0.1.0-rc.6`，而该范围在 semver 上无法接受 `0.2.0-rc.x`（0.x 的 minor 就是破坏边界），于是 `next` 线的所有用户——以及新桌面端（内置 `0.2.0-rc.x`）的所有用户——只会看到「不兼容」，插件根本不会被加载。现在范围同时覆盖两条线，而且这个结论是**在真实运行时上装一次、启一次**验出来的，不是读发布说明得来的。

### 修复 — 把插件锁在 DSH 0.2 门外的 peer 范围

- **先复现，且是在干净 profile 上。** 在 **0.2.0-rc.2** 上执行 `dsh plugin --profile web install`，插件被原样拒收：`Plugin dsh-widgets@1.8.1 is incompatible with dsh 0.2.0-rc.2: peerDependencies {"@deepseek-ai/dsh-client-ui-slots":"^0.1.0-rc.6"} …`，随后它回滚了 profile，并提示用户手工授予 exact-version 豁免；同一次启动里 bundle 也被跳过（`cannot resolve profile bundle` / `incompatible`）。
- **`peerDependencies` 放宽为 `^0.1.0-rc.6 || ^0.2.0-rc.1`。** 是并集，不是无限开放的 `>=`：每一条线都是这个插件真正跑过的边界，下一个 minor 要各自过一遍验证，而不是默认兼容。`@deepseek-ai/cordis: ^4.0.1` 无需改动（0.2.0-rc.2 自带 cordis 4.0.4）。
- **两条运行时都实测过**，用的是一次性 `DSH_HOME`（真实 home 从未用 0.2 启动过，因此不可能触发 Session V4 迁移）：**0.1.7-rc.2** 与 **0.2.0-rc.2** 都能装上、启动时没有被跳过的 bundle、能服务客户端 bundle（`__DSH_BOOT__.entries` 里有 `dsh-widgets`，载荷里含 `dsx-stats-card`）、四个槽位全部注册成功（`conversation.session.header.utilities`、`conversation.composer.dock`、`conversation.input.overlay`、`settings.section`，每个 `inject` 回调都触发）、host 半区应答正常（`/api/widgets-state` 200、`/api/sysinfo` 200 且是真实机器数据）、并且渲染出 **组件 / Widgets** 设置页，**无 console 报错、无失败请求**。唯一无法在无模型的临时 home 里验证的是「会话内的组件栏本身」——`scope: 'session'` 的槽位在配置模型之前不会挂载，这一步留给有模型的本机。
- **支持范围的文案同步跟进**：两份 README 的徽章与兼容性条目、官网的 kicker、终端标题与 JSON-LD 的 `operatingSystem` 都改为 `0.1.x / 0.2.x`——而 `website/verify.mjs`（88 项检查）依旧把手写的版本串逐条对 `package.json` 校验，正是它在版本号一变成 1.8.2 时就把这份文案抓了出来。

## v1.8.1 — 两批卡片、统一的头部阶梯，以及回来的限额

> 以修复为主线的一版，同时把 v1.8.0 之后已提交却从未发布的两批卡片一起发出。注册表从 **40 个部件单元长到 55 个**（新增 17、退役 2），分三批落地——会话与机器、设备家族、成本与待审队列——每一批都由新的 host 通道供数；另有一轮收口按车主评审重做了九张已发布的卡。在此之上是两个只有在真实组件栏上才会显形的问题：**Command Code 的月限额从所有卡上消失**（三个上游端点实测 14–21 秒，而 host 四个切片共用 8 秒预算），以及**两张相邻的环卡头部肉眼可见地不一致**（一行会随数据来去的阶梯把整个头部推移了）。本版的每一处改动，都先在闸门 diff 或探针上被证明，然后才重写基线。

### 新增 — 17 个部件单元（40 → 55）

- **第三批的四个单元**（`298cd66`）：`usage-mix`（跨平台额度看板）、`trajectory-stats`（三车道占比 + 每实例的大车道点击切换）、`heatmap-bars-wide`（30 天柱状，15 个两日桶）与 `peak-pricing-board`（时段时间表 + 倒计时，四个钉住时钟的预览状态）。`todo-board` 被并进 `task` 而不是并排发布——同 id 同顺序，已安装的 `task@2x2` 原地升级，市场里也只有一张「任务」。
- **第一批（wave 1）——七张卡，回答「agent 在做什么、这台机器好不好」**（`79063f2`）：`goal-progress`（目标阶段、目标、轮次/上限、最近变更）、`guard`（当前生效的权限档）、`jobs`（后台作业：在跑、最长、最新）、`subagent`（已派发的子代理与可续跑数）、`sys-disk`（剩余空间 + DSH 会话日志体积与近一小时增量）、`window-forecast`（5h / 周窗口会不会在重置前触及限额）与 `model-config`（agent 当前跑的模型路由 / 推理档 / 预设）。
- **第二批（wave 2）——设备家族、成本与待审队列**（`cd50a73`）：`sys-net`（由计数器差分得到逐网卡收发速率，并指出最忙链路）、`sys-power`（电池 vs 交流、电量、剩余续航、当前 Windows 电源方案）、`sys-procs`（按工作集排序的进程）、`session-cost`（用价格表给本会话 token 计价，并在旁边印出价格来源）与 `github-notify`（待审队列——唯一一张会告诉你「有人在等你」的 GitHub 卡）。
- **`sys-services` —— 本地依赖看板**（`fd66438`）：本机关键本地端点的存活与延迟（DSH web；Ollama / LM Studio 为 opt-in，关掉时**一行都不画**，这样没装的运行时不会永久挂着「down」），以及代理出口是否真的通——**端口在听不等于出口通**。
- **退役两个单元**：`heatmap-bars-wide` 并入 `heatmap-bars`（`e96acc1`），`model-config` 直接删除（`8be5852`，324 行）。这也是注册表最终是 55 而不是 57 的原因。

### 新增 — 新卡所读的 host 通道与数据

- **`/api/host/overview`**（`src/host/overview.ts`）：把网络吞吐、供电来源、Top 进程、本地服务存活与代理出口合成**一条**路由。之所以是一条：`powershell.exe` 光是启动就有约 270ms 的下限（整轮冷启动实测约 1.5s；TCP 探测 0.2–0.3ms/端口），所以电池 + 进程 + 计数器 + 电源方案由同一段合并脚本产出；`proxy` 走 stale-while-revalidate 且 handler 从不 await 它，因此首次调用之后路由不再被最贵的部分阻塞。
- **待审切片**（`src/host/github.ts` 的 `notif=1`）：GitHub 未读线程，附按原因分类的计数与最新标题；ETag 感知、仅登录态可用。
- **价格表通道**（`src/host/pricing.ts`，`/api/widgets-pricing`）：`dsh-usage-center` 存储表的**只读者**（`$DSH_HOME/storages/usage-center/pricing.json`），提供 provider 口径、生效窗口、峰谷时段与来源（按 mtime 缓存）。文件缺失或不可解析时回答 `available: false`——绝不退回本插件自己编的表。
- **五个会话形状投影**（`src/client/data/session-stats.ts`）：`normalizeModelSelection` / `normalizeGoal` / `normalizePermissions` / `normalizeSubagents` 防御式读取 host 投影，遇到不认识的成员**丢弃**而不是透传（投影的值是 `unknown`，一个会抛的选择器会连累整个 slot 里所有卡的数据），并保持 `null`（投影缺失）与 `[]`（没有子节点）的区别；`deriveTrajectory` 把已结算节点、在跑的工具调用与当前步骤时间线折成官方的轨迹三车道——**包含在飞的工作**，所以模型干活时卡是会动的。
- **`sysinfo` 的机器半边**（`src/host/machine.ts`）：`createMachineSampler()` 报告固定磁盘（`fs.statfs`）、`$DSH_HOME/sessions` 总字节数与 mtime 落在最近一小时的文件数，以及 `dsh web` 进程自身的 PID / RSS / CPU / 运行时长。

### 新增 — 共享的头部、语气与图表层

- **第三批的共享原语**（`298cd66`）：`breakdown` 图表；donut / `headRing` 配件；segments 语气调色板与数值模式；强调色（官方模型车道配色，`lanes.tsx` 也改读它）；头部的字号阶梯（标题 / 数字 / 灰字的构建器，让环头与堆叠头共用同一套排版）；42px 圆角圆盘；格子溢出守卫（预览里表现为裁切、组件栏上表现为长高，两种都会自报）；数值变化的落字动画；活数据预览（`buildLiveStats` / `buildPreviewStats`）；圆角端点规则（只有 100% 才闭合圆环）；`ConfigField.hint`。该批收尾时 G1/G2/G3/G3b/G4/G5/G7/G8 全绿：44 个单元、140 份渲染输出、24 条路由、15 项预览检查。
- **裸 `headIcon` 角标**（`src/client/render/CardBody.tsx`，契约里的 `HeadIconName`）：权限盾与 GitHub 标占据头部右槽而不带弧线，用于「配件是身份、不是表盘」的头部——这是一份**封闭**词表，因为渲染输出是离线闸门要快照成 JSON 的数据。它与 `headRing`、`corner` 共用这个槽位，一张卡只能用其中一个。
- **五档 value tone**（`64d706a`）：`danger`（已经错了）、`warn`（正在往那儿去）、`success`（因为安全所以好）、`business`（信息性的活动状态）与 `muted`（大字位只放一个 `—`，否则 20px 的孤立破折号读起来像涂黑）。档位由 widget 决定；渲染器**从不**从数值反推颜色。
- **`WidgetChart.density`**（`b32ffc6`）：图表行的相对尺寸，clamp 在 0.8–1.6。它存在的原因是：图表行高是按最紧的卡写死的预算，而 `scale` 表达不了「给这张图更多空间」——2×2 与 2×4 的 `unit` 都是 150，所以一张丢掉数字的 2×4 会空出约 44px 却无处可花。
- **峰谷规则提到共享层**（`7236f16`）：两张峰谷卡都改读 `src/client/lib/peak-schedule.ts` 与 `peak-holidays.ts`，`ZONE_OFFSET_MINS` 只导出一次；2×4 只留自己的渲染映射。已证明是纯搬移：G4 的 140 份输出**零差异**，G5 的样式表哈希不变。为一条车主已否决的「呼吸式高峰行」预留的 `breakdown[].pulse` 字段被删掉，而不是当作投机接口发出去。
- **`quota-manage` 得到带超圈的头环**（车主的要求）：`headRing`（`ratio: shown / 100`、`overshoot: true`、语气按 `primary → warn → danger` 升级），只要读数是预测或超额就把数字印成整数百分比，`src/client/render/icons.tsx` 新增 `gauge` 字形，`src/client/render/charts/donut.tsx` 处理超圈——第一圈闭合圆环，超出部分从同一 12 点起点再画一段 dash，并用一个模糊阴影圆盘（`blur(stroke * 0.45)`）压在色带**下面**，只留一弯月牙贴着尾端圆角。第二个预览状态（`simSteps: [{ over: false }, { over: true }]`）把 ratio 1.35 的超圈状态一起发出去。
- **`src/client/render/charts/quota-fit.ts`** —— `quotas` 图表格子几何的纯模块：`quotaGeometry(barW, boxH, rows, labelH, scale)` 先选出竖直方向能放下的最大正方格，再由宽度**反推**格数（`QUOTA_MIN_CELLS` 6、`QUOTA_MAX_CELLS` 32、`QUOTA_GAP_RATIO` 0.18、`QUOTA_BREATHING` 6）——宽格子因此得到更多格，而不是更宽的格。
- **图表渲染器现在是一个组件**（`src/client/render/charts/registry.ts`）：`renderChart` 改为返回 `React.createElement(render, props)` 而不再直接调用 `render(props)`，于是渲染器自己的 hooks（`quotas` 的量测 hook）落在它自己的 fiber 上，而不是 `CardBody` 的。

### 变更 — 收口：九张卡按车主评审重做

- **`guard` 的数字位改成 20px 的权限名**（`af6a34d`），并用产品自己的语义档上色：完全访问 = `danger` + `valuePulse`，工作区可写 = `business`，只读 = `success`——名字与盾牌同一个来源，标记与文字永不打架。实测放不进 124px 文本列的标签（`Workspace Write`，149.8px）或从未量过的名字退回 10px 的 `sub` 行：**小一号的真标签胜过被截断的大字**。
- **`goal-progress` 的空态移到卡片左下角**（`af6a34d`）：没有目标就没有明细行去压住卡底，所以这两行改为 `value` + `sub` 并带 `bodyAnchor: 'bottom'`，而不是挂在头部阶梯上——改前实测距顶 13px，第二行下方 76px 全是空的。
- **`sys-disk` 第三版**（`160148f`）：直接删掉 20px 的 `D: 剩余 …` 数字位（它只是把下面那行「同一块盘 + 分母」重说一遍），灰字收成一行 `legend`（会话日志字节 · 近一小时新增文件数），磁盘条用 `density` 花掉腾出的空间。等级色只出现在条上，一个阈值不再同时涂两个地方。
- **`sys-services` 的灰字回到预算内**（`8b491a3`）：探测未完成时出口图例为 `null`，失败文案截到错误码——把码包成 `出口不通（码）` 会吃掉 124px 灰字框里约 40px，把 `ECONNRESET` 截断；Ollama / LM Studio 变成带 hint 的配置行。
- **`github-notify`、`jobs`、`subagent`、`sys-procs`、`sys-power`** 在同一轮里重做——`src/widgets/<id>/README.md` 与 `index.ts` 中的标题、图例、空态与提示行——官网的生成目录同时重新生成（`website/js/data.js`、`website/index.html`）。
- **`dateKey` 不再每次调用都构造 `Intl.DateTimeFormat`**（`src/client/lib/heatmap-accounting.ts`）：按 timezone 缓存 formatter。`dateKey` 每个热力图格子跑一次，而回合流式输出时组件栏是连续重渲染的（实测 13 次网格构建/秒 = 1,196 次调用/秒；它一度成为空闲页面第二热的函数，占 10.8% 采样、约 75ms/s 单核）。

### 变更 — 16 个单元改名，改成它们真正回答的问题

- **Command Code 家族**（`src/widgets/*/manifest.json` + `_shared/locales.json`，重新生成进 `src/client/generated.registry.ts`）：额度 → **用量柱状图** / Usage Bars，窗口 → **用量环形图** / Usage Rings，用量 → **账期用量** / Billing Usage，账户 → **账户身份** / Account Identity，套餐 → **套餐档位** / Plan Tier，5h 窗口 → **5 小时窗口** / 5h Window，周 / 月窗口卡改为 **周窗口** / **月窗口**。
- **其余**：额度管理 → **额度预测** / Quota Forecast，系统监控 → **系统看板** / System Board，速率 → **解码速率** / Decode Rate，首 token 平均 → **首 token 延迟** / First-token Latency，问题 → **未关闭 Issue** / Open Issues，提交 → **最近提交** / Latest Push，GitHub 待我处理 → **待我处理** / To Review，加上热力图 / 环图 / 柱状图家族（用量热度图 → **Token 热度图**，用量柱状图 → **Token 柱状图**，用量对比 → **用量柱状图**，用量环图 → **用量环形图**）与会话成本 → **本会话成本**。
- **共享词典随后跟进**：`cc.account` → 账户身份、`cc.roleUsage` → 账期用量、`cc.roleWindow` → 用量环形图、`cc.win5h` → 5 小时窗口，额度行统一为全名——`cc.limit5h` 5 小时 → **5 小时限额** / 5-hour limit、`cc.limitWeek` 周 → **周限额** / Weekly limit、`cc.limitMonth` 月 → **月限额** / Monthly limit；Command Code 的限流预测文案从「打满」改为「触及限额」（`fillIn` "cap in {d}"、`noFill` "no cap · {d}"），剩余重置 → **额度重置** / Quota reset，`usage-mix` 的图例变成 `{win} · {at}`。

### 变更 — 头部是一条定高阶梯

- **环头永远画满三行**（`src/client/render/CardBody.tsx`：`figureRung(reserve)` / `captionRung(reserve)`）。环是与阶梯的渲染高度居中的，所以一行随数据来去的阶梯会推移整个头部：实测（side 150）没有灰字的「套餐总览」是标题 15.7 / 数字 35.3 / 环 13，而**有**灰字的同一张卡是 13 / 32.6 / 17.3（标题与数字下移 2.7px，环上移 4.3px）。缺失的那行现在用不换行空格**占位**，这也是两张相邻卡终于穿上同一个头部的原因；裸角标头保留原来的顶对齐规则——它的阶梯高度不移动任何东西。
- **同一轮的其他部分**：`pinnedByChart`（每张图表卡都固定为 `unit × unit`）、`ELASTIC_CHARTS`（`line`、`lanes`、`quotas`）给图表 `flex: 1` 与 `minHeight: 0`、卡片与 `SkeletonBody` 都用 `boxSizing: 'border-box'`，以及给头部套上 `flex: 'none'`，让**只有正文**吸收高度缺口。
- **`quotas` 图表量自己的盒子**（`src/client/render/charts/quotas.tsx`）：一个 `useFittedGeometry` layout effect（ResizeObserver 盯盒子与首行标签行）、来自 `quota-fit.ts` 的正方格与格数、边界格用硬停 `linear-gradient` 画出（两种墨色都用 `color-mix(..., transparent)` 调好）、无圆角，行底对齐，余高当作呼吸空间。
- **环的墨量按绘制长度算**（`src/client/lib/arc.ts`）：`cappedArcInk` 在 ratio < 1 时返回 `ratio · 周长 − stroke`、≥ 1 时返回 `ratio · 周长`，`capGap` 降级为下限；比一个 stroke 还细的份额会在 12 点画一个端点大小的圆点（`stroke * 0.5`）而不是什么都不画。这就是「99% 的环读成 95%」的修复——旧的 `c − stroke − capGap` 在 99% 时仍留下约 7px 固定缝隙，约整圈的 5%。

### 修复 — Command Code 的月限额（2026-09-30）

- **月限额在每张卡上都回来了。** `/alpha/whoami`、`/alpha/usage/summary`、`/alpha/billing/subscriptions` 实测**连续六次都是 14–21 秒**，而 `/alpha/billing/credits` 约 1 秒——二十分钟后再测又变成 3.6–4.2 秒，也就是说这三个端点的上游延迟是**变化**的。host 却只有一个 8 秒预算，于是它们每次轮询都被丢掉，整个家族按报告原样退化：用量环形图只画两个环、额度只列 `5 小时限额 / 周限额` 而没有月限额行、额度预测退化成 `-%` 且今日推荐 `—`（它的外推需要 subscription 的套餐与账期），切换器显示 `Key 1` / `Key 2` 而不是账号名。
- **`src/host/commandcode.ts` 改为按切片规划。** `credits` 保留 8 秒，且是路由唯一 await 的切片；慢的三个给 30 秒，并在**带外**刷新。按 `(成员, 端点)` 的切片存储保留上一个好值（TTL：credits = `ROUTE_CACHE_MS`、usage 5 分钟、subscription 10 分钟、whoami 60 分钟），后台刷新绝不把已知切片抹成 null，重试地板为陈旧切片 60 秒、从未拿到的切片 15 秒，存储键是 `ref:tail`，因此换 key 不会继续吐上一个账号的数据。冷调用最多为「从未见过的切片」等 `COMMANDCODE_COLD_WAIT_MS`（1500ms）——实测 1 秒 credits 加这一段，改前是 8 秒——宿主启动时预热每个成员的四个切片。
- **客户端半边**（`src/client/data/collector.tsx`）：只要回复是降级的就安排 5 秒后补看一次——**包括首次那份本身就残缺的冷载荷**——而不再要求「当前已有完整载荷才会补看」。月限额因此在页面加载后约 25 秒内出现，而不是等 60 秒轮询。
- **对真实上游验证**：`docs/probe-cc-pool.mjs`（同一轮修好：渲染层已搬到 `families/cc/data.ts` + `renders.ts`；探针现在会等过路由 memo 拿到**完整**池、遇到 null 切片只判失败不崩溃，并额外渲染额度预测）**92 条断言全绿**——池月 40.5%、Physicolor 78.7%、Sparxie 2.1%、真实账号名、额度预测 66% / 账期 10-10 / 今日推荐 160M；修复前同一探针挂 24 条。新 `docs/probe-cc-slices.mjs` 用可控延迟的 fetch 桩钉住流水线本身（13 条断言：不为自己没有的切片阻塞、带外补齐、刷新失败保留 last-good、按 TTL 重取、memo 仍合并突发），`--live` 还会打印真实上游逐端点的延迟。
- **G7 保持全绿**：instant 桩下首个 body 依旧完整，17 个路由案例的状态与形状不变。

### 修复 — 真实组件栏上暴露的缺陷

- **图表卡撑破格子。** 2026-09-29 实测 Command Code 额度卡在 160px 槽位里盒出 172.8px，格子溢出守卫画了红框；图表卡现在固定尺寸（`pinnedByChart`）并让正文弹性吃掉剩余高度。同一轮还修了头部被压缩（`AllUser` 灰字从 15px 被挤到 6.3px，而下面的图表仍溢出 10px 并盖住它）与骨架屏（原来只设 `minHeight`，160px 的格子站成 160 × 181）。
- **React #310 会清空整个组件栏槽位。** 渲染器内联调用时它的 hooks 落在 `CardBody` 的 fiber 上，于是普通的「先无图、后有图」切换（`/api/commandcode-usage` 先 503、后成功）会渲染出比上一轮更多的 hooks，DSH 的 slot 边界随即清空抽屉；`renderChart` 现在创建真实元素。
- **额度行曾是方格纸碎片。** 卡片 132px 的条上排 24 格，出来是 3.6 × 12px，而官方行在 740px 条上约 28 × 26px；格数现在按正方间距由宽度推导，读数落在的那一格按其精确份额填充，而不是被四舍五入掉、也不是留下裸露的卡底。
- **轨迹占比溢出格子。** 这张卡带着一行 `segments` 图表 76px 预算里没算的图例，于是 150px 格子里站成 161px（红色守卫框）；车道名移到数字自己那 29px 的行上。`usage-mix` 的数字 + 灰字需要 45 + 65px，而环只留约 64px，因此在预览里被裁切——灰字改为独立的图例行，也就是它高度审计里本来就算过的形状。
- **第三批抓到的真实缺陷**（`298cd66`）：头部数字被渲染两次（`headRing` + `headAfter`）、毫秒数被送进 token 格式化器、池序号表整体高一位、以及一个点了没反应的预览开关。
- **overview 的第一对吞吐量改为秒级到位**（`src/host/overview.ts`，`fc6eb61`）：PowerShell 计数器是累计值，所以采样器在首次快照后 2.5 秒再排一次，而不是让第一张卡干等一整个 TTL。**通知会说明分页被截断**（`src/host/github.ts`）：整页 30 条线程会让 `count` 变成下限，载荷现在明说这一点。
- **`lib/client.js` 重新构建**（`e57da93`）：有并行写入者改了缓存环的字形几何，构建产物不再落后于源码。
- **两处「什么都没在测」的断言被修好**：`docs/verify-i18n.mjs` 断言的 `card.task.sub` 已从词典删除（它只证明了该键仍报 MISSING），现在断言 `card.task.small` → `active · 2 pending`；`docs/verify-skeleton-shapes.cjs` 新增正方形格子断言（卡片必须 `w × w`，2×4 不得比宽更高），`docs/market-test.cjs` 跟随改名后的热度图标签。

### 变更 — 闸门、探针、预览与文档

- **G7 `scripts/snapshot-host-routes.mjs` 增加案例**：`/api/host/overview` 与 `notif=1` 切片（`98e82ba`）、价格表通道（`0c41433`），让「注册了却没有案例就是红」这条规则保持诚实——今天共 17 个案例。
- **离线卡片画廊**（`scripts/preview/gallery.mjs`、`src/client/render/preview/gallery.tsx`、`tsdown.gallery.config.ts`，`28e05db`）：一条命令打包渲染闭包，写出一个用**真主题 token**（由 `scripts/preview/dump-theme-tokens.cjs` dump）的页面，把每一格截图进 `docs/preview/cards/`，并写出一个**头部阶梯 fixture 页**供 `docs/probe-head-ladder.cjs` 量测——「没有灰字的环头」是任何 widget 预览数据都到不了的状态，也正是出缺陷的那个状态。探针在 150 / 190 两种尺寸、六种头部形状上钉住 49 条断言（标题钉在内容区顶端、标题→数字 4px、环 y 与环直径在所有环变体上唯一、灰字行是占位而非丢失、无溢出）。
- **实机组件栏仍单独跑**（`98a2a38`、`be8e7fd`）：`docs/probe-batch3-live.cjs` 驱动真实 GUI，检查离线画廊查不了的事——每张卡的数据源在运行中的会话里是否真的解析得出，因为投影缺失的卡会渲染 `null`，在组件栏上留一个洞。它会快照并恢复组件栏布局（`12a9d60`）：只往 `localStorage` 塞值是不够的，应用会把自己的布局同步回来。
- **基线在「有意变化」处才刷新**（`ae0db31`、`695ecc8`，加上 `docs/architecture/baseline/render-snapshot.json` 里的超圈预览状态），随版本一起的还有 `docs/preview/cards/` 下重新生成的 96 张卡片截图——它们就是评审面。
- **`docs/architecture/CODE_MAP.md` 新增七条不变量（10–16）**：图表卡固定为格子、头部永不被压缩、图表渲染器按组件渲染、骨架屏就是格子本身、额度格为正方且格数由宽度推导、改名要过两条适配探针、超额表盘用 `headRing.overshoot`。
- **本批的研究与 worker 文档**：第三批的 brief、规格与两份数据审计（`cf40933`、`HOST-DEVICE-AUDIT.md`、`PROJECTIONS-AUDIT.md`），第二批的设备 / 成本 / 通知规格（`38c42ce`、`75a1b8b`），交付报告（`c1d8175`、`docs/research/BATCH-3-REPORT.md`），以及那条规则——**已安装的卡在它自己的数据源应答之后才渲染，0 是一个读数，不是「没有」**（`85cf904`、`WORKER-BRIEF-V3.md`）。
- **`website/` 跟随改名与版本同步**（`website/js/data.js`、`website/js/i18n.js`、`website/index.html`），并且 `node website/verify.mjs` 现在会把每一处手写版本号与 `package.json` 对齐、把文案里的每个数量与 manifest 列表对齐——发版前审计发现结构化数据仍写着 `softwareVersion: 1.6.0`、文案仍写 40 个 Widget，而此前没有任何检查看过这两处（现在是 88 项检查）。
- **面向英文的文档补齐**（`9abbe6a`）：`website/README.md` 仍在描述重构前的目录树（`components.tsx`、`lib/*-view.ts`、指向 `client/index.ts` 的行号区间）并自称 34 个 widget——每一处替换都对照当前仓库核过，最后再跑一遍 grep，只要还有陈旧名字就不写盘；`docs/screenshots/README.md` 原来是英文标题 + 中文正文，现在整篇英文。留档一句：npm 上的 1.8.0 tarball 是在这次提交**之前**构建的，因此那一个文件与已发布的 tarball 不一致。

## v1.8.0 — 结构版本：两个巨石文件消失、类型错误归零、类型声明真正发布

> 工程版本，**卡片行为零变化**：组件栏、放大波、设置页与每个部件的表现都与 v1.7.0 完全一致。变的是代码放在哪里、闸门能证明什么，以及两处长期存在的发布缺陷。每一步都不是「看着没问题」，而是对着上一版构建验证：渲染快照（110 份输出）、编译后 CSS 的拼接、host 路由指纹与实机探针都必须完全相同；凡是有意变化的，都必须能**证明**变化恰好只有那一处。

### 变更 — 两个巨石文件消失

- **`client/index.ts`：3,795 → 308 行。** 组件栏的槽位体（网格、放大层装配、加号面板、滑动抽屉）搬到 `rail/rail-view.tsx`，成为 `createRailView(deps)`；测量层（锚点探针、右栏宽度跟踪、ResizeObserver 扇出、预算/yield 节拍，以及唯一一处完整 dispose）搬到 `rail/measure.ts`，成为 `createRailMeasure(deps)`。两者接收过去靠闭包捕获的 bridge 句柄；组合根本身拥有的两个值——`railBudget`（bridge 快照的一部分）与 `drawerEl`（由组件栏视图的 ref 写入）——留在原处，经访问器跨边界。搬移可逐行审计：组件栏 body 与原文**只差三行**，且三行都是事件处理器里的读取——它们必须读到实时的偏好绑定，而不是渲染期快照。
- **host 半：1,077 行单文件 → 九个模块 + 31 行入口。** `src/host/` 现在是一个上游渠道一个模块（`opencode` / `commandcode` / `usage-daily` / `github` / `sysinfo`）加状态文件，共用 `http.ts`（TTL memo 与请求体读取）、`exec.ts`（唯一的子进程缝）与 `context.ts`（ctx 契约）；`host/routes.ts` 是注册表，`src/index.ts` 只组装它。每个渠道导出 `registerX(ctx): () => void`，`ctx.effect` 仍由根调用，因此模块不会替插件接管生命周期。用新的 G7 闸门验证：拆分前与拆分后的 bundle 在 **14 个路由案例上指纹逐字节相同**。
- **`lib/contract.ts`：730 行 → 零 import 的 `types.ts` + `helpers.ts`。** 类型与解析器工具互相穿插，且整个模块为了其中一个工具依赖了 i18n——于是任何只想用一个类型的文件都会把词典拖进自己的模块图。67 个文件里的 68 条 import 已重接；**故意不保留 barrel 文件**，因为 barrel 会把这个耦合原样带回来。同一轮还修掉了一处泄漏到英文界面的中文：某个部件自己的英文词典里写着 `The official 轨迹 rail as a card`。

### 变更 — 死代码、token 层与验证工具

- **孤立的徽章链整条清除。** `badgeOf` 没有调用者，`widgetBadgeLabel` 只被它调用，14 个单元的 `badgeLabel` 字段只喂给这个解析器，而配置页自己的注释就记着徽章已从 UI 移除。随之消失的还有：契约字段、单元声明、四个词典键、一个无引用的图标（`GripIcon`）、一个无引用的 host 常量（`COMMANDCODE_ROUTE`）与三条死 CSS 规则（`.dsx-macts` / `.dsx-mid` / `.dsx-restore`）。一个值得留下的副作用：`badgeOf` 走后，契约模块不再 import i18n。
- **设计 token 有了唯一的家。** 两个 `:root` 块从 `card.module.css` 与 `rail.module.css` 提到 `styles/tokens.module.css`，并且第一个 import（import 顺序就是层叠顺序）。这是样式层唯一一次不是「字节级等分」的改动，因此换一种证明：未改动的样式表逐字节相同；丢掉 token 的两张表在移除该 token 后逐字节相同；新表恰好只声明那两个变量。
- **97 个探针脚本不再硬编码 playwright 浏览器修订号。** 它们写死了 `ms-playwright/chromium-1243/…`，而本机已经升版，于是所有实机探针都启动失败。现在它们解析最新已安装的构建（`scripts/lib/chrome.cjs`，可用 `CHROME_PATH` 覆盖）。

### 新增 — 为原本没有闸门的地方补上闸门

- **G7 `scripts/snapshot-host-routes.mjs`**：用假 webServer、桩 credentials/fetch 与一次性 `DSH_HOME` 加载构建产物的 host bundle，把七条路由跑成 14 个案例，比对结构指纹（键名、类型、状态码）。**注册了却没有案例的路由会让它直接红**。故意破坏过（405 → 404）并确认报红；此前 G4/G5 完全没有覆盖 host 半区。
- **G8 `scripts/verify-published-types.mjs`**：建一个临时消费方（`node_modules/dsh-widgets` 是指向本仓库的 junction），以 `skipLibCheck: false` 编译——走的是真实 `exports` 映射，声明里任何未解析的 import 都是错误而非被跳过。它第一次运行就抓到一处 reference 路径写错。

### 修复 — 发布包，以及两个「绿着却什么都没测」的闸门

- **发布包终于带上了它一直承诺的类型。** `package.json` 为两个入口声明了 `types` 并打包 `lib/types/**/*.d.ts`，但两个构建入口都关着声明产出——TypeScript 消费方因此什么都解析不到。tsdown 自带的 `dts` 选项在这里走不通（实测它会写出一个多余的 `lib/index.ts`），所以 `scripts/build-types.mjs` 走项目 tsconfig 产出 106 个声明文件，并把 `*.module.css` 的 ambient 声明拷到客户端入口旁边、由该入口引用。`lib/types/` 是构建产物，已加入 gitignore；`npm pack --dry-run` 确认声明确实进了包。
- **G4 的 harness 从不清理输出目录。** `tsc` 不会删除旧产物，于是被重构删掉的模块会留下幽灵产物，满足过期的 import——这正是当年它自己那条 `lib/contract` import 已经坏掉、G4 却照常全绿的原因。现在编译前先清目录。
- **G3 曾容忍一条全新的错误**，只因它的错误码恰好在「计数可增长」名单上（`Cannot find module './contract'` 是 TS2307，与既有「缺 `@types/node`」同一码）。现在的容忍只限**基线里已存在**的签名：已知缺类型错误随模块拆分增长可以接受，新的未解析模块不行。

### 变更 — 类型检查变成真正的闸门

- **35 条类型错误 → 0，`pnpm check` 从头到尾全绿。** 每一条都在源头处理：装上 `@types/node` 与 `@types/react-dom`；在 `src/client/slots-service.d.ts` 声明运行时的 `slots` 服务（上游没有任何包给 cordis 的 `Context` 打这个补丁，而曾经承载该类型的 `dsh-client-runtime` 已退役——该文件只声明外壳真正调用的两个方法，并写明为什么不能直接用 `SlotCore` 自己的泛型）；读内联自定义属性的地方改用 `document.querySelector<HTMLElement>`；设置页的详情抽屉改为**一次收窄**，不再留下十几处「可能为 undefined」的读取。
- **新增 `docs/architecture/CODE_MAP.md`**：「我要改 X，去哪儿」的完整地图——单元解剖（以及生成器接受的九个 manifest 键）、四层公共代码的边界、组件栏如何显示、哪个文件拥有哪个按钮、拆在四个文件里的放大波算法、设置面、数据流、样式与 i18n 规则、八个闸门与九条不要破坏的不变量。

## v1.7.0 — 一个 Command Code 池里的每一把 Key 都在卡上，点一下即切换

> 功能版本。Command Code provider 的「账户轮换」卡片能把多个订阅挂在一个安装下（`COMMANDCODE_API_KEY`、`COMMANDCODE_API_KEY_2` … `_4`），但组件族一直只读第一把——provider 在两个账号之间轮换，组件栏却只报一个账号的额度。现在每张 Command Code 卡片都带着整池数据，点一下在 `AllUser → Physicolor → Sparxie → AllUser` 之间循环：整池合计与每个账号自己的数字同屏。2026-09-20 对本机两个真实账号实测：`AllUser` 月窗口 14.5%（Σ20.29 / Σ140 额度），Physicolor 28.9%，Sparxie 0.0%；周窗口整池 7.1% vs 各账号 14.2% / 0.0%。以下每条都由 `docs/probe-cc-pool.mjs`（68 条断言）对真实上游复验。

### 新增 — host 读整池，不再只读主 Key

- **`/api/commandcode-usage` 聚合每一个已配置的池成员。** `COMMANDCODE_API_KEY` 与 provider「账户轮换」卡片写下的 `_2 … _4` 全部走同一个 credentials seam 解析，每个成员各自请求四个官方端点（`whoami` / `usage/summary` / `billing/credits` / `billing/subscriptions`），仍是各自独立 fetch、独立超时——某个端点失败只让那一片为 `null`，某把 Key 失败只让那个成员 `data: null`，其余照常渲染。
- **成员用它自己 `/alpha/whoami` 读到的账户名做标签**（`name` → `userName`），这正是图例行显示的内容（`Physicolor`、`Sparxie`，而不是 `Key 2`）。whoami 没答上来的成员退回 `Key N`；账户名重复的（同一账号两把 Key）追加该 Key 的尾 4 位，因此循环里永远不会出现两个无法区分、会切错成员的条目。
- **载荷保持向后兼容。** 顶层四片仍是第一个成员自己的四片——这正是池化之前所有消费方读到的形状——池作为 `keys[]` 并行下发。因此单 Key 安装读到的与改动前逐字节一致（验证：探针把 `keys` 剥掉后渲染出完全相同的卡片）。

### 新增 — 点卡片切换账号

- **整卡点击循环池视图。** 八张 Command Code 卡片，加上读同一账户的「额度管理」预测卡，都带循环描述：`AllUser → <账户名> → AllUser`，完整链条进悬停提示。选择按卡片实例持久化在 `cardConfigs.ccView`——刻意与 OpenCode 池的 `poolView` 分开，两族永不共享视图，Command Code 的点击也不会触发 multikey 池的 `prefer` 调用（验证：每张卡 `cycle.store === 'ccView'`）。
- **`AllUser` 是整池合计，逐字段相加。** 窗口百分比 = `Σused / Σcap`——百分比均值会把「一个用尽的池 + 一个没动的池」说成 50%，而这两个池合起来其实用掉了额度的一半（实测：5h 0.48% → 0.5%，周 7.09% → 7.1%）。请求数、token、消费相加；`successRate` 由合计后的计数重算，因为零请求的成员上游会报 0，不能把整池成功率拖下来。账户卡在合计视图里显示通用标签 `AllUser`，底下列出各账户名——`AllUser` 是刻意的中英同形表达。
- **图例行带出当前视图**，与卡片角色词并列（`账户 · AllUser`、`窗口 · Physicolor`、`5h 窗口 · Physicolor`），所以任何一个数字属于哪个池都不会含糊——单窗口卡片尤其如此，角色词是唯一说明它是哪个窗口的东西。
- **只配置一把 Key → 完全没有切换器。** 卡片与改动前渲染一致（图例行只剩角色词、账户名回到正文、无 cycle），从未配置第二个账号的安装看到的仍是原来的样子。
- **验证**：`docs/probe-cc-pool.mjs` 用假 ctx 加载真实 host 产物、对真实账号调用真实 `/api/commandcode-usage` handler，再把本仓库的 `cc-view.ts` 现编后用真渲染工厂在三种状态下渲染——AllUser、每个账号、以及剥掉 `keys` 的单池——断言标签、各项相加（计数、消费、余额、两个窗口、月窗口）、图例行、持久化字段、过期视图回退到 AllUser、以及单池卡片不变。**ALL PASS，68 条断言**（`docs/probe-cc-pool-result.json`）。

### 变更 — 月窗口按成员各自套餐相加

- **整池的月 = 各成员自身月窗口之和。** 套餐 → 额度表是按 plan id 索引的，用整池余额去对单一套餐的额度，会把实际用了 14.5% 的整池算成 **0%**。`monthlyWindow()` 现在把每个成员自己的月窗口相加，**每个成员按自己的套餐**计量（两个 GOAT 池 = 2 × $70），这也正是 roadmap 里记的「不依赖上游补字段」的读法；套餐未知的成员保留自己的余额回退，而不会污染整池。显示的 reset 取最早的成员账期结束时间——下一次续订。
- **过期视图绝不会在不再匹配的标签下显示另一个账号的数字**：持久化的 `ccView` 解析不出来时（账号改名、Key 被删）回退到 `AllUser`。
- **README 的月窗口说明是过期的**——它仍在描述已废弃的 `used / (used + remaining)` 守恒式，并把多 Key 支持列为 roadmap 项。两处现在都与代码一致；仍未做的限制也如实写明：池的发现遵循 `…_API_KEY` / `_2 … _4` 命名约定，因为 credentials 服务只暴露 `resolve(ref)`，没有「列出所有 ref」的口子可以枚举。
- **单 Key 探针一直在断言同一条过期公式**（自套餐额度修复后就一直失败）；`docs/probe-cc-render.cjs` 现在断言基于额度的数字（`28.9%`，而不是 `34.8%`），并断言单池载荷不带切换器。

### 修复 — 额度管理 不再打印「数据不足」，头部改成「上下文已用」那套版式

- **卡片再也没有「数据不足」这个状态**，缺什么就填什么：还没拿到载荷 → 大数字 `-%`，能读到账期就照常显示账期，两个数字走 `—`；账期太年轻推不出预测 → 显示真实的已用百分比；从未用过的账号 → 全是 0。旧分支把这条消息塞进标题行的右侧槽位，也正是它把蓝色标题挤成「额…」的原因——现在任何状态下标题都不会被截断。
- **账期太年轻是一个标志，不是 null。** `planQuota` 现在区分「输入缺失」（仍是 `null`）与「还没有速率可外推」（`projectable: false`），于是 6 小时下限不再把一张「已用百分比、今日用量、今日预算都真实存在」的卡整张抹掉。对第二个池成员实测（当天早上开通，已过 0.98 h）：卡片显示 `0.0%` + `账期 10-20` + `今日用量 0` + `今日推荐 251M`，而旧版是「数据不足」、没有账期也没有数字。
- **没用过的成员，那些 0 是它自己的。** 每日日志是整台机器的，只有在本账期真的花过钱的账号才会被记账（自己汇率不可得时 `todayTokens = 0`）；它的**预算**照旧有答案——剩余额度 ÷ 剩余天数，按整池已实现的「本地 token/credit」汇率折算——因为余额和账期都是真的。速率侧绝不借用该汇率：把机器的用量投影到一个没出过力的账号上等于造数。
- **灰块在数字的行盒里垂直居中，两个 token 数字回到底部。** 按基线对齐（上下文已用那种单行灰字的做法）会让 `账期 10-10` 落在数字底边下方约 8px、离下面那行数字只剩约 12px；而把正文顶到头部下方，又会让数字行紧贴 账期、卡底空出约 55px。现在 `headAfter.smallLines` 走居中，并新增 `bodyAnchor: 'bottom'` 让额度管理恢复其它卡片那种「底部落座」姿态（foot 用 `marginTop: auto`）——实测：数字底部到卡底 **14px**（内边距 13px），头部底 132.5 vs 数字顶 185.2。标题行与大数字行之间的标准间距：150px 卡上 **4px**（沿用 4/8/12/16 节奏），不再是灰字需要的 2px。
- **`headAfter.big` 现在也认 `valueTone`/`valuePulse`**（`dsx-stats-card-value` + 呼吸类名），超预算的红色闪烁跟着数字搬出标题行后依然生效——在真实 React 树里断言过，而不只是渲染对象。
- **GPU 利用率 用同一套头部**：蓝色标题在顶，`0%` 在下一行、`53°C · 0.0 GB` 在它右侧，弹性折线依旧精确填满卡盒（`card 160 = slot 160`）。它「历史点还不够画线」的状态现在显示当前利用率与事实，而不是一句等待提示。
- **两个数字重新是同一个故事，而且是精确的。** 预算之前除以向上取整的天数，而预测用精确的剩余跨度，于是「速率落在预算的 3–4% 带内」时会出现速率超预算、预测却仍显示 98%（2026-09-20 实测：速率 258.9M vs 预算 253.4M，预测 98.5%）。现在两者都用精确跨度，`预测 > 100% ⇔ 速率 > 预算` 从近似变成恒等式。
- **真实 GUI 复验**：`docs/probe-card-head.cjs`（45 条断言，Playwright + 自签浏览器会话 cookie）从**静息 deck** 读取卡片（放大浮层里是同一批卡片的旧副本），每个池视图都由**真实点击**到达，并逐视图断言头部版式、4px 间距、灰字在右的几何、灰块是否落在数字行盒内、两个数字是否落座卡底、有无「数据不足」与两个数字本身。2026-09-20 实测：AllUser `49% | AllUser / 账期 10-10 | 77.2M / 612M`、Physicolor `99% | Physicolor / 账期 10-10 | 81.2M / 264M`、Sparxie `0.0% | Sparxie / 账期 10-20 | 0 / 251M`；截图见 `docs/probe-card-head-*.png`。数学侧由 `docs/probe-quota-manage.mjs`（逐成员明细 + 新的降级规则）覆盖，真实 React 树由 `docs/verify-quota-manage-render.cjs` 覆盖。
- **顺手修掉 SSR 探针那条过期前提**：它自己的 `previewStats` 已经漂到约 103% 的月份，所以「预览默认是平静态」一直在失败——用 HEAD 的 `quota-math` 对同一组输入算也是 102.8%（已实测）。预览现在落在约 70%，超额状态留给那个本就为它存在的 sim 开关。

### 修复 — 额度管理 头部只留账期一行，且与大数字底部对齐

- **头部不再显示池视图名**（`AllUser` / 账户名）。两行灰字堆在一起显得杂乱，现在只打印 `账期 10-10` 一行，并落到头部行的**底部**，让它的底边与大数字对齐。这是契约里的新字段（`headAfter.smallAlign: 'bottom'`）；默认仍是基线对齐，「上下文已用」卡片那行灰字保持不变。点击卡片照旧循环池视图、数字跟着变——只是不再有标签。
- **实测**（`docs/probe-card-head.cjs`，53 条断言 **ALL PASS**）：`68% | 账期 10-10 | 473M / 616M`（AllUser）、`132% | 账期 10-10 | 473M / 257M`（Physicolor）、`51% | 账期 10-20 | 473M / 1.0B`（Sparxie）；三个视图里账期行的底边都精确落在大数字底边（Δ=0px），卡片上任何位置都不再出现视图名，两个 token 数字仍距卡底 14px。`docs/verify-quota-manage-render.cjs` 在渲染出的 React 树里断言同一件事（`align-items:flex-end`、没有堆叠块）。
- **探针的状态恢复移进 `finally`**（host 重读也加了重试）：曾有一次 ECONNRESET 把房间状态留在了 walk 最后点开的那个视图上。

### 修复 — 额度管理 只计量 Command Code 套餐自己的用量，不再把整台机器的用量算进去

- **卡片的 token 侧改为只折 `commandcode` 这一条路由。** 大数字、今日推荐与 credits 描述的都是「一个套餐」，而 今日用量、近期速率与 credit→token 汇率却取自全机器每日日志——于是在同一时间段跑着的 OpenCode Go 池被算到了 Command Code 的额度上（2026-09-20 实测：卡片打出 今日用量 **758M**，而这条路由自己只服务了 **474M**；全机器当日 **783M**，其中 309M 属 `opencode-go`）。新增 `stats.commandCodeDaily` 承载这份带 provider 口径的日志，卡片不再读别的。
- **`/api/widgets-usage-daily?provider=<route>`** 让 dsh-usage-center 只折这一条路由。mode 必须是 `only`：它的 `all`/`merge` 会刻意保留整个窗口，等于把全机器地图原样还给一个具名路由。不带参数时路由行为完全不变，heatmap 系列卡片不受影响。
- **两张地图分开持有；旧 host 只会降级、不会说谎。** 客户端要求带口径的回答**回显** `provider=commandcode`；未重启的 host 会忽略该参数，此时卡片两个 token 数字打印 `—`，而不是悄悄退回混合口径。
- **`docs/verify-cc-scope.mjs` 独立仲裁**：它自己解码每一份原始会话日志（不用任何插件代码），按 **provider 路由**折出每日 token，再把卡片口径与 host 两张地图、真实账户载荷三方对照——2026-09-20：`commandcode` 473.7M vs 全机器 783.3M，被排除的 `opencode-go` 309.5M。`docs/verify-usage-daily-route.mjs` 离线覆盖路由的两种口径，`docs/probe-quota-manage.mjs` 与 `docs/verify-quota-manage-render.cjs` 也改为读带口径的地图。

### 修复 — 上游某一片没答上来时，池数值不再被就地换口径

- **池缺片就降级，绝不报一个混合口径。** host 路由对失败的上游调用写 `null`（一个端点挂掉不能把整族卡片清空），而客户端以前是默默吸收的：某个成员的 `billing/subscriptions` 掉线时，它会退回**早已废弃**的守恒口径（`used/(used+remaining)`），同时池的日历取了另一个成员的账期，于是额度管理打出 **20.1% + `账期 10-20` + `今日推荐 58.6M`**，而完整载荷是 **16.6% + `账期 10-10` + 645M**（就是开启这次修复的那张截图，2026-09-20）；某个成员的 `billing/credits` 掉线时，池塌缩成存活成员那一个窗口，打出**假的 117% 超额告警**。现在 `monthlyWindowOf` 不再把「缺 subscription 片」当作「冷门套餐」，`monthlyWindow` 只要有一个成员摆不进月份就返回 `null`——部分求和的读数**低于**真相，而额度卡读数偏低恰恰是用户无从察觉的那种错。
- **池日历改成「某一个成员的 (start, end) 对」**，不再是「最早的 start 配最早的 end」（本机实况是 09-10 → 10-10 与 09-20 → 10-20，两半来自两个不同成员，卡片于是量了一个谁都没有过的账期）。锚点取**仍在未来**的最早重置，所以已经滚过期的成员不会锚住整月；`账期` 行也改成打印那个时刻的**本地日**，不再直接切 ISO 字符串的 UTC 字段。
- **一片报缺失之前先重试一次。** `fetchSlice` 在「失败得快且可重试」（网络错误 / 超时 / 5xx / 429）时再问一次，且用更短的预算，最坏情况仍贴着原来 8s 的上限；4xx 是**答案**，不重试。
- **载荷降级时采集器会自己再问一次。** `ccPayloadDegraded`（有片缺失，或账期已经滚过）会在 15s 后补一次单发；于是上游瞬时故障是**一闪而过**，而不是整个会话的答案。新增 `docs/verify-quota-reask.cjs` 端到端复验：冻结一份真实完整载荷、摘掉一个 subscription 片再喂给页面，采样真实卡片：8.4s 时 `额度管理 | -% | AllUser | 账期 10-20 | 今日用量 10.1M | 今日推荐 —` → 38.3s 时 `75% | 账期 10-10 | 今日用量 480M | 今日推荐 649M`，且第二次请求是页面自己发的。
- **credit→token 速率要求日志**覆盖**整个账期。** 日志从中途开始会低估分子，而低估的速率不只是把速率算小——它把**以 credits 计的速率**算大，这正是刚打开页面时（dsh-usage-center 的日表还没到，退回浏览器本地日志，只有今天一行）把一个平静的 **75%** 月份变成 **247% 红色告警 + `今日推荐 1.5M`** 的来路。新增 `logCoversSince` 同时把住速率、速率窗口与借用的池速率（池速率改为逐成员按**各自账期**求和），覆盖不到时卡片打印已用百分比 + `—`，而不是编一个价。
- **`docs/probe-cc-pool.mjs` 增加「池完整性」一节**——两种缺片都让池月份变未知、日历是某一成员的 (start, end) 对且锚在仍有效的账期上、`账期` 标签是本地日、滚过期的账期会被标记以便补拉：**88 条断言，对真实账号 ALL PASS**。

### 变更 — 套餐卡显示等级徽标，预览点击走完整条套餐阶梯

- **套餐是徽标，不是原始 plan id。** `individual-goat` 以前是卡片的大数字，会以 `individual-goa…` 顶出卡片边缘；现在打印官方套餐表的名字（`GOAT`、`PRO`、`MAX`、`ULTRA`、`PROVIDER`、`GO`、`TEAMS PRO`），并且和 provider 一样在归一化后按**最长前缀**解析（所以 `individual-pro-v1` 胜过 `individual-pro`）。表外的 id 既不硬套等级也不原样输出：去掉厂商标识前缀、其余转大写，徽标始终是一个短词。
- **图例行变成账期**，用词与额度管理卡的 `账期 10-10` 一致（「套餐」这个角色词删掉了——徽标本身就说明了卡片是什么）；徽标落座卡片底部，只有非 active 状态或到期不续订才会在它下面补一行小字。
- **预览点击走的是「阶梯」。** `WidgetExample` 新增 `simSteps`：存在时，组件市场 / 组件配置里点击预览卡片会前进到下一个模拟状态，而不是翻转单个布尔值，于是套餐卡按 GOAT → PRO → MAX → ULTRA → PROVIDER → GO → TEAMS PRO → GOAT 循环。两个预览入口共用同一个 `nextSim()`，峰谷定价与额度管理的布尔翻转保持不变。
- **真实 GUI 复验**：`docs/probe-cc-plan-preview.cjs`（26 条断言）打开真实的市场面板、选中套餐的预览圆点，断言标题、账期行、徽标落座底部（34px vs 图例 18px）、原始 id 不出现——随后点击卡片七次，要求恰好是 `GOAT → PRO → MAX → ULTRA → PROVIDER → GO → TEAMS PRO → GOAT` 且账期行不变。`docs/probe-cc-pool.mjs`（73 条断言）用**线上载荷**覆盖同一张卡；截图见 `docs/probe-cc-plan-*.png`。

### 变更 — 用量 / 额度 并入「大字 + 底部落座」版式，组件预览变成真正的正方形

- **用量（cc-usage）：事实改走 figures 行。** token 总量仍是标题下的大字（右侧 `tokens`），但那一条灰字（`4821 请求 / 100% 成功率 / 消费 $26.5`，约 150px 塞进约 126px）**永远**把消费截断——现在三个事实是底部的一行三栏（`请求 4821 · 成功率 100% · 消费 $0.4676`），角色词删掉（数字自带单位）。
- **额度（cc-credits）：按官网的限额行重做。** 顶部 `69.16 credits`，下面三行——`5 小时 6%` / `周 2%` / `月 1%`（名字在左、百分比硬靠右），每行下面是 **24 格分段横条**（已用格按该窗口的紧急度着色，其余是同色淡底）。旧的 `kind: 'bars'` 双柱（连同虚线网格与 25px 标签）以及角色词、重置行一并删除。`WidgetChart` 新增 `quotas` 类型承载这些行。
- **预览台就是卡面。** 两个预览入口现在都把卡片钉在 unit 正方形里（`pinBox`），内容过高的卡片由自身 `overflow: hidden` 裁切，与轨道上的落座方式一致——改造前实测额度卡在组件市场渲染成 **200×250**，看起来就是个非正方形圆角矩形；现在每张预览卡都精确 200×200。
- **折线不再被切掉一半描边。** 0% 采样（GPU 空闲是日常）会映射到 y = 100，绘图盒的 `overflow: hidden` 把它的下半条描边切掉——在线上「利用率」卡实测：2px 描边下折线底 **754.0 == svg 底 754.0**，这正是用户报的「底部截断」。现在折线活动范围收到 `[PAD, 100 − PAD]`（PAD = 3 viewBox 单位），**填充**仍闭合到真正的底边；修复后实测折线底 **751.9**，盒底 754。时间标签行也核验在卡片内边距之内（底 768 vs 底线 769）。**因为用户报的是「偶现」，这条不靠信任**：`docs/probe-gpu-line-stability.cjs` 每 1.5s 采一次真实卡片、连采 45s（30 个样本——描边始终在盒内 2.1px、标签在底线内 1px、卡片高度从未离开槽位），`docs/probe-gpu-line-values.cjs` 则拦截轨道自己的 sysinfo 路由、喂一条合成的 **0 → 100 → 0 斜坡**，一次渲染就覆盖折线能取到的所有 y：实测绘图范围恰为 viewBox 的 `[3, 97]`，两端各有 2.1px 余量（描边 2px）——没有任何取值能切到它（截图 `docs/probe-gpu-line-ramp.png`）。
- **行高是按 2×2 预算算出来的，不是估的。** 额度重做的第一版三行量到 100px，而 2×2 卡在标题 + 余额之后只剩 81px，最后一根横条被卡底切掉；最终落到 9px 标签行 / 2px 间隙 / 9px 横条 / 行间 5px（合计 73px），并在真实 GUI 复验。
- **消费数字只保留三位有效数字**（`$10.1`、`$0.468`），不再是四位小数（`$0.4676`）：2×2 卡上第四位小数就是噪声，而且这个数字是和另外两个事实挤在同一行的。超过 $100 取整到元，低于十分之一美分显示 `<$0.001`，而不是把真实消费抹成 `$0`（线上实测：`$27.35` → `$27.4`、`$0.4676` → `$0.468`）。
- **虚线折线：一次「读不到」被画成了「断口」。** 用户反复看到的「底部截断」（这次是稳定复现、GPU 完全空闲）真正的根因不在描边：host 的 `nvidia-smi` 查询超时就往历史里记一个 `null` 样本，而折线渲染在 null 处**断开 polyline**——2026-09-20 线上实测：`history.gpu` 里有 **26 个 null（`history.cpu` 是 0 个）**，利用率卡渲染成 **2 条 polyline（15 + 3 个点）**，也就是用户看到的「断成一截一截」。现在 `plotSamples()` 会把上一次读数**向前带过最多 4 个连续 miss**（轮询窗口本身就是平均窗口，上一读数对利用率曲线就是最佳估计——Windows 自带曲线也是这么画的），开头的 null 直接丢掉而不是伪造，更长的连续 null 仍然断开（设备真的消失，卡片自身的「未检测到 GPU」状态也会用文字说明）。修复后实测：轨道卡与组件市场预览都是 **1 条 polyline、20 个点**。两端都有回归覆盖：`docs/probe-gpu-line-values.cjs` 喂**带 null 段**的斜坡并要求 1 条 20 点折线，`docs/probe-gpu-line-stability.cjs` 要求每个线上样本 `segments === 1`。
- **真实 GUI 复验**：两个新的探针——`docs/probe-cc-cards-preview.cjs`（23 条断言：严格 200×200 正方形、三个事实按 mock 值落座底部、三条限额行共 72 个格子且填充数跟百分比一致：6%/2%/1% 之于 24）与扩展后的 `docs/probe-card-head.cjs`（47 条断言，新增「折线描边整条留在绘图盒内」「时间标签留在卡片内边距内」）。同一对卡片在**线上载荷**下由 `docs/probe-cc-pool.mjs`（79 条）与 `docs/probe-cc-render.cjs`（24 条）覆盖；截图见 `docs/probe-cc-cards-*.png`。
- **探针学会了区分「上游缺片」与「版式缺陷」**：host 路由对每个成员的四个端点各自抓取，限流时某个成员可能缺片（跑整套时实测到）。账期断言现在把它记为上游状态而不是怪卡片，并接受 `Key N` 兜底标签作为按位置命中的视图名。

### 变更 — 悬浮放大的波动改为一条逐帧写入的弹簧

- **进入不再是 CSS 补间，而是一条连续弹簧。** 旧结构是 200ms 的 `settle` 补间接一段不做补间的 `follow`，而任何参数都救不了「移动中的目标」：指针每帧写一次新焦点就会**重定向** CSS transition，它从当前值重新起步、永远过不了缓入段的慢启动（真实 GPU 逐帧实测：指针走进卡片时速度只有 **0.02–1.1 scale/s**，而单次跳入是 **3.5**——进入是「鼠标挪多快就动多快」）。把目标冻结下来让补间跑完，曲线是好看了，但指针继续移动时几何已经陈旧，冻结一结束卡片就**瞬跳**到实时位置——正是用户报的「悬浮到组件之后一移动就错位」。
- **进度现在是一个显式因子**，每帧写入：`displayed[i] = 1 + (target[i] − 1) · p`。`target` 是指针的实时几何（永远最新，因此永远不构成「重来一次」的理由），`p` 是 `WAVE_SPRING` 在静息（`0`）与激活（`1`）之间的取值。两者都连续，乘积自然连续：进入 / 跟随 / 离开是**一条不中断的曲线**，两个方向同一公式；被打断的进入从实时的 `p` 反向，不跳变。弹簧用的是与 `dsh-usage-center` 图表补间共享的 Apple 参数化写法（`response 200ms`、`bounce 0.1`）——约 250ms 收敛、约 0.15% 过冲（默认档位下约 0.4px）。`prefers-reduced-motion` 下一帧直接到位。
- **相位机整体删除**：`animPhase` / `settle` / `follow` / `return`、`setPhaseNow` / `setPhaseAfter` / `phaseTimer`、`MORPH_MS` / `SETTLE_MS`。`leaveRail` 现在只剩 `armed = false; focus = null`——离开就是把同一条弹簧反着读，因此没有第二条需要同步的路径，也不存在「补间跑完了吗」这个会落错侧的边界。
- **进入剩下的成本是合成层成本，修法是一个常驻提示。** 放大层各槽位与「＋」按钮现在**常驻** `will-change: transform`，15 个合成层在指针到达之前就已存在。按旧写法把提示挂在 hover 上实测：自然进入的首帧是**63ms** 的层提升 + 栅格化帧；改成常驻后同一进入是 **16ms、零掉帧**（`scripts/diag-hover-isolate.cjs`，P4 vs P5）。过去在组件栏空闲时把放大层翻出来 64ms 的「栅格预热」已**删除**——它几乎从不与真实悬浮重合，而常驻提示一到位，那次卡顿就再没复现。
- **逐帧验证**：`docs/verify-rail-morph.cjs`（`HEADFUL=1` 走真实 GPU，`REDUCED=1` 走减少动画路径）对「走路进入 / 单次跳入 / 走路离开」三种手势逐帧采样并给出速度包络——被重定向的曲线或瞬跳的交接无法蒙混过关：走路进入的 `maxFrameStep` 为 **0.022**，同一几何下 CSS 版本是 **0.181**；减少动画时一帧到位。状态机与滚动分别由 `scripts/diag-rail-hover-release.cjs`（11 条断言）与 `scripts/diag-rail-scroll-perf.cjs` 做回归。

### 新增 — 设置导航项用组件自己的图标

- **设置里「组件」那一格不再显示通用齿轮。** 设置外壳按 section ID 选图标，而它只认得三个内置 ID（`models` / `agent-presets` / `plugins`），其他 section——包括本插件——一律回退成设置齿轮；section 契约里也没有图标字段（只有 `id` / `order` / `label`）。因此客户端自己给本行打标记：按**我们注册的 label** 找到那个导航按钮并写上 `data-dsx-nav="widgets"`，由 `widgets.module.css` 隐藏齿轮、用 `currentColor` 的 16px `mask` 画出 app 图标的四格 motif。
- **标记有边界、可回滚。** 只动那一行——按我们自己的 label 匹配而非位置，因此不会误伤别的插件——语言切换后重新标记（label 是本地化的），并随拥有它的 effect 一起移除：关闭面板或卸载插件都不会留下带标记的节点。观察器只在 `_navList` 插入时扫描一次，对话流逐帧的 DOM 变动不需要为它付出代价。
- **它是「恢复」而不是「新造」**：CSS 半与这段标记当初是一起写的，但只有 CSS 进了提交——打标记的 effect 随一次未提交的 `index.ts` 重写一起丢了，于是规则命中不到任何节点，齿轮又回来了。（与下面骨架剪影完全相同的失效模式；现在两半都在树里，也都有探针。）
- **实机验证**：`docs/verify-nav-glyph.cjs` 驱动真实设置面板并断言：全表**只有一行**带该属性且其 label 正是我们注册的 section 文案；该行官方齿轮 svg 计算值为 `display: none`；其 `::before` 是 16×16 的内联 SVG mask；其他导航行无一被标记；面板关闭后带标记节点数为 0（截图 `docs/verify-nav-glyph/nav-glyph.png`）。

### 修复 — 加载骨架画的是它所代表那张卡的外形

- **所有数据驱动的卡片都塌缩成了同一个通用占位**（一个数值胶囊 + 两条细线），因此加载中的组件栏只能说「这里在加载」，说不出**是哪几张卡**要来——而加载 → 加载完成的那次替换还会把卡片外形换一遍。`SkeletonBody` 一直都支持七种剪影（`WidgetRenderOut.skeletonShape` / `skeletonCount` / `skeletonRows` 本来就是公开契约的一部分），但 shell 侧的 `SKELETON_SHAPE` 表连同填它的那段接线，与上面导航图标一样随那次未提交的重写**丢失**了：装载处只写了 `skeleton: true` 与按数据源的行数，于是 19 个有数据源的组件全部落到 `skeletonShape` 的缺省值 `'text'`。消费端一直在，生产端没了。
- **表已补回，并且是按组件声明的**：`usage-rings` / `cc-windows` 画三个方块（环），`sys-rings` 两个，2×4 的 `sys-board` 四个；`usage-bars` 与 `sys-gpu-line` 画**一整块**大圆角矩形（绘图区）；`cc-usage` 是贴底的三列数字行，`quota-manage` 两列，`cc-credits` 三条堆叠额度条；其余大数字卡（`usage-rolling` / `weekly` / `monthly`、`cc-whoami`、`cc-subscription`、`cc-window-*`、`sys-cpu`、`sys-gpu`）画数值胶囊 + **一行**正文——这才是诚实占位：这些卡真实正文本来就只有一行灰字（重置日期、账期、内存行），画两行等于承诺了永远不会到的内容。
- **对全部 19 个实例验证**，而不只是本机装上的那几张：`docs/verify-skeleton-shapes.cjs` 把四条数据路由永久 hold 住、注入全部 `widget@size` 数据实例，逐张量出骨架块（数量、几何、行列顺序、圆角、溢出）并按期望剪影判定——**19/19 PASS**——随后用运行前的快照恢复用户自己的组件栏状态（`docs/lib/widgets-state.cjs`）；截图在 `docs/verify-skeleton-shapes/`。

### 新增 — 连续曲率圆角

- **卡片圆角是超椭圆，不是圆弧**：`corner-shape: squircle` 让曲率从直边连续过渡进来，这正是 iOS / Figma 式圆角矩形看起来「软」而不是「切」的原因。它是原生 CSS，因此卡片的描边与 `box-shadow` 都沿同一条轮廓（用 `clip-path` 做超椭圆会把两者都切掉）；不支持 `corner-shape` 的引擎退化为普通圆角，其他行为不变。
- **两个控件，都在 设置 → 组件 → 组件设置**：开关（默认**开**——留着是为了让用户能对比）与**圆角档位**，即半径占卡片**短边**的比例（`12 / 16 / 20 / 24 %`，默认 16%）。用百分比而非像素，因为参照物保持的是圆角与边长的比例：150px 的卡片与放大到 190px 的副本不该拿到同样的圆角；`12%` 正好还原旧的固定 16px（边长 150 时）。
- **档位到达每一个会画卡片的地方**：组件栏（静息 deck 与放大层）、组件市场 / 组件配置的预览、以及加载骨架。缺的正是这段接线——`Prefs` 已声明两个字段、设置行会写、预览会读，但组件栏自己那次 `CardBody` 调用两个参数都没传，所以设置只改得动预览；`DEFAULTS` 也漏了这两个字段（`tsc` 有报错）。
- **实机验证**：`docs/verify-corner-shape.cjs` 在 15 张卡的组件栏上断言：开关为开时每张卡都带 `dsx-squircle`，且实测圆角等于 `短边 × 档位%`（边长 160、16% 档位下为 26px）；关掉开关后 15 张全部去掉该类，再打开全部回来；选 24% 档位后所有圆角变为 38px——结束时恢复为运行前读到的值。

### 修复 — Command Code 卡片不再冻结在挂载那一刻的数字

- **「额度管理」的 今日用量 / 今日推荐 恒为 `—`**：这张卡读的是按 `commandcode` 路由折叠的日 token 地图（`stats.commandCodeDaily`），而客户端**从未请求过**那个 URL（`/api/widgets-usage-daily?provider=commandcode`）——契约、宿主路由、宿主的折叠逻辑三者都在，缺的只是发起请求那一行，于是 `daily === undefined`，两个数字一起退化成「没有这个数值」的横杠。现已接通；真实载荷下渲染为 今日用量 **363M** / 今日推荐 **726M**（头部 35%）。
- **Command Code 的月环整只消失、额度管理 头部变成 `-%`**：一次降级应答（HTTP 200，但某个上游切片为 `null`）会让 `monthlyWindow()` 按设计返回 `null`（部分求和会低报），而客户端会用这份降级载荷**覆盖**上一份完整载荷，并且只在挂载 / 回合结束时才再问一次——`ccPayloadDegraded()` 当初正是为「看到降级就立刻再问一次」导出的，却从未被调用。实测三次采样命中一次（`keys[].data.*` 全为 `null`、标签退回 `Key N`）。现在降级载荷绝不覆盖完整载荷，并会于 5 秒后补问一次；请求失败也不再清空上次数值（stale-while-error）——拿不到新值就继续显示上一次的。
- **空闲时数字永不前进**：这些窗口是**账户级**的（别的客户端用同一个池也会推动它），而旧的抓取只发生在挂载与回合结束时——这正是「用量中心在动、组件栏不动」的来源：用量中心有自己的 2 s 轮询。现在组件栏开着且装了任一 Command Code 卡片时，每 60 s 拉一次账户数据；标签页隐藏时暂停，切回标签立即刷新一次。
- **开销是量出来的**（2026-09-23 实测）：一次账户 tick = 每个池成员 4 次上游读（本机两把 Key 即 8 次、1.06–1.6 s、4.7 KB，约 480 次/小时）；而 `provider=commandcode` 的日地图是 usage-center 里没有别人使用的 memo key，冷调用要重折会话日志——**10.6 s 与 21.2 s**，热时 34 ms——因此它只在回合结束与挂载时计算，绝不进轮询。宿主路由新增 20 s TTL + single-flight 缓存：多标签、降级补问、以及一次回合结束带出的两个 scope 合并为一次上游 / 一次折叠（实测冷 1063 ms → 命中 0 ms，6 次请求只折叠 3 次）。

## v1.6.1 — 组件栏按整行滚动、滚到自己的内容就停、悬停离开必定复位

> 修复版本。v1.6.0 之后仍存在的三个组件栏缺陷全部消除：滚轮按像素滚动（可能停在半行，甚至完全不动）、能滚过最后一个组件进入空白、以及指针已经离开组件后放大波仍不结束。以下每条都在真实 GUI 上实测（1578×1000，15 个组件，2 列，行距 184px），并由 `scripts/` 中随包发布的三个验证脚本复验。

### 修复 — 滚轮按整行滚动

- **最后几行永远顶不到顶**。组件栏的可滚动范围原本是 deck 自身高度减视口高度，比最后一行的偏移还短（实测：8 行 × 行距 184，范围仅 750px），于是浏览器把末尾几个挡位 clamp 掉，滚轮还在转、deck 却不动了。现在可滚动内容由几何推导：`contentH = max(rows · pitch, stackHeight) + 组件栏视口高度`，差额由一个不可交互的尾部元素在组件栏内预留，于是每一行都能顶到顶，最后一行也能。
- **停在半行**。滚轮自身的原生滚动在事件抵达主线程**之前**就已落在合成器上（实测：处理函数运行时 `scrollTop` 已经是 120），一旦动画被打断，deck 就可能停在三分之一行的位置。现在组件栏自己跑 240ms 补间、必定落在挡位上，并有一个行守卫把任何偏离网格的静止位置吸附回 `2 + row · pitch`。
- **把补间取消掉的依赖数组**。滚轮 effect 的依赖里写了 `railElRef`——一个父组件每次渲染都会重建的普通 `{ current }` 对象——于是父组件每次重渲染都会拆掉 effect，其 cleanup 在补间进行中调用 `stopTween()`。现在 ref 是真 `React.useRef`，effect 只依赖卡片尺寸与间距。
- **line / page 模式滚轮要么不动要么跳九行**。LINE/PAGE 是离散量：一个事件就是一个挡位，与量值无关。此前 3-line 事件（48px）低于像素阈值 → 完全不动，page 事件（原始 `clientHeight`）→ 一次跳九行。
- **验证**：`scripts/verify-rail-wheel-matrix.cjs`（单事件、一次滚动拆成两个事件、触控板小刻度、快速甩动、line 模式、page 模式、向上甩动、长甩到底）与 `scripts/verify-rail-scroll.cjs`（每档恰好一行、每个静止位置都是整行、任何挡位都有一整行顶齐、最后一行可达）。

### 新增 — 滚到组件结束就停

- **阈值取代无限尾部**。只有当某一行自己的卡片仍能进入视口时，这一行才允许顶到顶：`lastRow = ceil((contentBottom + 视口高度 − 行基准) / pitch) − 1`。实测：8 行、最深卡片底 1450px、视口 936px → deck 停在第 7 个挡位（1290px），继续滚动完全不动（`1290 → 1290`）。改动前会多出四个只把空白拉上来的挡位。

### 修复 — 指针离开后放大波必定结束

- **安全网把自己取消了**。此前加过一个 window 级 `mousemove` 守卫，用于在指针不再位于卡片上时结束放大波——但它的 effect 没有依赖数组，于是波活跃期间（每帧重渲染）每次 cleanup 都会清掉待触发的释放定时器，它永远没机会执行。现在守卫只挂载一次，状态从 ref 读取。
- **「在组件上」现在指在卡片上，而不是「在组件栏里」**。组件栏的盒子是 372 × 936 且大部分是空的——内边距、卡片之间 24px 的缝隙、最后一行以下的整条空白都在其中——所以旧的盒子判据会在缝隙里、第一行上方、最后一张卡右侧继续维持放大。现在逐张卡片判定并带 7px 光晕（卡片间距 24px，放大后相邻约 12px），既覆盖穿越缝隙又不吞掉空白区域。
- **六条退出路径全部复验**：`scripts/verify-rail-interaction.cjs`——离开最左卡片、离开最右卡片、沿空列向下、向下进入 deck 下方空白带、第一行上方、快速斜穿——每条都用 `document.elementFromPoint` 核对终点，绝不会把「终点确实在卡片上」误判为缺陷。

## v1.6.0 — 组件栏服从对话正文排版宽度，并被右栏面板真正吞噬

> 本次发布包含上一版 README 中标记为「未发布」的全部内容——2026-09-13 与 2026-09-17 针对真实 GUI 实测的组件栏布局重写与测量/命中测试修复——外加两个已推到 GitHub 却从未发布的提交（`context-water` 的 2×2 槽位修复与官网设计审计重构）。这是第一个组件栏不再硬占 372 px，而是依据产品自身的对话正文排版宽度推导自身宽度的版本。

### 新增 — 组件栏依据产品自身的正文排版宽度自算尺寸

- **由预算推导的几何**。组件栏只能占用阅读排版宽度之外的剩余留白：`budget = 官方对话列宽 − 官方正文排版宽度 − 74px 盒内边距`。两个数都取自产品自己发布的变量（`--dsh-conversation-column-width`、`--dsh-chat-content-width`），存在时优先实时读取 `getBoundingClientRect`——产品是在列轨道过渡结束**之后**才写这两个变量，因此单次防抖读取可能锁存到动画中途的值（这正是曾经把预算算成 0、组件栏一直隐藏到用户改变窗口尺寸为止的原因）。
- **让步阶梯取代固定占位**。偏好布局 → 少一列 → 单列缩窄（侧边 ≥ 100px）→ 完全让位（`--dsx-rail-w: 0`，不渲染任何内容，用户偏好原封不动，窗口变宽后自动回来）。
- **组件栏不再挤压阅读列**。内缩规则去掉了 `!important`；由于占位是从排版宽度推算出来的，它永远不可能超过剩余留白，因此唯一可能的失败模式是收起——绝不会把正文压到产品 `clamp(680px, …, 920px)` 的下限之下。
- **页头胶囊报告同一状态**。没有空间时渲染 `data-space="tight"`（变暗、`aria-disabled`、`cursor: not-allowed`），而不是「能点开却空无一物」。
- **实测**（视口 → 组件栏 / 正文）：1578 → 372 / 748 px，1400 → 198 / 748 px，1280 → 154 / 748 px，1120 → 让位 / 664 px。这些正文宽度全部等于产品为对应列宽给出的排版宽度；改动之前组件栏硬占 372 px，把正文压到 554 px（1280）与 394 px（1120）。

### 变更 — 右栏面板现在吞掉组件栏，而不是让组件栏在旁边淡出

- **真正的问题在层级，不在不透明度**。用 `elementFromPoint` 在每个候选宿主里注入固定测试块做探测：在 `shell.overlay` 内测试块画在官方面板**之上**（z-20 对面板的 z-10），在对话子树内则画在**之下**。组件栏的宿主从 `shell.overlay` 迁到 `conversation.input.overlay`——官方为「驻留输入卡内部渲染的浮动条目」提供的 list 槽位——于是面板从右向左扫过组件栏、逐段把它遮住，正如抽屉被盖住一样。
- **钉住而非动画**。只要面板存在（正在打开、已打开或正在关闭），组件栏就通过一个变量 `--dsx-rail-right` 钉在视口右缘；没有面板时该值与对话列锚点解析结果相同，所以这次切换不可见。关闭时面板退走，组件栏逐段重新露出。同一变量也驱动放大浮层与设置抽屉，因此组件栏拥有的任何界面都不会滞留在面板之上。
- **面板是否存在按 `max(inline 目标值, 实测宽度)` 读取**。关闭动画的第一帧，frame 的 inline grid 目标值已经是 `0px`；若信它，组件栏会在仍被面板盖住时弹回原位。
- **轨道与占用方共用一条曲线**。正文内缩改用官方 `--ds-transition-duration-slow` / `--ds-ease-in-out` token，取代原先的 `0.2s ease`，与轨道自身动画一致——layout 包把「轨道与占用方共用一条曲线」列为不变量，而 0.2s/ease 与 0.3s 的轨道肉眼可见地不同步。输入框上方的 composer 覆盖层座位（其 `right` 相对滚动体的 padding box 定位，因此跟随组件栏宽度）同规则。
- **不可见界面不再吃掉指针事件**。`[data-yielded]`（因面板占据空间而淡出）与 `.dsx-stats-drawer[data-no-room]`（淡出且没有任何东西盖着它）现在都设置 `pointer-events: none`，因此变得透明的组件栏再也不会吞掉本该给正文、或给产品列宽拖拽带的悬停与点击。

### 变更 — 用 CSS anchor positioning 让组件栏原生跟随

- **组件栏搭上产品自己的布局流程**。`[data-phase='active']`（对话宿主——实测其盒与中列完全一致；带 hash 的 `_centerCol` 类保留为回退，仅在该接缝缺失时才被选中，因此永远只有一个元素持有该 anchor name）带上 `anchor-name: --dsx-center`，组件栏的 `right` 为 `anchor(--dsx-center right, var(--dsx-rightbar-w, var(--dsh-sidebar-width, 0px)))`。锚点解析发生在动画 shell `grid-template-columns` 轨道的同一次样式→布局过程中。逐帧实测：一整次开合过程中 `|中列右缘 − 组件栏右缘| = 0.00px`。
- **JS 跟随路径不再逐帧写 `:root` 变量**（逐帧写根变量会让整个文档的样式失效）；现在它只是不支持 anchor positioning 的浏览器的回退路径，并且只在动画结束后 200ms 写一次终值。
- **ResizeObserver 改为每次测量时惰性重绑**（`observeMeasured()`），幂等，且在 shell 重建节点后能自愈。旧 observer 是在 `apply()` 期间构造的——那时 Web UI 还没挂载自己的 frame——所以每个 `querySelector` 都返回 `null`，它实际观察了**零个**元素（浏览器内核实：页面上有 19 个存活的 `ResizeObserver`，没有一个观察 `[class$='_rightbarCol']`）。这就是组件栏过去在侧边栏 300ms 轨道动画期间纹丝不动、随后瞬间跳到位的原因。
- **与面板同起同落**。AppFrame 针对 `grid-template-columns` 的 `transitionrun` 加上 frame 的 inline grid 目标值，让组件栏能在动画第一帧就预测出最终列宽（observer 的首次投递要晚约 100ms），因此组件栏的让位与面板的推进走在同一拍上，而不是组件栏迟到。
- **boot 时不再播放进入动画**：当偏好为「展开」但会话尚不可知时，首帧滑动没有合法的锚点包含块（祖先带 transform），于是 `anchor()` 解析不出任何值，组件栏会先画在左缘约 2.6s 再跳到位。恢复的布局现在直接原地出现；用户主动展开仍有滑入动画。

### 修复 — 悬停组件栏会在每个指针帧重渲染整条组件栏

- **修复前实测**（有头 Edge，1600×900）：帧间隔 p50 12.5ms、p95 41.8ms、max 129ms，15 帧 > 26ms，2.6s 悬停期间 JS 耗时 598ms——而空闲基线是 4.2ms。**修复后**：p50 4.2ms、p95 8.3ms，1 帧 > 26ms，JS 193ms，即回到空闲基线。
- **根因**：放大波把焦点状态与静息 deck、组件列表、常驻的添加面板放在同一个组件里，于是每个指针帧都会重渲染每个组件的 `render()` 输出以及添加面板里的设置页。
- **修法**：放大波拆成独立的 `RailWave` 组件；deck 与添加面板由父组件构建，指针移动期间其元素身份保持稳定，React 得以整块跳过这些子树（每帧只有 overlay 的 7–15 个 slot div 需要 reconcile）。
- **修法**：放大副本改用围绕 `top-right` 原点的 `transform: scale()` 定尺寸，而不是 `width`/`height`——几何完全相同，逐 slot 核实过（可视宽度 == `baseW × scale`，右缘偏差 0），每帧成本转移到合成器。
- **修法**：静息 deck 改为通过 `.dsx-wave-deck.dsx-wave-on` 类淡出（卡片与添加按钮），而不是逐 slot 写 inline 不透明度，因此进入放大波不再重渲染 deck。

### 修复 — 针对真实 GUI 报告的三处症状（2026-09-17）

完整测量、原始凭证与探针脚本：[`docs/verify-report3/FIX-2026-09-17.md`](docs/verify-report3/FIX-2026-09-17.md)。

- **新建会话后组件栏仍画在 hero 上（5/5 复现）**。桥接层用 `useState` + 订阅 effect，而新会话的 `conversation.input.overlay` 条目挂载的时间窗，恰好是上一个会话的 `conversation.composer.dock` 卸载的时间窗——如果 `hasSession: false` 的 emit 落在「新条目已渲染」与「effect 已 flush」之间，新实例就永远看不到它，继续保持 `hasSession: true`（组件栏被画出来、`opacity: 1`、参与命中测试，而模块级订阅者早已移除了 `body.dsx-stats-active`——两个消费者互相矛盾）。桥接层现改为 `React.useSyncExternalStore`（订阅时重读快照，漏掉一次 emit 也不会让某个实例卡死），快照按每次 emit 重建（引用稳定），并且 `body.dsx-stats-no-session` 给整个抽屉设置 `visibility: hidden`，因此会话交接时立即隐藏（用户主动关闭仍有滑出动画）。实测：修复前 5/5 次运行都把组件栏留在页面上（观察至 6s，仍在拦截指针事件）；修复后 5/5 次在约 300ms 内变为不可交互、1.5s 内卸载。
- **轮次导航器在组件栏下消失**。产品用容器查询在正文滚动容器上隐藏自己的导航器（`@container (width <= 900px)`）——而那个盒子正是组件栏让位时被收窄的盒子。这是空间契约真实且已接受的代价：组件栏展开且视口 ≤1600px 时滚动容器掉到 900px 以下，DSH 就隐藏自己的导航器。要两者兼得（既保留 2 列组件栏、又让导航器始终可见）必须只收窄消息内容而不收窄滚动盒——那是一项结构性改动，本版本刻意没做。
- **悬停导航器会显示列宽调整光标并触发拖拽**。产品把不可见的 40px 列宽拖拽带画在 `z-index: 8`，导航器的 sticky 槽位是 `7`，因此两者重叠处拖拽带赢下命中测试——这在组件栏关闭时同样能复现，因为产品自己的 `CONTENT_EDGE_BUDGET`（每侧 176px）把那条 gutter 留给了拖拽带、而不是导航器。修复纠正的是顺序而非几何：`[data-conversation-scroll] :has(> nav[aria-label]) { z-index: 9 }`——按它包含的 `nav` 选择而不是带 hash 的类名，这样产品重新构建也无法悄悄丢掉这条规则。在重叠几何下验证（1600px 视口、1200px 正文）：悬停解析到导航器（`isNav: true`），点击不再触发宽度拖拽（`width-drag started=false`），组件栏自身尺寸不变（1440 → 198，1600 → 372，1760+ → 372）。

### 修复 — 小号文字不再继承正文排版，日期标签不再折行

- **排版**。组件栏现在住在对话子树里，于是继承了正文的 14px/24px；只声明 `font-size` 的卡片规则（10–11px 的灰色 legend、日期标签）因此拿到 24px 行盒，把卡片文字高度撑开。`.dsx-stats-rail` 现在钉死应用级排版（`16px` / `line-height: normal`，两者都在 app root 上实测得到）；自带 line-height 的卡片规则仍然胜出。
- **`heatmap-bars` 日期标签**。「9.11」在 9px 字号下宽 17px，而 7 列布局每列只有约 14px，因此首/末日期折成两行、把柱子顶上去并溢出 150px 卡片（第二行被卡片的 `overflow: hidden` 裁掉）。带标签的列、折线图的角落标签、热度图的角落日期现在都显式带上 `white-space: nowrap`；带标签的列就是最外侧两列，因此约 3px 的溢出左右对称，仍留在卡片内边距里。对真实 DOM 验证：17×10px 单行（此前为 14×15/14×18px 两行），七个子标签 `scrollWidth == rect width == 17`，卡片高度回到 150px。

### 修复 — `context-water` 2×2 不再撑破 150px 槽位

- 分段图是唯一「图体为三行堆叠 legend」的图表，因此由它决定卡片尺寸。在（现已显式钉死的）`normal` 行高下，legend 行盒解析为 16px——每行 20px——于是柱条加行需要 85px，而槽位只剩 79px，卡片涨到约 155–156px 并压住下一行。
- legend 行现在显式带 `1.2` 行高（与字体栈无关），分段柱的底部间距从 10px 降到 6px（顶部间距保持 8px）。在 Edge 上经 CDP 实测：卡片 150px（此前 156px），图表 76.17px 对可用 79px。

### 修复 — bundle 重载后「组件」胶囊保持原位

- 页头工具列表中的位置只由 `order` 决定（注册顺序只在完全并列时才起作用），而 `dsh-better-sidebar` 把它的底部面板开关注册在 `order: 10`。同为 10 使两个条目并列，于是胶囊的位置取决于哪个 fiber 最后重新注册——一次 tsdown/HMR 重载或市场开关都会把它挤到那个开关之后、行的最右端。胶囊现在注册在 `order: 5`：在官方导出控件（0）与 in-app 打开（−10）右侧、在那个开关左侧，与加载顺序无关。

### 官网 — 从组件画廊到设计系统站点

展示站（`website/`，线上地址 <https://physicolor.github.io/dsh-widgets/>）不再是一个卡片画廊。完整说明：[`website/README.md`](website/README.md)。

- **设计哲学**，六条原则，每条都绑定一个真实组件与源码中的一个真实几何值。
- **DSH Widget Design Grammar**——真实常量（`cardSide 150`、`panelPadding 24`、`magnify 1.2`、`scale = unit/150`、`innerPad round(12*scale)`、`radius 16`、字号 `13/20/10`、底部间距 6、圆角 `8*scale`、`stepScale peak/r3/t^1.6`），外加一条交互式组件栏，运行插件自己的放大曲线与右锚定重排；滑杆就是产品自己的设置项。
- **Widget Anatomy**——一个按适配单位渲染的真实卡片，用实测 DOM 矩形标注内边距、圆角、字号阶梯、标题→内容的步进与操作区内缩（窄舞台上标注集合会精简）。
- **DSH Visual Audit**——13 条规则分两个显式层次：对渲染出的卡片用 `getBoundingClientRect` 做几何测量，以及声明的设计启发式，按 `round(100 * sum(w)/n)` 对全部 33 个组件打分，每个都在它发布时的尺寸下测量。例外清单报告真实发现（`context-water` +4px，`sys-gpu-line` +29px 与 `cc-credits` +33px 超出放大后的单位，`cc-window-monthly` 文案与实现不一致，`sys-board` 仅 2×4 的尺寸契约）。不声称任何美观度指标。
- **组件详情**——每个组件一个对话框，含两种尺寸变体、实测几何、规则结果与源码条目。
- **可发现性**——canonical、Open Graph、Twitter card 与一张生成的 OG 图；JSON-LD（`WebSite` + `SoftwareApplication` + 全部 33 个组件的 `ItemList`）；`robots.txt` + `sitemap.xml`；一个点出项目、DeepSeek Harness 与设计系统定位的标题/描述。画廊标记、`js/data.js` 与 `ItemList` 现在由 `website/gen-site.mjs` 从各 manifest 生成（`--check` 已接入 `verify`），因此组件名称/id/分类/尺寸/描述都出现在 HTML 源码里，供爬虫与无 JS 读者读取。临时的 `website/sync-data.mjs`（硬编码路径）已删除。
- **审计过程中发现的页面修复**——grid 轨道不再能被内容撑宽（一个 2×4 预览曾撑爆第 4 个画廊列，使每第 4 张卡片都比同行更宽），hero 字标不再比组件阵列更重，组件单位按自然尺寸预览。
- **验证**：80/80 项检查通过（静态、SEO 表面、可抓取性、grammar 数学、anatomy 测量、审计、对话框、i18n、响应式、控制台/网络），外加大节截图。

### 已知代价与前提（车主已接受）

- 组件栏在 ≤1600px 展开时，让位会把正文滚动容器推到产品的 `900px` 容器查询之下，因此 DSH 隐藏自己的轮次导航器（见上）。
- 组件栏的跟随策略优先使用官方 `data-phase` 接缝，回退到带 hash 的 `_centerCol` 类；未来若 shell 把两者都改名，就需要一个新的接缝。
- `body.dsx-hide-statsline` 仍然隐藏整个 composer-dock 席位，而不是官方 `stats` 条目；官方右栏被拖拽时，组件栏尚未抑制自身的过渡。

## v1.5.0

> 自 v1.4.1 以来的全部工作一次性发布：Command Code 账户用量组件族与 host 聚合路由、DeepSeek Harness 0.1.5 兼容与官方右栏适配、全新「额度管理」组件、每日用量数据新鲜度修复，以及告警呈现统一改为文字红闪。（本文件 v1.5.0 下的五个小节同属本版本：热度图权威口径、Command Code 三个批次的细节、GPU 利用率卡片高度修复。）

**新增 — 额度管理（2×2，Coding Plan 分组）：**

- 📊 **月窗口版式**：标题左侧、右上角是**月末用量预测百分比**，第二行是账期日期（`账期 10-10`），底部为「今日用量 / 今日推荐」两个数字（今日实测 token 与「剩余额度均摊到每天」的推荐上限）。
- 📈 **预测口径**：`已用% + 近期速率 × 剩余天数`，近期速率取**最近 3 个日当量**（前 2 个完整天 + 今天按已过比例折算，今天不足 6 小时不计入）。预测与今日推荐因此**数学同调**：预测 > 100% ⇔ 近期速率 > 今日推荐速率，不会出现「今天没超推荐、整月却显示超 100%」。
- 🔴 **超 100% 的表现**：数值本身变红并做 1.6s 呼吸闪烁（不再使用卡片四周的红色内晕）。
- 🧮 **额度换算**：余额（credits）按本账期已实现的「本地 token ÷ 消耗 credits」汇率折算为 token，与今日用量同口径；不使用 provider 侧 token 计数（同一账期两者相差约 1.7 倍）。
- 🚫 **不造数**：缺百分比/额度、账期已结束或不足 6 小时 → 显示「数据不足」；仅汇率侧缺失时今日推荐单独显示 `—`。
- 🧩 新增 `figures` 图表类型（一行「标签 + 数值」对，首块贴左、末块贴右，与标题行共用内边距）。

**修复 — 每日用量数据新鲜度：**

- ⚡ **今日数字随每一轮对话更新**：每日用量取自用量中心折叠会话日志得到的索引，而它按自身 ~30s 节奏重扫——此前一轮对话结束后卡片仍显示上一轮的数（实测同一时刻索引比独立日志折叠滞后约 0.4M）。现在客户端保留「逐 step 本地计数」，并对**今天**取 `max(索引, 本地)`（历史日永远用索引值：本地只见过本浏览器打开过的会话，绝不改写历史），每一步落定即刷新。
- 🔄 host 路由 `/api/widgets-usage-daily?refresh=1` 在每轮对话结束时让用量中心**立即重扫**（5s 节流 + try/catch，未安装用量中心时全程可选）。客户端改动刷新页面即生效；该参数属 host 代码，需重启 dsh web 后生效。

**修复 — Command Code 月窗口百分比口径：**

- 🧾 月窗口此前用 `已用 / (已用 + 剩余)` 作分母——那是一对互不相干的快照之和（$70 套餐实测 17.26 + 59.01 = 76.27），卡片读 22.6% 而官网读 ~16%。现改为 `(额度 − 剩余) / 额度`，额度按套餐表（GOAT = $70）取值；未知套餐回退到 API 自报的已用值。

**改动 — 告警统一为文字红闪：**

- 🔔 删除整套「卡片四周红色内晕」机制（`alert` 字段 + `.dsx-peak-alert` + keyframes）。峰谷定价的 **EXPENSIVE** 与额度管理的**超 100%** 改为数值本身使用 error 红并做 1.6s 不透明度呼吸（`prefers-reduced-motion` 下静止），卡片边框不再变化。

**排版 — 卡片标题行重构：**

- 📐 标题行改为**两个互相独立的 slot**（左标题、右数值）并顶对齐。此前标题与 20px 数值共享一条基线，行被撑高后 13px 标题被下推约 5px、比普通卡片低一截；现在右侧数值再用负 margin 抵消自身多出的行高，账期行因此紧贴标题。实测额度卡标题顶部与无右上角数值的普通卡一致（11px），`context-water@2×4` 行高回到 16px。

**官网 / 展示页：**

- 🌐 组件画廊补齐到 **33 个组件**（此前停留在 24，缺整族 8 个 Command Code 组件），新增 Command Code 与设备状态两个筛选，中文/英文文案同步；组件表改由 `website/sync-data.mjs` 从 manifest 生成，避免再次漂移。站点无头验证 44/44 通过。

**兼容性 — 适配 DeepSeek Harness 0.1.5 的会话快照拆分：**

- 🧩 **数据源迁移（不迁移就会静默失去全部卡片数据）**：0.1.5 把会话快照拆成两半——`useSession` 只留生命周期状态（`running` 等），聊天数据（`nodes` / `timeline` / `runningCalls`）改由新的 `useChat` 提供。composer dock 收集器此前用 `useSession(s => s.chat.legacy.nodes)` 取值；在 0.1.5 下该 selector 会在渲染期抛错，被 slot 错误边界捕获后整个 entry 退位，结果是**卡片全部拿不到数据、rail 因 `hasSession` 永不置位而消失**。现在收集器优先 `useChat`、回退 `useSession`，两条路径的 selector 都用可选链，任何一版缺失的切片都解析为 `undefined` 而不是抛错。
- 🔌 **类型与打包来源对齐官方**：`@deepseek-ai/dsh-client-runtime` 已在 0.1.5 退役，客户端上下文的类型来源改为 `@deepseek-ai/cordis` 的 `Context`；`package.json` 的 peer/devDependencies 与 `tsdown.config.ts` 的平台模块表同步移除该包。
- 🔍 **审计结论（未改代码）**：4 个 slot（`shell.overlay` / `conversation.composer.dock` / `conversation.session.header.utilities` / `settings.section`）、`register({name,id,order,label})` 选项、`__ModuleLoader__` 客户端 bundle 协议、5 个投影字段（`sessionStats` / `tokenUsage` / `contextPressure` / `contextBreakdown` / `todos`）、宿主 6 条自定路由与 `locale` 用法在 0.1.5 全部兼容；官方同槽统计行的 entry id 仍是 `stats`。
- ✅ **实测**：0.1.5-rc.2 隔离实例中 client bundle 与其余 62 个 entry 一同加载，无异常。
- 🧭 **官方右栏适配（2026-09-13 追加）**：0.1.5 的框架把右栏变成第三列 grid track（`[class$='_rightbarCol']`，由官方 `dsh-client-ui-sidebar-right` 占据），而 rail 原先锚定 `--dsh-sidebar-width`——该变量由 better-sidebar ≤0.14 提供，0.19 起它改走官方 `ctx.sidebarRight` 后不再发布，于是 rail 回退到 `right: 0` 直接压在官方右栏上。现在 rail 与「+ 添加」面板都锚定新的 `--dsx-rightbar-w`（测量 `_rightbarCol` 宽度写入，ResizeObserver 跟随官方右栏的开合/全屏/拖拽），旧变量保留为回退值，两种装配都能正常让位。
- 📌 已知待办：`body.dsx-hide-statsline` 目前隐藏整个 composer dock 槽的可见性，后续可收窄到官方 `stats` entry；官方右栏拖拽期间 rail 的过渡尚未跟随（官方用自身类名标记拖拽态）。

### 热度图 token 总量改由用量中心口径供给

> 修复：Token 用量热度图卡片的「窗口总量」与用量中心的总 Token 长期不一致。实测 2026-09-12，卡片显示 **7.72G**，真实值 **6.28G**（+23%）。

**Fix — 热度图日数据来源改为权威口径（复用 dsh-usage-center，不重复实现）：**

- 🔍 根因（三层，全部在 dsh-widgets 一侧）：① 旧版 `seedHeatmapIfNeeded` / 后来的 `HEATMAP_RECOVERED` 把**凭空写的常量**当历史播进 `localStorage`（2026-08-14/15/16 存的是 244.19M / 1639.55M / 1319.26M，日志真值 75.24M / 373.37M / 1204.72M）；② 迁移函数只「补零、不覆盖」，错误值永久留存；③ 逐步骤实时记账只在浏览器开着、且打开过该会话时才补记，闲日直接漏记（8/18 少 190.5M）。
- 🧮 仲裁证据：独立复算脚本 `docs/verify-token-total-independent.mjs` 直接解压 175 个 `session.jsonl.zstd`（多帧 zstd 逐帧解码，按 (turn,step) 取最后一次 usage 上报、四桶求和、本地时区归日）：**6,275,649,773**；用量中心 index 口径 **6,276,176,394**（差 0.01%）；旧热度图 **7,715,756,948**（+23%）。日粒度对比见 `docs/compare-token-accounts.mjs`。
- 🔗 修法（**不重写计算**）：host 新增 `/api/widgets-usage-daily`，在 dsh-usage-center 已安装时通过 Cordis 服务 `ctx.get('usageCenter')` 调用其 `getActivity()`（该方法已按会话日志折叠每日总量），把 `activity[].totalTokens` 原样转给浏览器；未安装/索引为空/服务抛错一律返回 `available:false`。`usageCenter` **不作为硬依赖**（`inject` 不变），dsh-widgets 仍可独立安装。
- 🖥 client：`state.usageDaily` 为**首选**日数据源（挂载 + 每回合结束 + 60s 轮询刷新），权威数据存在时**完全跳过**本地记账；缺失时回退到原有逐步骤记账。热度图与热度柱状图两张卡片共用该口径，卡片数值与用量中心逐日一致。
- 🧹 清理：删除烘焙历史常量与 `migrateHeatmapV2()`（含「只补零」的迁移陷阱），改为一次性 `loadHeatmapStore()`：清除旧版伪造的那 8 天（2026-08-14…08-21），**不动**任何真实累积日。回退路径宁可空、不留假数据。
- ✅ 验证：`docs/verify-usage-daily-route.mjs` 直接驱动**编译产物** `lib/index.js`，10 项断言全 PASS（服务在→原样透传、服务缺失→`available:false`、空 payload/抛错/半残行→降级不炸）。
- ⚠️ 需要重启 dsh web 才会加载新 host 路由（重启前该路由 404，卡片自动回落到旧记账，不报错）。

### Command Code 月窗口 + 三窗口数字组件 + 标题规范化

> 承接上一批：新增月用量、拆出 5h/周/月三个单窗口数字组件，并把卡片标题统一为短标题 + 灰色小字角色词。

**Feat — Command Code 窗口家族扩展：**

- 🌙 **月用量（新增）**：`billing/credits` 只提供 5h 与 weekly 两个硬 cap，**没有 monthly 窗口对象**，故月窗口按守恒推导：`已用 = usage.totalMonthlyCredits`（本期月度 credits 消耗）、`总额度 = 已用 + credits.monthlyCredits`（已用 + 剩余 = 套餐额度，实测 0.47 + 69.16 ≈ 69.63 ≈ $70 套餐），百分比 = 已用 / 总额度，重置时间取订阅账期结束 `currentPeriodEnd`。任一半缺失即降级占位，绝不编造数字。
- 🍩 **cc-windows 双环 → 三环**：5h / 周 / 月 三窗口环图（对齐 OpenCode rolling / weekly / monthly 三环形态）。
- 🔤 **环上数字独立性**：三环的百分比**不再带灰色「5h 窗口 / 周窗口 / 月窗口」小字标注**——环本身就是窗口三件套（顺序固定 5h → 周 → 月），数字单独站着；窗口名移到悬停 tooltip（与 OpenCode usage-rings 同一约定）。环上数字统一**保留一位小数**（如 1.8%、10.0%），不再四舍五入成整数。`WidgetChart.rings` 相应新增两个可选字段：`decimals`（精度，默认 0 整数，其它环图不受影响）与 `name`（仅 tooltip 用的名称）。
- 🔢 **新增 3 个单窗口数字组件**（对齐 OpenCode 单窗口卡片形态：一个大百分比 + 重置日期）：
  - `cc-window-5h`：5h 窗口用量百分比 + 重置日期；
  - `cc-window-weekly`：周窗口用量百分比 + 重置日期；
  - `cc-window-monthly`：月窗口（账期）用量百分比 + 账期结束日期。

**Polish — 卡片标题规范化（家族全体 8 个组件）：**

- 📏 产品名太长，标题一律固定为 `Command Code`，角色词改为标题下方**灰色小字 legend**：cc-whoami「账户」、cc-usage「用量」、cc-credits「额度」、cc-windows「窗口」、cc-subscription「套餐」、三个数字卡片「5h 窗口 / 周窗口 / 月窗口」。
- 🏷 市场/配置列表里的组件名同步缩短为角色词（账户 / 用量 / 额度 / 窗口 / 套餐 / 5h 窗口 / 周窗口 / 月窗口），分组名仍是 Command Code，不再重复长前缀。
- ✅ 验证：新增自包含探针 `docs/probe-cc-render.cjs`（编译真实渲染层 + 拉取真实账户数据跑 8 张卡）——**21 项断言全 PASS**：标题全为 `Command Code`、角色词落在 legend、cc-windows 三环且**环上无灰色标注**（label 为空、窗口名仅在 `name`/tooltip）、环值为一位小数、三张数字卡百分比均一位小数且有重置行、月口径 = 已用/(已用+剩余)。静态验证脚本 `docs/verify-commandcode.cjs` 扩到 8 个组件 + 共享标题键（20 项 PASS，含 live 200）。

### Command Code 组件家族 + 自动读取修复

> 承接上一条 Command Code 批次：修复组件显示「未配置 COMMANDCODE_API_KEY」的误导文案——key 完全由 host 自动读取，用户无需（也不应）手动填写任何东西。

**Fix — Command Code key 自动读取链路 + 组件状态文案：**

- 🔍 根因：组件显示「未配置」是因为 `/api/commandcode-usage` 的 host 路由尚未加载（dsh web 未重启 → 404），client 拉取失败后统一落到「未配置」文案——**与 key 无关**；`.credentials.yaml` 中的 `COMMANDCODE_API_KEY` 一直存在。
- 🧬 key 解析链路核实（credentials-local）：`resolve` 按 进程环境变量 → `$DSH_HOME/.credentials.yaml`(version+refs 布局) → `$DSH_HOME/.env` 三级自动读取，**永不进浏览器、无需在组件/设置里填写**。实测：env/.env 无此键，yaml 命中（tail WWna），四个 official endpoint 全部 200。
- 🩹 修复（两层）：
  1. **错误状态透传**：client 拉取 `/api/commandcode-usage` 时区分 404（host 未重启 → `unloaded`）/ 503（真没配 key → `unconfigured`）/ 网络失败（`unavailable`），存入 `stats.commandCodeError`；
  2. **文案准确化**：各组件的「未配置」改为按错误状态提示——「dsh web 未重启，等待 host 路由加载（重启后自动刷新）」/「未配置 COMMANDCODE_API_KEY — host 自动读取环境变量 / .credentials.yaml / .env，重启后自动生效」。
- ✅ 验证：`docs/verify-commandcode.cjs` 静态 13 项 PASS；live 404 属预期（重启后转 PASS 并自动留证）。

### Command Code 账户用量组件家族

> 本次为 Command Code 组件批次，独立于上方 GPU 高度修复（一并保留在 working tree）。新增 5 个 2×2 小组件，复用 OpenCode 用量组件的宿主代理模式。

**Feat — Command Code 账户用量组件家族（cc-whoami / cc-usage / cc-credits / cc-windows / cc-subscription）：**

- 🔌 **host 新路由 `/api/commandcode-usage`**：聚合四个 **official Command Code account endpoints**（`/alpha/whoami`、`/alpha/usage/summary`、`/alpha/billing/credits`、`/alpha/billing/subscriptions`），凭据经 `credentials.resolve('COMMANDCODE_API_KEY')`（与 OpenCode 同 seam，绝不落浏览器）；四个端点独立 fetch + 8s 超时 + 独立容错——任一失败仅该片断置 null，其余照常渲染。
- 🧩 **新增 5 个 2×2 组件**（group `commandcode`，共享渲染层 `src/client/lib/cc-view.ts`，防御式解析 null → `—`）：
  - `cc-whoami`：当前账户身份（用户名 / 邮箱 / 组织）；
  - `cc-usage`：请求数、成功率、Token 总量、消费（`$`）摘要；
  - `cc-credits`：Credits 余额（月度/免费/购买）+ 5h / 周两窗口用量条（颜色随水位 danger/warn/success）；
  - `cc-windows`：5h / 周两窗口用量环图（OpenCode usage-rings 同款三环风格，两环变体）；
  - `cc-subscription`：套餐（planId）、状态、账期结束时间、是否到期取消。
- 🎨 i18n：`_shared/locales.json` 增加 `badge.commandcode` / `group.commandcode` / `cc.*` 共 12 键 × 2 语言；市场分组显示「Command Code」。
- 🖼 预览数据：`PREVIEW_STATS` 增加 `commandCode` 模拟载荷，市场/配置预览非空白。
- ✅ 四个接口已在真实账户实测（whoami=Physicolor，plan=individual-goat，5h cap=14 / 周 cap=35，返回结构与文档一致）；构建通过（registry 29 组件，tsdown node 11.3kB / client 204.7kB）。

### GPU 利用率卡片高度修复

> 本地修复，尚未 bump 版本 / 发布。回滚基线：`git HEAD 2fdacf8`（v1.4.1），磁盘快照见 `docs/backup/2026-08-31-gpu-line-height/`。

**Fix — sys-gpu-line 2×2 悬浮时卡片高度异常（≈176px）：**

- 🐛 根因：GPU 利用率卡片的**内容固有高度 ≈178px**（左下大数字 + sub + 固定 68px sparkline + 标题行），超出 2×2 卡片的 150px 盒子——卡片自身只有 `minHeight`，高度由内容决定，静止时即撑破 slot 28px；悬浮放大（magnify 1.25）时更糟（overlay 卡片 212px vs slot 186px），视觉上就是「悬浮后卡片莫名变高到 176 左右」。
- 🩹 修复（两层）：
  1. **弹性 sparkline**：line 图表改为 `flex:1` + `height:100%` 弹性容器，卡片在 `stretchChart`（仅 line 图表卡）时固定 `height: unit`，sparkline 吃满剩余空间——内容永不超出盒子，任意 cardSide / 悬浮放大倍数都自适配。
  2. `stretchChart` 声明位置修正（TDZ）：`body.push` 立即求值，声明必须 precede 于使用（首次构建因声明后置报 `Cannot access 'stretchChart' before initialization`，已修正并复验）。
- ✅ 实测（真实 3080 页面 + playwright，`docs/probe-gpu-height.cjs`，本机 cardSide=150 / magnify=1.25 / realtime）：
  - 静止：GPU 卡 slot 150 = card 150（修复前 card 178）；其它 10+ 张卡均 150。
  - 悬浮：overlay slot 186 = card 186（修复前 card 212）；扫掠衰减 185→177 平滑，移出熄灭。
  - 设置页配置预览（CardBody 同路径）：150×150（修复前 234）。
  - `CONSOLE_ERRORS: []`，`verify-*` 回归不受影响（未改 chart 其它分支与注册契约）。
- 📝 已知边角：`上下文已用`（context-water）静止 cardH=156（超出 6px，内容少、不破坏视觉，非本次报告项）；line 分支注释同步更新。

## v1.4.1

> 本次发布包含整棵工作树：**系统监控组件族**（下）、**侧栏抽屉动画**、**用量一位小数修复**（此前未发布的 v1.4.2 / v1.5.0 工作记录）。

**系统监控组件族（本机设备信息）：**

- 🖥️ **新增 5 个设备信息组件**（市场「设备状态」分组——与 DeepSeek Harness 自身的「系统」分组区分）与 host 路由 `/api/sysinfo`（CPU 利用率 = 两次轮询间 `os.cpus()` 增量采样、内存 = `os.totalmem/freemem`、GPU = 单次 `nvidia-smi` 查询，~1 秒缓存 + 120 点采样历史）：`sys-cpu`（CPU 利用率大数字 + 内存占用行）、`sys-gpu`（显存大数字 + 利用率/温度，不显示型号，大数值保持左下角）、`sys-rings`（CPU/GPU 利用率双环形图）、`sys-board`（2×4 综合看板：CPU/内存/GPU 利用率/显存四环 + 标题行右端 GPU 短型号与温度，无 0/0 GB 冗余行，环下数值与名称同行如「43% CPU」）、`sys-gpu-line`（GPU 利用率折线：Windows 任务管理器风格面积折线，底角首尾时间标签；**采样窗口 10–30 点可选、默认 20**（组件配置下拉），只画最近 N 点避免折线无限压缩；client 侧自积累历史回退——旧 host 也能画线，host 重启后自动切回长历史）。共享逻辑收在 `src/client/lib/sys-view.ts`。
- ⏱️ **每组件可设刷新间隔**（组件配置）：5 / 10 / 30 / 60 秒预设 + 自定义秒数，默认 10 秒；collector 按已装 sys-* 实例的**最短间隔**轮询（钳制 5–60 秒），host 侧 ~1 秒缓存保证同一时刻多个组件只 spawn 一次 `nvidia-smi`。
- 🚫 **CPU 温度刻意不做**（先调研后舍弃）：Windows 无免特权稳定 CPU 温度源（WMI 热区在多数主板不可用——本机已实测读不到；LibreHardwareMonitor 属外部运行时依赖）。GPU 温度经 `nvidia-smi` 开箱即用；无 NVIDIA GPU 时组件优雅降级（「未检测到 NVIDIA GPU」）。
- 🔄 **sys-gpu / sys-cpu 大数字切换**：整卡点击循环（GPU：显存 → 温度 → 利用率；CPU：利用率 → 内存），组件配置下拉「大数值显示」同步；`cycle.store` 字段使系统组件的循环与用量池视图互不干扰。
- 🎨 排版：用量环图环下仅百分比（不再显示 滚动/周/月 文字）；环形图环与下方文字 4px 间距（柱状图节奏）；折线图与底角时间标签 3px 间距。
- 🛡️ **P1 崩溃修复**：usage 窗口裸访问（`u.rolling.percent`）遇畸形负载即抛错、整条 rail 消失——现已双层防护（窗口级 `winPct()` 降级 + 每卡渲染 try/catch 隔离），任何单卡异常不再隐藏其他组件。
- ✅ 新增自包含验证：`docs/verify-sysinfo.mjs`（host 路由形状/缓存/增量/历史，12 项）、`docs/verify-usage-guard.mjs`（崩溃防线回归，5 项）、`docs/probe-sysinfo-live.cjs`（运行中服务探测）。

## v1.4.0（项目官网 — 首个公开发布版）

- **以 v1.4.0 发布** — `dsh-widgets@1.4.0` 已上线 GitHub 与 npm；项目官网经 GitHub Pages 公开于 `https://physicolor.github.io/dsh-widgets/`。插件代码零改动，本次 bump 只为发布官网。
- **项目官网 / 组件展示页** 新增于 [`website/`](website/) — 单页静态站（HTML + CSS + 原生 JS，无框架）：hero 为 3 行组件栏动画，一行 copy 即用的安装终端，**全部 19 个真实组件**的画廊（按 5 个真实分组筛选），设计哲学的正反例对比，「如何创建组件」五步指南 + 从需求表单生成组件规格，以及简洁的贡献说明区（带文档/issue 链接）。
- **自包含验证** [`website/verify.mjs`](website/verify.mjs)：JS/CSS/HTML 语法检查 + Edge 无头 CDP 渲染 — 桌面（1440/1920）、平板、手机视口共 44/44 项全绿，覆盖默认浅色主题、默认中文、zh↔EN 全站切换、深色主题持久化、真实组件 token 校验、i18n 键完整性、液态玻璃光泽、控制台/网络监控。
- **组件预览就是组件真实渲染** — `previews.js` 1:1 移植了插件自己的 `PREVIEW_STATS`、`format.ts` 辅助函数、逐单位 `render()`，以及 `CardBody` / `ChartBlock` 的缩放公式；配色是取自真实 UI 的 DSH token（浅色 `deepseek-500` / 深色 `deepseek-400`）。不臆造设计系统，也不碰插件代码。
- **Hero = 约 1150px 的首屏**：左侧叙事列（标题 / 中英双语描述 / CTA / 统计），右侧为真实组件阵列（沿用插件网格规则：`cardSide 150`、`panelPadding 24`、2 列组件栏宽 372px、2×4 宽卡 = 324px）；安装终端作为 hero 的页脚。
- **液态玻璃导航** — 真实折射 + 光泽：`backdrop-filter` blur+saturate + 斜向高光（`::before`）+ 缓慢漂移的光带（`::after`，`nav-sheen` 11s）。只有装饰层在动，文字与图标保持稳定。
- **Playground 与 Demo 已移除** — 官网现为五个区块（Hero、Widgets、Design、Create、Contribute）；所有组件展示统一走 `DASH_PREVIEWS.render()` 适配器，「模拟」标签不再存在。
- **完整中英双语** — 首次访问默认中文 + 浅色；导航切换经单一字典（`i18n.js`）整站换语言。深色保持按需开启并持久化。
- **Hero 统计数字**改用 HarmonyOS Sans（非等宽）；保留 `tabular-nums` 以便对齐。
- **页脚精简**为单行（仅品牌 + 链接）。
- **Bug 修复**：usage-bars 图表标签（x 轴）不再溢出图表容器 — 图表外层改为按内容定尺寸，与真实 `ChartBlock` 一致。
- 插件代码零改动 — 无构建/注册表影响。

## v1.3.3（插件 — OpenCode 用量实时刷新）

- 🔄 **OpenCode 用量不再「仅挂载拉一次」**：用量组件族（用量对比 / 环形 / 滚动 / 每周 / 每月）此前只在 collector 挂载时 fetch 一次，而 `conversation.composer.dock` 在会话间被组件复用——刷新或新建会话才会重新挂载，导致继续对话/切换会话后用量停留在旧值。现在 collector 在**每次对话完成（`running` true → false）时重新拉取** `/api/opencode-usage` 与 `/api/opencode-usage-multi`（多 Key 池），回合结束后配额扣减即时上卡，无需刷新；进行中的回合不会重复请求。

## v1.3.0
**架构 — 组件单元化 + 构建期发现（ARCH-001：组件单元化、契约、低冲突注册表、多 agent 隔离）：**

- **每个组件都是一个独立单元**，位于 `src/widgets/<id>/`（`manifest.json` + `index.ts`）。旧的单体文件 `src/client/widgets.ts`（全部 19 个组件 + 全部渲染 + 手工维护的 `WIDGETS` 数组）已删除；组件文案从共享的 `i18n.ts` 字典移入各单元自己的 manifest。
- **注册表改为生成、不再手改**：`scripts/gen-registry.mjs` 在构建期扫描各单元目录，生成 `src/client/generated.registry.ts`（`WIDGETS` / `ALL_IDS` / `ALL_INSTANCES` / `STATS_WIDGET_IDS` / `DEFAULT_INSTALLED` / 合并后的 `WIDGET_LOCALES`），并做三方 id 一致性校验（目录名 === manifest.id === index.ts 里的 id 字面量）。`pnpm build` 会先重新生成；注册表过期时 `pnpm check:registry`（以及 `pnpm check`）会显著失败。
- **并行 agent 安全**：创建组件 A 永远不需要改组件 B 的文件或任何中心注册表 — 一个 worker 只动自己的单元目录，注册在构建时自动完成。已用两个并发 worker agent 创建 TEST-A/TEST-B 单元做端到端验证（并行创建测试，验证后即删除两个单元）。
- **共享层拆分**（`src/client/lib/`）：`contract.ts`（组件契约 + 解析器）、`format.ts`（纯格式化器 / 网格构造）、`usage-view.ts`（OpenCode 用量族渲染）、`heatmap-accounting.ts`（热度图自记账，原样搬出 shell 入口）。
- **逐组件 i18n**：组件文案存放在各单元的 `manifest.json` 中（用量族文案统一放在 `src/widgets/_shared/locales.json`）；shell 字典只保留 shell 自身 UI 文案。合并与注册在 apply() 时通过 `WIDGET_LOCALES` 完成。
- **预览模拟数据（Example）归组件自己所有**：过去硬编码在 `components.tsx` 里的市场/配置预览特殊逻辑（热度图窗口对齐网格、寄语占位符、峰谷定价模拟基准）现在写在各单元的 `example` 字段里，由 shell 通用套用。带自定义预览数据的新组件不再需要动共享代码。
- **模板**：`src/widgets-template/` 存放骨架与契约指南；它在物理上位于发现根目录之外，因此模板永远不会被注册。
- **逐组件 CSS 现在安全**：`tsdown` 的 CSS-module tag id 改用相对 src 的路径，而不再是裸文件名（两个都发布 `index.module.css` 的单元不再碰撞）。
- **市场分组名改为字典驱动**（`group.<group-id>`，回退到组件名），不再是硬编码映射表。

## v1.2.3
**性能 — 右面板开合动画掉帧修复（与 dsh-better-sidebar / dsh-ui-harmonizer 协同）：**

- 🧊 rail 与放大 overlay 的侧移从 `right` 属性动画改为**合成器 transform 平移**（`translateX(calc(var(--dsh-sidebar-width) * -1))`，`right:0`）：better-sidebar 面板开合时 rail 整树在合成层平移，卡片/热力图零逐帧 reflow；之前 `transition: right` 每帧重排整个 rail 子树，与对话列的 margin 动画叠加后随对话 DOM 规模掉帧，且两过渡相互不同步。
- 🗑️ 移除卡片 slot 常驻 `will-change: top,width,height`：此前两套 deck（静态+放大层）× N 张卡片全部常驻独立合成层，膨胀 GPU 内存与每帧合成成本；短 tween 由浏览器自动提升层，无需常驻。
- ✂️ 放大 overlay 卡片体改为**仅在真正放大时渲染**（slot div 常驻保持几何 tween 无缝）：静息时 rail 常驻 DOM 减半（热力图等重组件不再双份渲染）。
- 🔗 与 dsh-better-sidebar / dsh-ui-harmonizer 保持同变量同 duration/easing（`--dsh-sidebar-width` + `--ds-transition-duration-slow` + `--ds-ease-in-out`）；拖动（`body[data-dsh-sidebar-dragging]`）仍即时跟随；`prefers-reduced-motion` 关闭过渡。

**掉帧数值对比（playwright + 本机 Edge 实测，better-sidebar 右面板开合动画窗口）：**

| 场景 | 修复前 | 修复后 |
| --- | --- | --- |
| 重会话动画掉帧率（帧间隔 >26ms 占比） | 20–31% | ≈ 0–1.4%（rail 开/关/禁用动画三者无差异，即噪声） |
| 主线程长任务 | 每动画多达数个、单次 60–210ms | 0 |
| 组件栏开启 vs 关闭之差 | 明显（打开即卡） | 无差异（开启 = 零额外成本） |
| 滑动路径 | `right`/`margin` 逐帧 layout（全树 reflow） | transform 合成平移（合成器） |
| 常驻合成层 | 每卡片 × 双层 deck 全部常驻 | 0（tween 自动提升、结束即释放） |

→ 组件栏开启引入的掉帧从「每动画丢约 1/3 帧 + 数百 ms 长任务」**降到 0**：组件常开下开关右面板与关闭组件时同样丝滑（典型会话全程 60fps）。重会话（数千 DOM 节点）下对话列宽度过渡仍约 ~10% 掉帧——与组件无关（关闭组件同样存在、属 UI 协调层），已列入 Roadmap。

- ✔️ 自包含验证 `scripts/verify-sidebar-anim.cjs`（playwright-core + 本机 Edge，连 3080）：rail `transition-property=transform`；面板开合后 rail 右缘 = 视口宽 − 面板宽；消融测试——禁用 rail / 对话列动画后掉帧 1.4% / 0.6%，证明 rail 侧贡献已归零。

**新增 — 多 Key 用量联动（配合 dsh-multikey-pool）：**

- 🔑 新 host 端点 `/api/opencode-usage-multi`：解析全部池内 Key（`OPENCODE_GO_API_KEY` 主 + `OPENCODE_GO_POOL_2..9` 备用）逐把拉取用量，并计算「共同用量」total（滚动/周/月各窗口按可用 Key 数量比例取平均，状态与重置跟随用量最高的一把）。
- 🔄 用量环图 / 用量对比 / 滚动用量 / 每周用量 / 每月用量组件支持**单击整卡循环切换视图**：总 Key → Key 1 → Key 2 → … → 总 Key；当前视图以 legend 形式写在大标题正下方（「总 Key」「Key 1」「Key 2」……），切换选择经 `cardConfigs.<实例>.poolView` 持久化，跨刷新与跨浏览器保留。
- 🍩 按压弹性动画：可点击组件按下瞬间 scale(0.93) 快进慢出，松开以弹簧曲线回弹（`cubic-bezier(0.34,1.56,0.64,1)`），符合官方按钮手感；`prefers-reduced-motion` 不受影响。
- 🎯 点击与真实使用联动：切到 Key N 时同步通知多 Key 池把该 Key 设为主力（`/api/multikey` prefer），切回总 Key 自动解除手动优先——「看到的」就是「正在用的」。
- 🧩 单 Key 环境自动退化为原行为：池内只有主 Key 时组件照常显示主 Key 数据，不出现切换交互。

**新增 — 全面中英文适配（跟随 设置 → Language 即时切换，无需刷新）：**

- 🌐 接入官方 `locale` 服务（`ctx.get('locale')`）：全部 UI 文案改为字典驱动——设置页（组件配置/组件市场/组件设置）、右侧组件栏（卡片标题/数值/legend/角落按钮/添加钮/aria）、组件市场卡片、configSchema 表单、峰谷定价窗口、任务/上下文/寄语卡片、OpenCode 用量（总 Key/循环/重置）等均有英文译文；`locale` 服务缺席时自动回退内置 zh/en 字典（探测口径与官方一致：localStorage `dsh-language` → `<html lang>` → `navigator.language`）。
- 🔑 修复：`installLocale` 现在把 zh/en 字典**注册**进官方 `locale` 服务（`register(ns, locale, dict)`）再 `bind`——此前只 bind 未注册，界面会把字典 key 原文（如 `ui.capsule`、`card.contextWater.system`）直接显示出来；注册后按 active locale 正确取词，不再出现裸 key。
- ♻️ 常驻 UI（右侧栏、页头胶囊）订阅 `locale/change` 立即重渲染；设置页导航名「组件」改为 **label thunk**（`SlotLabel` 契约），语言切换后导航自动更新，无需重新注册。
- 📖 每个组件的名称/描述/徽标/预览切换标签支持中英双语；`WIDGETS` 的 name/desc/badgeLabel/simToggle/configSchema 改为 thunk，渲染时按当前语言取值。
- 🧩 零硬依赖：未装载 `locale` 服务的组合自动走内置字典，行为与之前一致。
- ✔️ 自包含验证 `docs/verify-i18n.mjs`（Node `--experimental-strip-types` 直接跑）：双语切换、无裸 key、卸载回退全绿。

## v1.2.2
**新增 — 峰谷定价组件：**

- ⏱️ 市场新增「峰谷定价」组件（仅 2×2）：实时显示当前是否处于 DeepSeek V4 高峰计费时段。时段硬编码为北京时间工作日的 **09:00–12:00** 与 **14:00–18:00**（对应官方 UTC 01:00–04:00 / 06:00–10:00），其余时间含周末均为低峰；自定义时段设置已列入 Roadmap。
- 💰 左下角大标签与缓存命中 / Tokens 组件同款字体字号与位置：高峰时段显示红色 **EXPENSIVE**，低峰显示 **CHEAP**。
- 🟥 高峰时整卡泛起呼吸式**红色内晕**（方案 B：四边向内晕染，中央内容保持清晰，非整块实填），节奏 2.2s、幅度克制，只传递"抓紧时间"的紧张感，不做任何点击引导；`prefers-reduced-motion` 用户得到静态稳定红晕。
- 🔵 标题下方两行时段字体与 Tokens 用量下方标签同款：当前所在时段行亮起品牌蓝并微微放大（10px→12px、500→600），另一行保持弱化。
- ⏲️ 新增 30s 常驻心跳：即使没有回合在跑，stats 也会定期重建，峰谷状态在窗口边界准时翻转（此前秒级刷新只在回合运行时存在）。

**新增 — OpenCode 用量环图组件：**

- 🍩 市场新增「用量环图」（usage-rings，OpenCode Go 分组）：滚动 / 周 / 月三个窗口各一个环形图并排展示，信息与「用量对比」柱状图等价、形式为圆环。
- ⭕ 环中心保持干净（不放文字），因此环条可以画得又粗又满（stroke 5px、环径最大化）；每个环的百分比以较大字号显示在环正下方，窗口名与精确值由悬停 title 提示（紧急度配色与柱状图一致：≥95 红、≥75 黄、其余绿）。环与环间距与卡片内边距一致（2×2 即 12px），与内边距同一节奏，环径随之收紧以保持三环并排；数字与环的间距略大于常规贴合（4px），便于后续 2×1 等宽卡排版沿用。
- 🧭 原「用量对比」柱状图保留不动，两种展示并存、皆可独立安装。

**变更 — OpenCode 用量对比柱状图改为符合数据可视化惯例的比例：**

- 📊 「用量对比」（usage-bars）三根柱子不再使用固定的 ~12px 宽度加 `space-around` 均分空隙。每根柱子的列改为弹性等分卡片宽度（与「用量柱状图」每日 Token 柱同一套弹性列布局），柱间间距统一为相同的 4px，每根柱子以所在列约 60% 的宽度渲染——2×2 卡片下约 24px，与 56px 柱高比例协调（100% 满宽的版本视觉上像贴在一起的色块）。
- 🟣 柱子四角全部改成 5px 圆角——没有底部轨道的情况下直角底显得过于尖锐。
- 📏 柱子上不贴数值（迷你图惯例——三根小柱上贴数字属于 chartjunk）；精确百分比在悬停时通过原生 title tooltip 呈现，同时柱后叠加极淡的 25/50/75% 虚线参考线，不悬停也能按四分之一刻度目测每根柱子的高度。

**改进 — 预览状态切换 + 下拉箭头深色修复：**

- 🖱️ 有状态的组件（现为「峰谷定价」）在「组件配置」与「组件市场」的预览里可直接**点击卡片切换状态**（高峰/低峰），不必等到真实时段即可预览 EXPENSIVE 红色内晕与 CHEAP 两种形态；预览区同步显示「点击卡片切换：高峰/低峰」提示（该能力通过 `simToggle` 描述符声明，后续有状态组件只需加一行）。
- 🔽 修复 `.dsx-select` 下拉箭头在深色模式下不显示/不随主题的问题：箭头 SVG 作为 background-image 时 `fill='currentColor'` 不会渲染（SVG 背景图在独立图像上下文解析，currentColor 无效），改为两套显式填充——浅色模式深灰、深色模式（`body[data-ds-dark-theme]`）近白。

**修复 — 深色模式下实心操作按钮文字重新可见：**

- 🌗 实心主按钮（`dsx-btn-primary`——「已添加 / 添加 / 查看详情」）、「组件」状态胶囊的按下态、以及组件卡片内的操作按钮（primary/danger 两类）此前都用 `var(--dsw-alias-brand-primary)` 作背景并硬编码白色文字；深色模式下品牌主色渲染为近白色，文字与背景同色、完全看不见。现统一改为：primary 用 `var(--dsw-alias-state-business-primary)`、danger 用 `var(--dsw-alias-state-error-primary)` 作背景——与官方 UI 实心操作按钮同一组 token，深浅两套主题下白字均清晰可读。

**修复 — Better Sidebar 右侧边栏开启时添加面板高度不再塌缩一半：**

- 📐 添加面板的 `bottom` 此前错误地跟随 `--dsh-sidebar-width`——那是 better-sidebar 用来把 `#root` 右推的**面板宽度**变量；右侧边栏一开（如 320px），bottom 被抬升整整一个面板宽度而 top 固定，可见高度直接减半，且与先开哪边无关。现改为锚定输入框底部留白（`--dsx-input-bottom`，本就是 rail 测量注释里声明的意图）——右侧偏移仍跟随侧栏，竖直偏移永不跟随。无头实测：侧栏关闭 / 320px / 480px 三种状态下面板高度完全一致（旧规则在 320px 时 886→566px）。

**修复 — 1 列布局下 2×4 组件正确屏蔽：**

- 🧱 1 列模式下 2×4 宽卡片（占两格）无处安放。现在 rail 会隐藏已安装的 2×4 实例（暂时屏蔽、非删除——切回 2/4 列原样恢复），并市场同步提示：2×4 条目标题加删除线、右侧显示黄色「1列不可用」胶囊、添加按钮禁用。
- 🧪 无头端到端实测：2 列下添加 heatmap@2×4（324px 宽槽）→ 切 1 列 → 标题划线 + 黄色胶囊 + 添加禁用 + rail 无宽槽（仅 150px）；结束后已还原用户状态。

## v1.2.1
**修复 — 页面关闭时把最后一次修改同步冲入 host 存储，组件状态在任何桌面壳、任何浏览器/设备下都不再丢失：**

- **根因**。组件配置双通道写入：`localStorage`（快速路径）+ 经 **400ms 防抖** PUT 到 `/api/widgets-state` 的 host 文件（权威、跨 origin）。防抖写入**没有关闭前 flush**：若窗口/标签在 400ms 窗口内（或 PUT 仍在途时）关闭，请求随页面一起被销毁。而采用「每次启动随机回环端口」的桌面壳（如 DSH Desktop 各版本）每次启动的 `localStorage` 都是全新 realm——这一记漏掉的 PUT 就意味着修改永久丢失，表现为「桌面端改完不保存」；固定的本地 web 端口（origin 稳定）则把同样的缺陷隐形掩盖。
- 💾 **关闭前 flush**。新增 `pagehide` 监听，页面开始销毁瞬间调用 `flushPendingState()`：把尚未到达 host 存储的状态用 `navigator.sendBeacon` 送出（页面销毁时浏览器仍会投递），并以 keepalive fetch 兜底；host 路由本就同时接受 PUT 与 POST，同一端点即可承载。改完立刻关闭，修改不再丢失——任何桌面壳、浏览器 origin、无痕模式、清除站点数据的会话都适用。
- 🛡️ 防抖 PUT 同步加 `keepalive: true`：已在途的写入同样能活过页面销毁。
- 🧪 无头浏览器对真实 host 存储做端到端实测：胶囊点击（真实 `setPrefs` → `saveState`）后**立即** `pagehide`（约 80ms，远在 400ms 防抖之内）→ 真实 beacon 发出；host 文件 `savedAt` 前进并等于 `localStorage`；防抖 fetch 不再重复触发；测试最后已还原用户的真实状态。

## v1.2.0
**修复**
- 🗓️ 热度图不再把昨天会话的整段累计误记进今天：fallback 锚点现在跟随按步记账的累计，且仅当活跃会话今天确实产生了 step 时才做差值记账（此前重开昨天的会话、或新建会话瞬间投影滞后，会把整段历史——如 106M——diff 进今天的格子）。
- 🌐 热度图按「记账时区」划分天（热度图卡片配置中新增，默认北京 UTC+8，即本地 08:00 才跨天）。选项：北京 (UTC+8) / 跟随系统 / UTC。此前按浏览器时钟，系统时区不是 UTC+8 时日界线会偏移 8 小时。
- 🧹 一次性清理：清除已被污染的今天格子，交由实时记账干净重建。
- 📊 用量柱状图改为「窗口内归一化」：柱高按**当前显示的 7 天窗口内**的最大值缩放（滚动与周对齐都生效），本周最大的一天总是达到满高、其余按比例——即使历史存在巨大 outliers（如 1.2G 的某天），近 7 天窗口也不会被压扁，图表保持饱满。

## v1.1.6
**修复 — 悬浮以卡片为锚点、添加按钮随波（含位置）、进出平滑**

- **触发以卡片为准（两种模式统一）**：只有指针真正悬浮在卡片上才触发；在卡片间空隙过渡时不熄灭，且**波峰继续跟随指针滑动**（离散模式量化到格点，跨空隙移动依然变化；实时模式每帧跟随）；只有离开组件区域才停止。
- **添加按钮随波且位置一起动**：它的摆放位置从放大后的行布局重算——上方卡片变高时它随放大后的 deck 底部/最后行空隙一起下移，并在该位置按同一钟形曲线放大（此前只有尺寸缩放、位置钉在静息网格）。
- **最右侧恒对齐、间距恒一致**：悬浮层卡片的位置（top/right）全程即时；无极（realtime）跟随期**尺寸过渡整段禁用**——每帧直接落稳态 right 贴齐几何，快速移动也不会停留在非稳态中间姿态（这正是历史上右缘漂移与组件间距不一的根因）。进入/退出阶段（以及离散模式的格点滑动，其目标以格点频率变化）保留 0.15s 宽高补间实现平滑放大/缩小。
- **进出平滑无闪烁**：悬浮层常驻（透明隐藏），进入/退出放大由 CSS 尺寸过渡完成而非"挂载即目标大小"；退出同样平滑缩回静息尺寸。
- 🧪 无头浏览器实测（playwright，两种模式）：可见性按"卡片-空隙-离开"规则翻转；悬浮层最右缘与静息最右缘严格一致（diff 0）；空隙移动波峰持续变化；添加按钮随波下移（702→753px）并放大到 166px；控制台零错误。
- 🧰 **市场/配置重构——只添加、无安装/卸载分区**：所有组件本就随包内置，市场不再有"下载/卸载"：进入分组后选择具体组件，用**左右箭头**切换尺寸（不再用下拉——如 Coding Plan 的热度图/柱状图即以此切换 2×2 ↔ 2×4），点「添加」直接把 `组件@尺寸` 加进组件栏（已添加的实例显示禁用的「已添加」）。组件配置页删除了「已卸载（点击恢复或拖回上方）」区域：移除某行即彻底删除该实例（installed+order+其配置一并清除）。市场分组为**系统**（全部内置组件）、**OpenCode Go**（滚动/每周/每月用量）、**Coding Plan 用量**（热度图+柱状图）、**其它**（今日寄语，暂放、以后再分类）。
- 🧩 **市场卡片**：第一行类型名（粗体）+ 组件数量（胶囊徽章），第二行组件描述，第三行动作——不再显示 id 行。
- 🧮 **每种尺寸都是独立的市场条目**：多尺寸组件（热度图 2×2/2×4、上下文水位 2×2/2×4 等）直接作为独立组件选择——第一个 2×2、第二个 2×4——不再有右上角尺寸切换；计数徽章统计的是实例数而非组件数。
- 🎨 **预览与真实渲染同源**：预览热度图走与实时收集器相同的 `buildRollingGrid` 路径（7 行×13 列——旧预览把网格转置了，宽高画反），2×2 预览恢复正方形；今日寄语预览注入示例文本（仅预览、不落盘），不再空白。**所有预览均填充具体数值，绝不空白。**
- 📐 **2×4 预览缩放适配**：宽卡片以 `scale(0.85)` 在固定宽度舞台内居中预览，右侧按钮完整可见，左右切换按钮位置不再被顶走。
- 🗂️ **配置预览善用剩余空间**：选中组件的预览占满标题下方的剩余高度（标题固定在**左上角**，多余空间自动成为上下留白）；预览尺寸改为**标题右侧的下拉选择器**，样式与「窗口对齐方式」字段完全一致。
- 🙈 **文字条开关只隐藏文字**：开启后官方统计条的位置与布局原样保留，仅把文字变为透明——与你手动"只隐藏文字"的效果一致；关闭则正常显示。
- 📊 **用量柱状图按周对齐**：窗口对齐方式改为 滚动(最近7天) / **每周对齐**（本周日起的 7 天），不再是误放的季度对齐。
- ✅ **任务组件不消失**：无任务数据时显示 **暂无任务 · 0 进行中 · 0 待办**，卡片始终保留。
- ✂️ 去掉配置预览里「自定义」区块上方的分隔线。
- 🔧 **修复「组件」胶囊按钮样式丢失**：CSS 文件头部带 UTF-8 BOM，构建时 BOM 残留混进了首条规则的选择器（`.dsx-stats-capsule{…}` 前多出乱码前缀），导致胶囊基础样式（圆角/内边距/背景/高度）整条失效。已把文件重写为无 BOM 的 UTF-8，实测胶囊恢复 `border-radius:14px / height:28px / 背景 / 内边距 / 1px 边框`。
- 📐 **修复 4 列下添加按钮与卡片重叠**：行带打包把最后一行的空隙留在行**首**（右贴排列所致），但添加按钮此前以**最后一项**为锚——4 列左排满的行会把按钮塞进该行自身的卡片区域。现改为以行内**最左卡**为锚，且仅当剩余空隙宽于按钮时才停靠空隙，否则放到底部。空隙判定使用**静态宽度**——悬浮放大（会加宽该行卡片）不会再把按钮甩到放大区底部右侧，它始终停在空隙位并随行滑动。
- 🏠 **全新安装只预装文字条同款组件**（轮次·步数 / LLM 时长 / 工具调用 / 首 token 平均 / 速率 / 缓存命中 / Tokens，即官方输入框下方统计条那一组）；其余一律由市场按需添加。**已有用户的布置按设计原样保留、绝不重置。**
- 🙈 **新增个人偏好开关**（组件设置）：「隐藏输入框下方文字条」可隐藏输入框下方的官方统计条（组件栏可看同类信息）。默认关闭，留给其他用户保留文字条的选择权。
- 💬 **今日寄语未填写文本时不渲染任何内容**（去掉原先每次渲染轮换的默认文案），并暂归入「其它」分组。
- ⚠️ "已达上限"提示改为**悬浮居中 pill**，不占布局高度。
- 🧪 **升级保鲜回归**（`docs/state-fidelity.cjs`）：旧版手工布置（自定义 installed/order/cardSide/寄语文本、无新字段）加载后全部原样保留——不重置、不塞回默认，`hideStatsLine` 默认补 false；寄语无文本时零卡渲染。测试脚本会先快照 host 真实状态、结束恢复，**绝不触碰用户的已保存布置**。

## v1.1.5
**修复 — 组件状态重启后不再复位（根因：此前只存在浏览器 localStorage）**

- 组件配置（已安装 / 排序 / 各卡片自定义 / 尺寸 / 面板与放大设置）此前**只**存在每个浏览器的 `localStorage`——按 origin 隔离的浏览器级缓存。一旦浏览器 origin 变化（`localhost:3080` 与 `127.0.0.1:3080` 就是两个不同 origin）、处于无痕模式或站点数据被清、或某次写入被静默吞掉（旧 `saveState` 吞异常），配置就悄悄回到默认；而且它**永远不会跟随到另一台设备**——那台设备的浏览器里根本没有这份状态。
- ⚙️ Host 半新增 `/api/widgets-state` 路由：组件栏状态**原子写入**（临时文件 + rename）profile 数据目录下的 `profiles/web/dsh-widgets-state.json`——每台 DSH 服务一份权威副本，凡是访问到这台服务的任意浏览器/地址都共享它。
- 🔄 启动时客户端与 host 存储同步：localStorage 与 host 文件谁带的 `savedAt` 更新就听谁的，任意 origin/浏览器都会收敛到最后一次保存的配置而不是复位；每次修改双写（localStorage 即时、host 走 400ms 防抖的 PUT）。
- 🖥️ **跨标签页 + 可见性重同步**：同源多标签页里任一页保存会通过 `storage` 事件让其他页即时重读配置；切回某个标签页时重新拉取 host 存储——多开（含 localhost 与 127.0.0.1 并存）也能实时收敛，而非只在下一次启动时统一。
- 💾 既有 `harness-widgets.*` localStorage 键原样保留；Token 用量热度图账本仍按浏览器本地（它是高频记账数据），而 UI 配置从此设备级稳定。设备间按设计保持独立：每台运行自己 DSH 服务的机器各存各的状态文件（不做云同步）。
- 🧪 路由/请求体处理复用 OpenCode 代理已验证的同款写法，不引入未经验证的新契约。

## v1.1.4
**元信息 — 包改名 `dsh-widgets`**
- 📦 npm 包名 `harness-widgets` → `dsh-widgets`（符合生态 dsh- 前缀与 npm 搜索习惯），旧包已废弃并指向新包。
- 🔀 GitHub 仓库 `Physicolor/harness-widgets` → `Physicolor/dsh-widgets`（旧地址自动跳转，star/fork/issue 保留）。
- ♻️ 安装命令更新为 `dsh plugin --profile web add dsh-widgets`。
- 💾 无数据影响：localStorage 键（`harness-widgets.*`）不变，热度图与组件状态无缝迁移。

## v1.1.3
**元信息**
- 🏷️ 补充 npm `keywords`（deepseek-harness / dsh / cordis / plugin / web-ui / widgets / dashboard / heatmap），便于 npm 搜索；无代码改动。
- 🪧 GitHub topics 扩充（deepseek-harness, cordis, cordis-plugin, browser-extension, web-ui, widgets, dashboard, heatmap）。

## v1.1.2
**修复**
- 🔢 Token 用量热度图**按每个 assistant 步骤的开始时间精确入账**（v2），对不含逐节点 `usage` 的宿主自动回退「累计锚点」。某一天的格子 = 当天（本地时区）开始的所有步骤 token 总和——跨过零点的会话被正确拆到各自日期；步骤以 `turn:step:start` 去重，重挂载/会话切换/压缩重写幂等。
- 🧹 **启动即修复**：一次性清除被污染的活跃日数值（8/22 曾因固定种子与实时记账叠加显示 145M–181M）并重置去重集，让实时路径精确重建当天；标记保证只执行一次，此后实时值永不被清。
- 📚 **非活跃过去日（8/14–8/21：74.32M/367.79M/1195.70M/161.49M/292.34M/352.36M/214.85M/44.55M）** 从权威会话日志（官方差量算法、本地时间归属）回填——这些会话已结束，绝不会双计。**8/22 由实时记账累计**（约 114.87M 并随今日对话增长）。另有一次性恢复脚本 `docs/heatmap-recovery.js`。

## v1.1.1
**修复**
- 🔢 Token 用量热度图记账改为**按对话步骤精确入账**：每个 assistant 步骤只记一次，按其**开始时间**（`timing.stepStartTime`）归属日期——某一天的格子 = 当天开始的所有步骤 token 总和，告别「每日重置基线求累计差」导致的跨天误记（会话跨零点继续时会把昨天累计如 47M→117M 记进今天）。步骤以 `turn:step:start` 去重（重挂载、会话切换、压缩重写、跨天零点均正确）。对折叠表面不含逐节点 `usage` 的宿主，自动回退「累计锚点」方案——只在累计真正回落（新会话）时重建锚点，绝不在单纯换天时清零。
- ⚠️ 迁移曾把热度图表重建为仅保留演示种子（8/14–16），丢弃了其他日期的真实历史。迁移现改为**只保留 + 自动补回**：既有每日数值原样保留；**非活跃过去日（8/14–8/21，其会话已结束）**从权威会话日志按官方差量算法、按 usage 事件的**本地时间**归属回填（含 8/21 = 44.55M）。**活跃日（8/22）不播种**——由实时逐步骤记账累计，避免双计（旧版曾播种 8/22 导致 145M–181M）。一次性修复清除被污染的 8/21/8/22、重置去重集后重新回填 8/21，使 8/22 由实时累计精确重建。另有一次性恢复脚本 `docs/heatmap-recovery.js`。

## v1.1.0
**新增**
- 用量热度图支持 **2×4**：约 7 个月（30 周全滚动）网格，一次看到近半年的 Token 用量点，直接从原始日账本实时派生；网格水平居中，今日/窗口两个数字移到标题行右侧。
- 新增 **近 7 日柱状图** 组件（`heatmap-bars`，2×2）：最近 7 天垂直柱状；柱区高度与 2×2 日历图内容高度严格一致（柱子占据与日行相同的垂直空间）。

**调整**
- 柱状图横轴标签由星期改为短月日（如 `8.28`）；柱宽约 1.5 倍、圆角加大；图例为两个纯数字（今日用量 / 近 7 天用量，不带「今日/近7天」字样）；底部只标最左与最右两个日期（无 x 轴横线）。组件更名为**「用量柱状图」**（原「近7日柱状」）。
- 热度图图例去掉「今日」前缀（两个数字：今日用量 / 窗口总用量）；图表左下角与右下角分别标注窗口最早日期与今日日期。
- 2×4 热度图网格加宽（30 周）并水平居中，数字移至标题行右侧。
- 2×4 的 **Token 热度图**与**上下文水位**图表改为底部对齐（标题行右侧数字不再强制顶部对齐）。
- 组件栏顶部内边距 2px → 4px，首张卡片与 enhancer 圆角矩形顶部阴影保持间距；悬浮放大层同步。组件栏不再包含任何顶部栏规则——顶部栏的不透明矩形（遮挡组件栏顶端）由 harness-ui-enhancer 负责。

## v1.0.0
**新增**
- 设置 → 组件：新增「无极变化（连续跟随）」开关，开启后波峰每个动画帧跟随指针实时连续变化。
- 真正无极放大：每张卡片的缩放由它到指针的连续欧氏距离决定（取代离散最近卡片锚点），指针任意移动波峰均在卡片间平滑滑动。
- 离散模式复用同一套无极几何：把指针坐标量化到离散格点（行/列中心 + 相邻中点：行数→2·行数−1 个 Y 点、列数→2·列数−1 个 X 点），由 0.2s 补间在格点间平滑移动波峰；两种模式共享同一 right 贴齐姿态。

**修复**
- 悬浮放大不再撑宽 rail、不再把对话区往右推远（`--dsx-rail-w` 移除 overshoot）；放大组件向左溢出改由悬浮层绘制在 rail 滚动裁剪盒之外，不吸附、不被截断，resting rail 宽度与对话区距离保持不变。
- 悬浮层完整复刻 rail 盒模型（同 padding/box-sizing + 内层 deck），放大卡片与 resting rail 右侧垂线恒对齐，零额外命中测试成本。
- 放大时 rail 静态含添加按钮整体淡出，悬浮层在 resting 位置镜像添加按钮，悬浮中依然可见且右对齐。
- 无极模式每帧落稳态 right 对齐几何（`transition: none`）——原先的补间会让卡片在指针移动中停留在非稳态中间姿态，导致右缘越界、静止后才归位。离散模式保留 0.2s 收尾补间。

## v0.3.0
**新增**
- 多列网格布局：1 / 2 / 4 列可选（默认 2 列），支持悬浮放大。
- 2×4 长方形组件：上下文水位 2×4 版（右上角百分比 + 延展分段条）；同一组件可同时安装 2×2 与 2×4。
- 组件市场含系统组件 + 按实例（`组件@尺寸`）独立安装；已安装与预览均支持 2×2 ↔ 2×4 切换（自动去重）。
- 连续波峰动画：悬浮放大由离散阶梯改为连续指数衰减，随指针 X/Y 平面运动平滑响应。
- 无空隙排列（best-fit 打包），任意拖动顺序均不产生空洞。

**修复**
- 2×4 卡片高度错误地用宽度填充导致异常占空。
- 切换尺寸时不再重复添加，删除不再牵连同名同尺寸实例。
- 悬浮动画在水平切换峰值时上下行不响应。

## v0.2.2
- 修复今日用量跨天不重置（token 累计基准绑定日期，跨天自动清零）。

## v0.2.1
- 修复热度图数值暴涨（记账基线持久化，重挂载只计入真正新增量）。
- 修复种子升级不生效（强制覆盖，版本升至 .3）。

## v0.2.0
- macOS Dock 式悬浮放大（离散阶梯 + 布局换位）。
- 卡片级配置：今日寄语文字/对齐/换行、热度图窗口对齐方式。
- 新增部件：任务、一键压缩、上下文水位、用量热度图（自记账）、今日寄语。
- 品牌蓝标题、一键压缩按钮移至右下角。

## v0.1.1
- 部件栏背景透明、隐藏滚动条（跨浏览器）、取消上内边距。

## v0.1.0
- 右侧部件栏 + 7 个内置统计部件 + 3 个 OpenCode Go 用量部件；
- 设置 → 组件页（预览/安装/排序）；
- 进行中回合 LLM/工具时长每秒增量刷新。
