import manifest from "../package.json";
import { describe, expect, it } from "vitest";

describe("Web project entry points", () => {
  it.each(["dev", "check", "build"])("declares a %s command", (entry) => {
    expect(Object.entries(manifest.scripts).find(([name]) => name === entry)?.[1]).toMatch(/\S/);
  });
});
