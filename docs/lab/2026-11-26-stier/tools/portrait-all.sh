#!/bin/bash
# 近景人像：线索全集截一遍 + 拼成四张总览（a 门诊身上的、b 门诊的拍子 / 疼、c 前台、d 其余）。
#   PORT=5380 bash docs/lab/2026-11-26-stier/tools/portrait-all.sh <输出目录> [all|blind|turn]
set -e
here=$(cd "$(dirname "$0")" && pwd)
out=$1
mode=${2:-all}
node "$here/portraitshot.mjs" "$out" "$(node "$here/portrait-set.mjs" "$mode")"
if [ "$mode" = all ]; then
  cd "$out"
  bash "$here/sheet.sh" a.png 1600 01-*.png 02-*.png 03-*.png 04-*.png 05-*.png 06-*.png
  bash "$here/sheet.sh" b.png 1600 07-*.png 08-*.png 09-*.png 10-*.png 11-*.png 12-*.png
  bash "$here/sheet.sh" c.png 1600 13-*.png 14-*.png 15-*.png 16-*.png 17-*.png 18-*.png
  bash "$here/sheet.sh" d.png 800 19-*.png 20-*.png 21-*.png
fi
