# 017 浮层定位用 Floating UI（`@floating-ui/react-dom`），只管悬停卡、图例弹层和提示条

状态：采用（决定 121-178）
日期：2026-12-03

## 背景和约束
12-02 在真数据上审查新前端时，看到悬停卡被压窄、盖住被悬停的节点、被画布边裁掉（审查 M2、occ-04）。原因是每处卡都自己算位置：左栏手写朝上朝下，DAG 用 `beside()`，缩略图有一份，大纲有一份，架构图又有一份。每份的 flip 和贴边规则都不一样。决定 121-174 的界面依赖以那一条为准；用户 11-03 允许为合理复用装开源库。

## 选项
| 选项 | 怎么做 | 好处 | 坏处 |
|---|---|---|---|
| 甲 | 装 `@floating-ui/react-dom`，只用它的定位：offset、flip、shift、size，`autoUpdate` 跟着滚动走 | 很小，Radix 的悬停卡底层也用它；一处写法管所有卡；边界可以指定成窗格或画布 | 多一个运行依赖（连同 `@floating-ui/dom`、`core`、`utils`） |
| 乙 | 不装库，把几处手写的翻转修好 | 不加依赖 | 五六处各修各的，修一个漏一个；审查里的问题就是这么来的 |
| 丙 | 装 `@floating-ui/react` 全套（交互、焦点管理、portal） | 菜单、提示条的键盘和焦点也能交给它 | 大得多；和现有的菜单、确认卡的焦点规则重叠，等于重写这些件 |

## 选了什么，为什么
甲（用户 12-03“引入”）。要解决的只是位置：放不下翻到另一边、贴边往里推、高度按空间封顶、不被滚动框裁掉，甲正好够。菜单没有出问题，不搬。交互和焦点照旧由我们自己的件管（`useHoverCard`、`Menu`、`useConfirmFocus`）。

## 代价，以及因此要守的规矩
- `package.json` 钉确切版本（2.1.9，发布满两周才装）；`scripts/check-boundaries.mjs` 的批准表加这一项。
- 只用于悬停卡（`FloatingCard`）、图例弹层（第 3 包）和共用提示条（第 5 包）。菜单不搬，不为别的浮层另装库。
- 卡由 `FloatingCard` 放，`fixed` 定位；锚点是被悬停的东西的框，边界是所在窗格、画布或左栏。各处不再手写翻转。

## 什么情况变了要重新考虑
- 菜单或对话框也出现定位问题，而且要的就是丙那一套交互，那就整体换丙，不要两套并存。
- 目标浏览器都支持 CSS 锚点定位，能做到放不下就翻边、按空间封顶，那就可以去掉这个依赖。

## 来源
- 用户 12-03 答 5 问的第 3 问“引入”；决定 121-178；规格 `docs/refactor/design/frontend-2026-11/polish.md` 共用规则 5。
- 审查 M2、occ-04 和方案（lead 笔记 `impl/fe2/audit-1202/full.md`、`proposals.md`）。
- 代码：`src/web/components/HoverCard/FloatingCard.tsx`；`src/web/maps/positions.ts` 的 `cardBox`；`src/web/maps/thumb.ts` 的 `thumbCardAt`。
