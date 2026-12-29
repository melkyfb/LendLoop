import { readFileSync } from "node:fs";
import { test, expect } from "vitest";
test("the captioned walkthrough runs for 45–60 seconds and uses nine captures", () => {
  const html = readFileSync("demo/index.html", "utf8");
  const durationSeconds = Number(html.match(/data-duration="(\d+)"/)?.[1]);
  expect(durationSeconds).toBeGreaterThanOrEqual(45);
  expect(durationSeconds).toBeLessThanOrEqual(60);
  expect(html.match(/<section/g)).toHaveLength(9);
  const video = readFileSync("demo/lendloop.mp4");
  const offset = video.indexOf("mvhd") + 16;
  expect(video.readUInt32BE(offset + 4) / video.readUInt32BE(offset)).toBe(
    durationSeconds,
  );
});
