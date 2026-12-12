#!/usr/bin/env node
/**
 * generate-layout.mjs
 *
 * CLI wrapper around layout-core.mjs. Generates the two-layer layout system from
 * one row per breakpoint: content width (C), side margin (M), column count (N),
 * gutter (G).
 *
 *   node generate-layout.mjs breakpoints.json --target css
 *   node generate-layout.mjs breakpoints.json --target tables
 *   node generate-layout.mjs breakpoints.json --target probe --out probe.html
 *   node generate-layout.mjs breakpoints.json --target studio --out layout-studio.html
 *   node generate-layout.mjs breakpoints.json --target json
 *
 * Zero dependencies. The output is deterministic and is never hand-edited; change
 * the JSON and regenerate.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  BASE_SAMPLES,
  WIDTH_KEYS,
  WIDTH_LABELS,
  caps,
  cellText,
  escapeHtml,
  fmt,
  generateCss,
  normalizeConfig,
  px,
  round1,
  sampleViewports,
  selectBreakpoint,
  expectedWidths,
} from "./layout-core.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

function die(message) {
  console.error(`error: ${message}`);
  process.exit(1);
}

function warn(message) {
  console.error(`warning: ${message}`);
}

function parseArgs(argv) {
  const args = { config: null, target: "css", out: null, help: false };
  const rest = argv.slice(2);

  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "-h" || arg === "--help") {
      args.help = true;
    } else if (arg === "--target") {
      args.target = rest[++i];
    } else if (arg.startsWith("--target=")) {
      args.target = arg.slice("--target=".length);
    } else if (arg === "--out") {
      args.out = rest[++i];
    } else if (arg.startsWith("--out=")) {
      args.out = arg.slice("--out=".length);
    } else if (arg.startsWith("-")) {
      die(`unknown option ${arg}`);
    } else if (!args.config) {
      args.config = arg;
    } else {
      die(`unexpected argument ${arg}`);
    }
  }

  if (!["css", "tables", "json", "probe", "studio"].includes(args.target)) {
    die(`unknown target "${args.target}" (expected css, tables, json, probe, or studio)`);
  }

  return args;
}

function usage() {
  return `Usage:
  node generate-layout.mjs <breakpoints.json> [--target css|tables|json|probe|studio] [--out <file>]

Targets:
  css      the generated stylesheet section (default)
  tables   the derived breakpoint, width, and grid tables (Markdown)
  json     the derived values, for tooling
  probe    a standalone self-checking HTML page
  studio   a self-contained config editor with a live preview

Options:
  --out    write to a file instead of stdout
  -h       show this help

Exit codes: 0 success, 1 invalid config or IO error.`;
}

function readJson(path) {
  let raw;
  try {
    raw = readFileSync(path, "utf8");
  } catch (error) {
    die(`cannot read ${path}: ${error.message}`);
  }
  try {
    return JSON.parse(raw);
  } catch (error) {
    die(`invalid JSON in ${path}: ${error.message}`);
  }
}

// ---------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------

const FLEX_SAMPLE_CARDS = 7;

/**
 * The flex sample used by the tables and the probe. Counts follow a
 * 2 · 3 · 3 · 4 ramp and are capped at the column count, so the sample never
 * asks for more cards per line than the design has tracks and every breakpoint
 * ends on a short row. A config with more breakpoints keeps climbing one card
 * at a time after the ramp runs out. The sparse deck sets hooks only at the
 * base and the third breakpoint, which is what proves the inheritance chain in
 * the probe.
 */
function flexSample(cfg) {
  const ramp = [2, 3, 3, 4];
  const counts = cfg.breakpoints.map((bp, index) => Math.min(ramp[index] ?? index + 1, bp.columns));
  const sparseHooks = cfg.breakpoints.map(() => null);
  if (cfg.breakpoints.length >= 3) {
    sparseHooks[0] = Math.min(2, cfg.breakpoints[0].columns);
    sparseHooks[2] = Math.min(3, cfg.breakpoints[2].columns);
  }
  const resolve = (hooks, fallback) => {
    let value = fallback;
    return cfg.breakpoints.map((bp, index) => {
      if (hooks[index] != null) value = hooks[index];
      return value;
    });
  };
  const sparseCounts = resolve(sparseHooks, 1);
  const align = (overrides) => {
    let value = "start";
    return cfg.breakpoints.map((bp, index) => {
      if (overrides[index] != null) value = overrides[index];
      return value;
    });
  };
  const mixed = cfg.breakpoints.map((bp, index) => {
    if (index === 1) return "center";
    if (index === 3) return "end";
    return null;
  });

  return {
    cards: FLEX_SAMPLE_CARDS,
    counts,
    countByBp: Object.fromEntries(cfg.breakpoints.map((bp, index) => [bp.name, counts[index]])),
    sparseHooks,
    sparseCounts,
    sparseByBp: Object.fromEntries(
      cfg.breakpoints.map((bp, index) => [bp.name, sparseCounts[index]]),
    ),
    alignByBp: {
      center: align(cfg.breakpoints.map(() => "center")),
      mixed: align(mixed),
      end: align(cfg.breakpoints.map(() => "end")),
      sparse: align(cfg.breakpoints.map(() => null)),
    },
  };
}

function generateTables(cfg) {
  const { contentWidthMax, sideMarginMax, designWidthMax } = caps(cfg);
  const lines = [];

  lines.push("# Derived layout tables");
  lines.push("");
  if (cfg.source.title) {
    lines.push(`Source: ${cfg.source.title}${cfg.source.url ? ` <${cfg.source.url}>` : ""}${cfg.source.version != null ? `, version ${cfg.source.version}` : ""}`);
    lines.push("");
  }
  lines.push(`Scrollbar: ${cfg.scrollbar}px · Queries: ${cfg.breakpoints.length - 1} · Caps: C ${fmt(contentWidthMax)}, M ${fmt(sideMarginMax)}, F ${fmt(designWidthMax)}`);
  lines.push("");

  lines.push("## Breakpoints");
  lines.push("");
  lines.push("| Breakpoint | `@media` | C | M | N | G | RG | F = C + 2M | Track |");
  lines.push("|---|---|---|---|---|---|---|---|---|");
  for (const bp of cfg.breakpoints) {
    lines.push(
      `| ${bp.label} (\`${bp.name}\`) | ${bp.isBase ? "base — no query" : `\`min-width: ${px(bp.designWidth)}\``} | ` +
        `${fmt(bp.contentWidth)} | ${fmt(bp.sideMargin)} | ${bp.columns} | ${fmt(bp.gutter)} | ${fmt(bp.rowGutter)} | ` +
        `**${fmt(bp.designWidth)}** | ${round1(bp.trackWidth)} |`,
    );
  }
  lines.push("");

  lines.push("## Width matrix");
  lines.push("");
  lines.push("Every cell is `width@left` in px, measured against the section. A **viewport** width selects the breakpoint; the visible width is `viewport − scrollbar`.");
  lines.push("");
  lines.push(`| Viewport | ${WIDTH_KEYS.map((key) => WIDTH_LABELS[key]).join(" | ")} |`);
  lines.push(`|---|${WIDTH_KEYS.map(() => "---").join("|")}|`);

  for (const viewport of sampleViewports(cfg)) {
    const bp = selectBreakpoint(cfg, viewport);
    const expected = expectedWidths(cfg, bp, viewport, cfg.scrollbar);
    const cells = WIDTH_KEYS.map((key) => {
      const value = expected[key];
      return cellText(value.width, value.left);
    });
    lines.push(`| ${viewport}${bp.designWidth === viewport ? ` (${bp.label})` : ""} | ${cells.join(" | ")} |`);
  }
  lines.push("");

  lines.push("## Grid");
  lines.push("");
  lines.push("`track = (C − (N − 1) × G) / N`, `span n = n × track + (n − 1) × G`.");
  lines.push("");
  lines.push("| Breakpoint | N | G | Track | span 2 | span 3 | Full row |");
  lines.push("|---|---|---|---|---|---|---|");
  for (const bp of cfg.breakpoints) {
    const span2 = bp.columns >= 2 ? `${round1(2 * bp.trackWidth + bp.gutter)}` : "—";
    const span3 = bp.columns >= 3 ? `${round1(3 * bp.trackWidth + 2 * bp.gutter)}` : "—";
    lines.push(
      `| ${bp.label} (\`${bp.name}\`) | ${bp.columns} | ${fmt(bp.gutter)} | ${round1(bp.trackWidth)} | ` +
        `${span2} | ${span3} | ${fmt(bp.contentWidth)} |`,
    );
  }
  lines.push("");
  lines.push("Sample the threshold and the width immediately below it. On the threshold every class agrees, so it proves nothing on its own.");
  lines.push("");

  const flex = flexSample(cfg);
  lines.push("## Flex (7-card sample)");
  lines.push("");
  lines.push("`item = (C − (n − 1) × G) / n`, `row gap = RG`. Counts follow a 2 · 3 · 3 · 4 ramp, capped at `N`; `free` is the unused space on a partial trailing row (`—` when that row is full, so alignment has no visible effect).");
  lines.push("");
  lines.push("| Breakpoint | n | RG | Item | 7 cards | Last row | Free |");
  lines.push("|---|---|---|---|---|---|---|");
  cfg.breakpoints.forEach((bp, index) => {
    const count = flex.counts[index];
    const item = (bp.contentWidth - (count - 1) * bp.gutter) / count;
    const rows = Math.ceil(flex.cards / count);
    const last = flex.cards - (rows - 1) * count;
    const free = bp.contentWidth - (last * item + (last - 1) * bp.gutter);
    const pattern = count === 1
      ? `${rows} rows`
      : Array.from({ length: rows }, (_, row) => (row === rows - 1 ? last : count)).join(" + ");
    lines.push(
      `| ${bp.label} (\`${bp.name}\`) | ${count} | ${fmt(bp.rowGutter)} | ${round1(item)} | ${pattern} | ${last} | ${last === count ? "—" : round1(free)} |`,
    );
  });
  lines.push("");

  return lines.join("\n");
}

// ---------------------------------------------------------------------------
// Probe
// ---------------------------------------------------------------------------

function flexProbe(cfg) {
  const n = cfg.names;
  const v = cfg.varPrefix;
  const sample = flexSample(cfg);
  const cards = Array.from({ length: sample.cards }, (_, index) =>
    `    <div class="${n.flexItem}" data-flex-item>${index + 1}</div>`,
  ).join("\n");

  const countHooks = (values) =>
    cfg.breakpoints
      .map((bp, index) =>
        values[index] == null ? null : `--${v}-flex-count-${bp.name}:${values[index]};`,
      )
      .filter(Boolean)
      .join("");

  const mixed = [];
  if (cfg.breakpoints[1]) mixed.push(`--${v}-flex-align-${cfg.breakpoints[1].name}:center;`);
  if (cfg.breakpoints[3]) mixed.push(`--${v}-flex-align-${cfg.breakpoints[3].name}:end;`);

  const deck = (id, alignClass, hooks) =>
    [
      '<div class="probe-flex-wrap">',
      `  <div class="${n.flex} ${alignClass} probe-flex" data-flex-deck="${id}" style="${hooks}">`,
      cards,
      "  </div>",
      "</div>",
    ].join("\n");

  const parts = [
    deck("center", n.flexCenter, countHooks(sample.counts)),
    deck("mixed", n.flexStart, `${countHooks(sample.counts)}${mixed.join("")}`),
    deck("end", n.flexEnd, countHooks(sample.counts)),
  ];
  if (cfg.breakpoints.length >= 3) {
    parts.push(deck("sparse", n.flexStart, countHooks(sample.sparseHooks)));
  }
  return parts.join("\n");
}

function probeBody(cfg) {
  const n = cfg.names;
  const v = cfg.varPrefix;
  const boxes = WIDTH_KEYS
    .map((key) => `  <div class="probe-box ${n[key]}" data-probe="${key}">${WIDTH_LABELS[key]}</div>`)
    .join("\n");

  const parts = [`<div class="probe-section">\n${boxes}\n</div>`];

  if (cfg.options.includeGrid) {
    const hooks = cfg.breakpoints
      .map((bp) => `--${v}-span-${bp.name}:${Math.min(2, bp.columns)};`)
      .join("");
    parts.push(
      [
        '<div class="probe-grid-wrap">',
        `  <div class="probe-grid ${n.grid}">`,
        `    <div class="${n.cell}" data-probe="grid-full">full row</div>`,
        `    <div class="${n.cell}" data-probe="grid-span" style="${hooks}">span</div>`,
        "  </div>",
        "</div>",
      ].join("\n"),
    );
  }

  if (cfg.options.includeFlex) parts.push(flexProbe(cfg));

  parts.push('<div class="probe-spacer"></div>');
  return `${parts.join("\n")}\n`;
}

function generateProbe(cfg, css) {
  let template;
  try {
    template = readFileSync(join(HERE, "..", "templates", "probe.html"), "utf8");
  } catch (error) {
    die(`cannot read templates/probe.html: ${error.message}`);
  }

  const flex = cfg.options.includeFlex ? flexSample(cfg) : null;
  const config = {
    source: cfg.source,
    prefix: cfg.prefix,
    varPrefix: cfg.varPrefix,
    scrollbar: cfg.scrollbar,
    hasGrid: cfg.options.includeGrid,
    flex: flex
      ? {
          cards: flex.cards,
          sparse: cfg.breakpoints.length >= 3,
          countByBp: flex.countByBp,
          sparseByBp: flex.sparseByBp,
          alignByBp: Object.fromEntries(
            Object.entries(flex.alignByBp).map(([id, values]) => [
              id,
              Object.fromEntries(cfg.breakpoints.map((bp, i) => [bp.name, values[i]])),
            ]),
          ),
        }
      : null,
    samples: sampleViewports(cfg),
    breakpoints: cfg.breakpoints.map((bp) => ({
      name: bp.name,
      label: bp.label,
      contentWidth: bp.contentWidth,
      sideMargin: bp.sideMargin,
      columns: bp.columns,
      gutter: bp.gutter,
      rowGutter: bp.rowGutter,
      designWidth: bp.designWidth,
    })),
  };

  const configJson = JSON.stringify(config).replace(/</g, "\\u003c");
  const sourceText = [cfg.source.title, cfg.source.url, cfg.source.version != null ? `v${cfg.source.version}` : ""]
    .filter(Boolean)
    .join(" · ") || "Generated config";

  return template
    .replace("__LAYOUT_TITLE__", () => escapeHtml(cfg.source.title || "layout-grid"))
    .replace("__LAYOUT_SOURCE__", () => escapeHtml(sourceText))
    .replace("__LAYOUT_CSS__", () => css)
    .replace("__LAYOUT_CONFIG__", () => configJson)
    .replace("__LAYOUT_BODY__", () => probeBody(cfg));
}

// ---------------------------------------------------------------------------
// Studio
// ---------------------------------------------------------------------------

/**
 * Inline the core into a classic script. The source is authored as an ES module,
 * so the only transform is dropping the `export` keyword; the trailing
 * `LayoutCore` object becomes a plain top-level binding that the page reads.
 * The guards fail the build rather than emit a page whose logic silently
 * diverged from the CLI.
 */
function inlineCoreSource() {
  const path = join(HERE, "layout-core.mjs");
  let source;
  try {
    source = readFileSync(path, "utf8");
  } catch (error) {
    die(`cannot read scripts/layout-core.mjs: ${error.message}`);
  }

  source = source.replace(/^export\s+/gm, "");

  if (/^\s*import\s/m.test(source)) {
    die("scripts/layout-core.mjs must not import anything; the studio page inlines it");
  }
  if (/\bexport\b/.test(source)) {
    die("scripts/layout-core.mjs still contains an export after inlining; update the strip rule");
  }
  if (/<\/script/i.test(source)) {
    die("scripts/layout-core.mjs contains a closing script tag and cannot be inlined");
  }
  // The bundle is a separate classic script: a top-level `const` is not a
  // window property, so publish the namespace explicitly.
  return `${source}\nwindow.LayoutCore = LayoutCore;\n`;
}

function readTemplate(name) {
  try {
    return readFileSync(join(HERE, "..", "templates", name), "utf8");
  } catch (error) {
    if (error.code === "ENOENT") {
      die(`missing templates/${name}; build the studio bundle with: npm --prefix studio run build`);
    }
    die(`cannot read templates/${name}: ${error.message}`);
  }
}

function studioBundle() {
  const js = readTemplate("studio.bundle.js");
  const css = readTemplate("studio.bundle.css");

  if (js.length < 50_000) die("templates/studio.bundle.js looks too small; rebuild the studio bundle");
  if (/<\/script/i.test(js)) die("templates/studio.bundle.js contains a closing script tag and cannot be inlined");
  if (/sourceMappingURL=/.test(js)) die("templates/studio.bundle.js references a source map; build without sourcemaps");
  if (/^\s*(?:import|export)\s/m.test(js)) die("templates/studio.bundle.js is not a classic IIFE bundle");
  if (/<\/style/i.test(css)) die("templates/studio.bundle.css contains a closing style tag and cannot be inlined");

  return { js, css };
}

function generateStudio(cfg, raw) {
  const template = readTemplate("studio.html");
  const { js, css } = studioBundle();

  const placeholders = [
    "__STUDIO_TITLE__",
    "__STUDIO_CONFIG__",
    "__STUDIO_CORE__",
    "__STUDIO_STYLE__",
    "__STUDIO_JS__",
  ];
  for (const token of placeholders) {
    const count = template.split(token).length - 1;
    if (count !== 1) {
      die(`templates/studio.html must contain ${token} exactly once (found ${count})`);
    }
  }

  const configJson = JSON.stringify(raw).replace(/</g, "\\u003c");

  return template
    .replace("__STUDIO_TITLE__", () => escapeHtml(cfg.source.title || "layout-grid"))
    .replace("__STUDIO_CONFIG__", () => configJson)
    .replace("__STUDIO_CORE__", () => inlineCoreSource())
    .replace("__STUDIO_STYLE__", () => css)
    .replace("__STUDIO_JS__", () => js);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main() {
  const args = parseArgs(process.argv);
  if (args.help) {
    console.log(usage());
    return;
  }
  if (!args.config) die("missing path to breakpoints.json (try --help)");

  const raw = readJson(args.config);
  const { config: cfg, errors, warnings } = normalizeConfig(raw);

  if (errors.length) {
    for (const message of warnings) warn(message);
    for (const message of errors) console.error(`error: ${message}`);
    process.exit(1);
  }
  for (const message of warnings) warn(message);

  let output;
  if (args.target === "css") output = generateCss(cfg);
  else if (args.target === "tables") output = generateTables(cfg);
  else if (args.target === "json") output = `${JSON.stringify(derived(cfg), null, 2)}\n`;
  else if (args.target === "probe") output = generateProbe(cfg, generateCss(cfg));
  else output = generateStudio(cfg, raw);

  if (args.out) {
    const path = resolve(args.out);
    try {
      writeFileSync(path, output, "utf8");
    } catch (error) {
      die(`cannot write ${path}: ${error.message}`);
    }
    console.error(`wrote ${path}`);
  } else {
    process.stdout.write(output);
  }

  console.error(
    `ok: ${cfg.breakpoints.length} breakpoint(s), ${cfg.breakpoints.length - 1} media query(ies), ` +
      `caps C ${fmt(caps(cfg).contentWidthMax)} / M ${fmt(caps(cfg).sideMarginMax)}`,
  );
}

function derived(cfg) {
  const { contentWidthMax, sideMarginMax, designWidthMax } = caps(cfg);
  return {
    source: cfg.source,
    prefix: cfg.prefix,
    varPrefix: cfg.varPrefix,
    configPrefix: cfg.configPrefix,
    scrollbar: cfg.scrollbar,
    queries: cfg.breakpoints.length - 1,
    caps: {
      contentWidthMax,
      sideMarginMax,
      designWidthMax,
      note: "caps come from the largest breakpoint and are declared at the base",
    },
    breakpoints: cfg.breakpoints.map((bp) => ({
      name: bp.name,
      label: bp.label,
      contentWidth: bp.contentWidth,
      sideMargin: bp.sideMargin,
      columns: bp.columns,
      gutter: bp.gutter,
      rowGutter: bp.rowGutter,
      designWidth: bp.designWidth,
      query: bp.query,
      trackWidth: Math.round(bp.trackWidth * 1000) / 1000,
    })),
  };
}

main();
