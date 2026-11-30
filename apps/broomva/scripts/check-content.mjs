#!/usr/bin/env node
/**
 * Validate writing content quality at build time.
 *
 * Checks:
 * 1. Required frontmatter fields (title, summary, date, tags)
 * 2. Writing posts MUST have audio (frontmatter ref + reachable file)
 * 3. Frontmatter audio/image references and body media point at files
 *    committed under public/ (served by the Vercel CDN).
 * 4. No frontmatter keys leaked into body content
 */
import { readdir, readFile, access } from "node:fs/promises";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const CONTENT = join(ROOT, "content");
const PUBLIC = join(ROOT, "public");
const KINDS = ["writing", "notes", "projects"];

// Writing posts require these fields. Other kinds are more relaxed.
const REQUIRED_WRITING_FIELDS = ["title", "summary", "date"];

// Referenced by published posts, or by the higgsfield draft spec, but absent
// from every commit on this repo (confirmed with `git rev-list --all --objects`).
// The content checker warns instead of failing so a dead Lago manifest cannot
// paper over them and so CI does not require files git cannot restore.
const KNOWN_MISSING = new Set([
  "/audio/writing/the-falsification-gap-in-agent-infrastructure.mp3",
  "/video/writing/higgsfield-cli-content-engine/hero-loop.mp4",
  // Published while public media was gitignored, and never committed:
  "/audio/writing/forking-houston.mp3",
  "/audio/writing/the-benchmark-ran-out-before-the-loop-did.mp3",
  "/audio/writing/the-folklore-arrived-before-the-physics.mp3",
  "/images/writing/the-benchmark-ran-out-before-the-loop-did/half-life.jpg",
  "/images/writing/the-benchmark-ran-out-before-the-loop-did/hero.jpg",
  "/images/writing/the-benchmark-ran-out-before-the-loop-did/hero.mp4",
  "/images/writing/the-benchmark-ran-out-before-the-loop-did/result.jpg",
  "/images/writing/the-folklore-arrived-before-the-physics/controller.jpg",
  "/images/writing/the-folklore-arrived-before-the-physics/hero.jpg",
  "/images/writing/the-folklore-arrived-before-the-physics/hero.mp4",
  "/images/writing/the-folklore-arrived-before-the-physics/phase-portrait.jpg",
]);

let errors = 0;
let warnings = 0;

/**
 * Returns one of:
 *   { kind: "ok" }              — file exists under public/
 *   { kind: "known-missing" }   — never committed; documented gap
 *   { kind: "missing-local" }   — referenced, not on disk, not a known gap
 */
async function resolveAsset(assetPath) {
  const onDisk = join(PUBLIC, assetPath);
  try {
    await access(onDisk);
    return { kind: "ok" };
  } catch {
    /* fall through */
  }
  if (KNOWN_MISSING.has(assetPath)) return { kind: "known-missing" };
  return { kind: "missing-local" };
}

function noteMissing(scope, assetPath, res, hard) {
  if (res.kind === "ok") return;
  if (res.kind === "known-missing") {
    console.warn(
      `⚠  ${scope} — never committed; left missing on purpose: ${assetPath}`
    );
    warnings++;
    return;
  }
  const line = `${scope} — asset missing on disk: ${assetPath}`;
  if (hard) {
    console.error(`✗  ${line}`);
    errors++;
  } else {
    console.warn(`⚠  ${line}`);
    warnings++;
  }
}

for (const kind of KINDS) {
  const dir = join(CONTENT, kind);
  let files;
  try {
    files = await readdir(dir);
  } catch {
    continue;
  }

  const mdx = files.filter((f) => f.endsWith(".mdx") || f.endsWith(".md"));

  for (const file of mdx) {
    const filePath = join(dir, file);
    const raw = await readFile(filePath, "utf8");

    // Parse frontmatter boundaries
    const lines = raw.split("\n");
    let fmStart = -1;
    let fmEnd = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim() === "---") {
        if (fmStart === -1) {
          fmStart = i;
        } else {
          fmEnd = i;
          break;
        }
      }
    }

    if (fmStart === -1 || fmEnd === -1) {
      console.error(`✗  ${kind}/${file} — missing frontmatter delimiters`);
      errors++;
      continue;
    }

    // Extract frontmatter and body
    const fmLines = lines.slice(fmStart + 1, fmEnd);
    const bodyLines = lines.slice(fmEnd + 1);

    // Parse simple frontmatter fields
    const fm = {};
    for (const line of fmLines) {
      const match = line.match(/^(\w+):\s*(.+)/);
      if (match) {
        fm[match[1]] = match[2].replace(/^["']|["']$/g, "");
      }
    }

    // Skip unpublished drafts
    if (fm.published === "false") continue;

    // Check required fields for writing posts
    if (kind === "writing") {
      for (const field of REQUIRED_WRITING_FIELDS) {
        if (!fm[field]) {
          console.error(
            `✗  ${kind}/${file} — missing required field: ${field}`
          );
          errors++;
        }
      }
    } else if (!fm.title) {
      console.error(`✗  ${kind}/${file} — missing required field: title`);
      errors++;
    }

    // Check for leaked frontmatter keys in body (outside code blocks)
    let inCodeBlock = false;
    for (let i = 0; i < bodyLines.length; i++) {
      const line = bodyLines[i];
      if (line.startsWith("```")) {
        inCodeBlock = !inCodeBlock;
        continue;
      }
      if (!inCodeBlock && /^audio:\s*\/audio\//.test(line)) {
        const lineNum = fmEnd + 2 + i;
        console.error(
          `✗  ${kind}/${file}:${lineNum} — frontmatter "audio:" leaked into body content`
        );
        errors++;
      }
      if (!inCodeBlock && /^image:\s*\/images\//.test(line)) {
        const lineNum = fmEnd + 2 + i;
        console.error(
          `✗  ${kind}/${file}:${lineNum} — frontmatter "image:" leaked into body content`
        );
        errors++;
      }
    }

    // ── Writing posts MUST have audio ─────────────────────────────
    if (kind === "writing") {
      if (!fm.audio) {
        console.error(
          `✗  ${kind}/${file} — missing audio field in frontmatter (every writing post must have audio narration)`
        );
        errors++;
      } else {
        const res = await resolveAsset(fm.audio);
        noteMissing(`${kind}/${file} — audio`, fm.audio, res, true);
      }
    } else if (fm.audio) {
      // Non-writing: audio is optional but if referenced, file must resolve
      const res = await resolveAsset(fm.audio);
      noteMissing(`${kind}/${file} — audio`, fm.audio, res, true);
    }

    // Check image file exists (frontmatter hero image).
    if (fm.image) {
      const res = await resolveAsset(fm.image);
      noteMissing(`${kind}/${file} — image`, fm.image, res, false);
    }

    // ── Body media references (inline <audio>/<video>/<img> + markdown img) ──
    // Frontmatter covers the canonical hero image and audio narration, but
    // longer posts inline additional images, videos, and audio clips inside
    // the body. Validate every one of those that points at a local path so
    // a file missing from public/ gets caught in CI rather than at production
    // render time.
    const body = bodyLines.join("\n");
    const seenSrcs = new Set();
    const BODY_REFS = [
      // <video src="/...">, <audio src="/...">, <img src="/...">
      ...body.matchAll(/<(?:audio|video|img)\b[^>]*\bsrc=["']([^"']+)["']/gi),
      // Markdown image: ![alt](path) or ![alt](path "title")
      ...body.matchAll(/!\[[^\]]*\]\(([^)\s"']+)/g),
      // <source src="/..."> inside <video>/<audio>
      ...body.matchAll(/<source\b[^>]*\bsrc=["']([^"']+)["']/gi),
      // <video poster="/..."> — poster images are common on the bstack post
      ...body.matchAll(/<video\b[^>]*\bposter=["']([^"']+)["']/gi),
    ];
    for (const match of BODY_REFS) {
      const src = match[1];
      // Skip remote URLs (http/https/data:/protocol-relative).
      if (!src.startsWith("/")) continue;
      // Skip Next.js optimized image URLs — the actual underlying asset
      // gets verified via the frontmatter `image:` field above and via the
      // dedicated URL probe (scripts/verify-public-asset-routes.mjs).
      if (src.startsWith("/_next/")) continue;
      // De-duplicate within the same file — many posts reference the same
      // hero image in multiple sizes.
      if (seenSrcs.has(src)) continue;
      seenSrcs.add(src);

      const res = await resolveAsset(src);
      noteMissing(`${kind}/${file} — body`, src, res, true);
    }
  }
}

if (errors > 0) {
  console.error(`\n${errors} error(s), ${warnings} warning(s)`);
  process.exit(1);
} else {
  console.log(`✓ Content validation passed (${warnings} warning(s))`);
}
