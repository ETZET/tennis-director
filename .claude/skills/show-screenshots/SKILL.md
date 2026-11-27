---
name: show-screenshots
description: Show screenshots to the user the same way every time — keep them outside the repo in ~/workspace/tennis-director-refs/, try a direct file/artifact tool once, otherwise stitch phone-portrait shots side by side into one 390×844-per-cell sheet with sheet.sh (ffmpeg), open it in Preview, and describe each frame in the reply. Use when the user says "截图给我看""发截图""给我看一眼""看看画面", or when reporting finished scene / UI / gameplay work that has screenshots.
argument-hint: <要看的截图或目录（可选）>
---

# 把截图给用户看

要看的：$ARGUMENTS

会话跑在用户的 Mac 上。几条已经踩过的路：
- 直接发文件的工具（SendUserFile）在不挂项目线程的会话里会失败（报 “this session is not on a project thread”）。
- Claude Docs artifact 在没有 asset 上传工具的会话里只能放文字，放不了图。
- 在本机起 http 服务会被自动模式的权限拒绝。

所以按下面的办法来，每次都一样。

## 1. 截图放哪
- 存在本地 `~/workspace/tennis-director-refs/<项目或玩法>/` 下（例如 `~/workspace/tennis-director-refs/stier/`），**永远不进仓库**（CLAUDE.md：参考图和截图不提交）。
- 拼好的图也放在同一个目录，不要放进 worktree。

## 2. 先试直接发，失败就换办法
- 会话里有发文件或 Artifact（能放图片）的工具，先试一次直接发。
- 失败了或者没有这种工具，走第 3 步。**不要反复重试**，也不要去起网络服务、传外部网盘（除非用户说可以）。

## 3. 拼成一张
手机竖屏图横向拼：每格宽 390、高 844，保持比例缩放，空的地方补黑边。用本目录的 `sheet.sh`：

```bash
S=.claude/skills/show-screenshots/sheet.sh
OUT=~/workspace/tennis-director-refs/stier
"$S" "$OUT/拼图-1.png" "$OUT/1-开局.png" "$OUT/2-钥匙串.png" "$OUT/3-人物卡.png" "$OUT/4-收盘卡.png"
```

- 用法 `sheet.sh <输出.png> <图1> [图2 …]`，按给的顺序拼；只给一张就是缩放补边。`CELL_W`/`CELL_H` 环境变量可以改格子大小（默认 390/844）。
- **一张拼图最多 4 格**，多了分成几张（拼图-1、拼图-2……）。
- 本身就是横向的图（宽大于高，比如对比合成图、横屏画面）不拼，单独放、单独打开。
- 文件名有中文、空格、括号都没关系，脚本里全加了引号；调用时路径也要加引号。
- 坑：别在 zsh 里自己循环拼滤镜字符串——变量要写 `${n}`，写 `$n` 时 zsh 会把后面的 `[` 当数组下标。用 `sheet.sh`（bash）就没这个问题。

## 4. 在用户屏幕上打开
```bash
open -a Preview "$OUT/拼图-1.png"
```
几张拼图可以一次打开：`open -a Preview "$OUT/拼图-1.png" "$OUT/拼图-2.png"`。

## 5. 回复里怎么写
- **回复之前先用 Read 工具看一眼每张拼图**，照着看到的写，不要凭记忆或计划写。
- 写上每张拼图（和单独放的横图）的完整路径。
- 一格一两句：这格是什么（哪个场景/界面、什么时刻）、好在哪、还差什么。按从左到右的顺序说“第 1 格……第 2 格……”。
- 用户可能不在电脑前，只看文字也要能明白现在是什么样子。

## 6. 提交前
- 不要 `git add` 任何截图。万一要往仓库里放 PNG，先跑 `node docs/lab/2026-11-07-3d-pixel/tools/refcheck.mjs <图或目录>`，标 `REF?` 的不要提交。
