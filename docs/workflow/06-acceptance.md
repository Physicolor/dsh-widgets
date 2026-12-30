# 06 — Acceptance Criteria + MVW 定义 + 验证命令

每个 Widget 在实现前就必须有验收标准（写入 Specification 的 `acceptanceCriteria`）。集成阶段由主 Agent 执行。

## Minimum Viable Widget（MVW）定义（ARCH-003）

**MVW = 已合法进入 Widget 生态、可以继续迭代的最小完整 Widget。** 它不是最终优秀
Widget，它是迭代的安全起点。MVW 判定的唯一依据是下列硬门槛全部达成：

```text
Structural    Widget Unit 合法 / manifest 合法 / index.ts 合法 / ID 一致 / Contract 合法
Discovery     可被发现（gen-registry 扫描到）
Registry      自动进入 Registry（无需人工编辑中心文件）
Runtime       可正常加载/渲染；不破坏已有 Widget
Marketplace   可进入正确分类 / 有基础信息（name+desc zh+en）/ 可被正常添加
Iteration     人可继续提修改；Worker 可安全修改并重新 Review / Validation
```

Product Quality 任何不达标 → **REWORK**（允许；见 05 Layer2），**不影响** MVW 判定。

## 标准验收清单

```text
Layer 1 — System Integrity（硬门槛；FAIL ⇒ BLOCKED）
[ ] Contract 合法；manifest / index.ts 合法；ID 三元一致
[ ] 数据来源与 spec.dataFieldPriority 一致；可选缺失用 undefined 省略
[ ] 不产生不必要共享依赖
[ ] Discovery / Registry / Build / Runtime 全通
[ ] Marketplace 可归类、可识别（name/desc zh+en）、可添加
[ ] Isolation：未触碰其他 Widget；无回归

Layer 2 — Product Quality（PASS 或 REWORK）
[ ] 尺寸正确；卡片标题 === Human Title（独立 title 键）
[ ] 内容与展示信息正确；主数字槽位符合 numberHierarchy
[ ] 视觉/文案/数据语义符合预期；参考图相似度（如提供）
```

## 组件栏与自适应图表的验收约定

2026-12-26 用户确认。涉及对应功能时先按下列口径验收，保留现有个人设置。

- **与官方摘要共存。** 用户要求「官方的摘要在上面，组件在下面」，并希望「对他的这一个摘要去进行让步」。仅在两者同时打开时按上下排列，复查左右留白、正文与输入框对齐，避免重复预留宽度。空间不足时先保留官方交互。摘要高度比例、固定列数和固定行数都不是用户指定的常数。
- **悬浮。** 用户希望目标「像被拿起来一样」，周围卡片「类似于波峰函数一样」。检查指针移动、末行不满、摘要高度变化和长对话，确认目标与邻近卡的放大关系。保留给低性能设备减负的分档模式。「在我们的电脑上面就默认采用实时跟手」仅适用于本机体验与验收，不覆盖其他用户选择或全局初始值。
- **随正文调整大小。** 针对「有时候它会这个太细，或者说太粗」的反馈，拖动正文宽度往返检查窄卡、宽卡和不同柱数。观察柱宽与间距的比例、显示名、日期和相对柱高。等间距用量图与表达真实时长的轨迹分开验收。
- **摘要开合。** 用户明确「它自己的那个动画设计的怎么样，我们不去修改」，组件区「正常的平滑上下移动」。验收包括展开、收起、快速反向切换、任务增减。核对悬浮与静息两层同步、末帧可点击、系统减少动态效果下直接归位。保留官方摘要的动画、滚动与交互。
- **性能证据。** 用户要求快速滑动时「非常流畅，非常这个跟手」，并要求「实验的数据都需要记录下来」。性能改动同时检查 60 和 120 Hz，记录首入、右侧高速扫动、持续输出和空闲占用。保留可复核的原始样本，区分发出的输入、实际位置更新、浏览器回调、离屏画面和物理呈现。未达目标的负载单列，避免用刷新率替代手感。

2026-12-26 用户在 240 Hz 显示器复测后补充，适用于后续动效和对应设置变更。

- **高速跟手。** 用户用「像 Mac OS 底下那个 Dock 栏」描述快速移动和反向时的连续感。慢速可接受或开合速率正常，不能代替快扫验收。保留 60、120 Hz，增加 240 Hz。记录同一坐标选中的卡片、指针相对上一幅画面的偏差、折返、跨行、宽卡两端、停驻、离开和重入。在短对话、历史末页、全展开时分别验证静止与输出。区分离屏设定、实际桌面时钟和真屏观感。不能以降低倍率、取消邻近卡片响应、削减输出或更改正式宿主来达标。手感由用户实机确认。
- **设置的含义。** 位移、缩放曲线控制组件栏的开合，连续与分档决定悬浮跟随。用一次只改一个量的录制比较卡宽和位置，并检查保存后在新窗口的读回及实际效果。每次切换模式复验适用范围、已存值、恢复默认、减少动态效果与失败回退。市场检索比较列表与网格的实际打开对象。

复测入口为 `node scripts/probe-rail-session.cjs --perf --stream` 和 `node scripts/probe-geometry.cjs --gallery-only`，准备方法见[隔离验证记录](../FIX-2026-12-26-widget-rail.md)。高速跨卡、设置读回和新标题门槛见[高刷新率与设置复核](../FIX-2026-12-26-high-refresh.md)。持续输出通过回环服务注入，按[第二轮性能复测](../FIX-2026-12-26-motion.md)核对完整的段落、列表、结束标记及滚动跟底。性能记录注明已渲染轮数、缩放、是否同时更新正文，并区分脚本响应和显示器实际呈现。

## 三种结果

| 结果 | 含义 | 动作 |
| --- | --- | --- |
| **PASS** | 系统完整 + 产品质量达标 | 进入 Completed（最终 Human 边界确认） |
| **REWORK** | 系统完整，产品需修改 | 正常迭代：Human 意见 → Worker 修改 → 再校验 |
| **BLOCKED** | 系统阻塞（Registry/Build/Marketplace/Contract 等） | STOP / Escalation（07），修系统问题 |

## 验证命令（按序执行）

```sh
node scripts/validate-widget-unit.mjs src/widgets/<id>   # MVW 硬门槛（Contract + 市场必需字段 + locale）
pnpm check:registry                                       # 注册表与单元同步守卫
pnpm run build                                            # 生成 + 构建
node docs/verify-discovery.cjs <id>                       # live bundle 发现探测（含既有全量）
node scripts/probe-geometry.cjs                           # 几何+版式：溢出 / 文案截断 / 2×4 主体姿态（POSTURE）
```

> **POSTURE 是硬性检查（2026-10-14 起）**：2×4 卡片主体之下空带 > `36px × scale` 即 FAIL，
> 判据与参照卡见 `docs/design/CARD-BODY-POSTURE.md`。这条断言在加入当天被证伪验证过
> （把 `task-timer` 改回顶对齐 → 实测 51.6px → FAIL）。交付 2×4 时必须贴离线画廊 PNG。

## 运行时验证

- host 路由未变时，`lib/client.js` 静态服务，浏览器硬刷新即生效（无需重启 dsh web）。
- host 路由变化（新增 endpoint）时需要 `D:\dsh-home\restart-dsh.cmd`——由用户手动执行，Agent 只负责写自包含探测脚本留证。