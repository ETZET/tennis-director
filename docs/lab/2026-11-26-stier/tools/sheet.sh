#!/bin/bash
# 把几张竖屏截图并排拼一张（裁掉上下的 HUD，缩到一行 W 像素宽）：bash sheet.sh <输出.png> <宽> <图...>
out=$1
w=$2
shift 2
n=$#
in=()
for f in "$@"; do in+=(-i "$f"); done
ffmpeg -loglevel error -y "${in[@]}" -filter_complex "$(for i in $(seq 0 $((n - 1))); do printf '[%d]' "$i"; done)hstack=$n,crop=iw:ih*0.8:0:ih*0.1,scale=$w:-1" "$out"
