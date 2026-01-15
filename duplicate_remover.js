#!/usr/bin/env node
/**
 * CSV Duplicate Remover (Pick Column) — NO DEPENDENCIES
 *
 * ✅ User selects the column to dedupe by (interactive)
 * ✅ Keeps FIRST occurrence (configurable)
 * ✅ Writes a clean output CSV
 * ✅ Pretty, “app-like” console + JSONL logs
 *
 * Folder (yours):
 *   D:\apollo aify leads fixer\apollo aify leads fixer\In house codes\Duplicate Remover
 *
 * Expected:
 *   Put ONE input CSV in the folder (or it will ask you to choose)
 *
 * Usage:
 *   node dedupe.js
 *   node dedupe.js --input "file.csv"
 *   node dedupe.js --out "deduped.csv"
 *   node dedupe.js --keep "first|last"
 *
 * Node v18+
 */

const fs = require("fs");
const path = require("path");
const readline = require("readline");

/* ===================== CONFIG ===================== */
const BASE_DIR = process.cwd();

const DEFAULT_OUT = "deduped.csv";
const DEFAULT_LOG = "dedupe-log.jsonl";

/* ===================== PRETTY CONSOLE ===================== */
const C = {
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  red: "\x1b[31m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m",
  gray: "\x1b[90m",
};

const color = (s, c) => `${c}${s}${C.reset}`;
const hr = () =>
  console.log(color("────────────────────────────────────────────────────────────────────────", C.gray));

function banner(title) {
  console.clear();
  console.log(color("┏━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┓", C.cyan));
  console.log(color("┃ ", C.cyan) + color(title.padEnd(68, " "), C.bold) + color(" ┃", C.cyan));
  console.log(color("┗━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━┛", C.cyan));
}

const ok = (m) => console.log(color("✓ ", C.green) + m);
const warn = (m) => console.log(color("⚠ ", C.yellow) + color(m, C.yellow));
const fail = (m) => console.log(color("✗ ", C.red) + color(m, C.red));

function chip(label, value, clr = C.cyan) {
  console.log(color(`● ${label}: `, clr) + color(String(value), C.bold));
}

function progressLine(label, current, total) {
  const pct = total === 0 ? 0 : Math.round((current / total) * 100);
  const barLen = 28;
  const filled = Math.round((pct / 100) * barLen);
  const bar = "█".repeat(filled) + "░".repeat(Math.max(0, barLen - filled));
  process.stdout.write(
    "\r" +
      color(label + " ", C.gray) +
      color(`[${bar}] `, C.cyan) +
      color(`${pct}%`, C.bold) +
      color(`  (${current}/${total})`, C.gray) +
      "   "
  );
}

function endProgress() {
  process.stdout.write("\n");
}

/* ===================== LOGGING (JSONL) ===================== */
let LOG_PATH = null;
function logEvent(type, data = {}) {
  if (!LOG_PATH) return;
  const payload = { ts: new Date().toISOString(), type, ...data };
  try {
    fs.appendFileSync(LOG_PATH, JSON.stringify(payload) + "\n");
  } catch {
    // ignore
  }
}

/* ===================== CLI PARSER ===================== */
function parseArgs(argv) {
  const out = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith("--")) {
      out[key] = next;
      i++;
    } else {
      out[key] = true;
    }
  }
  return out;
}

/* ===================== CSV PARSER / WRITER ===================== */
/**
 * RFC4180-ish parser:
 * - commas
 * - quotes with escaped quotes ("")
 * - newlines inside quoted fields
 */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        const next = text[i + 1];
        if (next === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
      continue;
    }

    if (ch === ",") {
      row.push(field);
      field = "";
      continue;
    }

    if (ch === "\r") continue;

    if (ch === "\n") {
      row.push(field);
      field = "";
      // keep row if not fully blank
      if (row.length > 1 || (row.length === 1 && row[0].trim() !== "")) rows.push(row);
      row = [];
      continue;
    }

    field += ch;
  }

  row.push(field);
  if (row.length > 1 || (row.length === 1 && row[0].trim() !== "")) rows.push(row);

  if (!rows.length) return { headers: [], rows: [] };
  const headers = rows[0].map((h) => String(h ?? "").trim());
  return { headers, rows: rows.slice(1) };
}

function csvEscape(v) {
  const s = (v ?? "").toString();
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

function writeCsv(outPath, headers, rowArrays) {
  const lines = [];
  lines.push(headers.map(csvEscape).join(","));
  for (const r of rowArrays) {
    const line = headers.map((_, i) => csvEscape(r[i] ?? "")).join(",");
    lines.push(line);
  }
  fs.writeFileSync(outPath, lines.join("\n") + "\n", "utf8");
}

/* ===================== IO HELPERS ===================== */
function readText(filePath) {
  const buf = fs.readFileSync(filePath);
  let text = buf.toString("utf8");
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1); // BOM
  return text;
}

function listCsvFiles(dir) {
  if (!fs.existsSync(dir)) throw new Error(`Folder not found: ${dir}`);
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.toLowerCase().endsWith(".csv"))
    .map((d) => path.join(dir, d.name));
}

function normalizeKey(v) {
  return String(v ?? "").trim().toLowerCase();
}

/* ===================== INTERACTIVE PROMPTS ===================== */
function rlAsk(rl, q) {
  return new Promise((res) => rl.question(q, (ans) => res(ans)));
}

async function pickFileIfNeeded(files, forcedInputName, rl) {
  if (forcedInputName) {
    const forcedPath = path.isAbsolute(forcedInputName)
      ? forcedInputName
      : path.join(BASE_DIR, forcedInputName);
    if (!fs.existsSync(forcedPath)) throw new Error(`Input file not found: ${forcedPath}`);
    return forcedPath;
  }

  if (files.length === 1) return files[0];

  // ask user
  console.log(color("Multiple CSV files found. Pick one:", C.magenta));
  files.forEach((f, i) => console.log(color(`  ${i + 1}.`, C.gray), path.basename(f)));

  while (true) {
    const ans = await rlAsk(rl, color("Enter file number: ", C.cyan));
    const n = Number(ans);
    if (Number.isFinite(n) && n >= 1 && n <= files.length) return files[n - 1];
    warn("Invalid choice. Try again.");
  }
}

async function pickColumn(headers, rl) {
  console.log(color("Pick the column to remove duplicates by:", C.magenta));
  headers.forEach((h, i) => {
    const idx = String(i + 1).padStart(2, " ");
    console.log(`${color(`  ${idx}.`, C.gray)} ${color(h || "(empty header)", C.bold)}`);
  });

  while (true) {
    const ans = await rlAsk(rl, color("Enter column number: ", C.cyan));
    const n = Number(ans);
    if (Number.isFinite(n) && n >= 1 && n <= headers.length) return n - 1;
    warn("Invalid choice. Try again.");
  }
}

async function pickKeepMode(forcedKeep, rl) {
  const v = (forcedKeep || "").toLowerCase();
  if (v === "first" || v === "last") return v;

  console.log(color("Keep which duplicate entry?", C.magenta));
  console.log(color("  1.", C.gray), "Keep FIRST (recommended)");
  console.log(color("  2.", C.gray), "Keep LAST");

  while (true) {
    const ans = await rlAsk(rl, color("Choose 1 or 2: ", C.cyan));
    if (ans.trim() === "1") return "first";
    if (ans.trim() === "2") return "last";
    warn("Invalid choice. Try again.");
  }
}

/* ===================== DEDUPE CORE ===================== */
function dedupeRows(rows, keyIndex, keepMode) {
  // returns { keptRows, removedCount, emptyKeyCount, duplicatesCount }
  const seen = new Map(); // key -> rowIndex in keptRows
  const keptRows = [];
  let removedCount = 0;
  let emptyKeyCount = 0;
  let duplicatesCount = 0;

  if (keepMode === "first") {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const key = normalizeKey(row[keyIndex]);
      if (!key) {
        emptyKeyCount++;
        keptRows.push(row);
        continue;
      }
      if (!seen.has(key)) {
        seen.set(key, keptRows.length);
        keptRows.push(row);
      } else {
        duplicatesCount++;
        removedCount++;
      }
    }
    return { keptRows, removedCount, emptyKeyCount, duplicatesCount };
  }

  // keepMode === "last"
  // We keep the last occurrence by overwriting the earlier one.
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const key = normalizeKey(row[keyIndex]);
    if (!key) {
      emptyKeyCount++;
      keptRows.push(row);
      continue;
    }
    if (!seen.has(key)) {
      seen.set(key, keptRows.length);
      keptRows.push(row);
    } else {
      // overwrite earlier kept row with this latest row
      const idx = seen.get(key);
      keptRows[idx] = row;
      duplicatesCount++;
      removedCount++; // count as removed because an earlier one got replaced
    }
  }

  return { keptRows, removedCount, emptyKeyCount, duplicatesCount };
}

/* ===================== MAIN ===================== */
async function main() {
  const args = parseArgs(process.argv);
  const forcedInput = args.input; // file name or absolute path
  const outName = args.out || DEFAULT_OUT;
  const keepModeForced = args.keep; // first|last

  banner("Duplicate Remover • Pick Column • Clean CSV Output");

  hr();
  chip("Folder", BASE_DIR, C.cyan);
  chip("Output", path.join(BASE_DIR, outName), C.cyan);
  chip("Log", path.join(BASE_DIR, DEFAULT_LOG), C.gray);
  hr();

  LOG_PATH = path.join(BASE_DIR, DEFAULT_LOG);
  try {
    fs.writeFileSync(LOG_PATH, "");
  } catch {
    LOG_PATH = null;
    warn("Could not write log file (continuing without logs).");
  }

  logEvent("run_start", { baseDir: BASE_DIR, outName });

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  try {
    const csvFiles = listCsvFiles(BASE_DIR);
    if (!csvFiles.length) {
      fail("No .csv files found in the folder.");
      logEvent("no_files");
      process.exit(1);
    }

    ok(`Found ${csvFiles.length} CSV file(s).`);
    const inputPath = await pickFileIfNeeded(csvFiles, forcedInput, rl);

    hr();
    chip("Selected Input", path.basename(inputPath), C.magenta);

    const text = readText(inputPath);
    const parsed = parseCsv(text);

    if (!parsed.headers.length) {
      fail("CSV has no headers or is empty.");
      logEvent("empty_csv", { file: path.basename(inputPath) });
      process.exit(1);
    }

    ok(`Loaded ${parsed.rows.length} rows • ${parsed.headers.length} columns`);
    logEvent("file_loaded", {
      file: path.basename(inputPath),
      rows: parsed.rows.length,
      cols: parsed.headers.length,
    });

    hr();
    const colIndex = await pickColumn(parsed.headers, rl);
    const colName = parsed.headers[colIndex] || "(empty header)";
    const keepMode = await pickKeepMode(keepModeForced, rl);

    hr();
    chip("Dedupe Column", `${colName}  (index ${colIndex + 1})`, C.cyan);
    chip("Keep Mode", keepMode.toUpperCase(), C.magenta);
    hr();

    console.log(color("🧼 Removing duplicates…", C.cyan));

    // progress (light)
    const total = parsed.rows.length;
    const step = Math.max(500, Math.floor(total / 80)); // ~80 updates
    const seen = new Map();
    const kept = [];
    let removed = 0;
    let emptyKey = 0;
    let dups = 0;

    if (keepMode === "first") {
      for (let i = 0; i < total; i++) {
        if (i % step === 0 || i === total - 1) progressLine("Processing", i + 1, total);

        const row = parsed.rows[i];
        const key = normalizeKey(row[colIndex]);

        if (!key) {
          emptyKey++;
          kept.push(row);
          continue;
        }

        if (!seen.has(key)) {
          seen.set(key, kept.length);
          kept.push(row);
        } else {
          dups++;
          removed++;
        }
      }
    } else {
      for (let i = 0; i < total; i++) {
        if (i % step === 0 || i === total - 1) progressLine("Processing", i + 1, total);

        const row = parsed.rows[i];
        const key = normalizeKey(row[colIndex]);

        if (!key) {
          emptyKey++;
          kept.push(row);
          continue;
        }

        if (!seen.has(key)) {
          seen.set(key, kept.length);
          kept.push(row);
        } else {
          const idx = seen.get(key);
          kept[idx] = row;
          dups++;
          removed++;
        }
      }
    }

    endProgress();

    const outPath = path.join(BASE_DIR, outName);
    writeCsv(outPath, parsed.headers, kept);

    hr();
    ok(`Saved → ${outPath}`);
    console.log(color("📊 Stats:", C.bold));
    console.log(color("  • Input rows: ", C.gray) + color(total, C.cyan));
    console.log(color("  • Output rows: ", C.gray) + color(kept.length, C.green));
    console.log(color("  • Duplicates removed: ", C.gray) + color(removed, C.magenta));
    console.log(color("  • Empty key rows kept: ", C.gray) + color(emptyKey, C.yellow));

    logEvent("run_done", {
      input: path.basename(inputPath),
      output: path.basename(outPath),
      column: colName,
      columnIndex: colIndex,
      keepMode,
      inputRows: total,
      outputRows: kept.length,
      duplicatesRemoved: removed,
      emptyKeyRows: emptyKey,
      duplicatesSeen: dups,
    });

    hr();
    ok("Done.");
  } finally {
    rl.close();
  }
}

main().catch((e) => {
  hr();
  fail(e?.message || String(e));
  logEvent("run_error", { message: e?.message || String(e), stack: e?.stack || "" });
  process.exit(1);
});
