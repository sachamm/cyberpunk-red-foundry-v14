/*
 * Downloads every `.zip` GitLab Secure File of this project into
 * `.playwright/fixtures/`, verifying each file's sha256 against the checksum
 * reported by the API.
 *
 * CI only: self-gates on `CI_JOB_TOKEN` + `CI_API_V4_URL`, so a local run is a
 * no-op. Local developers fetch fixtures by hand instead - see
 * `tests/playwright/fixtures/README.md` for the recipe. Called from
 * `run-tests.mjs` after the build, before Playwright starts.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const FIXTURES_DIR = path.resolve(".playwright", "fixtures");

function fail(message) {
  process.stderr.write(`[fetch-secure-files] ${message}\n`);
  process.exit(1);
}

const sha256Hex = (bytes) => createHash("sha256").update(bytes).digest("hex");

async function main() {
  const token = process.env.CI_JOB_TOKEN;
  const apiBase = process.env.CI_API_V4_URL;
  if (!token || !apiBase) {
    process.stdout.write(
      "[fetch-secure-files] CI_JOB_TOKEN/CI_API_V4_URL not set; " +
        "skipping secure file fetch (local run).\n",
    );
    return;
  }

  const projectId =
    process.env.CI_PROJECT_ID ??
    (process.env.CI_PROJECT_PATH
      ? encodeURIComponent(process.env.CI_PROJECT_PATH)
      : "");
  if (!projectId) {
    fail("Neither CI_PROJECT_ID nor CI_PROJECT_PATH is set.");
  }

  const headers = { Authorization: `Bearer ${token}` };

  const listUrl = `${apiBase}/projects/${projectId}/secure_files`;
  const listResponse = await fetch(listUrl, { headers });
  if (!listResponse.ok) {
    fail(
      `GET ${listUrl} failed: HTTP ${listResponse.status} ` +
        `${await listResponse.text()}`,
    );
  }
  const files = await listResponse.json();

  const zips = files.filter(
    (file) => file.file_extension === "zip" || file.name.endsWith(".zip"),
  );
  if (zips.length === 0) {
    process.stdout.write(
      "[fetch-secure-files] No .zip secure files found; nothing to do.\n",
    );
    return;
  }

  fs.mkdirSync(FIXTURES_DIR, { recursive: true });

  for (const file of zips) {
    if (file.checksum_algorithm !== "sha256") {
      fail(
        `Secure file '${file.name}' uses unsupported checksum algorithm ` +
          `'${file.checksum_algorithm}'.`,
      );
    }

    const destination = path.join(FIXTURES_DIR, file.name);
    if (
      fs.existsSync(destination) &&
      sha256Hex(fs.readFileSync(destination)) === file.checksum
    ) {
      process.stdout.write(
        `[fetch-secure-files] ${file.name} already present and verified; skipping.\n`,
      );
      continue;
    }

    const downloadUrl = `${apiBase}/projects/${projectId}/secure_files/${file.id}/download`;
    const downloadResponse = await fetch(downloadUrl, { headers });
    if (!downloadResponse.ok) {
      fail(`GET ${downloadUrl} failed: HTTP ${downloadResponse.status}`);
    }
    const bytes = Buffer.from(await downloadResponse.arrayBuffer());
    fs.writeFileSync(destination, bytes);

    const actual = sha256Hex(bytes);
    if (actual !== file.checksum) {
      fail(
        `Checksum mismatch for '${file.name}': expected ${file.checksum}, ` +
          `got ${actual}.`,
      );
    }
    process.stdout.write(
      `[fetch-secure-files] fetched ${file.name} (${bytes.length} bytes, sha256 verified).\n`,
    );
  }
}

main().catch((error) => fail(error.stack ?? String(error)));
