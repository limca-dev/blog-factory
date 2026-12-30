import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { generateCoverImage } from "../src/generator/cover-generator.mjs";

test("Cover generator creates a valid 1200x675 PNG or SVG image on disk", async () => {
  const tmpOut = path.join(os.tmpdir(), `blog-factory-cover-${Date.now()}.png`);
  let writtenPath = "";
  try {
    const result = await generateCoverImage({
      title: "How to Fix DNS_PROBE_FINISHED_NXDOMAIN on Windows 11",
      brandName: "TechResolveHQ",
      badgeText: "FIX GUIDE",
      accentColor: "#2563EB",
      outputPath: tmpOut
    });

    writtenPath = result.outputPath;
    assert.equal(result.width, 1200);
    assert.equal(result.height, 675);
    assert.ok(result.bytes > 800, "Cover file should be non-trivial size");

    const buf = fs.readFileSync(writtenPath);
    if (result.format === "png") {
      assert.equal(buf[0], 0x89);
      assert.equal(buf[1], 0x50);
      assert.equal(buf[2], 0x4e);
      assert.equal(buf[3], 0x47);
    } else {
      const svgText = buf.toString("utf8");
      assert.ok(svgText.startsWith("<svg") && svgText.includes('width="1200"') && svgText.includes('height="675"'));
    }
  } finally {
    if (writtenPath && fs.existsSync(writtenPath)) fs.unlinkSync(writtenPath);
  }
});
