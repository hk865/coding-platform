# src/web/styles/：共用样式

| 文件 | 负责什么 |
| --- | --- |
| `kit.css` | 冻结原型的样式表（原 `src/ui/boards/kit.css`，裁定 14：照用、类名不改）。新应用由 `main.tsx` 引入，经 Vite 打进 `assets/`；旧画板仍由 `scripts/build-ui.mjs` 从这里复制成 `/workbench/kit.css`。 |
| `shared.css` | 几块画板在自己 `<style>` 里各抄一份、值也一样的规则，收成一份（共用组件规格 §A，逐条比过值）：卡里的文本框 `.dc-field/.dc-input`、勾选列表 `.dc-checks/.dc-check`、右栏任务图缩略的 `.tp-bar/.tp-back/.tp-view*`；左栏工作线的两行行（`.row.wl-line` 等，只有成员页、执行链页两块板有，所以包在 `:where([data-page="member"], [data-page="chain"])` 里，别的页的左栏不变）。画板的 `.rail-archived` 两条 kit.css 已有同值，不收、页面也不要再抄。只有一页有的规则（如 Decide、Done 的 `.pbody > .tp-view.is-pan`）留在那页的 CSS 里。要在 `kit.css` 之后引入。 |

只属于一个共用组件的规则放在那个组件的文件夹里（裁定 14），例如气泡里的引用 `.bq*`（原来只有 Main 有）在 `components/Conversation/conversation.css`，Decide 卡的 `.dc-acts/.dc-step/.dc-row2` 在 `components/DecisionCard/decision-card.css`。
