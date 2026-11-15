import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { runCpm } from "./helpers/cpm";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));

describe("8080 exercisers", () => {
  it("passes 8080PRE", () => {
    const result = runCpm(fixture("8080PRE.COM"));
    expect(result.reason).toBe("exit");
    expect(result.output).toContain("8080 Preliminary tests complete");
  }, 60_000);

  it("passes TST8080", () => {
    const result = runCpm(fixture("TST8080.COM"));
    expect(result.reason).toBe("exit");
    expect(result.output).toContain("CPU IS OPERATIONAL");
  }, 60_000);
});
