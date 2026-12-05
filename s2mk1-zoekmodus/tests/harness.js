// Test harness: runs Mixxx's common-hid-packet-parser.js and the S2 MK1
// search mode mapping in a Node.js VM with a simulated Mixxx engine,
// simulated controller and a virtual clock. HID input reports are fed in
// byte-for-byte, the way Mixxx passes them to incomingData().
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const repoRoot = path.resolve(__dirname, "..", "..");
const parserFile = path.join(repoRoot, "res", "controllers", "common-hid-packet-parser.js");
const mappingFile = path.join(__dirname, "..", "mapping", "Traktor-Kontrol-S2-MK1-zoekmodus.js");

// Byte offsets/masks from the mapping (report ID is byte 0).
const IN = {
    shiftA: [0x0D, 0x80], playA: [0x0D, 0x10], cueA: [0x0D, 0x20],
    pad1A: [0x0D, 0x08], pad2A: [0x0D, 0x04],
    shiftB: [0x0C, 0x80], playB: [0x0C, 0x10],
    loadA: [0x0B, 0x08], loadB: [0x0B, 0x04],
    browsePress: [0x0E, 0x08],
};
const BROWSE_OFFSET = 0x02; // report 0x02, high nibble
const VOLUME_A_OFFSET = 0x2B;

function le16(arr, i, v) { arr[i] = v & 0xFF; arr[i + 1] = (v >> 8) & 0xFF; }
function be16(arr, i, v) { arr[i] = (v >> 8) & 0xFF; arr[i + 1] = v & 0xFF; }

function featureReports() {
    const faders = new Array(32).fill(0xFF);
    for (const i of [0x0C, 0x10, 0x14]) { le16(faders, i, 16); le16(faders, i + 2, 4080); }
    const knobs = new Array(0x60).fill(0);
    for (let i = 0; i + 6 <= 0x60; i += 6) {
        le16(knobs, i, 16); le16(knobs, i + 2, 2048); le16(knobs, i + 4, 4080);
    }
    const jog = new Array(32).fill(0xFF);
    be16(jog, 0, 3000); be16(jog, 2, 3200); be16(jog, 4, 3000); be16(jog, 6, 3200);
    return {
        0xD0: faders,
        0xD1: knobs.slice(0x00, 0x20),
        0xD2: knobs.slice(0x20, 0x40),
        0xD3: knobs.slice(0x40, 0x60),
        0xD4: jog,
    };
}

class Sim {
    constructor() {
        this.now = 1000000;
        this.values = new Map();
        this.log = []; // all engine.setValue calls: {t, group, key, value}
        this.timers = new Map();
        this.nextTimerId = 1;
        this.connections = [];
        this.outputReports = [];
        this.errors = [];
        this.report1 = new Array(32).fill(0); this.report1[0] = 0x01;
        this.report2 = new Array(0x34).fill(0); this.report2[0] = 0x02;
        this.browseValue = 0;
        this.setValue("[App]", "num_samplers", 8);
        this.setValue("[Channel1]", "beatjump_size", 4);
        this.setValue("[Channel2]", "beatjump_size", 4);
        this.context = this.makeContext();
        for (const f of [parserFile, mappingFile]) {
            vm.runInContext(fs.readFileSync(f, "utf8"), this.context, {filename: f});
        }
        this.mapping = this.context.TraktorS2MK1;
        this.mapping.init("S2MK1", false);
    }
    k(group, key) { return group + "," + key; }
    getValue(group, key) { return this.values.get(this.k(group, key)) || 0; }
    setValue(group, key, value) {
        this.values.set(this.k(group, key), value);
        for (const c of this.connections) {
            if (c.active && c.group === group && c.key === key) { c.cb(value, group, key); }
        }
    }
    makeContext() {
        const sim = this;
        const engine = {
            getValue: (g, k) => sim.getValue(g, k),
            setValue: (g, k, v) => {
                if ((typeof v !== "number" && typeof v !== "boolean") || Number.isNaN(v)) {
                    sim.errors.push(`setValue(${g},${k}) with non-number ${v}`);
                }
                sim.log.push({t: sim.now, group: g, key: k, value: v});
                sim.setValue(g, k, v);
            },
            getParameter: (g, k) => sim.getValue(g, k + "#param"),
            setParameter: (g, k, v) => {
                sim.log.push({t: sim.now, group: g, key: k, value: v, param: true});
                sim.setValue(g, k + "#param", v);
            },
            makeConnection: (g, k, cb) => {
                const c = {group: g, key: k, cb, active: true};
                sim.connections.push(c);
                return {disconnect() { c.active = false; }, trigger() { cb(sim.getValue(g, k), g, k); }};
            },
            softTakeover() {}, softTakeoverIgnoreNextValue() {},
            beginTimer: (ms, fn, oneShot) => {
                const id = sim.nextTimerId++;
                sim.timers.set(id, {due: sim.now + ms, ms, fn, oneShot: !!oneShot});
                return id;
            },
            stopTimer: (id) => { sim.timers.delete(id); },
            scratchEnable() {}, scratchDisable() {}, scratchTick() {},
            isScratching: () => false,
        };
        const script = {
            triggerControl: (g, k) => { engine.setValue(g, k, 1); engine.setValue(g, k, 0); },
            toggleControl: (g, k) => engine.setValue(g, k, sim.getValue(g, k) ? 0 : 1),
            absoluteLin: (v, low, high, min, max) => {
                if (v <= min) { return low; } if (v >= max) { return high; }
                return ((high - low) / (max - min)) * (v - min) + low;
            },
            absoluteNonLin: (v) => v,
        };
        const fr = featureReports();
        const controller = {
            getFeatureReport: (id) => new Uint8Array(fr[id]).buffer,
            getInputReport: (id) => new Uint8Array((id === 1 ? sim.report1 : sim.report2).slice(1)).buffer,
            send: () => {},
            sendOutputReport: (id, data) => sim.outputReports.push({id, data: new Uint8Array(data)}),
        };
        const consoleProxy = {
            log() {}, debug() {}, info() {},
            warn: (...a) => sim.errors.push("warn: " + a.join(" ")),
            error: (...a) => sim.errors.push("error: " + a.join(" ")),
        };
        const ctx = {engine, script, controller, console: consoleProxy,
            Date: {now: () => sim.now}, Math, Object, Array, Uint8Array, ArrayBuffer,
            DataView, Number, String, Error, JSON, Infinity, NaN, isNaN, parseInt};
        vm.createContext(ctx);
        return ctx;
    }
    // --- time ---
    advance(ms) {
        const end = this.now + ms;
        for (;;) {
            let next = null;
            for (const [id, t] of this.timers) {
                if (t.due <= end && (next === null || t.due < next[1].due)) { next = [id, t]; }
            }
            if (next === null) { break; }
            const [id, t] = next;
            this.now = t.due;
            if (t.oneShot) { this.timers.delete(id); } else { t.due += t.ms; }
            t.fn();
        }
        this.now = end;
    }
    // --- input ---
    send1() { this.mapping.incomingData(this.report1.slice(), this.report1.length); }
    send2() { this.mapping.incomingData(this.report2.slice(), this.report2.length); }
    /// Press/release a button. `gap` is the time since the previous input
    /// event (humans can't press faster than ~50 ms; use 0 to simulate
    /// contact bounce).
    button(name, down, gap = 50) {
        this.advance(gap);
        const [offset, mask] = IN[name];
        if (down) { this.report1[offset] |= mask; } else { this.report1[offset] &= ~mask; }
        this.send1();
    }
    tap(name, holdMs = 80) { this.button(name, true); this.button(name, false, holdMs); }
    /// Turn BROWSE by `steps` detents, each in its own report.
    turn(steps) {
        const dir = steps > 0 ? 1 : -1;
        for (let i = 0; i < Math.abs(steps); i++) { this.jumpBrowse(dir); this.advance(5); }
    }
    /// Change the BROWSE encoder by `delta` within a single report
    /// (what happens when the knob is turned faster than reports are sent).
    jumpBrowse(delta) {
        this.browseValue = (this.browseValue + delta + 16) & 0x0F;
        this.report2[BROWSE_OFFSET] = (this.report2[BROWSE_OFFSET] & 0x0F) | (this.browseValue << 4);
        this.send2();
    }
    fader(offset, value) { le16(this.report2, offset, value); this.send2(); }
    // --- inspection ---
    mark() { return this.log.length; }
    since(mark, filter) {
        return this.log.slice(mark).filter((e) => !filter ||
            (e.group === filter[0] && e.key === filter[1]));
    }
    appended(mark) {
        return this.since(mark, ["[Library]", "search_append_char"])
            .map((e) => String.fromCharCode(e.value)).join("");
    }
    deletes(mark) { return this.since(mark, ["[Library]", "search_delete_char"]).length; }
    preview() {
        const v = this.getValue("[Library]", "search_char_preview");
        return v === 0 ? null : String.fromCharCode(v);
    }
}

module.exports = {Sim, VOLUME_A_OFFSET};
