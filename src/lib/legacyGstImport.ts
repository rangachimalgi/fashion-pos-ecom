import * as XLSX from "xlsx";

/** GST on the old software's HSN summary (net / 1.05). */
const GST_DIVISOR = 1.05;

export type LegacyGstRow = {
  hsn: string;
  pieces: number;
  totalValue: number;
  itemDisc: number;
  net: number;
  taxable: number;
  gst: number;
};

export type LegacyGstParse = {
  rows: LegacyGstRow[];
  from: string | null;
  to: string | null;
};

export type LegacyGstImportInfo = {
  from: string;
  to: string;
  hsnCount: number;
  net: number;
  importedAt: string;
};

export type LegacyGstSaveResult = {
  saved: number;
  replaced: boolean;
  from: string;
  to: string;
};

const MONEY = /\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2}|\d+/g;
const DATE = /(\d{2}[-/]\d{2}[-/]\d{2,4})/g;

function tidy(line: string) {
  return line.replace(/\s+/g, " ").trim();
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isoDate(raw: string): string | null {
  const match = raw.match(/^(\d{2})[-/](\d{2})[-/](\d{2,4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += year >= 70 ? 1900 : 2000;
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function parseNum(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").replace(/[₹]/g, "").trim();
  if (!cleaned || cleaned === "-" || cleaned === "—") return 0;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function headerKey(raw: string) {
  return raw.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function rangeFromText(text: string): { from: string | null; to: string | null } {
  const hits = [...text.matchAll(DATE)].map((match) => isoDate(match[1])).filter(Boolean) as string[];
  if (hits.length >= 2 && /from|to|period|between/i.test(text)) {
    return { from: hits[0], to: hits[1] };
  }
  return { from: null, to: null };
}

function finishRow(partial: {
  hsn: string;
  pieces: number;
  totalValue: number;
  itemDisc: number;
  net: number;
  taxable: number;
  gst: number;
}): LegacyGstRow | null {
  const hsn = partial.hsn.replace(/\D/g, "");
  if (hsn && !/^\d{4,8}$/.test(hsn)) return null;
  if (partial.pieces < 0 || partial.net < 0) return null;
  if (partial.pieces === 0 && partial.net === 0 && partial.taxable === 0) return null;

  let taxable = partial.taxable;
  let gst = partial.gst;
  const net = round2(partial.net);
  if (taxable <= 0 && net > 0) taxable = round2(net / GST_DIVISOR);
  if (gst <= 0 && net > 0) gst = round2(net - taxable);

  return {
    hsn,
    pieces: partial.pieces,
    totalValue: round2(partial.totalValue || net + partial.itemDisc),
    itemDisc: round2(partial.itemDisc),
    net,
    taxable: round2(taxable),
    gst: round2(gst),
  };
}

function mergeRows(rows: LegacyGstRow[]): LegacyGstRow[] {
  const map = new Map<string, LegacyGstRow>();
  for (const row of rows) {
    const prev = map.get(row.hsn);
    if (!prev) {
      map.set(row.hsn, { ...row });
      continue;
    }
    prev.pieces += row.pieces;
    prev.totalValue = round2(prev.totalValue + row.totalValue);
    prev.itemDisc = round2(prev.itemDisc + row.itemDisc);
    prev.net = round2(prev.net + row.net);
    prev.taxable = round2(prev.taxable + row.taxable);
    prev.gst = round2(prev.gst + row.gst);
  }
  return [...map.values()].sort((a, b) => {
    if (!a.hsn) return 1;
    if (!b.hsn) return -1;
    return a.hsn.localeCompare(b.hsn);
  });
}

type ColMap = {
  hsn: number;
  pieces: number;
  total: number;
  disc: number;
  net: number;
  taxable: number;
  gst: number;
  cgst: number;
  sgst: number;
};

function mapHeader(cells: string[]): ColMap | null {
  const keys = cells.map(headerKey);
  const find = (...needles: string[]) =>
    keys.findIndex((key) => needles.some((needle) => key === needle || key.includes(needle)));

  const hsn = find("hsn");
  if (hsn < 0) return null;

  const pieces = find("qty", "quantity", "pieces", "qnty");
  const taxable = find("taxable");
  const net = keys.findIndex(
    (key) =>
      (key === "net" || key.startsWith("net ") || key.includes("net value") || key.includes("net amt")) &&
      !key.includes("taxable")
  );
  const total = keys.findIndex(
    (key) =>
      key.includes("total value") ||
      key.includes("total amt") ||
      key === "total" ||
      key.includes("mrp")
  );
  const disc = find("item disc", "discount", "disc");
  const cgst = find("cgst");
  const sgst = find("sgst");
  const gst = keys.findIndex((key) => key === "gst" || key.includes("gst amount") || key.includes("tax amount"));

  if (pieces < 0 && net < 0 && taxable < 0) return null;
  return { hsn, pieces, total, disc, net, taxable, gst, cgst, sgst };
}

function cell(row: string[], index: number): string {
  return index >= 0 ? String(row[index] ?? "").trim() : "";
}

/** Read HSN rows from a spreadsheet that still has its header row. */
export function hsnFromSheetRows(rows: string[][]): LegacyGstParse {
  let from: string | null = null;
  let to: string | null = null;
  let cols: ColMap | null = null;
  const parsed: LegacyGstRow[] = [];

  for (const raw of rows) {
    const cells = raw.map((value) => String(value ?? "").trim());
    const line = tidy(cells.filter(Boolean).join(" "));
    if (!line) continue;

    const range = rangeFromText(line);
    if (range.from && range.to) {
      from = range.from;
      to = range.to;
    }

    if (!cols) {
      cols = mapHeader(cells);
      continue;
    }

    if (/^(grand\s+)?total\b/i.test(cells[cols.hsn] || cells[0] || "")) continue;

    const hsnRaw = cell(cells, cols.hsn);
    if (!hsnRaw && !cell(cells, cols.net) && !cell(cells, cols.taxable)) continue;
    if (/hsn|description|particular/i.test(hsnRaw)) continue;

    const pieces = parseNum(cell(cells, cols.pieces)) ?? 0;
    const totalValue = parseNum(cell(cells, cols.total)) ?? 0;
    const itemDisc = parseNum(cell(cells, cols.disc)) ?? 0;
    const net = parseNum(cell(cells, cols.net)) ?? 0;
    const taxable = parseNum(cell(cells, cols.taxable)) ?? 0;
    const cgst = parseNum(cell(cells, cols.cgst)) ?? 0;
    const sgst = parseNum(cell(cells, cols.sgst)) ?? 0;
    const gst = (parseNum(cell(cells, cols.gst)) ?? 0) || round2(cgst + sgst);

    const row = finishRow({
      hsn: hsnRaw,
      pieces,
      totalValue,
      itemDisc,
      net: net || (taxable > 0 ? round2(taxable * GST_DIVISOR) : 0),
      taxable,
      gst,
    });
    if (row) parsed.push(row);
  }

  return { rows: mergeRows(parsed), from, to };
}

const MONEY_VALUE = /\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2}/g;

function numbersOn(line: string): number[] {
  return (line.match(MONEY) ?? [])
    .map((hit) => Number(hit.replace(/,/g, "")))
    .filter((value) => Number.isFinite(value));
}

/** Qty sits just before the money columns, so a size like 3/4 in the name is ignored. */
function qtyAndMoney(rest: string): number[] {
  const moneyHits = [...rest.matchAll(MONEY_VALUE)];
  if (moneyHits.length >= 2) {
    const firstMoneyAt = moneyHits[0].index ?? 0;
    const before = rest.slice(0, firstMoneyAt);
    const qtyHits = before.match(/\d+/g);
    const pieces = qtyHits ? Number(qtyHits[qtyHits.length - 1]) : 0;
    const money = moneyHits.map((hit) => Number(hit[0].replace(/,/g, "")));
    return [pieces, ...money];
  }
  return numbersOn(rest);
}

function skipLine(line: string) {
  return /^(grand\s+)?total\b|page\s+\d|hsn\s*(summary|code|\/sac)|house of|eshwari|description|taxable value|item disc|uqc/i.test(
    line
  );
}

function rowFromNumbers(hsn: string, nums: number[]): LegacyGstRow | null {
  if (nums.length < 2) return null;

  let pieces = 0;
  let totalValue = 0;
  let itemDisc = 0;
  let net = 0;
  let taxable = 0;
  let gst = 0;

  if (nums.length >= 7) {
    [pieces, totalValue, itemDisc, net, taxable] = nums;
    gst = round2(nums[5] + nums[6]);
  } else if (nums.length === 6) {
    [pieces, totalValue, itemDisc, net, taxable, gst] = nums;
  } else if (nums.length === 5) {
    [pieces, totalValue, itemDisc, net, taxable] = nums;
  } else if (nums.length === 4) {
    [pieces, totalValue, net, taxable] = nums;
    itemDisc = round2(Math.max(0, totalValue - net));
  } else if (nums.length === 3) {
    [pieces, net, taxable] = nums;
    totalValue = net;
  } else {
    [pieces, net] = nums;
    totalValue = net;
  }

  return finishRow({ hsn, pieces, totalValue, itemDisc, net, taxable, gst });
}

/** Turn HSN-summary text lines (PDF or a sheet flattened to lines) into rows. */
export function hsnFromTextLines(rawLines: string[]): LegacyGstParse {
  let from: string | null = null;
  let to: string | null = null;
  const parsed: LegacyGstRow[] = [];

  for (const raw of rawLines) {
    const line = tidy(raw);
    if (!line) continue;

    const range = rangeFromText(line);
    if (range.from && range.to) {
      from = range.from;
      to = range.to;
    }

    if (skipLine(line)) continue;

    const headed = line.match(/^(\d{4,8})\b(?:\s+NOS\b)?\s*(.*)$/i);
    const blank = !headed && /^(?:[-–]|n\/?a|no hsn|\(no hsn\))\b/i.test(line);
    if (!headed && !blank) continue;

    const hsn = headed ? headed[1] : "";
    const rest = headed ? headed[2] : line.replace(/^(?:[-–]|n\/?a|no hsn|\(no hsn\))\s*/i, "");
    const row = rowFromNumbers(hsn, qtyAndMoney(rest));
    if (row) parsed.push(row);
  }

  return { rows: mergeRows(parsed), from, to };
}

type TextItem = { str?: string; transform?: number[] };

function linesFromPdfItems(items: TextItem[]): string[] {
  const buckets: { y: number; parts: { x: number; text: string }[] }[] = [];
  for (const item of items) {
    const text = (item.str ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const bucket = buckets.find((row) => Math.abs(row.y - y) <= 2.5);
    if (bucket) bucket.parts.push({ x, text });
    else buckets.push({ y, parts: [{ x, text }] });
  }
  buckets.sort((a, b) => b.y - a.y);
  return buckets.map((row) =>
    row.parts
      .sort((a, b) => a.x - b.x)
      .map((part) => part.text)
      .join(" ")
  );
}

async function linesFromPdf(buffer: ArrayBuffer): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const lines: string[] = [];
  for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
    const page = await pdf.getPage(pageNo);
    const content = await page.getTextContent();
    lines.push(...linesFromPdfItems(content.items as TextItem[]));
  }
  return lines;
}

function sheetRowsFromWorkbook(buffer: ArrayBuffer): { rows: string[][]; lines: string[] } {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false, raw: false });
  const rows: string[][] = [];
  const lines: string[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const raw = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
      header: 1,
      raw: false,
      defval: "",
    });
    for (const row of raw) {
      const cells = (row ?? []).map((cell) => String(cell ?? "").trim());
      if (cells.some(Boolean)) {
        rows.push(cells);
        lines.push(cells.filter(Boolean).join(" "));
      }
    }
  }
  return { rows, lines };
}

export async function parseLegacyGstFile(file: File): Promise<LegacyGstParse> {
  const buffer = await file.arrayBuffer();
  const name = file.name.toLowerCase();
  let parsed: LegacyGstParse;

  if (name.endsWith(".pdf")) {
    parsed = hsnFromTextLines(await linesFromPdf(buffer));
  } else {
    const sheet = sheetRowsFromWorkbook(buffer);
    parsed = hsnFromSheetRows(sheet.rows);
    if (parsed.rows.length === 0) parsed = hsnFromTextLines(sheet.lines);
  }

  if (parsed.rows.length === 0) {
    throw new Error(
      "No HSN rows found. The file needs the old GST / HSN summary (HSN, quantity, total value, discount, net, taxable)."
    );
  }
  return parsed;
}

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

function missingSetup(message: string) {
  return /import_legacy_gst|legacy_gst_|schema cache|could not find the function/i.test(message);
}

export async function listLegacyGstImports(client: RpcClient): Promise<LegacyGstImportInfo[]> {
  const { data, error } = await client.rpc("legacy_gst_imports");
  if (error) {
    if (missingSetup(error.message) || error.code === "PGRST202") return [];
    throw new Error(error.message);
  }
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    from: String(row.period_from),
    to: String(row.period_to),
    hsnCount: Number(row.hsn_count),
    net: Number(row.net_value),
    importedAt: String(row.imported_at ?? ""),
  }));
}

export async function importLegacyGst(
  client: RpcClient,
  from: string,
  to: string,
  rows: LegacyGstRow[]
): Promise<LegacyGstSaveResult> {
  const { data, error } = await client.rpc("import_legacy_gst", {
    p_from: from,
    p_to: to,
    p_rows: rows.map((row) => ({
      hsn: row.hsn,
      pieces: row.pieces,
      total_value: row.totalValue,
      item_disc: row.itemDisc,
      net_value: row.net,
      taxable_value: row.taxable,
      gst_amount: row.gst,
    })),
  });
  if (error) {
    throw new Error(
      missingSetup(error.message)
        ? "The database update for old GST is not in place yet. Run migration 043 in the Supabase SQL editor, then import again."
        : error.message
    );
  }
  const row = (data ?? {}) as Record<string, unknown>;
  return {
    saved: Number(row.saved ?? 0),
    replaced: Boolean(row.replaced),
    from: String(row.from ?? from),
    to: String(row.to ?? to),
  };
}
