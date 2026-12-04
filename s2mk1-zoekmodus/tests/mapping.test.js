// Run with: node s2mk1-zoekmodus/tests/mapping.test.js
"use strict";

const assert = require("assert");
const {Sim, VOLUME_A_OFFSET} = require("./harness");

const tests = [];
function test(name, fn) { tests.push({name, fn}); }

const CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ";

/// Turn BROWSE from the current preview to `target` the short way round.
function turnTo(sim, target) {
    const from = CHARS.indexOf(sim.preview());
    const to = CHARS.indexOf(target);
    let steps = (to - from + CHARS.length) % CHARS.length;
    if (steps > CHARS.length / 2) { steps -= CHARS.length; }
    sim.turn(steps);
    assert.strictEqual(sim.preview(), target);
}

function enterSearch(sim) {
    sim.button("shiftA", true);
    sim.tap("browsePress");
    sim.button("shiftA", false);
}

test("normal mode: BROWSE turn/press and LOAD keep stock behaviour", () => {
    const sim = new Sim();
    let m = sim.mark();
    sim.turn(2);
    assert.deepStrictEqual(sim.since(m, ["[Library]", "MoveVertical"]).map((e) => e.value), [1, 1]);
    sim.turn(-1);
    assert.deepStrictEqual(sim.since(m, ["[Library]", "MoveVertical"]).map((e) => e.value), [1, 1, -1]);
    m = sim.mark();
    sim.tap("browsePress");
    assert.deepStrictEqual(sim.since(m, ["[Library]", "GoToItem"]).map((e) => e.value), [1, 0]);
    m = sim.mark();
    sim.tap("loadA");
    assert.deepStrictEqual(sim.since(m, ["[Channel1]", "LoadSelectedTrack"]).map((e) => e.value), [1, 0]);
    assert.strictEqual(sim.appended(0), "");
    assert.strictEqual(sim.preview(), null);
    assert.deepStrictEqual(sim.errors, []);
});

test("Shift + BROWSE enters search mode, focuses search box, shows 'A'", () => {
    const sim = new Sim();
    const m = sim.mark();
    enterSearch(sim);
    assert.strictEqual(sim.getValue("[Library]", "focused_widget"), 1);
    assert.strictEqual(sim.preview(), "A");
    assert.strictEqual(sim.appended(m), "", "the toggle press must not append");
    assert.strictEqual(sim.since(m, ["[Library]", "MoveFocusBackward"]).length, 0);
    assert.strictEqual(sim.since(m, ["[Library]", "GoToItem"]).length, 0);
});

test("turning only changes the preview; wraps around both ends", () => {
    const sim = new Sim();
    enterSearch(sim);
    const m = sim.mark();
    sim.turn(-1);
    assert.strictEqual(sim.preview(), " ");
    sim.turn(-1);
    assert.strictEqual(sim.preview(), "9");
    sim.turn(2);
    assert.strictEqual(sim.preview(), "A");
    sim.turn(25);
    assert.strictEqual(sim.preview(), "Z");
    sim.turn(1);
    assert.strictEqual(sim.preview(), "0");
    sim.turn(CHARS.length);
    assert.strictEqual(sim.preview(), "0", "full revolution of the character list");
    assert.strictEqual(sim.appended(m), "");
    assert.strictEqual(sim.deletes(m), 0);
    assert.strictEqual(sim.since(m, ["[Library]", "MoveVertical"]).length, 0);
    assert.strictEqual(sim.since(m, ["[Library]", "ScrollVertical"]).length, 0);
});

test("enter 'NOI', delete last letter, leave, browse results, load on deck A", () => {
    const sim = new Sim();
    enterSearch(sim);
    let m = sim.mark();
    for (const c of "NOI") { turnTo(sim, c); sim.tap("browsePress"); }
    assert.strictEqual(sim.appended(m), "NOI");
    assert.strictEqual(sim.deletes(m), 0);

    // Long press deletes the last character and does not append on release.
    m = sim.mark();
    sim.button("browsePress", true);
    sim.advance(600);
    assert.strictEqual(sim.deletes(m), 1, "deleted while still held");
    sim.button("browsePress", false);
    assert.strictEqual(sim.deletes(m), 1);
    assert.strictEqual(sim.appended(m), "", "long press must not also append");
    assert.strictEqual(sim.preview(), "I", "preview unchanged");

    // Leave search mode: preview hidden, tracks table focused, text untouched.
    m = sim.mark();
    sim.button("shiftA", true);
    sim.button("browsePress", true);
    sim.button("shiftA", false); // Shift released before BROWSE
    sim.button("browsePress", false);
    assert.strictEqual(sim.preview(), null);
    assert.strictEqual(sim.getValue("[Library]", "focused_widget"), 3);
    assert.strictEqual(sim.appended(m), "");
    assert.strictEqual(sim.deletes(m), 0);
    assert.strictEqual(sim.since(m, ["[Library]", "clear_search"]).length, 0);

    // Browse results and load to deck A.
    m = sim.mark();
    sim.turn(3);
    sim.turn(-1);
    assert.deepStrictEqual(sim.since(m, ["[Library]", "MoveVertical"]).map((e) => e.value), [1, 1, 1, -1]);
    sim.tap("loadA");
    assert.deepStrictEqual(sim.since(m, ["[Channel1]", "LoadSelectedTrack"]).map((e) => e.value), [1, 0]);
    sim.tap("loadB");
    assert.deepStrictEqual(sim.since(m, ["[Channel2]", "LoadSelectedTrack"]).map((e) => e.value), [1, 0]);
    assert.strictEqual(sim.appended(m), "");
    assert.deepStrictEqual(sim.errors, []);
});

test("press shorter than the long-press time appends exactly once", () => {
    const sim = new Sim();
    enterSearch(sim);
    const m = sim.mark();
    sim.tap("browsePress", 450);
    assert.strictEqual(sim.appended(m), "A");
    assert.strictEqual(sim.deletes(m), 0);
    sim.advance(2000); // no stale timers firing later
    assert.strictEqual(sim.appended(m), "A");
    assert.strictEqual(sim.deletes(m), 0);
});

test("holding BROWSE keeps deleting (auto-repeat) and never appends", () => {
    const sim = new Sim();
    enterSearch(sim);
    const m = sim.mark();
    sim.button("browsePress", true);
    sim.advance(500); // 1st delete
    assert.strictEqual(sim.deletes(m), 1);
    sim.advance(999);
    assert.strictEqual(sim.deletes(m), 1, "no repeat before the repeat delay");
    sim.advance(1); // 1500 ms: 2nd delete
    sim.advance(500); // 2000 ms: 2 more (every 250 ms)
    assert.strictEqual(sim.deletes(m), 4);
    sim.button("browsePress", false, 0);
    sim.advance(2000);
    assert.strictEqual(sim.deletes(m), 4, "repeat stops on release");
    assert.strictEqual(sim.appended(m), "");
});

test("fast turning: skipped encoder values are counted, never confirm", () => {
    const sim = new Sim();
    enterSearch(sim);
    const m = sim.mark();
    sim.jumpBrowse(3); // three detents in one report
    assert.strictEqual(sim.preview(), "D");
    sim.jumpBrowse(-5); // D (3) - 5 wraps to index 35
    assert.strictEqual(sim.preview(), "9");
    for (let i = 0; i < 200; i++) { sim.jumpBrowse(i % 2 ? 2 : 1); }
    assert.strictEqual(sim.appended(m), "");
    assert.strictEqual(sim.deletes(m), 0);
    // A press after fast turning appends one character: the one shown.
    const shown = sim.preview();
    sim.tap("browsePress");
    assert.strictEqual(sim.appended(m), shown);
});

test("contact bounce does not cause a double confirmation", () => {
    const sim = new Sim();
    enterSearch(sim);
    const m = sim.mark();
    sim.button("browsePress", true);
    sim.button("browsePress", false, 60);
    sim.button("browsePress", true, 10); // bounce 10 ms after release
    sim.button("browsePress", false, 5);
    assert.strictEqual(sim.appended(m), "A");
    // Rapid but deliberate presses (> 40 ms apart) each count.
    sim.tap("browsePress", 50);
    sim.tap("browsePress", 50);
    assert.strictEqual(sim.appended(m), "AAA");
});

test("deck, mixer and hotcue controls keep working in search mode", () => {
    const sim = new Sim();
    enterSearch(sim);
    turnTo(sim, "N");
    const m = sim.mark();
    sim.tap("playA");
    assert.ok(sim.getValue("[Channel1]", "play"));
    sim.tap("pad1A");
    assert.deepStrictEqual(sim.since(m, ["[Channel1]", "hotcue_1_activate"]).map((e) => e.value), [1, 0]);
    sim.tap("playB");
    assert.ok(sim.getValue("[Channel2]", "play"));
    sim.tap("cueA");
    assert.deepStrictEqual(sim.since(m, ["[Channel1]", "cue_default"]).map((e) => e.value), [1, 0]);
    sim.fader(VOLUME_A_OFFSET, 2048);
    assert.ok(sim.since(m, ["[Channel1]", "volume"]).length >= 1);
    // Shift + pad clears a hotcue as usual (Shift alone does not toggle search)
    sim.button("shiftA", true);
    sim.tap("pad2A");
    sim.button("shiftA", false);
    assert.deepStrictEqual(sim.since(m, ["[Channel1]", "hotcue_2_clear"]).map((e) => e.value), [1, 0]);
    // LOAD during search mode loads the selected track as usual
    sim.tap("loadA");
    assert.deepStrictEqual(sim.since(m, ["[Channel1]", "LoadSelectedTrack"]).map((e) => e.value), [1, 0]);
    // Still in search mode with the same preview and nothing typed
    assert.strictEqual(sim.preview(), "N");
    assert.strictEqual(sim.appended(m), "");
    sim.tap("browsePress");
    assert.strictEqual(sim.appended(m), "N");
});

test("Shift on deck B toggles search mode as well", () => {
    const sim = new Sim();
    sim.button("shiftB", true);
    sim.tap("browsePress");
    sim.button("shiftB", false);
    assert.strictEqual(sim.preview(), "A");
    sim.button("shiftB", true);
    sim.tap("browsePress");
    sim.button("shiftB", false);
    assert.strictEqual(sim.preview(), null);
    assert.strictEqual(sim.getValue("[Library]", "focused_widget"), 3);
});

test("leaving while a long press is pending cancels the deletion", () => {
    const sim = new Sim();
    enterSearch(sim);
    const m = sim.mark();
    sim.button("browsePress", true);
    sim.button("browsePress", false, 100); // appends 'A'
    sim.button("shiftA", true);
    sim.tap("browsePress", 2000); // leave, even though held long
    sim.button("shiftA", false);
    assert.strictEqual(sim.appended(m), "A");
    assert.strictEqual(sim.deletes(m), 0);
    assert.strictEqual(sim.preview(), null);
});

test("every time search mode starts, the chosen character is 'A'", () => {
    const sim = new Sim();
    enterSearch(sim);
    turnTo(sim, "K");
    enterSearch(sim); // leave
    enterSearch(sim); // enter again
    assert.strictEqual(sim.preview(), "A");
});

test("search mode LED and shutdown clear the preview", () => {
    const sim = new Sim();
    enterSearch(sim);
    const led = sim.outputReports.at(-1).data;
    assert.strictEqual(led[0x33 - 1], 0x1F, "warning LED on in search mode");
    sim.mapping.shutdown();
    assert.strictEqual(sim.preview(), null);
});

let failed = 0;
for (const t of tests) {
    try {
        t.fn();
        console.log("ok   - " + t.name);
    } catch (e) {
        failed++;
        console.log("FAIL - " + t.name + "\n" + e.stack);
    }
}
console.log(`\n${tests.length - failed}/${tests.length} tests passed`);
process.exit(failed ? 1 : 0);
