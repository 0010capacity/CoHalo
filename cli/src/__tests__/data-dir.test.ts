import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { applyDataDirOverride } from "../config/data-dir.js";

const ORIGINAL_ENV = { ...process.env };

describe("applyDataDirOverride", () => {
  beforeEach(() => {
    process.env = { ...ORIGINAL_ENV };
    delete process.env.COHALO_HOME;
    delete process.env.COHALO_CONFIG;
    delete process.env.COHALO_CONTEXT;
    delete process.env.COHALO_INSTANCE_ID;
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("sets COHALO_HOME and isolated default config/context paths", () => {
    const home = applyDataDirOverride({
      dataDir: "~/cohalo-data",
      config: undefined,
      context: undefined,
    }, { hasConfigOption: true, hasContextOption: true });

    const expectedHome = path.resolve(os.homedir(), "cohalo-data");
    expect(home).toBe(expectedHome);
    expect(process.env.COHALO_HOME).toBe(expectedHome);
    expect(process.env.COHALO_CONFIG).toBe(
      path.resolve(expectedHome, "instances", "default", "config.json"),
    );
    expect(process.env.COHALO_CONTEXT).toBe(path.resolve(expectedHome, "context.json"));
    expect(process.env.COHALO_INSTANCE_ID).toBe("default");
  });

  it("uses the provided instance id when deriving default config path", () => {
    const home = applyDataDirOverride({
      dataDir: "/tmp/cohalo-alt",
      instance: "dev_1",
      config: undefined,
      context: undefined,
    }, { hasConfigOption: true, hasContextOption: true });

    expect(home).toBe(path.resolve("/tmp/cohalo-alt"));
    expect(process.env.COHALO_INSTANCE_ID).toBe("dev_1");
    expect(process.env.COHALO_CONFIG).toBe(
      path.resolve("/tmp/cohalo-alt", "instances", "dev_1", "config.json"),
    );
  });

  it("does not override explicit config/context settings", () => {
    process.env.COHALO_CONFIG = "/env/config.json";
    process.env.COHALO_CONTEXT = "/env/context.json";

    applyDataDirOverride({
      dataDir: "/tmp/cohalo-alt",
      config: "/flag/config.json",
      context: "/flag/context.json",
    }, { hasConfigOption: true, hasContextOption: true });

    expect(process.env.COHALO_CONFIG).toBe("/env/config.json");
    expect(process.env.COHALO_CONTEXT).toBe("/env/context.json");
  });

  it("only applies defaults for options supported by the command", () => {
    applyDataDirOverride(
      {
        dataDir: "/tmp/cohalo-alt",
      },
      { hasConfigOption: false, hasContextOption: false },
    );

    expect(process.env.COHALO_HOME).toBe(path.resolve("/tmp/cohalo-alt"));
    expect(process.env.COHALO_CONFIG).toBeUndefined();
    expect(process.env.COHALO_CONTEXT).toBeUndefined();
  });
});
