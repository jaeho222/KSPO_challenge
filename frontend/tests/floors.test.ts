import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { SPORTS } from "../lib/conditions.ts";
import { FLOORS } from "../lib/floors.ts";

function light(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const ratio = (a: string, b: string) => {
  const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("모든 종목에 바닥이 있고 글자 대비가 4.5:1을 넘는다", () => {
  for (const sport of SPORTS) {
    const f = FLOORS[sport];
    assert.ok(ratio(f.bg, f.on) >= 4.5, `${sport} ${ratio(f.bg, f.on).toFixed(2)}`);
    if (f.photo) assert.ok(existsSync(new URL(`../public/floors/${f.photo}.webp`, import.meta.url)), sport);
  }
});

test("화면마다 글자색 대비가 4.5:1을 넘는다", () => {
  const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  const blocks = [...css.matchAll(/\/\* (light|dark|contrast) \*\/([^}]+)/g)];
  assert.equal(new Set(blocks.map((b) => b[1])).size, 3);
  for (const [, name, body] of blocks) {
    const v = Object.fromEntries([...body.matchAll(/--([\w-]+): (#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]));
    for (const [text, back] of [["ink", "paper"], ["ink", "panel"], ["mute", "paper"], ["mute", "panel"], ["on-track", "track"], ["on-solid", "solid"], ["bad", "paper"]]) {
      assert.ok(ratio(v[text], v[back]) >= 4.5, `${name} ${text}/${back} ${ratio(v[text], v[back]).toFixed(2)}`);
    }
    assert.ok(ratio(v.line, v.paper) >= 3, `${name} line`);
  }
});
