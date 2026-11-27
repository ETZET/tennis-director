#!/bin/bash
# 把几张手机竖屏截图按顺序横向拼成一张：每格 CELL_W×CELL_H（默认 390×844），
# 保持比例缩放，空的地方补黑边。不自动打开，打开由调用方决定。
#
# 用法：sheet.sh <输出.png> <图1> [图2 …]
# 环境变量：CELL_W、CELL_H 覆盖格子大小。
set -euo pipefail

usage() {
  echo "用法：$(basename "$0") <输出.png> <图1> [图2 …]" >&2
  echo "  每格 ${CELL_W:-390}×${CELL_H:-844}（可用环境变量 CELL_W、CELL_H 改），按给的顺序横向拼，黑边补齐。" >&2
}

if [ "$#" -lt 2 ]; then
  usage
  exit 2
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "错误：找不到 ffmpeg。macOS 上用 \`brew install ffmpeg\` 装。" >&2
  exit 127
fi

w="${CELL_W:-390}"
h="${CELL_H:-844}"
o="$1"
shift

for p in "$@"; do
  if [ ! -f "$p" ]; then
    echo "错误：找不到图片：$p" >&2
    exit 1
  fi
done

cell="scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black,setsar=1"

args=()
f=""
l=""
n=0
for p in "$@"; do
  args+=(-i "$p")
  f+="[${n}:v]${cell}[v${n}];"
  l+="[v${n}]"
  n=$((n + 1))
done

if [ "$n" -eq 1 ]; then
  ffmpeg -y -loglevel error "${args[@]}" -vf "$cell" -frames:v 1 "$o"
else
  ffmpeg -y -loglevel error "${args[@]}" -filter_complex "${f}${l}hstack=inputs=${n}" -frames:v 1 "$o"
fi

echo "$o"
