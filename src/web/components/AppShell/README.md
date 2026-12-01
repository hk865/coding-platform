# src/web/components/AppShell/：页面外框

左栏 | 分隔 | 中栏 | 分隔 | 右栏 五列网格（kit.css §5、§15.1 和 ≤1240px 那条；共用组件规格 §1）。页面只往里塞左、中、右三块；主题、两栏宽度、右栏开合存在这个浏览器里（裁定 15），换页不变。

| 文件 | 负责什么 |
| --- | --- |
| `AppShell.tsx` | `AppShell`：`page`（小写路由名）写成根元素的 `data-page`，页面 CSS 的 `:where([data-page="<路由名>"])` 前缀挂在外框上（裁定 14）；`variant` 是 `split`（可拖分隔：Main、Plan、Decide、Done；Goals 不给 `rail`，根类给 `gx`）或 `plain`（固定宽度：Member、Chain，Chain 根类给 `cx`）。外框画 `nav.rail`（`aria-label="项目、目标与工作线"`）、`main.main`、`aside.panel`（`panelLabel`），根元素是 `.kit`，按状态加 `t-light`、`no-panel`、`panel-max`、`is-dragging`，宽度写在 `--rail-w`、`--panel-w`（没拖过是 `initial`，用 CSS 的默认宽）。`usePanel` 给外框里的控件用：右栏显示没有、放大没有、开合（隐藏时也退出放大）、隐藏、打开（`show`：从中栏打开文件、Diff、目录时用，旧板的 `panel: true`）、放大。 |
| `SplitHandle.tsx` | 外框内部的分隔（不对外导出），照画板 `axView` 的规则（Main:6910-6945）：左键拖（捕获指针）；聚焦后 ← → 移动分隔 16px、Shift 64px，Home 回默认，End 到上限，双击回默认；量外框宽度在指针、按键、聚焦时。左栏 180–360，默认 232（≤1240px 时 208）；右栏至少 360、最多“总宽 − 左栏 − 360”，默认 480（≤1240px 时 420）。右栏的分隔按 → 是往右移、右栏变窄（冻结原型和 Main、Plan、Decide、Done 的规则；Goals 的工作副本是反的，没有照它）。 |
| `prefs.ts` | 本机偏好：`useTheme`（深浅和主题按钮的字“切换到浅色/深色”）、`usePanelShown`、`useWidth`（13px 设计稿的 px）、`useDensity`（对话的显示档，默认“标准”，有显示档菜单的页共用一个值）、`useFontSize`（字号 13/12/11/10，默认 13，决定 121-176）。字号派生出界面比例：`useUiScale`（渲染时，字号 / 13）、`uiScale`（事件里量页面时）；`useRootFontSize` 在页面挂着时把 `rootFontSizeOf(字号)`（`16 × 字号 / 13` px）写到 `<html>`（CSS 是 rem，13 时 1rem = 16px），离开页面交还浏览器。存 localStorage，读写都包 try/catch；浏览器不让存时只在这个页签里记着。 |
| `scale.ts` | 页面边界的换算（决定 121-176）：布局代码（maps/、各页的视图、外框宽度）照旧按 13px 设计稿的 px 算，写进 style 或 SVG 的长度乘比例（`px`、`scalePx`、`scaleStyle`、`scalePath`），量到的长度、指针位移、滚动除以比例。比例 1 时原样返回，所以 13 时页面和以前逐像素一样。 |
| `index.ts` | 对外导出 `AppShell`、`usePanel`、`useTheme`、`useDensity`、`useFontSize`、`FONT_SIZES`、`useUiScale`、`uiScale`、`useRootFontSize` 和 `scale.ts` 的四个换算。 |

没有外框的整页（TaskMap、ArchOverview、Settings）自己的根元素用 `useTheme` 加 `t-light`，用 `useRootFontSize` 把字号写到 `<html>`。外框的两栏宽度（存的、默认的、范围）是设计稿 px，乘比例画出来；拖动的位移除以比例；“≤ 1240px 用窄宽度”照旧按窗口的真实宽度判断（和 CSS 的媒体查询一样）。
