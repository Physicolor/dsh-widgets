# 为 dsh-widgets 开发独立组件

可以通过独立的 Harness 客户端插件，把一张卡注册到现有的组件市场。想给主仓库贡献内置卡片时，请看[贡献指南](../../CONTRIBUTING.zh-CN.md)。

[GitHub Pages](https://physicolor.github.io/dsh-widgets/) 提供预览和需求说明生成器。访问网页不会安装插件，粘贴链接也不会运行脚本。第三方代码由用户在 Harness 中安装和启用。下面的代码需要本仓库包含新导出的构建，已发布的 `1.9.3` 缺少示例所用的导出。

## 1. 跑通第一张卡

[平均步数示例](../../examples/steps-per-turn/) 读取本次会话的步数和轮数。它在有轮次时显示相除后保留一位小数的结果，零轮时显示「—」。它不需要新接口或服务密钥。

在仓库根目录使用 Node 22.22 或更新的兼容版本和 pnpm。先安装开发依赖，然后构建主插件和示例。

```sh
pnpm install --frozen-lockfile
pnpm run build
node scripts/validate-external-unit.mjs examples/steps-per-turn
pnpm run build:example
pnpm run check:types
```

要在隔离环境验证，请准备 Chromium，把 `DSH_WIDGETS_DESKTOP` 指向本机 Harness 桌面可执行文件，或将 `DSH_WIDGETS_CLI` 设为可直接启动的原生 CLI。找不到 Chromium 时可指定 `CHROME_PATH`。在 PowerShell 中运行以下示例前，请替换路径。

```powershell
$env:DSH_WIDGETS_DESKTOP = 'D:\Programs\DeepSeek Harness\DeepSeek Harness.exe'
node scripts/probe-rail-session.cjs
```

探针会创建临时 `DSH_HOME`，启动本地 Web 服务，用合成会话验证「设置 → 组件 → 组件市场 → 平均步数 → 添加」。三轮三步时预览应为 `1.0`。它还会检查已装列表、重新加载、卸载后重新注册以及重复注册。结果保存在 `.probe-rail-session/`。加 `--perf` 可在 3 轮和 240 轮会话中检查波峰。

分发前还可以验证实际归档。在仓库根目录完成上面的构建后，生成两个 `tgz`，按生成的文件名传给探针。它只向新建的临时配置安装，使用 Harness 自己的插件管理器。仅对已审查的本地包使用这一选项。

```sh
npm pack
npm pack ./examples/steps-per-turn
node scripts/probe-rail-session.cjs --perf --packed ./dsh-widgets-1.9.6.tgz ./dsh-widgets-example-0.0.0.tgz
```

普通使用者只需要主插件。试用示例时，先安装兼容的主插件，再在同一配置中执行 `dsh plugin --profile web add ./dsh-widgets-example-0.0.0.tgz`。重启该配置，进入组件市场添加「平均步数」。若你的配置名不同，将 `web` 改为目标配置名。示例包采用私有示例版本号，未在 npm 公共仓库发布。

## 2. 文件分工

| 文件 | 用途 |
| --- | --- |
| [manifest.json](../../examples/steps-per-turn/manifest.json) | 声明 ID、尺寸、顺序和中英文文案 |
| [index.ts](../../examples/steps-per-turn/index.ts) | 用 `defineWidget` 默认导出描述符。用 `widgetText` 在渲染时解析当前语言 |
| [client.ts](../../examples/steps-per-turn/client.ts) | 具名导出插件的 `apply`。在 `ctx.effect` 中注册并返回清理函数 |
| [package.json](../../examples/steps-per-turn/package.json) 与 [tsdown.config.ts](../../examples/steps-per-turn/tsdown.config.ts) | 向 Harness 声明外部模块，构建时保留同一个外部引用 |
| [cordis.patch.yml](../../examples/steps-per-turn/cordis.patch.yml) 与 [host.js](../../examples/steps-per-turn/host.js) | 注册独立插件。示例没有宿主采集逻辑 |

## 3. 两个入口

`index.ts` 的默认导出是卡片。把这个默认导出直接暴露在 Harness 加载的插件入口，可能使加载器拿到卡片对象而找不到生命周期方法。让 `client.ts` 只导出具名的 `apply`。

```ts
import { registerExternalUnit, type ExternalManifest } from 'dsh-widgets/client'
import manifest from './manifest.json'
import widget from './index'

export function apply(ctx: { effect(setup: () => () => void): unknown }): void {
  ctx.effect(() => registerExternalUnit({ manifest: manifest as ExternalManifest, widget }))
}
```

在 `package.json` 的 `dsh.client.external` 中声明 `dsh-widgets/client`，并在打包器的 `deps.neverBundle` 中使用同一份列表。否则，另一个插件可能把组件注册到自己打包的第二份注册表中，用户的市场里仍然找不到。

## 4. 审核清单（R1–R10）

| # | 规则 | 为什么 |
| --- | --- | --- |
| R1 | id 是 kebab-case、非空 | 实例键是 `<id>@<size>`，非法 id 会污染持久化的 installed/order |
| R2 | `index.ts` 的 `id` 字面量 === `manifest.id` | 与内置单元同一套三向一致性 |
| R3 | id 不与已注册者冲突 | 两个单元共用一个 id 会让实例键无法区分 |
| R4 | 两个文件的 `builtin`、清单的 `defaultInstalled` 只能省略或为 false，清单字段必须已知 | 用户自主决定是否添加 |
| R5 | sizes ∈ `2x2 \| 2x4`，且 manifest 与 descriptor 的 sizes 相等 | `sizesOf()` 读 descriptor，市场/实例表读 manifest（历史事故：sys-board@2x2 假实例） |
| R6 | `source` 命中已发现的数据源适配器 | 否则卡片永远停在骨架 |
| R7 | `skeleton.shape` 是已知轮廓，`count`/`rows` 是正整数 | 骨架必须长得像内容，否则加载完会突然变形 |
| R8 | 中英文都提供 `widget.<id>.name` 与 `.desc`。仅允许本组件的 `widget.<id>.*`、`card.<id>.*` 和 `group.<id>` 字符串 | 防止覆盖其他组件的文案 |
| R9 | 声明了 `render` | 描述符必须能渲染（或明确返回 null） |
| R10 | `order` 是整数 | 市场排序 |

规则在 [external.ts](../../src/client/lib/contract/external.ts) 中维护。离线脚本只读取 JSON 和 TypeScript 字面量，依据仓库已知 ID 和数据源做结构检查。它不会执行来稿，也无法验证业务逻辑、网络行为或权限。上线前还应审查源代码和依赖，在隔离环境验证真实产物。已加载的第三方插件能够运行 JavaScript，注册校验不提供沙箱。

## 5. 注册、添加与卸载

- 注册会让卡片进入市场。用户手动添加后，卡片才进入组件栏。已有的第三方安装记录随对应插件重新加载而恢复。
- 外部组件在内置组件后按 `order` 和 ID 排序。手动排好的组件栏顺序单独保存。
- 清理函数撤销注册、数据源元信息和翻译。暂时缺席的组件不占可见名额。保存设置时保留有效实例键，插件恢复后可以找回原位置。
- 如果清单声明 `source`，它必须存在于 `knownSources()`。声明一个新名字不会自动创建接口。需要外部连接时，先定义数据权限、刷新频率和离线行为。
- 出现注册错误时，先看控制台中的 R 编号。用 `node scripts/validate-external-unit.mjs --self-test` 检查审核脚本，用 `pnpm test` 检查类型和内置契约。

## 6. 发布边界

- **不加载远端代码**：注册的是**已加载 bundle 提供的描述符**，不是从 URL 拉进来的脚本。
  远程代码执行不在本期范围（那是安全评审的另一条线，见 `09-future-input-adapters.md`）。
- **不做运行时 `skeleton` 之外的样式注入**：第三方单元用共享样式层，不引入自己的全局 CSS。
- **不自动信任**：没有 `--self-test` 通过 + 人工审核的单元不要合进市场的推荐列表。
