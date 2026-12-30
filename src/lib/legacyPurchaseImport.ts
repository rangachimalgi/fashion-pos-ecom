import * as XLSX from "xlsx";

export type LegacyPurchaseLine = {
  date: string;
  doc: string;
  supplier: string;
  item: string;
  invoiceNo: string;
  qty: number;
  mtrs: number;
  value: number;
};

export type LegacyPurchaseParse = {
  lines: LegacyPurchaseLine[];
  from: string | null;
  to: string | null;
  qty: number;
  mtrs: number;
  value: number;
  docs: number;
};

export type LegacyPurchaseImportInfo = {
  from: string;
  to: string;
  lineCount: number;
  qty: number;
  mtrs: number;
  value: number;
  importedAt: string;
};

export type LegacyPurchaseSaveResult = {
  saved: number;
  replaced: boolean;
  from: string;
  to: string;
};

type PdfPart = { x: number; text: string };
type PdfRow = PdfPart[];

type LeftRow =
  | { kind: "line"; date: string; doc: string; supplier: string; item: string }
  | { kind: "total"; doc: string }
  | { kind: "supwrap"; text: string }
  | { kind: "itemwrap"; text: string };

type RightRow = { qty: number; mtrs: number; value: number; invoiceNo: string };

const DATE = /^(\d{2})[-/](\d{2})[-/](\d{2,4})$/;
const TOTALS = /^(\d+)\s+Document Totals$/i;
const MONEY = /\d{1,3}(?:,\d{2,3})+(?:\.\d{1,3})?|\d+\.\d{1,3}|\d+/g;

function tidy(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function round2(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function round3(value: number) {
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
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

function finishParse(lines: LegacyPurchaseLine[]): LegacyPurchaseParse {
  const dates = lines.map((line) => line.date).sort();
  return {
    lines,
    from: dates[0] ?? null,
    to: dates[dates.length - 1] ?? null,
    qty: round3(lines.reduce((sum, line) => sum + line.qty, 0)),
    mtrs: round3(lines.reduce((sum, line) => sum + line.mtrs, 0)),
    value: round2(lines.reduce((sum, line) => sum + line.value, 0)),
    docs: new Set(lines.map((line) => `${line.date}:${line.doc}`)).size,
  };
}

function pageKind(rows: PdfRow[]): "left" | "right" | "both" | "other" {
  const text = rows.map((row) => row.map((part) => part.text).join(" ")).join(" ");
  const left = /Docno Supplier/i.test(text) || /Document Totals/i.test(text);
  const right = /Invoice No/i.test(text) || /\bITEMVAL\b/i.test(text);
  if (left && right) return "both";
  if (left) return "left";
  if (right) return "right";
  return "other";
}

function leftRowsFromPage(rows: PdfRow[]): LeftRow[] {
  const out: LeftRow[] = [];
  for (const parts of rows) {
    const joined = parts.map((part) => part.text).join(" ");
    if (/^Date\b/i.test(joined) || /Docno Supplier/i.test(joined)) continue;
    if (/grand totals/i.test(joined)) continue;
    const totals = joined.match(TOTALS);
    if (totals) {
      out.push({ kind: "total", doc: totals[1] });
      continue;
    }
    const datePart = parts.find((part) => DATE.test(part.text));
    const itemPart = parts.find((part) => part.x >= 350);
    const mid = parts
      .filter((part) => part.x > 100 && part.x < 350)
      .map((part) => part.text)
      .join(" ");
    if (datePart && itemPart) {
      const match = mid.match(/^(\d+)\s+(.*)$/);
      const date = isoDate(datePart.text);
      if (!date) continue;
      out.push({
        kind: "line",
        date,
        doc: match?.[1] ?? "",
        supplier: match?.[2] ?? mid,
        item: itemPart.text,
      });
      continue;
    }
    if (!datePart && parts.length > 0 && parts.every((part) => part.x >= 350)) {
      out.push({ kind: "itemwrap", text: joined });
      continue;
    }
    if (!datePart && joined) out.push({ kind: "supwrap", text: joined });
  }
  return out;
}

function rightRowsFromPage(rows: PdfRow[]): RightRow[] {
  const out: RightRow[] = [];
  for (const parts of rows) {
    const joined = parts.map((part) => part.text).join(" ");
    if (/Invoice No/i.test(joined) || /^Qty\b/i.test(joined)) continue;
    if (/grand totals/i.test(joined)) continue;
    const nums = parts.filter((part) => part.x >= 140);
    if (nums.length < 2) continue;
    const values = nums.map((part) => parseNum(part.text));
    if (values.some((value) => value == null)) continue;
    const invoiceNo = parts.find((part) => part.x < 140)?.text ?? "";
    if (nums.length === 2) {
      out.push({ qty: values[0] ?? 0, mtrs: 0, value: values[1] ?? 0, invoiceNo });
    } else {
      out.push({
        qty: values[0] ?? 0,
        mtrs: values[1] ?? 0,
        value: values[2] ?? 0,
        invoiceNo,
      });
    }
  }
  return out;
}

function compactLeft(rows: LeftRow[]): Array<Extract<LeftRow, { kind: "line" | "total" }>> {
  const compact: Array<Extract<LeftRow, { kind: "line" | "total" }>> = [];
  for (const row of rows) {
    if (row.kind === "supwrap" || row.kind === "itemwrap") {
      const prev = [...compact].reverse().find((item) => item.kind === "line");
      if (!prev || prev.kind !== "line") continue;
      if (row.kind === "supwrap") prev.supplier = tidy(`${prev.supplier} ${row.text}`);
      else prev.item = tidy(`${prev.item} ${row.text}`);
      continue;
    }
    compact.push(row);
  }
  return compact;
}

function linesFromPairedRows(
  compact: Array<Extract<LeftRow, { kind: "line" | "total" }>>,
  right: RightRow[]
): LegacyPurchaseLine[] {
  const lines: LegacyPurchaseLine[] = [];
  for (let index = 0; index < compact.length; index += 1) {
    const side = compact[index];
    const nums = right[index];
    if (side.kind !== "line") continue;
    if (!side.doc || !side.item || (nums.qty === 0 && nums.value === 0)) continue;
    lines.push({
      date: side.date,
      doc: side.doc,
      supplier: side.supplier || "—",
      item: side.item,
      invoiceNo: nums.invoiceNo,
      qty: nums.qty,
      mtrs: nums.mtrs,
      value: round2(nums.value),
    });
  }
  return lines;
}

function totalsMatch(lines: LegacyPurchaseLine[], total: RightRow) {
  const qty = round3(lines.reduce((sum, line) => sum + line.qty, 0));
  const mtrs = round3(lines.reduce((sum, line) => sum + line.mtrs, 0));
  const value = round2(lines.reduce((sum, line) => sum + line.value, 0));
  return (
    Math.abs(qty - total.qty) < 0.001 &&
    Math.abs(mtrs - total.mtrs) < 0.001 &&
    Math.abs(value - total.value) < 0.02
  );
}

function pairSides(left: LeftRow[], right: RightRow[]): LegacyPurchaseLine[] {
  const compact = compactLeft(left);
  let nums = right;

  // The last quantity page ends with Grand Totals. Those words sit on the
  // previous page, so the totals row itself looks like one extra quantity line.
  if (compact.length + 1 === nums.length) {
    const candidate = nums[nums.length - 1];
    const rest = nums.slice(0, -1);
    const trial = linesFromPairedRows(compact, rest);
    if (trial.length > 0 && totalsMatch(trial, candidate)) nums = rest;
  }

  if (compact.length !== nums.length) {
    throw new Error(
      "This purchase report could not be read cleanly. The date/supplier pages and the quantity pages do not line up."
    );
  }
  return linesFromPairedRows(compact, nums);
}

function linesFromCombinedText(rawLines: string[]): LegacyPurchaseLine[] {
  const lines: LegacyPurchaseLine[] = [];
  for (const raw of rawLines) {
    const line = tidy(raw);
    if (!line || /document totals|grand totals|docno supplier|invoice no/i.test(line)) continue;
    const dateMatch = line.match(/^(\d{2}[-/]\d{2}[-/]\d{2,4})\s+(\d+)\s+(.*)$/);
    if (!dateMatch) continue;
    const date = isoDate(dateMatch[1]);
    if (!date) continue;
    const money = [...dateMatch[3].matchAll(MONEY)].map((match) => match[0]);
    if (money.length < 2) continue;
    const value = parseNum(money[money.length - 1]);
    const maybeMtrs = money.length >= 3 ? parseNum(money[money.length - 2]) : 0;
    const qty = parseNum(money[money.length - (money.length >= 3 ? 3 : 2)]);
    if (value == null || qty == null) continue;
    const head = dateMatch[3].replace(MONEY, " ").replace(/\s+/g, " ").trim();
    const parts = head.split(" ");
    if (parts.length < 2) continue;
    const item = parts[parts.length - 1];
    const supplier = parts.slice(0, -1).join(" ");
    lines.push({
      date,
      doc: dateMatch[2],
      supplier,
      item,
      invoiceNo: "",
      qty,
      mtrs: money.length >= 3 && (maybeMtrs ?? 0) > 0 && (maybeMtrs ?? 0) < 10000 ? maybeMtrs ?? 0 : 0,
      value: round2(value),
    });
  }
  return lines;
}

function columnIndex(headers: string[], names: string[]) {
  return headers.findIndex((header) => names.includes(header));
}

function linesFromSheetRows(rows: string[][]): LegacyPurchaseLine[] {
  let headerAt = -1;
  let headers: string[] = [];
  for (let index = 0; index < rows.length; index += 1) {
    const keys = rows[index].map(headerKey);
    if (keys.includes("date") && keys.some((key) => key.includes("doc")) && keys.includes("item")) {
      headerAt = index;
      headers = keys;
      break;
    }
  }
  if (headerAt < 0) return [];

  const dateCol = columnIndex(headers, ["date"]);
  const docCol = headers.findIndex((header) => header === "docno" || header === "doc no" || header === "doc");
  const supplierCol = columnIndex(headers, ["supplier"]);
  const itemCol = columnIndex(headers, ["item"]);
  const invoiceCol = headers.findIndex((header) => header.includes("invoice"));
  const qtyCol = columnIndex(headers, ["qty", "quantity"]);
  const mtrsCol = columnIndex(headers, ["mtrs", "metres", "meters"]);
  const valueCol = headers.findIndex((header) => header === "itemval" || header === "item val" || header === "value");
  if (dateCol < 0 || docCol < 0 || itemCol < 0 || qtyCol < 0 || valueCol < 0) return [];

  const lines: LegacyPurchaseLine[] = [];
  for (const row of rows.slice(headerAt + 1)) {
    const date = isoDate(tidy(row[dateCol] ?? ""));
    const doc = tidy(row[docCol] ?? "");
    const item = tidy(row[itemCol] ?? "");
    if (!date || !doc || !item || /document totals|grand totals/i.test(item)) continue;
    const qty = parseNum(row[qtyCol] ?? "") ?? 0;
    const value = parseNum(row[valueCol] ?? "") ?? 0;
    if (qty === 0 && value === 0) continue;
    lines.push({
      date,
      doc,
      supplier: tidy(row[supplierCol] ?? "") || "—",
      item,
      invoiceNo: invoiceCol >= 0 ? tidy(row[invoiceCol] ?? "") : "",
      qty,
      mtrs: mtrsCol >= 0 ? parseNum(row[mtrsCol] ?? "") ?? 0 : 0,
      value: round2(value),
    });
  }
  return lines;
}

type TextItem = { str?: string; transform?: number[] };

function rowsFromPdfItems(items: TextItem[]): PdfRow[] {
  const buckets: { y: number; parts: PdfPart[] }[] = [];
  for (const item of items) {
    const text = tidy(item.str ?? "");
    if (!text) continue;
    const x = item.transform?.[4] ?? 0;
    const y = item.transform?.[5] ?? 0;
    const bucket = buckets.find((row) => Math.abs(row.y - y) <= 2.5);
    if (bucket) bucket.parts.push({ x, text });
    else buckets.push({ y, parts: [{ x, text }] });
  }
  buckets.sort((a, b) => b.y - a.y);
  return buckets.map((row) => row.parts.sort((a, b) => a.x - b.x));
}

async function pagesFromPdf(buffer: ArrayBuffer): Promise<PdfRow[][]> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer) }).promise;
  const pages: PdfRow[][] = [];
  for (let pageNo = 1; pageNo <= pdf.numPages; pageNo += 1) {
    const page = await pdf.getPage(pageNo);
    const content = await page.getTextContent();
    pages.push(rowsFromPdfItems(content.items as TextItem[]));
  }
  return pages;
}

function linesFromPdfPages(pages: PdfRow[][]): LegacyPurchaseLine[] {
  const kinds = pages.map(pageKind);
  if (kinds.some((kind) => kind === "both")) {
    return linesFromCombinedText(pages.flat().map((row) => row.map((part) => part.text).join(" ")));
  }

  const left: LeftRow[] = [];
  const right: RightRow[] = [];
  for (let index = 0; index < pages.length; index += 1) {
    if (kinds[index] === "left") left.push(...leftRowsFromPage(pages[index]));
    if (kinds[index] === "right") right.push(...rightRowsFromPage(pages[index]));
  }
  if (left.length > 0 && right.length > 0) return pairSides(left, right);
  return linesFromCombinedText(pages.flat().map((row) => row.map((part) => part.text).join(" ")));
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

export async function parseLegacyPurchaseFile(file: File): Promise<LegacyPurchaseParse> {
  const buffer = await file.arrayBuffer();
  const name = file.name.toLowerCase();
  let lines: LegacyPurchaseLine[] = [];

  if (name.endsWith(".pdf")) {
    lines = linesFromPdfPages(await pagesFromPdf(buffer));
  } else {
    const sheet = sheetRowsFromWorkbook(buffer);
    lines = linesFromSheetRows(sheet.rows);
    if (lines.length === 0) lines = linesFromCombinedText(sheet.lines);
  }

  if (lines.length === 0) {
    throw new Error(
      "No purchase rows found. The file needs the old purchase report (Date, Doc no, Supplier, Item, Qty, ITEMVAL)."
    );
  }
  return finishParse(lines);
}

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

function missingSetup(message: string) {
  return /import_legacy_purchases|legacy_purchase_|schema cache|could not find the function/i.test(message);
}

export type LegacyPurchaseBillLine = {
  lineNo: number;
  item: string;
  qty: number;
  mtrs: number;
  value: number;
};

export type LegacyPurchaseBill = {
  id: string;
  doc: string;
  date: string;
  supplier: string;
  invoiceNo: string;
  pieces: number;
  mtrs: number;
  value: number;
  lines: LegacyPurchaseBillLine[];
};

export function legacyPurchaseBillId(date: string, doc: string) {
  return `legacy_${date}_${doc}`;
}

/** Report rows use `legacy:date:doc`. The purchase page uses `legacy_date_doc`. */
export function purchaseDetailHref(id: string) {
  if (id.startsWith("legacy:")) {
    const [, date, ...doc] = id.split(":");
    if (date && doc.length > 0) return `/admin/purchases/${legacyPurchaseBillId(date, doc.join(":"))}`;
  }
  return `/admin/purchases/${id}`;
}

export function parseLegacyPurchaseBillId(id: string): { date: string; doc: string } | null {
  const match = id.match(/^legacy_(\d{4}-\d{2}-\d{2})_(.+)$/);
  if (!match) return null;
  return { date: match[1], doc: match[2] };
}

async function fetchLegacyPurchaseRows(client: RpcClient): Promise<Array<Record<string, unknown>>> {
  const { data, error } = await client.rpc("legacy_purchase_rows", {
    p_from: null,
    p_to: null,
  });
  if (error) {
    if (missingSetup(error.message) || error.code === "PGRST202") return [];
    throw new Error(error.message);
  }
  return (data ?? []) as Array<Record<string, unknown>>;
}

function billsFromLegacyRows(rows: Array<Record<string, unknown>>): LegacyPurchaseBill[] {
  const bills = new Map<string, LegacyPurchaseBill>();
  for (const row of rows) {
    const date = String(row.purchased_on);
    const doc = String(row.doc_no);
    const id = legacyPurchaseBillId(date, doc);
    let bill = bills.get(id);
    if (!bill) {
      bill = {
        id,
        doc,
        date,
        supplier: String(row.supplier ?? "").trim() || "—",
        invoiceNo: String(row.invoice_no ?? ""),
        pieces: 0,
        mtrs: 0,
        value: 0,
        lines: [],
      };
      bills.set(id, bill);
    }
    const qty = Number(row.qty);
    const mtrs = Number(row.mtrs);
    const value = Number(row.item_value);
    bill.pieces = round3(bill.pieces + qty);
    bill.mtrs = round3(bill.mtrs + mtrs);
    bill.value = round2(bill.value + value);
    bill.lines.push({
      lineNo: Number(row.line_no),
      item: String(row.item_name ?? ""),
      qty,
      mtrs,
      value,
    });
  }
  return [...bills.values()].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : Number(b.doc) - Number(a.doc)));
}

export async function listLegacyPurchaseBills(client: RpcClient): Promise<LegacyPurchaseBill[]> {
  return billsFromLegacyRows(await fetchLegacyPurchaseRows(client));
}

export async function getLegacyPurchaseBill(client: RpcClient, id: string): Promise<LegacyPurchaseBill | null> {
  const key = parseLegacyPurchaseBillId(id);
  if (!key) return null;
  const bills = await listLegacyPurchaseBills(client);
  return bills.find((bill) => bill.date === key.date && bill.doc === key.doc) ?? null;
}

export async function listLegacyPurchaseImports(client: RpcClient): Promise<LegacyPurchaseImportInfo[]> {
  const { data, error } = await client.rpc("legacy_purchase_imports");
  if (error) {
    if (missingSetup(error.message) || error.code === "PGRST202") return [];
    throw new Error(error.message);
  }
  return ((data ?? []) as Array<Record<string, unknown>>).map((row) => ({
    from: String(row.period_from),
    to: String(row.period_to),
    lineCount: Number(row.line_count),
    qty: Number(row.qty),
    mtrs: Number(row.mtrs),
    value: Number(row.item_value),
    importedAt: String(row.imported_at ?? ""),
  }));
}

export async function importLegacyPurchases(
  client: RpcClient,
  from: string,
  to: string,
  lines: LegacyPurchaseLine[]
): Promise<LegacyPurchaseSaveResult> {
  const { data, error } = await client.rpc("import_legacy_purchases", {
    p_from: from,
    p_to: to,
    p_rows: lines.map((line) => ({
      on: line.date,
      doc: line.doc,
      supplier: line.supplier,
      item: line.item,
      invoice_no: line.invoiceNo,
      qty: line.qty,
      mtrs: line.mtrs,
      item_value: line.value,
    })),
  });
  if (error) {
    throw new Error(
      missingSetup(error.message)
        ? "The database update for old purchases is not in place yet. Run migration 046 in the Supabase SQL editor, then import again."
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
