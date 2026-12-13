import { describe, expect, it } from "vitest";
import { keyFor, keyFromAddress, keyHash, newKey, saveKey, seal, unseal } from "@/lib/e2e";

describe("answer encryption", () => {
  it("opens with the game's key and refuses any other", async () => {
    const k = newKey();
    const s = await seal(k, { answers: [1, [2, 3], -2], shareHealth: false, top: [4] });
    expect(s).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(s).not.toContain("answers");
    expect(await unseal(k, s)).toEqual({ answers: [1, [2, 3], -2], shareHealth: false, top: [4] });
    await expect(unseal(newKey(), s)).rejects.toBeTruthy();
  });

  it("keeps the key from the link for later visits", () => {
    const k = newKey();
    window.location.hash = `#k=${k}`;
    expect(keyFromAddress("g1")).toBe(k);
    window.location.hash = "";
    expect(keyFromAddress("g1")).toBe(k);
    expect(keyHash("g1")).toBe(`#k=${k}`);
    expect(keyFor("other")).toBeNull();
    saveKey("g2", "bad");
    expect(keyFor("g2")).toBeNull();
  });
});
