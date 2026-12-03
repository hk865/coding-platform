# 预览数据

这个分支只放工作台前端的两份预览数据和它们的启动脚本，不含应用代码，和 `main` 没有共同历史。数据按 `main` 的 `ac64c953`（前端打磨第二批）准备，之后的构建一般也能用。

| 目录 | 是什么 | 默认端口 |
| --- | --- | --- |
| `demo/` | 复杂样例：一个“真在忙的项目”，78 个任务、7 个阶段，架构图是本仓库真实的模块图。数据由脚本现算，只读，不接模型。 | 3232 |
| `real/` | 真数据：2026-11-28 G6 验收跑的副本，15 个项目，含模型对话和账本，打包成 `g6-run-1128a.tar.gz`（约 20 MB）。 | 3231 |

## 先准备应用

在 Linux 或 WSL 里，用 Node 24：

```sh
git clone https://github.com/hk865/coding-platform.git app
cd app && git checkout ac64c953
npm ci --ignore-scripts
npm ci --prefix vendor/coding-agent --omit=dev --ignore-scripts
node --run build
```

下面的 `<应用目录>` 就是这个 `app`。

## 复杂样例

```sh
bash demo/serve.sh <应用目录>     # 前台常驻，日志在 demo/serve.log
bash demo/stop.sh
```

打开 http://127.0.0.1:3232/workbench/tasks?goal=scene-goal 。其它地址和数据说明见 [demo/README.md](demo/README.md)。

## 真数据

```sh
bash real/run-real.sh <应用目录> [端口]     # 前台常驻，Ctrl+C 停
```

- 第一次运行时，脚本把压缩包解到 `~/preview-data/g6-run-1128a`（用 `PREVIEW_DATA_DIR` 可以换位置），以后直接用这份。
- 页面上的写操作会写进这份副本，压缩包不变。想回到原样，删掉副本再运行一次。
- 账本里记的是绝对路径 `/home/han001/g6-run-1128a`。脚本用 bubblewrap 把副本挂到这个路径上，所以：
  - 要有 `bwrap`，不在 PATH 上时用 `BWRAP=` 指定；
  - 这个目录得存在，空目录也行。
- 启动前去掉了模型密钥的环境变量，不会调用模型。
- 新前端还没有切换项目的入口，不带 `?goal=` 打开的是一个空的占位工作区。下面这些项目从地址直接进；端口不是 3231 时，把地址里的端口换掉。

| 项目 | 看点 | 地址 |
| --- | --- | --- |
| E05 | 历史最多，目标已完成 | [打开](http://localhost:3231/workbench/main?goal=goal-confirm%3Agoal.confirmDraft%3A7cfcec0868c1201dfb9c8e222818468cbc41bbae093444761fc35d50d1a2fd40) |
| E09 | 计划改版、返工，目标暂停中 | [打开](http://localhost:3231/workbench/main?goal=goal-confirm%3Agoal.confirmDraft%3A4fdb9143d7b47fd3276edf0e16db39e5e2baed1aaf42f4d973e71495c6132eea) |
| iter | 多轮迭代，第一个目标已完成 | [打开](http://localhost:3231/workbench/main?goal=goal-confirm%3Agoal.confirmDraft%3Ac14208c616d6f8df4591641ff5670fa82307d6db3f3b3e909ea6fe96480b0bbf) |
| int | 直接干预 | [打开](http://localhost:3231/workbench/main?goal=goal-confirm%3Agoal.confirmDraft%3A2ca5f8f617c6ba261f860b7d026342dc9c38a2634de4372ae10df20a88013020) |
| wait | 等待、到期 | [打开](http://localhost:3231/workbench/main?goal=goal-confirm%3Agoal.confirmDraft%3A26bb527f553612a0a7c13e9ae099571ce92ed291a2d7fce9769a8a3eda39296d) |
| b06 | 一个项目里 6 个目标 | [打开](http://localhost:3231/workbench/main?goal=goal-confirm%3Agoal.confirmDraft%3A5a6125ef33b253b8c76620c84339201949256bd14d4d4b72a3b5536266da3dd4) |
