import { describe, expect, it } from "vitest";
import { toastBottom } from "../src/ui/toastLift";

const bar = { height: 60, left: 16, right: 374, own: 77 };
const foot = (top: number, bottom: number) => ({ top, bottom, left: 16, right: 374 });

describe("the saved bar and a screen's foot buttons", () => {
  it("stays put when it covers nothing", () => {
    expect(toastBottom(bar, [], 844)).toBe(77);
    expect(toastBottom(bar, [foot(200, 260)], 844)).toBe(77);
  });

  it("moves above a button it would cover, and above the next one up", () => {
    expect(toastBottom(bar, [foot(700, 760)], 844)).toBe(152);
    expect(toastBottom(bar, [foot(640, 690), foot(700, 760)], 844)).toBe(212);
  });
});
