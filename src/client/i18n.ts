/**
 * dsh-widgets i18n — SHELL dictionary + locale-service wiring.
 *
 * Architecture (ARCH-001): this file owns ONLY the shell/UI strings (rails,
 * settings pages, market chrome, generic labels). Per-widget strings live in
 * each widget unit's `manifest.json` (merged by the registry generator into
 * `generated.registry.ts` → `WIDGET_LOCALES`) and are handed in at apply()
 * time via `installLocale(api, WIDGET_LOCALES)` / `setExtraLocales(...)`.
 * A widget unit NEVER edits this file — it ships its own locale.
 *
 * Preferred channel is the official `locale` service (`ctx.get('locale')`,
 * provided by @deepseek-ai/dsh-client-locale): its `bind(ns)` returns a
 * translate function that reads the ACTIVE locale at call time, so switching
 * Settings → Language takes effect on every re-render. Fallback (locale
 * service absent from the composition) stays self-contained: the built-in
 * zh/en dictionaries decided by the same detection chain the product uses
 * (localStorage 'dsh-language' → <html lang> → navigator.language).
 *
 * `onLocaleChange` lets the widget rail subscribe to locale switches so the
 * always-mounted surfaces re-render immediately (official shell re-renders
 * only settings content).
 */

/** The narrow slice of LocaleRuntime we consume (untyped: no hard dep). */
export interface LocaleApi {
  /** Register one locale's dictionary for the widget namespace. */
  register?: (ns: string, locale: string, dict: Record<string, string>) => () => void
  bind?: (ns: string) => (key: string, params?: Record<string, unknown>) => string
  subscribe?: (fn: () => void) => () => void
}

export type T = (key: string, params?: Record<string, unknown>) => string

const NS = 'dsh-widgets'

/** Per-widget merged dictionaries (from the registry generator). */
export interface WidgetLocales {
  zh?: Record<string, string>
  en?: Record<string, string>
}

/* ------------------------------------------------------------------ */
/*  Shell dictionaries (zh/en share the same key set)                  */
/* ------------------------------------------------------------------ */

const ZH: Record<string, string> = {
  // Settings section label + header capsule
  'ui.section.label': '组件',
  'ui.capsule': '组件',
  'ui.addPanel.title': '组件设置',
  'ui.addPanel.closeAria': '关闭',
  'ui.addPanel.resizeAria': '调整宽度',
  'ui.rail.resizeAria': '调整大小',
  // The bottom tile is the panel's ENTRY POINT, not an "add": the panel carries
  // the full config / market / settings triple (owner decision 2026-10-01).
  'ui.rail.addAria': '打开组件设置',
  'ui.rail.addLabel': '设置',
  'ui.renderError': '渲染异常，请刷新查看日志',

  // Widgets page (settings section)
  'page.title': '组件',
  'page.desc': '管理右侧栏中的小组件。',
  'tab.config': '已装组件',
  'tab.market': '组件市场',
  'tab.settings': '外观与布局',

  // Config tab
  'config.addedCount': '已添加 {added}/{max}（点击组件可预览与配置）',
  'config.preview': '{name} · 预览',
  'config.cardSize': '卡片大小',
  'config.simTip': '点击卡片切换：{label}',
  'config.simTitle': '点击切换预览状态',
  'config.custom': '自定义',
  'config.metricsLabel': '显示指标（勾选 + 排序）',
  'config.metricDrag': '拖动排序',
  'config.metricHint': '已选 {n}/{max} · 拖动整行排序：顺序 = 卡片上从左到右，每行最多 5 个、超过自动折成两行',
  'config.closePreview': '关闭预览',
  'config.empty': '还没有装任何组件。',
  'config.emptyCta': '去组件市场逛逛',
  'market.viewList': '列表视图',
  'market.viewGrid': '组件视图',

  // Order list
  'order.removeAria': '移除',
  'order.removeTitle': '从组件栏移除',

  // Market tab
  'market.search': '搜索组件',
  'market.memberLabel': '{name} · {group}',
  'market.variantCount': '{n} 项',
  'market.position': '{group} · 第 {i} 项，共 {n} 项',
  'market.separator': '、',
  'market.noResults': '没有找到匹配的组件',
  'market.clearSearch': '清空搜索',
  'market.back': '← 返回',
  'market.sizeBlocked': '1列不可用',
  'market.added': '已添加',
  'market.full': '已达上限',
  'market.gridLimit': '当前网格最多容纳 {max} 个组件。请移除组件，或在「外观与布局」增加行数或列数。',
  'market.add': '添加',
  'market.details': '查看详情',
  'market.limit': '已达到 {max} 个的上限。请移除已装组件，或在「外观与布局」提高上限。',
  'market.prevAria': '上一个',
  'market.nextAria': '下一个',
  'market.sizeBlockedTitle': '1 列布局下不显示 2×4 组件',

  // Market group labels (keyed by the widget's group id; a group without a
  // label falls back to the first widget's name)
  'group.system': '系统',
  'group.device': '设备状态',
  'group.opencode-go': 'OpenCode Go',
  'group.coding-plan': 'Coding Plan 用量',
  'group.pricing': '峰谷定价',
  'group.other': '其它',

  // Badges (generic)

  // Settings panel rows
  'settings.columns.title': '最多列数',
  'settings.columns.desc': '空间不足时会减少列数。设为 1 列时只显示方卡。',
  'settings.columns.unit': '列',
  'settings.realtime.title': '连续跟随放大',
  'settings.realtime.atRest': '当前为 1 倍，只显示悬浮描边。提高倍数后，按此选择连续跟随或分档。',
  'settings.realtime.desc': '开启后波峰连续跟随鼠标。关闭后按位置分档，减少计算。',
  'settings.magnify.title': '悬浮放大倍数',
  'settings.streamLayout.title': '优化长对话排版',
  'settings.streamLayout.desc': '在已适配的 Harness 版本中减少回复时的重复排版。关闭后恢复原有样式。',
  'settings.padding.title': '组件间距',
  'settings.padding.desc': '卡片之间的固定间距，同时作为组件区四周留白',
  'settings.cardSide.title': '卡片基准边长',
  'settings.cardSide.desc': '可用空间会影响实际尺寸，文字和圆角一起调整。',
  'settings.maxWidgets.title': '最多组件数',
  'settings.maxWidgets.desc': '限制可添加的数量。实际能显示多少还取决于卡片宽度和可用空间。',
  'settings.maxWidgets.unit': '个',
  'settings.maxWidgets.capped': '上限被 {cols} 列 × {rows} 行 = {max} 个覆盖，实际按 {max} 个生效（调大列数/行数即可放开）',
  'settings.maxRows.title': '最多行数',
  'settings.maxRows.unit': '行',
  'settings.hideStatsLine.title': '隐藏输入框下方文字条',
  'settings.hideStatsLine.desc': '隐藏输入框下方状态统计条的文字（保留原空间）',
  'settings.squircle.title': '连续曲率圆角',
  'settings.squircle.desc': '更接近 iOS 图标的圆角过渡：曲率从直边连续过渡',
  'settings.corner.title': '圆角档位',
  'settings.corner.desc': '圆角半径占卡片短边的比例（内容内间距同步变化）；12% 约等于旧的固定 16px',
  'settings.corner.option': '{p}%',
  'settings.reset.title': '恢复默认设置',
  'settings.reset.confirm': '再点一次确认',

  // Advanced settings — the open/close animation of the whole rail group.
  'settings.group.grid.title': '网格与尺寸',
  'settings.group.grid.desc': '卡片会随可用空间调整。方卡占一格，宽卡占两格。',
  'settings.group.card.title': '卡片外观',
  'settings.group.card.desc': '圆角形状与档位，对组件区、市场与配置预览同时生效',
  'settings.group.hover.title': '悬浮放大',
  'settings.group.hover.desc': '控制鼠标移过卡片时的放大效果。设为 1 倍时保持原尺寸。',
  'settings.group.anim.title': '打开与收起动画',
  'settings.group.anim.desc': '只控制组件栏的开合。拖动曲线上的圆点，可调节动画节奏。',
  'settings.group.chat.title': '与宿主界面',
  'settings.group.chat.desc': '调整对话排版与输入框下方的信息。',
  'settings.openShape.title': '展开方式',
  'settings.openShape.desc': '左右平移：每张卡片只沿水平方向依次滑入（最快，也不放大文字）；逐个落入：每张卡片复制整栏的路径，越靠下的卡片起点越高，因此有「落入」的落体感；整体缩放：整栏从右侧滑入并从右上角放大。',
  'settings.openShape.slide': '左右平移（推荐）',
  'settings.openShape.stagger': '逐个落入（手风琴）',
  'settings.openShape.zoom': '整体缩放',
  'settings.animScale.title': '打开起始缩放',
  'settings.animScale.desc': '卡片从这个比例放大到原尺寸。',
  'settings.animCurve.title': '缩放曲线',
  'settings.openShape.slideHint': '卡片依次水平滑入，大小保持不变。切换到其他方式可调整缩放。',
  'settings.openShape.staggerHint': '卡片从右上方依次落入，共用同一个起始比例。',
  'settings.openShape.zoomHint': '整栏从右上方一起滑入并放大。',
  'settings.animScale.full': '100% 时只移动，不缩放。降低起始比例后可调整缩放曲线。',
  'settings.animShiftCurve.rebound': '实线含回弹，虚线为基础曲线。回弹设为 0% 后，第一个控制点的高度才影响位移。',
  'settings.streamLayout.reenabled': '已重新启用。当前页面可能仍保留部分排版开销，方便时请重新加载页面。',
  'settings.reset.scope': '保留已装组件、顺序和单卡设置。',
  'settings.animCurve.point': '{curve}控制点 {n}，横向 {x}，纵向 {y}',
  'settings.animCurve.hint': '方向键微调，按住 Shift 加大步长',
  'settings.animCurve.desc': '控制从起始大小放大到原尺寸的快慢。横轴是时间，纵轴是缩放进度。',
  'settings.animShiftCurve.title': '位移曲线',
  'settings.animShiftCurve.desc': '控制滑入的快慢。横轴是时间，纵轴是位移进度。',
  'settings.animBounce.title': '回弹幅度',
  'settings.animBounce.desc': '设定滑过终点再返回的距离，占总行程的百分比。0% 时直接沿位移曲线落位。',
  'settings.animCurve.custom': '自定义',
  'settings.animCurve.linear': '线性',
  'settings.animCurve.standard': '标准',
  'settings.animCurve.easeOut': '缓出',
  'settings.animCurve.sqrt': '根号',
  'settings.animCurve.smooth': '平滑',
  'settings.wholeCards.title': '只显示完整组件',
  'settings.wholeCards.desc': '组件区底部被截断的卡片直接隐藏，只画完整可见的卡片（保留卡片阴影）',

  // Align/valign labels (generic control labels)
  'align.left': '左',
  'align.center': '居中',
  'align.right': '右',
  'align.top': '上',
  'align.bottom': '下',
}

const EN: Record<string, string> = {
  'ui.section.label': 'Widgets',
  'ui.capsule': 'Widgets',
  'ui.addPanel.title': 'Widget Settings',
  'ui.addPanel.closeAria': 'Close',
  'ui.addPanel.resizeAria': 'Resize width',
  'ui.rail.resizeAria': 'Resize',
  'ui.rail.addAria': 'Open widget settings',
  'ui.rail.addLabel': 'Settings',
  'ui.renderError': 'Render error — see console',

  'page.title': 'Widgets',
  'page.desc': 'Manage the mini-widgets in the right rail.',
  'tab.config': 'Installed',
  'tab.market': 'Market',
  'tab.settings': 'Look & Layout',

  'config.addedCount': 'Added {added}/{max} (click a component to preview & configure)',
  'config.preview': '{name} · Preview',
  'config.cardSize': 'Card Size',
  'config.simTip': 'Click the card to switch: {label}',
  'config.simTitle': 'Click to toggle preview state',
  'config.custom': 'Custom',
  'config.metricsLabel': 'Metrics (pick & order)',
  'config.metricDrag': 'Drag to reorder',
  'config.metricHint': '{n}/{max} picked · drag a row to reorder: the order is left to right on the card, five per row, wrapping to two rows',
  'config.closePreview': 'Close preview',
  'config.empty': 'No widgets installed yet.',
  'config.emptyCta': 'Browse the market',
  'market.viewList': 'List view',
  'market.viewGrid': 'Gallery view',

  'order.removeAria': 'Remove',
  'order.removeTitle': 'Remove from rail',

  'market.search': 'Search widgets',
  'market.memberLabel': '{name} · {group}',
  'market.variantCount': '{n} options',
  'market.position': '{group} · {i} of {n}',
  'market.separator': ', ',
  'market.noResults': 'No matching widgets',
  'market.clearSearch': 'Clear search',
  'market.back': '← Back',
  'market.sizeBlocked': 'Not in 1 column',
  'market.added': 'Added',
  'market.full': 'Limit reached',
  'market.gridLimit': 'The current grid fits up to {max} widgets. Remove one or increase rows or columns in Appearance & Layout.',
  'market.add': 'Add',
  'market.details': 'Details',
  'market.limit': 'Limit of {max} reached. Remove a widget or increase the limit in Appearance & Layout.',
  'market.prevAria': 'Previous',
  'market.nextAria': 'Next',
  'market.sizeBlockedTitle': '2×4 is not shown in a 1-column layout',

  'group.system': 'System',
  'group.device': 'Device',
  'group.opencode-go': 'OpenCode Go',
  'group.coding-plan': 'Coding Plan Usage',
  'group.pricing': 'Peak Pricing',
  'group.other': 'Others',


  'settings.columns.title': 'Max Columns',
  'settings.columns.desc': 'The rail uses fewer columns if needed. A single column shows square cards only.',
  'settings.columns.unit': 'cols',
  'settings.streamLayout.title': 'Optimize long conversations',
  'settings.streamLayout.desc': 'Reduces repeated layout work during replies on supported Harness versions. Turning it off restores the original styles.',
  'settings.realtime.title': 'Continuous Magnification',
  'settings.realtime.atRest': 'At 1×, cards stay at full size with a hover outline. Increase the factor to use the selected tracking mode.',
  'settings.realtime.desc': 'On follows the pointer continuously. Off uses fewer, fixed positions to reduce work.',
  'settings.magnify.title': 'Hover Magnify',
  'settings.padding.title': 'Card Gap',
  'settings.padding.desc': 'Fixed gap between cards, also used as the rail’s own inset',
  'settings.cardSide.title': 'Base Card Size',
  'settings.cardSide.desc': 'The available space affects the final size. Text and corners scale with the card.',
  'settings.maxWidgets.title': 'Max Widgets',
  'settings.maxWidgets.desc': 'Limits how many widgets you can add. Visible capacity depends on card widths and available space.',
  'settings.maxWidgets.unit': '',
  'settings.maxWidgets.capped': 'Capped by {cols} columns × {rows} rows = {max}, so {max} is what applies (raise the columns or rows to unlock)',
  'settings.maxRows.title': 'Max Rows',
  'settings.maxRows.unit': 'rows',
  'settings.hideStatsLine.title': 'Hide Stats Line',
  'settings.hideStatsLine.desc': 'Hide the text of the status stats bar under the input box (its space is kept)',
  'settings.squircle.title': 'Continuous corner curvature',
  'settings.squircle.desc': 'A softer, iOS-icon-like corner: the curvature ramps in from the straight edges',
  'settings.corner.title': 'Corner radius',
  'settings.corner.desc': 'Corner radius as a share of the card’s short side (the content inset follows it); 12% ≈ the old fixed 16px',
  'settings.corner.option': '{p}%',
  'settings.reset.title': 'Restore defaults',
  'settings.reset.confirm': 'Click again to confirm',

  'settings.group.grid.title': 'Grid & Size',
  'settings.group.grid.desc': 'Cards adapt to the space available. A square card uses one cell and a wide card uses two.',
  'settings.group.card.title': 'Card Look',
  'settings.group.card.desc': 'Corner shape and gear; applies to the rail, the market and the config previews alike',
  'settings.group.hover.title': 'Hover Magnify',
  'settings.group.hover.desc': 'Controls magnification under the pointer. At 1×, cards stay at their original size.',
  'settings.group.anim.title': 'Open / Close Animation',
  'settings.group.anim.desc': 'These controls affect opening and closing only. Drag the points to adjust the timing.',
  'settings.group.chat.title': 'Host UI',
  'settings.group.chat.desc': 'Adjust conversation layout and the information under the composer.',
  'settings.openShape.title': 'Open Shape',
  'settings.openShape.desc': 'Slide: every card travels horizontally only, one beat apart — the cheapest option, and text is never rescaled. Stagger: each card copies the whole group\'s path, so a card further down starts higher and appears to drop in. Whole-group zoom: the rail slides in from the right and scales out of its top-right corner.',
  'settings.openShape.slide': 'Horizontal slide (recommended)',
  'settings.openShape.stagger': 'Stagger (accordion)',
  'settings.openShape.zoom': 'Whole-group zoom',
  'settings.animScale.title': 'Open Start Scale',
  'settings.animScale.desc': 'Cards grow from this percentage to full size.',
  'settings.animCurve.title': 'Zoom Curve',
  'settings.openShape.slideHint': 'Cards slide in one by one at full size. Choose another style to adjust zoom.',
  'settings.openShape.staggerHint': 'Cards enter one by one from the upper right. Start scale applies to each card.',
  'settings.openShape.zoomHint': 'The whole rail slides in and grows together from the upper right.',
  'settings.animScale.full': 'At 100%, cards move without scaling. Lower the start scale to adjust the zoom curve.',
  'settings.animShiftCurve.rebound': 'The solid line includes bounce. The dashed line is your base curve. The first point’s height takes effect at 0% bounce.',
  'settings.streamLayout.reenabled': 'Re-enabled. Some layout work may persist until the page is reloaded.',
  'settings.reset.scope': 'Keeps installed widgets, their order and card settings.',
  'settings.animCurve.point': '{curve} point {n}, horizontal {x}, vertical {y}',
  'settings.animCurve.hint': 'Use arrow keys to adjust. Hold Shift for larger steps.',
  'settings.animCurve.desc': 'Controls how quickly cards reach full size. The axes show time and zoom progress.',
  'settings.animShiftCurve.title': 'Position Curve',
  'settings.animShiftCurve.desc': 'Controls how quickly cards slide into place. The axes show time and position progress.',
  'settings.animBounce.title': 'Spring settle',
  'settings.animBounce.desc': 'Sets the overshoot as a percentage of travel. At 0%, the position follows the base curve.',
  'settings.animCurve.custom': 'Custom',
  'settings.animCurve.linear': 'Linear',
  'settings.animCurve.standard': 'Standard',
  'settings.animCurve.easeOut': 'Ease out',
  'settings.animCurve.sqrt': 'Square root',
  'settings.animCurve.smooth': 'Smooth',
  'settings.wholeCards.title': 'Whole cards only',
  'settings.wholeCards.desc': 'Hide the card the rail’s viewport would cut in half, so only fully visible cards are drawn (shadows stay intact)',

  'align.left': 'Left',
  'align.center': 'Center',
  'align.right': 'Right',
  'align.top': 'Top',
  'align.bottom': 'Bottom',
}

/* ------------------------------------------------------------------ */
/*  Runtime state                                                      */
/* ------------------------------------------------------------------ */

let bound: ((key: string, params?: Record<string, unknown>) => string) | null = null
let localeSubscribed = false
const localeListeners = new Set<() => void>()

/** Per-widget dictionaries merged over the shell dicts (set at apply()). */
let extraLocales: WidgetLocales = {}

/** Feed the per-widget locale maps into the translation path (called once at
 *  apply() with `WIDGET_LOCALES` from the generated registry). The widget
 *  dictionaries are merged over the shell dictionaries at READ time, so both
 *  the official-service registration and the built-in fallback see them. */
export function setExtraLocales(extra: WidgetLocales): void {
  extraLocales = extra ?? {}
  // The merged map is cached (see dictFor): the extras just changed, so the next
  // reader must rebuild instead of serving the previous shell-only map.
  dictCache = null
}

/** The merged dictionaries, built ONCE per locale and reused.
 *
 *  WHY THIS IS NOT A MICRO-OPTIMISATION. `t()` sits on every label of every card,
 *  and the widget rail re-renders continuously while a turn streams (measured
 *  2026-09-29 with `Profiler.takePreciseCoverage`: 26 LanesChart renders/s, 3977
 *  `t()` calls/s). Rebuilding the merged map per call — the spread plus the
 *  Object.entries loop — showed up as the SINGLE hottest function in a CPU profile
 *  of the idle page (21.7% of samples, ~160 ms/s of one core) and it multiplied the
 *  rail's per-render cost, which is what the dropped frames scale with. The map is
 *  shared, not copied: callers only read keys out of it (`t` and the locale
 *  registration), and `setExtraLocales` drops the cache instead of mutating it. */
let dictCache: { zh: Record<string, string>; en: Record<string, string> } | null = null

/** The effective dictionary for a locale: shell + per-widget extras. */
function dictFor(locale: 'zh' | 'en'): Record<string, string> {
  if (dictCache === null) {
    const merge = (base: Record<string, string>, extra: Record<string, string>): Record<string, string> => {
      const merged: Record<string, string> = { ...base }
      for (const [k, v] of Object.entries(extra)) merged[k] = v
      return merged
    }
    dictCache = {
      zh: merge(ZH, extraLocales.zh ?? {}),
      en: merge(EN, extraLocales.en ?? {}),
    }
  }
  return dictCache[locale]
}

/** Feed the official locale service (called from apply). Registers the merged
 *  zh/en dictionaries for this namespace, then binds the translate function so
 *  `t()` resolves through the runtime's ACTIVE locale on every call. Returns a
 *  disposer that unregisters everything. */
export function installLocale(api: LocaleApi | undefined, widgetLocales?: WidgetLocales): () => void {
  if (widgetLocales) setExtraLocales(widgetLocales)
  const prev = bound
  bound = null
  const disposers: Array<() => void> = []
  let unsub: (() => void) | undefined
  if (api) {
    if (api.register) {
      try { disposers.push(api.register(NS, 'zh', dictFor('zh'))) } catch { /* duplicate ns/locale from an earlier registration */ }
      try { disposers.push(api.register(NS, 'en', dictFor('en'))) } catch { /* duplicate ns/locale from an earlier registration */ }
    }
    if (api.bind) bound = api.bind(NS)
    if (api.subscribe && !localeSubscribed) {
      localeSubscribed = true
      unsub = api.subscribe(() => { for (const fn of [...localeListeners]) fn() })
    }
  }
  return () => {
    bound = prev
    for (const d of disposers) d()
    if (unsub) { unsub(); localeSubscribed = false }
  }
}

/** Subscribe to locale switches (per-fiber cleanup via the returned disposer). */
export function onLocaleChange(fn: () => void): () => void {
  localeListeners.add(fn)
  return () => { localeListeners.delete(fn) }
}

/** Fallback locale detection (official service absent). */
function detectLocale(): 'zh' | 'en' {
  try {
    const stored = localStorage.getItem('dsh-language')
    if (stored !== null && stored !== '') return stored.startsWith('zh') ? 'zh' : 'en'
  } catch { /* private mode */ }
  try {
    const lang = document.documentElement.lang
    if (lang) return lang.startsWith('zh') ? 'zh' : 'en'
  } catch { /* SSR */ }
  try {
    return navigator.language?.startsWith('zh') ? 'zh' : 'en'
  } catch {
    return 'zh'
  }
}

function interpolate(s: string, params?: Record<string, unknown>): string {
  if (!params) return s
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (params[k] !== undefined ? String(params[k]) : m))
}

/** Translate a dictionary key; prefers the official locale translation. */
export function t(key: string, params?: Record<string, unknown>): string {
  if (bound) return bound(key, params)
  const d = dictFor(detectLocale())
  const s = d[key] ?? EN[key] ?? key
  return interpolate(s, params)
}

/** Translate with multiple params shorthand. */
export function tf(key: string, params: Record<string, unknown>): string {
  return t(key, params)
}