# src/web/components/HoverCard/：悬停信息卡

左栏的线、地图上的节点、线视图的事实和控制旁边那张卡（kit.css §11 `.hcard`、`.hc-*`，§19.1、§19.3 的左栏和线视图位置；共用组件规格 §7）。只画已经读到的数据，不为它另读。

| 文件 | 负责什么 |
| --- | --- |
| `HoverCard.tsx` | `HoverCard`：名字前的方块或点（`lead`，view-model 给的类名）、状态字和后面的原因（`state`）、键值行（`rows`，`clamp2` 是两行截断的 `.hc-sem`）、带方块的小列表和“还有 n 个”（`items`）、提示行（`hint`）。三种位置：`rail`（`.lv-card`，朝上加 `.is-up`）、`map`（`left: clamp(…)` 加 `top`/`bottom`）、`anchor`（由父元素的 kit 规则放）。`role="tooltip"`，不接指针，出现的短延时是 CSS 动画。 |
| `useHoverCard.ts` | `useHoverCard`：一组行里开着哪张卡；鼠标进出和键盘聚焦、失焦一样开关（`bind(id, 默认朝上)`）。给了 `box`（如 `.rail`）就在打开时量一次方向：`cardUp` 照 Main `lvCardUp`，默认那边放得下（240px）就照默认，放不下就开在空间大的那边。 |
| `index.ts` | 对外导出。 |
