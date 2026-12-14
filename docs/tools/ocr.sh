#!/bin/bash
# usage: ocr.sh <pdf> <tag> <page>
pdf=$1; tag=$2; p=$3
out=/home/claude/ocr/${tag}_$(printf %02d $p)
[ -s $out.txt ] && exit 0
pdftoppm -r 300 -f $p -l $p -gray -png "$pdf" /tmp/ocr_${tag}_$p
img=$(ls /tmp/ocr_${tag}_$p*.png | head -1)
OMP_THREAD_LIMIT=1 tesseract "$img" $out -l hye+eng --psm 3 >/dev/null 2>&1
rm -f "$img"
