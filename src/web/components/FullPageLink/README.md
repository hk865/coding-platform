# src/web/components/FullPageLink/：“整页查看”链接

线视图、右栏任务图、架构图上去整页的那个安静链接（`a.btn-text.plink` + 外链图标；共用组件规格 §15）。

| 文件 | 负责什么 |
| --- | --- |
| `FullPageLink.tsx` | `FullPageLink`：React Router 的 `Link`，`to` 由页面按路由给（不再拼 `.dc.html`）；`title` 必给；字默认“整页查看”，也可以给别的（“完整架构图”）。 |
| `index.ts` | 对外导出。 |
