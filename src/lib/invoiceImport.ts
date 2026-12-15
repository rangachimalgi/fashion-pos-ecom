import type { SupabaseClient } from "@supabase/supabase-js";
import * as XLSX from "xlsx";
import {
  generateStoreBarcode,
  mutationHint,
  normalizeScanCode,
} from "@/lib/productAdmin";
import type { CategoryMeta, StoreDepartment } from "@/lib/categories";

export type InvoiceHeader = {
  index: number;
  label: string;
};

export type ParsedInvoice = {
  headers: InvoiceHeader[];
  rows: string[][];
  /** 0-based index of the header row in the sheet. Title lines sit above it. */
  headerRow: number;
  /** Current-stock report (item code + sale rate) rather than a supplier invoice. */
  kind: "invoice" | "stock";
  eanCol: number;
  nameCol: number;
  brandCol: number;
  styleCol: number;
  colorCol: number;
  sizeCol: number;
  qtyCol: number;
  mrpCol: number;
  rateCol: number;
  suggestedTypeCol: number;
};

/** Columns the user can point at when a file uses different headings. -1 means not in the file. */
export type ImportColumnMap = {
  eanCol: number;
  nameCol: number;
  qtyCol: number;
  mrpCol: number;
  rateCol: number;
};

export type InvoiceLine = {
  row: number;
  ean: string;
  name: string;
  brand: string;
  style_code: string;
  color: string;
  size: string;
  qty: number;
  mrp: number;
  cost: number;
  generatedEan: boolean;
  typeText: string;
  category: string | null;
  error: string | null;
};

export type ImportSummary = {
  productsCreated: number;
  variantsCreated: number;
  stockUpdated: number;
  categoriesUpdated: number;
  skipped: number;
  /** Cost filled onto item codes that were already in the shop. */
  costsUpdated: number;
  /** Cost-file codes that have not been imported from the sale-rate list yet. */
  notInShop: number;
};

const HEADER_MAP = {
  ean: ["ean code", "ean", "barcode", "scan code", "ean_code", "itemcode", "item code", "item cd", "icode", "itemcd", "code"],
  brand: ["brand"],
  name: [
    "product description",
    "description of goods",
    "item desc",
    "item description",
    "item name",
    "particulars",
    "particular",
    "desc",
    "description",
    "product name",
    "name",
    "item",
    "goods",
  ],
  style: ["product code", "style", "style code", "sku", "article", "design"],
  color: ["color", "colour"],
  size: ["size"],
  qty: ["qty", "quantity", "qty.", "no", "nos", "pcs", "pieces", "stock", "stock qty", "closing qty"],
  mrp: [
    "mrp",
    "price",
    "mrp (inr)",
    "mrp inr",
    "salerate",
    "sale rate",
    "sale price",
    "selling rate",
    "selling price",
    "srate",
    "s rate",
  ],
  rate: ["rate", "cost", "cost price", "cp", "purchase rate", "rate rs", "costrate", "cost rate", "costprice"],
  type: [
    "category",
    "product type",
    "article type",
    "item group",
    "group",
    "type",
    "product category",
    "garment",
  ],
} as const;

const TYPE_ALIASES: { tokens: string[] }[] = [
  { tokens: ["tshirt", "tshirts", "tee", "tees"] },
  { tokens: ["kurti", "kurtis", "kurta", "kurtas"] },
  { tokens: ["hoodie", "hoodies", "sweatshirt", "sweatshirts"] },
  { tokens: ["linen"] },
  { tokens: ["jeans", "jean", "denim"] },
  { tokens: ["trouser", "trousers", "pant", "pants"] },
  { tokens: ["shirt", "shirts"] },
];

function normalizeHeader(value: unknown) {
  return String(value ?? "")
    .replace(/\u00a0/g, " ")
    .trim()
    .toLowerCase()
    .replace(/[_./]+/g, " ")
    .replace(/\s+/g, " ");
}

function compact(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function pickColumn(headers: string[], aliases: readonly string[]) {
  const wanted = aliases.map((alias) => compact(alias));
  const exact = headers.findIndex((header) => wanted.includes(compact(header)));
  if (exact >= 0) return exact;
  const long = wanted.filter((alias) => alias.length >= 6);
  return headers.findIndex((header) => {
    const cell = compact(header);
    if (cell.length < 4) return false;
    return long.some((alias) => cell.includes(alias));
  });
}

const COST_ONLY_HEADERS = new Set([
  "costrate",
  "cost rate",
  "cost price",
  "costprice",
  "cp",
  "purchase rate",
  "cost",
]);

const STOCK_CODE_HEADERS = new Set(["itemcode", "item code", "item cd"]);
const STOCK_PRICE_HEADERS = new Set(["salerate", "sale rate", "sale price", "selling rate", "selling price", "srate"]);

function headerScore(normalized: string[]) {
  // One cell that contains the whole header line is not a column.
  const cells = normalized.filter((header) => compact(header).length <= 40);
  let score = 0;
  if (pickColumn(cells, HEADER_MAP.ean) >= 0) score += 3;
  if (pickColumn(cells, HEADER_MAP.name) >= 0) score += 2;
  if (pickColumn(cells, HEADER_MAP.mrp) >= 0) score += 2;
  if (pickColumn(cells, HEADER_MAP.qty) >= 0) score += 2;
  if (pickColumn(cells, HEADER_MAP.rate) >= 0) score += 1;
  return score;
}

function filledCells(row: unknown[]) {
  return row.map(cellText).filter(Boolean);
}

function isLabelCell(value: string) {
  const text = value.trim();
  if (!/[a-z]/i.test(text) || text.length > 40) return false;
  if (/^[A-Za-z]{2,}\d{2,}$/.test(text.replace(/\s/g, ""))) return false;
  if (/^[\d,.\s]+$/.test(text)) return false;
  return true;
}

function labelCount(row: unknown[]) {
  return filledCells(row).filter(isLabelCell).length;
}

function findHeaderIndex(matrix: unknown[][]) {
  let best = -1;
  let bestScore = 0;
  let labelRow = -1;
  let labelBest = 0;
  const limit = Math.min(matrix.length, 300);
  for (let i = 0; i < limit; i += 1) {
    const row = matrix[i] ?? [];
    const score = headerScore(row.map(normalizeHeader));
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
    const labels = labelCount(row);
    if (labels > labelBest) {
      labelBest = labels;
      labelRow = i;
    }
  }
  if (bestScore >= 3) return best;
  if (labelBest >= 4 && labelRow >= 0) return labelRow;

  const sample = matrix
    .filter((row) => filledCells(row ?? []).length > 0)
    .slice(0, 3)
    .map((row) => filledCells(row ?? []).join(" | "))
    .join("\n");
  throw new Error(
    "Could not find a header row. The sheet needs an item code (Itemcode, Barcode, or EAN) and a name (Item Desc or Description). Title lines above the table are fine." +
      (sample ? `\n\nFirst lines read from the file:\n${sample}` : "")
  );
}

/** Item code, then a name, then the rate, then the piece count. */
const STOCK_LINE = /^([A-Za-z]{2,}\d{2,})\s+(.+?)\s+(\d[\d,]*(?:\.\d+)?)\s+(\d+)\b/;

function splitRecord(line: string) {
  const trimmed = line.trim();
  if (trimmed.includes("\t")) return trimmed.split("\t").map((part) => part.trim());
  if (trimmed.includes("|")) return trimmed.split("|").map((part) => part.trim());
  const wide = trimmed.split(/\s{2,}/).map((part) => part.trim()).filter(Boolean);
  if (wide.length >= 4) return wide;
  return [trimmed];
}

function rowIsSingleCell(row: unknown[]) {
  return filledCells(row).length <= 1;
}

function hasRecognizedHeader(matrix: unknown[][]) {
  const limit = Math.min(matrix.length, 300);
  for (let i = 0; i < limit; i += 1) {
    const row = matrix[i] ?? [];
    if (filledCells(row).length < 3) continue;
    if (headerScore(row.map(normalizeHeader)) >= 3) return true;
    if (labelCount(row) >= 4) return true;
  }
  return false;
}

function widenSingleColumn(matrix: unknown[][]) {
  const nonEmpty = matrix.filter((row) => filledCells(row ?? []).length > 0);
  if (nonEmpty.length < 2) return null;
  const single = nonEmpty.filter((row) => rowIsSingleCell(row ?? []));
  if (single.length < nonEmpty.length * 0.6) return null;
  return matrix.map((row) => {
    const cells = filledCells(row ?? []);
    if (cells.length === 1) return splitRecord(cells[0]);
    return (row ?? []).map(cellText);
  });
}

function columnsStayAligned(matrix: unknown[][]) {
  const header = matrix.find((row) => labelCount(row ?? []) >= 4);
  if (!header) return false;
  const width = filledCells(header).length;
  const data = matrix.filter((row) =>
    filledCells(row ?? []).some((cell) => /^[A-Za-z]{2,}\d{2,}$/.test(cell.replace(/\s/g, "")))
  );
  if (!data.length) return false;
  const aligned = data.filter((row) => filledCells(row ?? []).length >= width - 1);
  return aligned.length >= data.length * 0.5;
}

function extractStockLines(matrix: unknown[][]) {
  const lines = matrix.map((row) => filledCells(row ?? []).join(" ").trim()).filter(Boolean);
  const hits = lines
    .map((line) => line.match(STOCK_LINE))
    .filter((match): match is RegExpMatchArray => Boolean(match));
  if (hits.length < 3) return null;
  const preamble = normalizeHeader(lines.slice(0, 30).join(" "));
  const priceHeader =
    preamble.includes("salerate") || preamble.includes("sale rate")
      ? "SALERATE"
      : preamble.includes("costrate") || preamble.includes("cost rate")
        ? "COSTRATE"
        : preamble.includes("mrp")
          ? "MRP"
          : "SALERATE";
  return [
    ["Itemcode", "Item Desc", priceHeader, "NO"],
    ...hits.map((match) => [match[1], match[2].trim(), match[3], match[4]]),
  ];
}

function coerceMatrix(matrix: unknown[][]) {
  const rows = matrix.map((row) => (Array.isArray(row) ? row : [row]));
  if (hasRecognizedHeader(rows)) return rows;
  const widened = widenSingleColumn(rows);
  const extracted = extractStockLines(rows);
  if (widened && hasRecognizedHeader(widened) && columnsStayAligned(widened)) return widened;
  if (extracted) return extracted;
  if (widened && hasRecognizedHeader(widened)) return widened;
  return rows;
}

export function columnMapFromParsed(parsed: ParsedInvoice): ImportColumnMap {
  return {
    eanCol: parsed.eanCol,
    nameCol: parsed.nameCol,
    qtyCol: parsed.qtyCol,
    mrpCol: parsed.mrpCol,
    rateCol: parsed.rateCol,
  };
}

function cellText(value: unknown) {
  return String(value ?? "").replace(/\u00a0/g, " ").trim();
}

function parseQty(value: string) {
  const n = parseInt(value.replace(/,/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function parseMrp(value: string) {
  const n = parseFloat(value.replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function looksScientific(value: string) {
  return /e[+-]?\d+/i.test(value);
}

export function guessCategory(
  text: string,
  categories: CategoryMeta[]
): string | null {
  if (!text.trim() || !categories.length) return null;
  const hay = compact(text);

  const byToken = new Map<string, CategoryMeta>();
  for (const category of categories) {
    byToken.set(compact(category.id), category);
    byToken.set(compact(category.label), category);
  }

  for (const { tokens } of TYPE_ALIASES) {
    if (!tokens.some((token) => hay.includes(token))) continue;
    for (const token of tokens) {
      const match = byToken.get(token);
      if (match) return match.id;
    }
  }

  const ranked = [...categories].sort(
    (a, b) => compact(b.label).length - compact(a.label).length
  );
  for (const category of ranked) {
    const token = compact(category.label);
    if (token.length >= 4 && hay.includes(token)) return category.id;
  }

  return null;
}

export function suggestTypeColumn(parsed: ParsedInvoice) {
  return parsed.suggestedTypeCol >= 0 ? parsed.suggestedTypeCol : parsed.nameCol;
}

type PdfSpan = { x: number; text: string };

function parsedFromMatrix(matrix: unknown[][]): ParsedInvoice {
  const prepared = coerceMatrix(matrix);
  if (prepared.length < 2) {
    throw new Error("Need a header row and at least one product row.");
  }

  const headerRow = findHeaderIndex(prepared);
  const headerCells = prepared[headerRow] ?? [];
  const normalized = headerCells.map(normalizeHeader);
  const eanCol = pickColumn(normalized, HEADER_MAP.ean);
  const nameCol = pickColumn(normalized, HEADER_MAP.name);
  const typeCol = pickColumn(normalized, HEADER_MAP.type);
  const mrpCol = pickColumn(normalized, HEADER_MAP.mrp);
  const rateCol = pickColumn(normalized, HEADER_MAP.rate);

  if (eanCol < 0 && nameCol < 0) {
    throw new Error("Could not find a product description / Description of Goods column.");
  }

  const eanHeader = eanCol >= 0 ? normalized[eanCol] : "";
  const mrpHeader = mrpCol >= 0 ? normalized[mrpCol] : "";
  const rateHeader = rateCol >= 0 ? normalized[rateCol] : "";
  let kind: ParsedInvoice["kind"] =
    STOCK_CODE_HEADERS.has(eanHeader) ||
    STOCK_PRICE_HEADERS.has(mrpHeader) ||
    rateHeader === "costrate" ||
    rateHeader === "cost rate"
      ? "stock"
      : "invoice";

  const headers: InvoiceHeader[] = headerCells.map((label, index) => ({
    index,
    label: cellText(label) || `Column ${index + 1}`,
  }));

  const rows = prepared.slice(headerRow + 1).map((row) =>
    headers.map((_, index) => cellText(row?.[index]))
  );

  if (kind === "invoice" && eanCol >= 0) {
    const codes = rows
      .slice(0, 40)
      .map((row) => (row[eanCol] ?? "").replace(/\s/g, ""))
      .filter((code) => /^[A-Za-z]{2,}\d{2,}$/.test(code));
    if (codes.length >= 3) kind = "stock";
  }

  return {
    headers,
    rows,
    headerRow,
    kind,
    eanCol,
    nameCol,
    brandCol: pickColumn(normalized, HEADER_MAP.brand),
    styleCol: pickColumn(normalized, HEADER_MAP.style),
    colorCol: pickColumn(normalized, HEADER_MAP.color),
    sizeCol: pickColumn(normalized, HEADER_MAP.size),
    qtyCol: pickColumn(normalized, HEADER_MAP.qty),
    mrpCol,
    rateCol,
    suggestedTypeCol: typeCol >= 0 ? typeCol : nameCol,
  };
}

function clusterPdfRows(spansByY: Map<number, PdfSpan[]>) {
  const rows = [...spansByY.entries()].sort((a, b) => b[0] - a[0]);
  return rows.map(([, spans]) => {
    const sorted = [...spans].sort((a, b) => a.x - b.x);
    const merged: PdfSpan[] = [];
    for (const span of sorted) {
      const last = merged[merged.length - 1];
      if (!last) {
        merged.push({ ...span });
        continue;
      }
      const gap = span.x - last.x - last.text.length * 4;
      if (gap < 10) {
        last.text += (gap < 2 ? "" : " ") + span.text;
      } else {
        merged.push({ ...span });
      }
    }
    return merged;
  });
}

function isInvoiceFooterText(text: string) {
  const n = normalizeHeader(text);
  const c = compact(text);
  if (!n) return true;
  if (/^(sl no|si no|total|grand total)$/.test(n)) return true;
  if (n.includes("out put") || n.includes("output")) return true;
  if (c.includes("cgst") || c.includes("sgst") || c.includes("igst")) return true;
  if (n.includes("round off")) return true;
  if (n.includes("amount in words") || n.includes("amount chargeable")) return true;
  if (n.includes("bill details") || n.includes("new ref")) return true;
  if (n.startsWith("less")) return true;
  if (/(^|\s)(dr|cr)$/i.test(n.replace(/,/g, ""))) return true;
  if (n.startsWith("inr ") || n.includes("e o e")) return true;
  if (n.includes("taxable value") && n.length < 40) return true;
  return false;
}

function looksLikeHeaderRow(spans: PdfSpan[]) {
  const joined = normalizeHeader(spans.map((span) => span.text).join(" "));
  const gst =
    (joined.includes("hsn") || joined.includes("sac")) &&
    (joined.includes("description") || joined.includes("goods")) &&
    (joined.includes("qty") || joined.includes("quantity"));
  return (
    gst ||
    (joined.includes("ean") && joined.includes("code")) ||
    joined.includes("barcode") ||
    joined.includes("ean code") ||
    joined.includes("itemcode") ||
    joined.includes("item code") ||
    joined.includes("salerate") ||
    joined.includes("sale rate")
  );
}

function spansToCells(headerSpans: PdfSpan[], spans: PdfSpan[]) {
  const columnXs = headerSpans.map((span) => span.x);
  const cells = headerSpans.map(() => "");
  for (const span of spans) {
    let col = 0;
    for (let i = 0; i < columnXs.length; i += 1) {
      const start = columnXs[i] - 8;
      const end = i + 1 < columnXs.length ? columnXs[i + 1] - 8 : Infinity;
      if (span.x >= start && span.x < end) {
        col = i;
        break;
      }
    }
    cells[col] = cells[col] ? `${cells[col]} ${span.text}` : span.text;
  }
  return cells;
}

function pageBuckets(content: { items: unknown[] }) {
  const buckets = new Map<number, PdfSpan[]>();
  for (const item of content.items) {
    if (!item || typeof item !== "object" || !("str" in item)) continue;
    const text = String((item as { str: string }).str).replace(/\s+/g, " ").trim();
    if (!text) continue;
    const transform = (item as { transform: number[] }).transform;
    const x = transform[4];
    const y = Math.round(transform[5] / 4) * 4;
    const list = buckets.get(y) ?? [];
    list.push({ x, text });
    buckets.set(y, list);
  }
  return clusterPdfRows(buckets);
}

async function matrixFromPdf(buffer: ArrayBuffer): Promise<unknown[][]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  // Each page repeats the same vertical positions. Reading them as one page
  // stacks every page onto the same lines and only a handful of codes survive.
  const matrix: unknown[][] = [];
  let stockPdf = false;

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const clustered = pageBuckets(content);
    const headerIndex = clustered.findIndex(looksLikeHeaderRow);
    if (headerIndex < 0) continue;

    const headerSpans = clustered[headerIndex];
    const headerJoined = normalizeHeader(headerSpans.map((span) => span.text).join(" "));
    if (
      headerJoined.includes("itemcode") ||
      headerJoined.includes("item code") ||
      headerJoined.includes("salerate") ||
      headerJoined.includes("sale rate")
    ) {
      stockPdf = true;
    }
    if (!matrix.length) matrix.push(headerSpans.map((span) => span.text));

    for (const spans of clustered.slice(headerIndex + 1)) {
      if (looksLikeHeaderRow(spans)) continue;
      const joined = spans.map((span) => span.text).join(" ");
      const footer = normalizeHeader(joined);
      if (footer === "total" || footer === "grand total" || footer === "item") continue;
      if (isInvoiceFooterText(joined)) {
        if (stockPdf) continue;
        break;
      }

      const cells = spansToCells(headerSpans, spans);
      const hasEan = cells.some((cell) => /\d{12,18}/.test(cell.replace(/\s/g, "")));
      const hasCode = cells.some((cell) => /[A-Za-z]{2,}\d{2,}/.test(cell.replace(/\s/g, "")));
      const hasGoods = cells.some((cell) => /[a-zA-Z]{3,}/.test(cell));
      if (!hasEan && !hasCode && !hasGoods) continue;
      matrix.push(cells);
    }
  }

  if (matrix.length < 2) {
    throw new Error(
      "Could not find an invoice table in this PDF. Use Excel, or a text PDF with EAN or Description of Goods / HSN headers — photo scans will not work."
    );
  }

  return matrix;
}

export async function parseInvoiceFile(file: File): Promise<ParsedInvoice> {
  const name = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  if (name.endsWith(".pdf") || file.type === "application/pdf") {
    const matrix = await matrixFromPdf(buffer);
    return parsedFromMatrix(matrix);
  }

  const workbook = XLSX.read(buffer, { type: "array", cellDates: false, raw: false });
  let parsed: ParsedInvoice | null = null;
  let failure: Error | null = null;
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    if (!sheet) continue;
    try {
      const next = parsedFromMatrix(sheetToMatrix(sheet));
      if (!parsed || next.rows.length > parsed.rows.length) parsed = next;
    } catch (err) {
      failure = err instanceof Error ? err : failure;
    }
  }
  if (parsed) return parsed;
  throw failure ?? new Error("The spreadsheet is empty.");
}

function sheetToMatrix(sheet: XLSX.WorkSheet) {
  const cells = Object.keys(sheet).filter((key) => !key.startsWith("!"));
  if (!cells.length) return [];
  let maxRow = 0;
  let maxCol = 0;
  for (const key of cells) {
    const addr = XLSX.utils.decode_cell(key);
    if (addr.r > maxRow) maxRow = addr.r;
    if (addr.c > maxCol) maxCol = addr.c;
  }
  maxRow = Math.min(maxRow, 20000);
  return XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: false,
    range: { s: { r: 0, c: 0 }, e: { r: maxRow, c: maxCol } },
  });
}

function isStockNoise(code: string, cells: string[]) {
  const codeNorm = normalizeHeader(code);
  if (!codeNorm) return false;
  if (["item", "itemcode", "item code", "total", "grand total"].includes(codeNorm)) return true;
  const joined = normalizeHeader(cells.join(" "));
  if (joined.includes(" total") && !/\d/.test(code)) return true;
  return false;
}

export function linesFromParsed(
  parsed: ParsedInvoice,
  typeCol: number,
  categories: CategoryMeta[],
  columns?: ImportColumnMap
): InvoiceLine[] {
  const lines: InvoiceLine[] = [];
  const usedCodes = new Set<string>();
  const eanCol = columns?.eanCol ?? parsed.eanCol;
  const nameCol = columns?.nameCol ?? parsed.nameCol;
  const qtyCol = columns?.qtyCol ?? parsed.qtyCol;
  const mrpCol = columns?.mrpCol ?? parsed.mrpCol;
  const rateCol = columns?.rateCol ?? parsed.rateCol;
  const rateHeader = rateCol >= 0 ? normalizeHeader(parsed.headers[rateCol]?.label) : "";
  const costOnly = COST_ONLY_HEADERS.has(rateHeader);
  const stock = parsed.kind === "stock";

  parsed.rows.forEach((cells, index) => {
    const rawEan = eanCol >= 0 ? cells[eanCol] ?? "" : "";
    const name = nameCol >= 0 ? cells[nameCol] ?? "" : "";
    const brand = parsed.brandCol >= 0 ? cells[parsed.brandCol] ?? "" : "";
    const style_code = parsed.styleCol >= 0 ? cells[parsed.styleCol] ?? "" : "";
    const color = parsed.colorCol >= 0 ? cells[parsed.colorCol] ?? "" : "";
    const size = parsed.sizeCol >= 0 ? cells[parsed.sizeCol] ?? "" : "";
    const qty = qtyCol >= 0 ? parseQty(cells[qtyCol] ?? "") : 0;
    const listedMrp = mrpCol >= 0 ? parseMrp(cells[mrpCol] ?? "") : 0;
    const cost = rateCol >= 0 ? parseMrp(cells[rateCol] ?? "") : 0;
    // A cost column is what the shop paid. Never bill that as the selling price.
    const mrp = listedMrp > 0 ? listedMrp : costOnly ? 0 : cost;
    const costFill = stock && mrp <= 0 && cost > 0;
    let ean = normalizeScanCode(rawEan).toUpperCase();
    let generatedEan = false;
    const typeText = stock ? "" : (typeCol >= 0 ? cells[typeCol] ?? "" : "").trim() || name;
    const category = stock ? null : guessCategory(typeText, categories);

    if (!ean && !name) return;
    if (isStockNoise(rawEan, cells)) return;
    if (isInvoiceFooterText(name) || isInvoiceFooterText(cells.filter(Boolean).join(" "))) {
      return;
    }

    let error: string | null = null;
    if (ean && (looksScientific(rawEan) || looksScientific(ean))) {
      error = "EAN looks rounded by Excel. Set that column to Text and paste the code again.";
    } else if (!name) {
      error = "Missing product description.";
    } else if (stock && !ean) {
      error = "Missing item code. The hang tag will not scan without it.";
    } else if (!costFill && qty < 1) {
      error = "Quantity must be 1 or more.";
    } else if (!costFill && mrp <= 0) {
      error = costOnly
        ? "This column is the cost. Map SALERATE or MRP as the selling price."
        : "Missing selling price.";
    } else if (!stock && !category) {
      error = "Could not match a category. Add the type under Categories, or pick one here.";
    }

    if (!error && !ean) {
      let next = generateStoreBarcode();
      while (usedCodes.has(next)) next = generateStoreBarcode();
      ean = next;
      generatedEan = true;
    }
    if (ean) usedCodes.add(ean.toLowerCase());

    lines.push({
      row: parsed.headerRow + index + 2,
      ean,
      name,
      brand,
      style_code,
      color,
      size,
      qty: qty || 1,
      mrp,
      cost,
      generatedEan,
      typeText,
      category,
      error,
    });
  });

  return lines;
}

function productKey(line: InvoiceLine, separateByCode: boolean) {
  if (separateByCode) return `ean:${line.ean.toLowerCase()}`;
  const category = line.category ?? "";
  if (line.style_code) return `style:${line.style_code.toLowerCase()}|${category}`;
  return `name:${line.brand.toLowerCase()}|${line.name.toLowerCase()}|${category}`;
}

async function insertProduct(
  supabase: SupabaseClient,
  details: {
    name: string;
    brand: string;
    style_code: string | null;
    base_price: number;
    cost_price: number | null;
    department: StoreDepartment | null;
    category: string | null;
    pos_only?: boolean;
  }
): Promise<string> {
  const payload = {
    ...details,
    image_url: null as string | null,
    description: null as string | null,
    pos_only: details.pos_only ?? false,
  };

  let { data, error } = await supabase.from("products").insert([payload]).select("id").single();

  if (error?.message?.toLowerCase().includes("pos_only")) {
    const { pos_only: _hidden, ...withoutFlag } = payload;
    ({ data, error } = await supabase.from("products").insert([withoutFlag]).select("id").single());
  }

  if (error?.message?.toLowerCase().includes("cost_price")) {
    const { cost_price: _cost, pos_only: _hidden, ...withoutCost } = payload;
    ({ data, error } = await supabase.from("products").insert([withoutCost]).select("id").single());
  }

  if (error?.message?.toLowerCase().includes("style_code") || error?.code === "PGRST204") {
    const { style_code: _ignored, cost_price: _cost, pos_only: _hidden, ...withoutStyle } = payload;
    ({ data, error } = await supabase.from("products").insert([withoutStyle]).select("id").single());
  }

  if (error || !data) {
    throw new Error((error?.message || "Product was not created") + mutationHint(error?.message || "", error?.code));
  }

  return data.id as string;
}

async function updateProductCategory(
  supabase: SupabaseClient,
  productId: string,
  department: StoreDepartment,
  category: string,
  cost_price: number | null
) {
  const patch: Record<string, unknown> = { department, category };
  if (cost_price != null && cost_price > 0) patch.cost_price = cost_price;

  const { error } = await supabase.from("products").update(patch).eq("id", productId);
  if (error?.message?.toLowerCase().includes("cost_price")) {
    const { error: retry } = await supabase
      .from("products")
      .update({ department, category })
      .eq("id", productId);
    if (retry) throw new Error(retry.message + mutationHint(retry.message, retry.code));
    return;
  }
  if (error) throw new Error(error.message + mutationHint(error.message, error.code));
}

async function updateSellingPrice(
  supabase: SupabaseClient,
  productId: string,
  mrp: number,
  cost: number | null
) {
  const patch: Record<string, unknown> = {};
  if (mrp > 0) patch.base_price = mrp;
  if (cost != null && cost > 0) patch.cost_price = cost;
  if (!Object.keys(patch).length) return;

  let { error } = await supabase.from("products").update(patch).eq("id", productId);
  if (error?.message?.toLowerCase().includes("cost_price")) {
    delete patch.cost_price;
    ({ error } = await supabase.from("products").update(patch).eq("id", productId));
  }
  if (error) throw new Error(error.message + mutationHint(error.message, error.code));
}

type VariantHit = { id: string; barcode: string; stock_quantity: number; product_id: string };

async function lookupVariantsByBarcode(supabase: SupabaseClient, eans: string[]) {
  const found: VariantHit[] = [];
  const chunkSize = 150;
  for (let i = 0; i < eans.length; i += chunkSize) {
    const slice = eans.slice(i, i + chunkSize);
    const { data, error } = await supabase
      .from("product_variants")
      .select("id, barcode, stock_quantity, product_id")
      .in("barcode", slice);
    if (error) {
      throw new Error(error.message + mutationHint(error.message, error.code));
    }
    found.push(...((data ?? []) as VariantHit[]));
  }
  return found;
}

async function runPool(tasks: Array<() => Promise<void>>, limit: number) {
  let next = 0;
  async function worker() {
    while (next < tasks.length) {
      const job = tasks[next];
      next += 1;
      await job();
    }
  }
  const workers = Math.min(limit, tasks.length);
  if (workers > 0) await Promise.all(Array.from({ length: workers }, () => worker()));
}

function productInsertRow(line: InvoiceLine, posOnly: boolean) {
  const row: Record<string, unknown> = {
    name: line.name || line.ean,
    brand: line.brand || "Unknown",
    style_code: line.ean,
    base_price: line.mrp,
    image_url: null,
    description: null,
    department: null,
    category: null,
    pos_only: posOnly,
  };
  if (line.cost > 0) row.cost_price = line.cost;
  return row;
}

async function insertProductChunk(
  supabase: SupabaseClient,
  lines: InvoiceLine[],
  posOnly: boolean
) {
  let payload = lines.map((line) => productInsertRow(line, posOnly));
  let { data, error } = await supabase.from("products").insert(payload).select("id, style_code");
  if (error?.message?.toLowerCase().includes("pos_only")) {
    payload = payload.map(({ pos_only: _flag, ...rest }) => rest);
    ({ data, error } = await supabase.from("products").insert(payload).select("id, style_code"));
  }
  if (error?.message?.toLowerCase().includes("cost_price")) {
    payload = payload.map(({ cost_price: _cost, pos_only: _flag, ...rest }) => rest);
    ({ data, error } = await supabase.from("products").insert(payload).select("id, style_code"));
  }
  if (error || !data) {
    throw new Error((error?.message || "Product was not created") + mutationHint(error?.message || "", error?.code));
  }
  return data as Array<{ id: string; style_code: string }>;
}

async function importStockLines(
  supabase: SupabaseClient,
  lines: InvoiceLine[],
  addStock: boolean,
  posOnly: boolean
): Promise<ImportSummary> {
  const valid = lines.filter((line) => !line.error && line.ean);
  const summary: ImportSummary = {
    productsCreated: 0,
    variantsCreated: 0,
    stockUpdated: 0,
    categoriesUpdated: 0,
    skipped: lines.length - valid.length,
    costsUpdated: 0,
    notInShop: 0,
  };
  if (!valid.length) return summary;

  const merged = new Map<string, InvoiceLine>();
  for (const line of valid) {
    const current = merged.get(line.ean);
    if (current) current.qty += line.qty;
    else merged.set(line.ean, { ...line });
  }
  const items = [...merged.values()];
  const variants = await lookupVariantsByBarcode(
    supabase,
    items.map((line) => line.ean)
  );
  const byBarcode = new Map(variants.map((row) => [String(row.barcode), row]));

  const creating: InvoiceLine[] = [];
  const tasks: Array<() => Promise<void>> = [];

  for (const line of items) {
    const existing = byBarcode.get(line.ean);
    const costFill = line.mrp <= 0 && line.cost > 0;
    if (!existing) {
      if (costFill) {
        summary.notInShop += 1;
        continue;
      }
      creating.push(line);
      continue;
    }

    if (costFill) {
      tasks.push(async () => {
        await updateSellingPrice(supabase, existing.product_id, 0, line.cost);
        summary.costsUpdated += 1;
      });
      continue;
    }

    tasks.push(async () => {
      if (line.mrp > 0) {
        await updateSellingPrice(
          supabase,
          existing.product_id,
          line.mrp,
          line.cost > 0 ? line.cost : null
        );
      }
      if (addStock) {
        const { error } = await supabase
          .from("product_variants")
          .update({
            stock_quantity: line.qty,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id);
        if (error) throw new Error(error.message + mutationHint(error.message, error.code));
        summary.stockUpdated += 1;
      }
    });
  }

  await runPool(tasks, 8);

  for (let i = 0; i < creating.length; i += 100) {
    const slice = creating.slice(i, i + 100);
    const created = await insertProductChunk(supabase, slice, posOnly);
    if (created.length !== slice.length) {
      throw new Error("The shop did not save every item in that batch. Try Import again.");
    }
    const productIdByCode = new Map(
      created.map((row) => [String(row.style_code).toUpperCase(), row.id])
    );
    summary.productsCreated += created.length;
    const variantRows = slice
      .map((line) => {
        const productId = productIdByCode.get(line.ean);
        if (!productId) return null;
        return {
          product_id: productId,
          size: line.size || "OS",
          color: line.color || "Default",
          barcode: line.ean,
          stock_quantity: line.qty,
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
    if (!variantRows.length) continue;
    const { error } = await supabase.from("product_variants").insert(variantRows);
    if (error) throw new Error(error.message + mutationHint(error.message, error.code));
    summary.variantsCreated += variantRows.length;
  }

  return summary;
}

export async function importInvoiceLines(
  supabase: SupabaseClient,
  lines: InvoiceLine[],
  department: StoreDepartment | null,
  addStock: boolean,
  options?: { mode?: "add" | "set"; posOnly?: boolean }
): Promise<ImportSummary> {
  const mode = options?.mode ?? "add";
  const posOnly = options?.posOnly ?? false;
  if (mode === "set") {
    return importStockLines(supabase, lines, addStock, posOnly);
  }
  const categorise = mode !== "set";
  const valid = lines.filter((line) => !line.error && (categorise ? line.category : true));
  const summary: ImportSummary = {
    productsCreated: 0,
    variantsCreated: 0,
    stockUpdated: 0,
    categoriesUpdated: 0,
    skipped: lines.length - valid.length,
    costsUpdated: 0,
    notInShop: 0,
  };

  if (!valid.length) return summary;

  const eans = [...new Set(valid.map((line) => line.ean))];
  const existingVariants = await lookupVariantsByBarcode(supabase, eans);

  const variantByEan = new Map(
    (existingVariants ?? []).map((row) => [
      String(row.barcode),
      row as { id: string; stock_quantity: number; product_id: string },
    ])
  );

  const styleCodes = [...new Set(valid.map((line) => line.style_code).filter(Boolean))];
  const productByStyle = new Map<string, string>();

  if (styleCodes.length) {
    const { data: existingProducts, error: productLookupError } = await supabase
      .from("products")
      .select("id, style_code")
      .in("style_code", styleCodes);

    if (
      productLookupError &&
      !productLookupError.message.toLowerCase().includes("style_code") &&
      productLookupError.code !== "PGRST204"
    ) {
      throw new Error(
        productLookupError.message + mutationHint(productLookupError.message, productLookupError.code)
      );
    }

    for (const row of existingProducts ?? []) {
      if (row.style_code) productByStyle.set(String(row.style_code).toLowerCase(), row.id as string);
    }
  }

  const groups = new Map<string, InvoiceLine[]>();
  for (const line of valid) {
    const key = productKey(line, mode === "set");
    const list = groups.get(key) ?? [];
    list.push(line);
    groups.set(key, list);
  }

  const recategorized = new Set<string>();

  for (const group of groups.values()) {
    const first = group[0];
    const category = first.category;
    let productId =
      (first.style_code && productByStyle.get(first.style_code.toLowerCase())) || null;

    const merged = new Map<string, InvoiceLine>();
    for (const line of group) {
      const current = merged.get(line.ean);
      if (current) {
        current.qty += line.qty;
      } else {
        merged.set(line.ean, { ...line });
      }
    }

    if (!productId) {
      const fromEan = [...merged.keys()]
        .map((ean) => variantByEan.get(ean)?.product_id)
        .find(Boolean);
      if (fromEan) productId = fromEan;
    }

    const needsNewProduct = [...merged.values()].some((line) => !variantByEan.has(line.ean));

    const createdNow = !productId && needsNewProduct;
    if (createdNow) {
      productId = await insertProduct(supabase, {
        name: first.name,
        brand: first.brand || "Unknown",
        style_code: first.style_code || null,
        base_price: first.mrp,
        cost_price: first.cost > 0 ? first.cost : null,
        department,
        category,
        pos_only: posOnly,
      });
      summary.productsCreated += 1;
      if (first.style_code) productByStyle.set(first.style_code.toLowerCase(), productId);
    }

    if (productId && mode === "set" && first.mrp > 0) {
      await updateSellingPrice(supabase, productId, first.mrp, first.cost > 0 ? first.cost : null);
    }

    if (
      productId &&
      categorise &&
      department &&
      category &&
      !recategorized.has(productId) &&
      (mode !== "set" || createdNow)
    ) {
      await updateProductCategory(
        supabase,
        productId,
        department,
        category,
        first.cost > 0 ? first.cost : null
      );
      recategorized.add(productId);
      summary.categoriesUpdated += 1;
    }

    for (const line of merged.values()) {
      const existing = variantByEan.get(line.ean);
      if (existing) {
        if (addStock) {
          const nextQty = mode === "set" ? line.qty : existing.stock_quantity + line.qty;
          const { error } = await supabase
            .from("product_variants")
            .update({
              stock_quantity: nextQty,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existing.id);
          if (error) throw new Error(error.message + mutationHint(error.message, error.code));
          existing.stock_quantity = nextQty;
          summary.stockUpdated += 1;
        }
        continue;
      }

      if (!productId) {
        throw new Error("Could not attach a new size row to a product.");
      }

      const { error } = await supabase.from("product_variants").insert({
        product_id: productId,
        size: line.size || "OS",
        color: line.color || "Default",
        barcode: line.ean,
        stock_quantity: addStock ? line.qty : line.qty,
      });
      if (error) throw new Error(error.message + mutationHint(error.message, error.code));
      summary.variantsCreated += 1;
      variantByEan.set(line.ean, {
        id: "new",
        stock_quantity: line.qty,
        product_id: productId,
      });
    }
  }

  return summary;
}
