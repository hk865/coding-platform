# src/web/components/PageBar/：没有左栏的页的页条

| 文件 | 负责什么 |
| --- | --- |
| `PageBar.tsx` | `PageBar` 和 `BackLink`（共用组件规格 §3）。四种：任务图 `tm`（`.tm-bar`、`.tm-gname`）、架构图 `ov`（`.ov-bar`、`.ov-goal`）、目标 `gx` 和设置 `st`（`.head`、`.head-sub`）。“返回工作台”的类名和 title 按页（任务图和目标“回到工作台主画面”，设置“回到点进来之前的页面（Esc）”，架构图没有 title）。目标名由页面读真数据传进来（裁定 11）。 |
| `index.ts` | 对外导出。 |
