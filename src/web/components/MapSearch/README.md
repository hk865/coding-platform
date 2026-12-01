# MapSearch/：地图的查找

- `MapSearch`：查找框（S0 的 `SearchField`）加“清除查找”。Enter 去第一个结果；Esc 第一次清掉词（结果随之收起），第二次离开输入框（裁定 12，由 `SearchField` 做）。
- `className` 传给查找框（架构图页的 `ov-search`）。
- `MapSearchResults`：工具条下面的结果（最多 6 行，页面截好）和“其余 n 个在图里保持高亮”。

`index.ts` 是对外导出。
