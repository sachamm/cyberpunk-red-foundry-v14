import { afterEach, describe, expect, it, vi } from "vitest";
import path from "node:path";
import GitHubConfig, {
  isAutomaticPrerelease,
  releaseVersion,
} from "../../tools/release/config.mjs";

afterEach(() => vi.unstubAllEnvs());

describe("GitHub release isolation", () => {
  it("ignores local deployment paths and developer overrides in a release build", () => {
    vi.stubEnv("CPR_RELEASE_VERSION", "0.93.0-v14.alpha.1");
    vi.stubEnv("FOUNDRY_DATA_PATH", "/a/personal/campaign");
    const config = new GitHubConfig({ manifestFile: "src/system.json" });
    expect(config.buildDirPath).toBe(
      path.join(process.cwd(), "dist/staging/cyberpunk-red-core"),
    );
    expect(config.foundryConfig).toEqual({});
    expect(config.generateManifest).toMatchObject({
      id: "cyberpunk-red-core",
      version: "0.93.0-v14.alpha.1",
      compatibility: { minimum: 14, maximum: 14, verified: 14 },
      manifest:
        "https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/download/v0.93.0-v14.alpha.1/system.json",
      download:
        "https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/download/v0.93.0-v14.alpha.1/cyberpunk-red-core-0.93.0-v14.alpha.1.zip",
    });
  });

  it.each(["DUMMY_VALUE", "v0.93.0", "../escape", "0.93", "0.93.0; echo nope"])(
    "rejects unsafe release version %s",
    (value) => {
      expect(() => releaseVersion(value)).toThrow();
    },
  );

  it("keeps public releases on the update channel while pinning their archive", () => {
    vi.stubEnv("CPR_RELEASE_VERSION", "0.93.0-v14.release.1");
    const config = new GitHubConfig({ manifestFile: "src/system.json" });
    expect(config.generateManifest).toMatchObject({
      manifest:
        "https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/latest/download/system.json",
      download:
        "https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/download/v0.93.0-v14.release.1/cyberpunk-red-core-0.93.0-v14.release.1.zip",
      bugs: "https://github.com/sachamm/cyberpunk-red-foundry-v14/issues",
    });
  });

  it.each(["1.0.0", "1.0.1", "1.1.0", "2.0.0"])(
    "keeps independent public version %s on the existing update channel",
    (version) => {
      vi.stubEnv("CPR_RELEASE_VERSION", version);
      const config = new GitHubConfig({ manifestFile: "src/system.json" });
      expect(config.generateManifest).toMatchObject({
        version,
        manifest:
          "https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/latest/download/system.json",
        download: `https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/download/v${version}/cyberpunk-red-core-${version}.zip`,
      });
    },
  );

  it.each(["1.1.0-alpha.1", "1.1.0-beta.2", "1.1.0-rc.1"])(
    "isolates preview %s from the public channel",
    (version) => {
      vi.stubEnv("CPR_RELEASE_VERSION", version);
      const config = new GitHubConfig({ manifestFile: "src/system.json" });
      expect(config.generateManifest.manifest).toBe(
        `https://github.com/sachamm/cyberpunk-red-foundry-v14/releases/download/v${version}/system.json`,
      );
    },
  );

  it.each([
    ["1.0.0", false],
    ["1.1.0-rc.1", true],
    ["1.1.0-alpha.2", true],
    ["1.1.0-beta.3", true],
    ["0.93.0-v14.alpha.4", true],
    ["0.93.0-v14.release.1", false],
    ["1.0.0-custom.1", false],
    ["../escape", false],
  ])("automatic publishing policy for %s is %s", (version, expected) => {
    expect(isAutomaticPrerelease(version)).toBe(expected);
  });
});
