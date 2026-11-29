# src/web/styles/：共用样式

| 文件 | 负责什么 |
| --- | --- |
| `kit.css` | 冻结原型的样式表（原 `src/ui/boards/kit.css`，裁定 14：照用、类名不改）。新应用由 `main.tsx` 引入，经 Vite 打进 `assets/`；旧画板仍由 `scripts/build-ui.mjs` 从这里复制成 `/workbench/kit.css`。 |
