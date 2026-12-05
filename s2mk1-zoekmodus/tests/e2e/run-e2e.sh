#!/bin/bash
# End-to-end scenario against a running Mixxx (see LEESMIJ-tests.md).
# Usage: run-e2e.sh <fifo> <screenshot-dir>
set -eu
FIFO=$1; OUT=$2
D=$(dirname "$0")/s2drive.py
CROP=${CROP:-1280x200+0+470}
shot() { import -window root -crop "$CROP" +repage "$OUT/$1"; }
rm -f "$FIFO.state.json"
python3 "$D" "$FIFO" wait:300 shift-on tap shift-off set-char:A wait:500; shot g1_enter.png
python3 "$D" "$FIFO" type:N wait:500; shot g2_N.png
python3 "$D" "$FIFO" type:O wait:500; shot g3_NO.png
python3 "$D" "$FIFO" type:I wait:500; shot g4_NOI.png
python3 "$D" "$FIFO" press wait:700 release wait:500; shot g5_delete.png
python3 "$D" "$FIFO" jump:3 jump:-5 jump:4 jump:-2 turn:6 turn:-6 wait:500; shot g6_fastturn.png
python3 "$D" "$FIFO" shift-on tap shift-off wait:500; shot g7_exit.png
python3 "$D" "$FIFO" turn:1 wait:300 turn:1 wait:500; shot g8_browse.png
python3 "$D" "$FIFO" load-a wait:2500; import -window root -crop 1280x340+0+130 "$OUT/g9_load.png"
