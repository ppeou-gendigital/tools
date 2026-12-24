/**
 * layout-core.mjs
 *
 * Pure layout logic: validation, derived values, and the generated stylesheet.
 * Shared by the CLI and by the Layout Studio page, so the two can never
 * disagree about a formula. No filesystem, no process, no globals: every
 * function takes its input and returns a value.
 *
 * `normalizeConfig` collects every problem instead of exiting, so the studio can
 * show them all at once. The CLI prints the first one and exits non-zero.
 */

export const WIDTH_KEYS = [
  "staticWidth",
  "fluidWidth",
  "fullWidth",
  "staticBleed",
  "fluidBleed",
  "fullBleed",
];

export const WIDTH_LABELS = {
  staticWidth: "static-width",
  fluidWidth: "fluid-width",
  fullWidth: "full-width",
  staticBleed: "static-bleed",
  fluidBleed: "fluid-bleed",
  fullBleed: "full-bleed",
};

export const DEFAULT_NAMES = {
  staticWidth: "{prefix}-static-width",
  fluidWidth: "{prefix}-fluid-width",
  fullWidth: "{prefix}-full-width",
  staticBleed: "{prefix}-static-bleed",
  fluidBleed: "{prefix}-fluid-bleed",
  fullBleed: "{prefix}-full-bleed",
  grid: "{prefix}-grid",
  cell: "{prefix}-grid__cell",
  subgrid: "{prefix}-grid__subgrid",
  flex: "{prefix}-flex",
  flexItem: "{prefix}-flex__item",
  flexStart: "{prefix}-flex--start",
  flexCenter: "{prefix}-flex--center",
  flexEnd: "{prefix}-flex--end",
};

// The reference samples. The generator adds F-1 and F for every breakpoint.
export const BASE_SAMPLES = [320, 360, 375, 500, 767, 768, 1023, 1024, 1200, 1400, 1439, 1440, 1600, 1920, 2560];

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export function fmt(value) {
  if (!Number.isFinite(value)) return String(value);
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(/0+$/, "").replace(/\.$/, "");
}

export function px(value) {
  return `${fmt(value)}px`;
}

export function round1(value) {
  return Math.round(value * 10) / 10;
}

export function cellText(width, left) {
  return `${Math.round(width)}@${round1(left)}`;
}

export function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => {
    switch (char) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#39;";
    }
  });
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

function toNumber(value) {
  if (typeof value === "string" && value.trim() !== "") return Number(value);
  return typeof value === "number" ? value : NaN;
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Best-effort derived values for one row, for display while editing.
 * Returns null when the row has no usable numbers. Never reports errors.
 */
export function deriveRow(row) {
  if (!isRecord(row)) return null;
  const contentWidth = toNumber(row.contentWidth);
  const sideMargin = toNumber(row.sideMargin);
  const columns = toNumber(row.columns);
  const gutter = toNumber(row.gutter);
  if (![contentWidth, sideMargin, columns, gutter].every(Number.isFinite)) return null;

  const given = toNumber(row.designWidth);
  const designWidth = Number.isFinite(given) ? given : contentWidth + 2 * sideMargin;
  const trackWidth = columns > 0 ? (contentWidth - (columns - 1) * gutter) / columns : NaN;
  const rowGutterInput = toNumber(row.rowGutter);

  return {
    contentWidth,
    sideMargin,
    columns,
    gutter,
    rowGutter: Number.isFinite(rowGutterInput) ? rowGutterInput : gutter,
    designWidth,
    trackWidth,
  };
}

/**
 * Validate and normalize a raw config object.
 *
 * @returns {{ config: object|null, errors: string[], warnings: string[] }}
 *          `config` is null when any error was found.
 */
export function normalizeConfig(raw) {
  const errors = [];
  const warnings = [];
  const fail = (message) => errors.push(message);
  const done = () => ({ config: null, errors, warnings });

  if (!isRecord(raw)) {
    fail("config must be a JSON object");
    return done();
  }

  const source = isRecord(raw.source) ? raw.source : {};
  if (source.version != null && (typeof source.version !== "number" || !Number.isFinite(source.version))) {
    fail("source.version must be a number when provided");
  }

  const prefix = raw.prefix == null ? "l" : String(raw.prefix);
  const prefixOk = /^[A-Za-z][A-Za-z0-9_-]*$/.test(prefix) || prefix === "";
  if (!prefixOk) {
    fail("prefix must start with a letter and contain only letters, digits, _ or - (or be empty)");
  }

  const identifier = (value, label, pattern) => {
    if (typeof value !== "string" || !pattern.test(value)) {
      fail(`${label} must match ${pattern}`);
      return null;
    }
    return value;
  };

  // Every custom property is --<namespace>-<breakpoint>-<property>, or
  // --<namespace>-<property> when it already resolves for the current viewport.
  // The namespace names the owner: the design spec, the layout metrics, the
  // grid hooks, or the flex hooks.
  const rawNamespaces = isRecord(raw.namespaces) ? raw.namespaces : {};
  const namespaces = {};
  for (const key of ["design", "layout", "grid", "flex"]) {
    namespaces[key] = identifier(
      rawNamespaces[key] == null ? key : String(rawNamespaces[key]),
      `namespaces.${key}`,
      /^[A-Za-z_][A-Za-z0-9_-]*$/,
    );
  }
  const namespaceValues = Object.values(namespaces).filter(Boolean);
  if (new Set(namespaceValues).size !== namespaceValues.length) {
    fail("namespaces.design, .layout, .grid and .flex must all differ");
  }
  if (raw.varPrefix != null) warnings.push("varPrefix is no longer read; use namespaces.layout");
  if (raw.configPrefix != null) warnings.push("configPrefix is no longer read; use namespaces.design");

  const scrollbar = raw.scrollbar == null ? 15 : toNumber(raw.scrollbar);
  if (!Number.isInteger(scrollbar) || scrollbar < 0 || scrollbar > 40) {
    fail("scrollbar must be an integer between 0 and 40");
  }

  if (!Array.isArray(raw.breakpoints) || raw.breakpoints.length === 0) {
    fail("breakpoints must be a non-empty array");
    return done();
  }

  const options = {
    includeGrid: true,
    includeFlex: true,
    includeScrollbarGutter: true,
    ...(isRecord(raw.options) ? raw.options : {}),
  };

  const names = { ...DEFAULT_NAMES, ...(isRecord(raw.names) ? raw.names : {}) };
  for (const key of Object.keys(DEFAULT_NAMES)) {
    let value = String(names[key]).replaceAll("{prefix}", prefix);
    if (prefix === "") value = value.replace(/^-/, "");
    names[key] = value;
    // A bad prefix is reported once, not once per default class name.
    if (prefixOk && !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(value)) {
      fail(`names.${key} resolves to "${value}", which is not a valid class name`);
    }
  }

  const classNames = [
    ...WIDTH_KEYS.map((key) => names[key]),
    names.grid,
    names.cell,
    names.subgrid,
    names.flex,
    names.flexItem,
    names.flexStart,
    names.flexCenter,
    names.flexEnd,
  ];
  if (new Set(classNames).size !== classNames.length) {
    fail("class names must be unique across the width classes, the grid, and flex");
  }

  const number = (value, label) => {
    const n = toNumber(value);
    if (!Number.isFinite(n)) {
      fail(`${label} must be a finite number`);
      return null;
    }
    return n;
  };

  const seen = new Set();
  const breakpoints = [];

  raw.breakpoints.forEach((row, index) => {
    if (!isRecord(row)) {
      fail(`breakpoints[${index}] must be an object`);
      return;
    }

    const at = `breakpoints[${index}]`;
    const name = identifier(
      row.name == null ? `b${index}` : String(row.name),
      `${at}.name`,
      /^[A-Za-z0-9_-]+$/,
    );
    if (name != null) {
      if (seen.has(name)) fail(`duplicate breakpoint name "${name}"`);
      else seen.add(name);
    }

    const contentWidth = number(row.contentWidth, `${at}.contentWidth`);
    const sideMargin = number(row.sideMargin, `${at}.sideMargin`);
    const columns = number(row.columns, `${at}.columns`);
    const gutter = number(row.gutter, `${at}.gutter`);
    const rowGutterInput = row.rowGutter == null ? null : number(row.rowGutter, `${at}.rowGutter`);

    if (contentWidth != null && !(contentWidth > 0)) fail(`${at}.contentWidth must be greater than 0`);
    if (sideMargin != null && !(sideMargin >= 0)) fail(`${at}.sideMargin must be 0 or greater`);
    if (columns != null && (!Number.isInteger(columns) || columns < 1)) {
      fail(`${at}.columns must be a positive integer`);
    }
    if (gutter != null && !(gutter >= 0)) fail(`${at}.gutter must be 0 or greater`);
    if (rowGutterInput != null && !(rowGutterInput >= 0)) fail(`${at}.rowGutter must be 0 or greater`);

    if ([name, contentWidth, sideMargin, columns, gutter].some((value) => value == null)) return;
    if (contentWidth <= 0 || sideMargin < 0 || !Number.isInteger(columns) || columns < 1 || gutter < 0) return;

    const rowGutter = rowGutterInput == null ? gutter : rowGutterInput;
    if (rowGutter < 0) return;

    const designWidth = row.designWidth == null
      ? contentWidth + 2 * sideMargin
      : number(row.designWidth, `${at}.designWidth`);

    if (designWidth == null) return;
    if (!(designWidth > 0)) fail(`${at}.designWidth must be greater than 0`);
    if (Math.abs(designWidth - (contentWidth + 2 * sideMargin)) > 0.01) {
      fail(
        `${at} ("${name}") does not close: contentWidth + 2 × sideMargin = ` +
          `${contentWidth + 2 * sideMargin}, but designWidth is ${designWidth}`,
      );
      return;
    }

    const trackWidth = (contentWidth - (columns - 1) * gutter) / columns;
    if (!(trackWidth > 0)) {
      fail(
        `${at} ("${name}") has no room for tracks: ` +
          `C ${contentWidth} with ${columns} columns and ${gutter}px gutters gives a ${trackWidth}px track`,
      );
      return;
    }
    if (columns > 24) warnings.push(`${at} ("${name}") has ${columns} columns; is that intentional?`);

    breakpoints.push({
      name,
      label: row.label == null ? name.toUpperCase() : String(row.label),
      contentWidth,
      sideMargin,
      columns,
      gutter,
      rowGutter,
      designWidth,
      trackWidth,
      inputIndex: index,
    });
  });

  if (errors.length) return done();

  const originalOrder = breakpoints.map((bp) => bp.name).join(",");
  breakpoints.sort((a, b) => a.designWidth - b.designWidth);
  if (breakpoints.map((bp) => bp.name).join(",") !== originalOrder) {
    warnings.push(
      `breakpoints were reordered by design width: ${breakpoints.map((bp) => `${bp.name} (F ${bp.designWidth})`).join(" → ")}`,
    );
  }

  for (let i = 1; i < breakpoints.length; i += 1) {
    if (!(breakpoints[i].designWidth > breakpoints[i - 1].designWidth)) {
      fail(
        `two breakpoints share a design width: ` +
          `"${breakpoints[i - 1].name}" and "${breakpoints[i].name}" are both ${breakpoints[i].designWidth}px`,
      );
    }
  }
  if (errors.length) return done();

  breakpoints.forEach((bp, index) => {
    bp.isBase = index === 0;
    bp.index = index;
    bp.query = bp.isBase ? null : `@media (min-width: ${px(bp.designWidth)})`;
  });

  const config = {
    source: {
      title: source.title == null ? "" : String(source.title),
      url: source.url == null ? "" : String(source.url),
      version: source.version == null ? null : source.version,
    },
    prefix,
    namespaces,
    scrollbar,
    breakpoints,
    options,
    names,
  };

  return { config, errors, warnings };
}

// ---------------------------------------------------------------------------
// Derived values
// ---------------------------------------------------------------------------

export function caps(cfg) {
  const last = cfg.breakpoints[cfg.breakpoints.length - 1];
  return {
    contentWidthMax: last.contentWidth,
    sideMarginMax: last.sideMargin,
    designWidthMax: last.designWidth,
  };
}

export function selectBreakpoint(cfg, viewport) {
  let selected = cfg.breakpoints[0];
  for (const bp of cfg.breakpoints) {
    if (viewport >= bp.designWidth) selected = bp;
  }
  return selected;
}

export function expectedWidths(cfg, bp, viewport, scrollbar) {
  const visible = Math.max(0, viewport - scrollbar);
  const C = bp.contentWidth;
  const M = bp.sideMargin;
  const { contentWidthMax: Cmax, designWidthMax: Fmax } = caps(cfg);

  const widths = {
    staticWidth: Math.min(C, visible),
    fluidWidth: Math.min(Math.max(visible - 2 * M, 0), Cmax),
    fullWidth: Math.max(visible - 2 * M, 0),
    staticBleed: Math.min(visible, bp.designWidth),
    fluidBleed: Math.min(visible, Fmax),
    fullBleed: visible,
  };

  const result = {};
  for (const key of WIDTH_KEYS) {
    result[key] = { width: widths[key], left: (visible - widths[key]) / 2 };
  }
  return result;
}

export function sampleViewports(cfg) {
  const edges = cfg.breakpoints.flatMap((bp) => [bp.designWidth - 1, bp.designWidth]);
  return [...new Set([...BASE_SAMPLES, ...edges])]
    .filter((value) => Number.isFinite(value) && value >= 240)
    .sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// CSS
// ---------------------------------------------------------------------------

function header(cfg) {
  const src = cfg.source;
  const sourceLine = src.title
    ? `   Source: ${src.title}${src.url ? ` <${src.url}>` : ""}${src.version != null ? `, version ${src.version}` : ""}`
    : "   Source: breakpoints.json";
  const rows = cfg.breakpoints
    .map((bp) => `${bp.name} ${fmt(bp.contentWidth)}/${fmt(bp.sideMargin)}/${bp.columns}/${fmt(bp.gutter)} (F ${fmt(bp.designWidth)})`)
    .join(" · ");
  return [
    "/* ==========================================================================",
    "   Layout helpers — generated file, do not edit by hand.",
    sourceLine,
    `   Generated by layout-grid-helpers/scripts/generate-layout.mjs`,
    `   Breakpoints: ${rows}`,
    "   Regenerate from the JSON; never edit this file.",
    "   ========================================================================== */",
  ].join("\n");
}

function scrollbarBlock() {
  return [
    "/* Reserve the classic scrollbar so clientWidth is viewport − s from the first paint. */",
    "html { scrollbar-gutter: stable; }",
  ].join("\n");
}

function configBlock(cfg) {
  const d = cfg.namespaces.design;
  const groups = cfg.breakpoints
    .map((bp) =>
      [
        `  --${d}-${bp.name}-content-width: ${px(bp.contentWidth)};`,
        `  --${d}-${bp.name}-side-margin: ${px(bp.sideMargin)};`,
        `  --${d}-${bp.name}-columns: ${bp.columns};`,
        `  --${d}-${bp.name}-gutter: ${px(bp.gutter)};`,
        `  --${d}-${bp.name}-row-gutter: ${px(bp.rowGutter)};`,
      ].join("\n"),
    )
    .join("\n\n");
  return `/* design — the spec, declared once in :root. Never reassigned. */\n:root {\n${groups}\n}`;
}

function assignment(bp, cfg, indent) {
  const pad = " ".repeat(indent);
  const d = cfg.namespaces.design;
  const v = cfg.namespaces.layout;
  return [
    `${pad}--${v}-content-width: var(--${d}-${bp.name}-content-width);`,
    `${pad}--${v}-side-margin: var(--${d}-${bp.name}-side-margin);`,
    `${pad}--${v}-columns: var(--${d}-${bp.name}-columns);`,
    `${pad}--${v}-gutter: var(--${d}-${bp.name}-gutter);`,
    `${pad}--${v}-row-gutter: var(--${d}-${bp.name}-row-gutter);`,
  ].join("\n");
}

function mappingBlock(cfg) {
  const base = cfg.breakpoints[0];
  const last = cfg.breakpoints[cfg.breakpoints.length - 1];
  const d = cfg.namespaces.design;
  const v = cfg.namespaces.layout;
  const medias = cfg.breakpoints
    .slice(1)
    .map((bp) => `@media (min-width: ${px(bp.designWidth)}) {\n  :root {\n${assignment(bp, cfg, 4)}\n  }\n}`)
    .join("\n\n");

  const parts = [
    "/* layout — what the stylesheet reads, resolved for the current breakpoint. */",
    ":root {",
    assignment(base, cfg, 2),
    "",
    "  /* constants: the caps the fluid classes converge on */",
    `  --${v}-content-width-max: var(--${d}-${last.name}-content-width);`,
    `  --${v}-side-margin-max: var(--${d}-${last.name}-side-margin);`,
    "}",
  ];
  if (medias) parts.push("", medias);
  return parts.join("\n");
}

function contractBlock(cfg) {
  const v = cfg.namespaces.layout;
  const selectors = `${WIDTH_KEYS.map((key) => `.${cfg.names[key]}`).join(",\n")} {`;
  return [
    "/* contract — the mechanics shared by all six width classes */",
    selectors,
    `  --${v}-width-min: auto;   /* reset — custom properties inherit, min/max-inline-size do not */`,
    `  --${v}-width-max: none;`,
    "  box-sizing: border-box;",
    "  inline-size: 100%;",
    `  min-inline-size: var(--${v}-width-min);`,
    `  max-inline-size: var(--${v}-width-max);`,
    "  margin-inline: auto;",
    "  padding-inline: 0;",
    "}",
  ].join("\n");
}

function matrixBlock(cfg) {
  const v = cfg.namespaces.layout;
  const n = cfg.names;
  return [
    "/* matrix — one class, one row of bounds */",
    `.${n.staticWidth} {`,
    "  /* the only class with a floor: below C it gives up its fixed width rather than overflow */",
    `  --${v}-width-min: min(var(--${v}-content-width), 100%);`,
    `  --${v}-width-max: var(--${v}-content-width);`,
    "}",
    "",
    `.${n.fluidWidth} {`,
    `  --${v}-width-max: min(calc(100% - 2 * var(--${v}-side-margin)), var(--${v}-content-width-max));`,
    "}",
    "",
    `.${n.fullWidth} {`,
    `  --${v}-width-max: calc(100% - 2 * var(--${v}-side-margin));`,
    "}",
    "",
    `.${n.staticBleed} {`,
    `  --${v}-width-max: calc(var(--${v}-content-width) + 2 * var(--${v}-side-margin));`,
    "}",
    "",
    `.${n.fluidBleed} {`,
    `  --${v}-width-max: min(100%, calc(var(--${v}-content-width-max) + 2 * var(--${v}-side-margin-max)));`,
    "}",
    "",
    `.${n.fullBleed} {`,
    `  --${v}-width-max: none;`,
    "}",
  ].join("\n");
}

function gridBlock(cfg) {
  const g = cfg.namespaces.grid;
  const v = cfg.namespaces.layout;
  const starts = cfg.breakpoints.map((bp) => `  --${g}-${bp.name}-start: initial;`).join("\n");
  const spans = cfg.breakpoints.map((bp) => `  --${g}-${bp.name}-span: initial;`).join("\n");
  return [
    "/* grid — no media query: it reads the mapping block */",
    `.${cfg.names.grid} {`,
    "  /* reset, not default — custom properties inherit, so without this a nested grid would",
    "     take its ancestor cell's span */",
    starts,
    spans,
    "",
    "  /* what an unset span means: the breakpoint's whole count, so a bare cell takes the row.",
    "     A subgrid re-points this for its children. */",
    `  --${g}-span: var(--${v}-columns);`,
    "",
    "  display: grid;",
    `  grid-template-columns: repeat(var(--${v}-columns), minmax(0, 1fr));`,
    `  column-gap: var(--${v}-gutter);`,
    "}",
  ].join("\n");
}

function itemRule(cfg, bp, indent, includeMin) {
  const pad = " ".repeat(indent);
  const g = cfg.namespaces.grid;
  const body = [
    includeMin ? `${pad}  min-inline-size: 0;` : null,
    `${pad}  grid-column: var(--${g}-${bp.name}-start, auto) / span var(--${g}-${bp.name}-span, var(--${g}-span));`,
  ].filter(Boolean);
  return [
    `${pad}.${cfg.names.cell},`,
    `${pad}.${cfg.names.subgrid} {`,
    ...body,
    `${pad}}`,
  ].join("\n");
}

function itemBlock(cfg) {
  const base = itemRule(cfg, cfg.breakpoints[0], 0, true);
  const medias = cfg.breakpoints
    .slice(1)
    .map((bp) => `@media (min-width: ${px(bp.designWidth)}) {\n${itemRule(cfg, bp, 2, false)}\n}`)
    .join("\n\n");
  const parts = ["/* item — one block per breakpoint after the base */", base];
  if (medias) parts.push("", medias);
  return parts.join("\n");
}

function subgridBlock(cfg) {
  const g = cfg.namespaces.grid;
  const v = cfg.namespaces.layout;
  return [
    "/* subgrid — an item that is also a grid, exposing its parent's tracks */",
    `.${cfg.names.subgrid} {`,
    "  display: grid;",
    "  grid-template-columns: subgrid;",
    `  row-gap: var(--${v}-gutter);`,
    "}",
    "",
    "/* its children divide the tracks it spans, so an unset span there is one track */",
    `.${cfg.names.subgrid} > * {`,
    `  --${g}-span: 1;`,
    "}",
  ].join("\n");
}

/**
 * The flex deck resolves its own component hooks per breakpoint: a count and a
 * trailing-row alignment. The chains are cumulative, so an unset breakpoint
 * inherits the nearest smaller one — the same rule the grid's item rule uses
 * for spans, just applied to the deck instead of an item.
 */
function flexBlock(cfg) {
  const f = cfg.namespaces.flex;
  const v = cfg.namespaces.layout;
  const base = cfg.breakpoints[0];
  const counts = [];
  const justifies = [];
  let count = "1";
  let justify = "start";

  for (const bp of cfg.breakpoints) {
    count = `var(--${f}-${bp.name}-count, ${count})`;
    justify = `var(--${f}-${bp.name}-justify, ${justify})`;
    counts.push({ bp, value: count });
    justifies.push({ bp, value: justify });
  }

  const resets = [
    ...cfg.breakpoints.map((bp) => `  --${f}-${bp.name}-count: initial;`),
    ...cfg.breakpoints.map((bp) => `  --${f}-${bp.name}-justify: initial;`),
  ].join("\n");

  const medias = cfg.breakpoints
    .slice(1)
    .map((bp, index) =>
      [
        `@media (min-width: ${px(bp.designWidth)}) {`,
        `  .${cfg.names.flex} {`,
        `    --${f}-count: ${counts[index + 1].value};`,
        `    --${f}-justify: ${justifies[index + 1].value};`,
        "  }",
        "}",
      ].join("\n"),
    )
    .join("\n\n");

  const justifyClasses = [
    [cfg.names.flexStart, "start"],
    [cfg.names.flexCenter, "center"],
    [cfg.names.flexEnd, "end"],
  ].map(([name, value]) => `.${name} { --${f}-${base.name}-justify: ${value}; }`);

  const parts = [
    "/* flex — equal-width items, a per-breakpoint count, and a trailing-row alignment */",
    `.${cfg.names.flex} {`,
    "  /* reset, not default — a nested deck does not inherit its parent's count or alignment */",
    resets,
    "",
    `  --${f}-count: ${counts[0].value};`,
    `  --${f}-justify: ${justifies[0].value};`,
    "",
    "  display: flex;",
    "  flex-wrap: wrap;",
    `  row-gap: var(--${v}-row-gutter);`,
    `  column-gap: var(--${v}-gutter);`,
    `  justify-content: var(--${f}-justify);`,
    "}",
  ];

  if (medias) parts.push("", medias);

  parts.push(
    "",
    "/* item — one basis for every card. The 0.02px reserve absorbs subpixel rounding, so",
    "   the nth card cannot wrap on a full line; it is far below the 0.5px tolerance. */",
    `.${cfg.names.flex} > .${cfg.names.flexItem} {`,
    "  box-sizing: border-box;",
    "  min-inline-size: 0;",
    `  flex: 0 1 calc((100% - (var(--${f}-count) - 1) * var(--${v}-gutter)) / var(--${f}-count) - 0.02px);`,
    "}",
    "",
    "/* alignment — the class sets the base hook; later breakpoints inherit it, and a",
    "   per-breakpoint hook overrides it from that breakpoint on. */",
    ...justifyClasses,
  );

  return parts.join("\n");
}

export function generateCss(cfg) {
  const parts = [header(cfg)];
  // A 0px scrollbar (overlay platform) has nothing to reserve. Emitting the
  // rule there would reserve the platform's scrollbar anyway, contradicting the
  // config, so the block is skipped and the reason is recorded.
  if (cfg.options.includeScrollbarGutter && cfg.scrollbar > 0) parts.push(scrollbarBlock());
  else if (cfg.options.includeScrollbarGutter) {
    parts.push("/* scrollbar-gutter omitted: scrollbar is 0, nothing to reserve */");
  }
  parts.push(configBlock(cfg), mappingBlock(cfg), contractBlock(cfg), matrixBlock(cfg));
  if (cfg.options.includeGrid) {
    parts.push(gridBlock(cfg), itemBlock(cfg), subgridBlock(cfg));
  } else {
    parts.push("/* grid omitted: options.includeGrid is false */");
  }
  if (cfg.options.includeFlex) {
    parts.push(flexBlock(cfg));
  } else {
    parts.push("/* flex omitted: options.includeFlex is false */");
  }
  return `${parts.join("\n\n")}\n`;
}

// The namespace the studio page reads after this file is inlined in a classic
// script. In Node the named exports above are used instead.
export const LayoutCore = {
  WIDTH_KEYS,
  WIDTH_LABELS,
  DEFAULT_NAMES,
  BASE_SAMPLES,
  fmt,
  px,
  round1,
  cellText,
  escapeHtml,
  deriveRow,
  normalizeConfig,
  caps,
  selectBreakpoint,
  expectedWidths,
  sampleViewports,
  generateCss,
};
