#!/usr/bin/env python3
"""Drive a fake Traktor Kontrol S2 MK1 (see fakehid.c) by writing HID input
reports to the FIFO that the fake hidapi library reads.

Usage: s2drive.py <fifo> <command> [<command> ...]

Commands (executed in order):
  shift-on / shift-off        hold/release Shift on deck A
  press / release             BROWSE button
  tap[:ms]                    BROWSE press+release (default hold 80 ms)
  turn:<n>                    turn BROWSE n detents (negative = left), one report each
  jump:<n>                    move BROWSE n detents within ONE report (fast turn)
  type:<text>                 turn to each character and tap it (search mode)
  load-a / load-b             tap LOAD A / LOAD B
  play-a                      tap PLAY on deck A
  pad1-a                      tap hotcue pad 1 on deck A
  wait:<ms>                   pause
"""
import json
import os
import sys
import time

CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 "
BITS = {
    "shift": (0x0D, 0x80), "play": (0x0D, 0x10), "pad1": (0x0D, 0x08),
    "loadA": (0x0B, 0x08), "loadB": (0x0B, 0x04), "browse": (0x0E, 0x08),
}


class S2:
    def __init__(self, fifo):
        self.f = open(fifo, "w")
        self.r1 = [0] * 32
        self.r1[0] = 0x01
        self.r2 = [0] * 0x34
        self.r2[0] = 0x02
        self.enc = 0
        self.char = 0  # index of the preview character, tracked locally

    def _send(self, report):
        self.f.write(" ".join("%02x" % b for b in report) + "\n")
        self.f.flush()
        time.sleep(0.03)

    def bit(self, name, on):
        off, mask = BITS[name]
        if on:
            self.r1[off] |= mask
        else:
            self.r1[off] &= ~mask & 0xFF
        self._send(self.r1)

    def tap(self, name, ms=80):
        self.bit(name, True)
        time.sleep(ms / 1000)
        self.bit(name, False)
        time.sleep(0.08)

    def move(self, delta):
        self.enc = (self.enc + delta) & 0x0F
        self.r2[0x02] = (self.r2[0x02] & 0x0F) | (self.enc << 4)
        self._send(self.r2)

    def turn(self, n):
        for _ in range(abs(n)):
            self.move(1 if n > 0 else -1)
            time.sleep(0.02)
        self.char = (self.char + n) % len(CHARS)

    def jump(self, n):
        self.move(n)
        self.char = (self.char + n) % len(CHARS)

    def type(self, text):
        for c in text.upper():
            to = CHARS.index(c)
            steps = (to - self.char) % len(CHARS)
            if steps > len(CHARS) // 2:
                steps -= len(CHARS)
            self.turn(steps)
            time.sleep(0.25)
            self.tap("browse")
            time.sleep(0.25)


def main():
    s2 = S2(sys.argv[1])
    state_file = sys.argv[1] + ".state.json"
    if os.path.exists(state_file):
        with open(state_file) as f:
            st = json.load(f)
        s2.r1, s2.r2, s2.enc, s2.char = st["r1"], st["r2"], st["enc"], st["char"]
    else:
        # Establish a baseline for both reports.
        s2._send(s2.r1)
        s2._send(s2.r2)
    for cmd in sys.argv[2:]:
        name, _, arg = cmd.partition(":")
        if name == "shift-on":
            s2.bit("shift", True)
        elif name == "shift-off":
            s2.bit("shift", False)
        elif name == "press":
            s2.bit("browse", True)
        elif name == "release":
            s2.bit("browse", False)
        elif name == "tap":
            s2.tap("browse", int(arg) if arg else 80)
        elif name == "turn":
            s2.turn(int(arg))
        elif name == "jump":
            s2.jump(int(arg))
        elif name == "type":
            s2.type(arg)
        elif name == "load-a":
            s2.tap("loadA")
        elif name == "load-b":
            s2.tap("loadB")
        elif name == "play-a":
            s2.tap("play")
        elif name == "pad1-a":
            s2.tap("pad1")
        elif name == "wait":
            time.sleep(int(arg) / 1000)
        elif name == "set-char":
            s2.char = CHARS.index(arg.upper())
        else:
            raise SystemExit("unknown command " + cmd)
        time.sleep(0.05)
    with open(state_file, "w") as f:
        json.dump({"r1": s2.r1, "r2": s2.r2, "enc": s2.enc, "char": s2.char}, f)


if __name__ == "__main__":
    main()
