import * as XLSX from "xlsx";

export type LegacyLine = {
  code: string;
  qty: number;
  net: number;
};

export type LegacyBill = {
  key: string;
  on: string;
  doc: string;
  payment: "CASH" | "UPI";
  lines: LegacyLine[];
};

export type LegacyParse = {
  bills: LegacyBill[];
  lineCount: number;
  skipped: number;
};

type RpcResult = {
  imported?: number;
  updated?: number;
  already_there?: number;
  lines?: number;
  items_added?: number;
};

export type LegacyImportResult = {
  imported: number;
  updated: number;
  alreadyThere: number;
  lines: number;
  itemsAdded: number;
};

// Old software codes include short quick items such as A1 and A2, not only
// barcodes like HODR00128. Quantity can be metres (1.60) as well as pieces.
const ROW =
  /^(\d{2}[-/]\d{2}[-/]\d{2,4})\s+(\d+)\s+([A-Za-z][A-Za-z0-9]*)\s+(-?\d+(?:\.\d+)?)\s+(.*)$/;
const ROW_NO_QTY =
  /^(\d{2}[-/]\d{2}[-/]\d{2,4})\s+(\d+)\s+([A-Za-z][A-Za-z0-9]*)\s+(.*)$/;
const MONEY = /-?(?:\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+\.\d{1,2})/g;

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

function lastMoney(rest: string): number | null {
  const hits = rest.match(MONEY);
  if (!hits || hits.length === 0) return null;
  const value = Number(hits[hits.length - 1].replace(/,/g, ""));
  return Number.isFinite(value) && value !== 0 ? value : null;
}

function paymentFrom(text: string): "CASH" | "UPI" | null {
  const line = text.trim();
  if (!line || line.length > 48) return null;
  if (/\d{2}[-/]\d{2}[-/]\d{2}/.test(line)) return null;
  if (/total|page|itemwise|house of|eshwari|docno|itemcode|net amt/i.test(line)) return null;
  if (/upi|gpay|phonepe|card|online|neft/i.test(line)) return "UPI";
  if (/cash|credit/i.test(line)) return "CASH";
  return null;
}

function tidy(line: string) {
  return line.replace(/\s+/g, " ").trim();
}

/** Turn report lines into one bill per date + document number. */
export function billsFromTextLines(rawLines: string[]): LegacyParse {
  const groups = new Map<string, LegacyBill>();
  const order: string[] = [];
  let payment: "CASH" | "UPI" = "CASH";
  let skipped = 0;

  for (const raw of rawLines) {
    const line = tidy(raw);
    if (!line) continue;

    const nextPayment = paymentFrom(line);
    if (nextPayment) {
      payment = nextPayment;
      continue;
    }

    const matched = line.match(ROW) ?? line.match(ROW_NO_QTY);
    if (!matched) {
      if (/\d{2}[-/]\d{2}[-/]\d{2}/.test(line)) skipped += 1;
      continue;
    }

    const on = isoDate(matched[1]);
    const doc = matched[2];
    const code = matched[3].toUpperCase();
    const hasQty = matched.length === 6;
    const qty = Math.abs(hasQty ? Number(matched[4]) : 1);
    const rest = hasQty ? matched[5] : matched[4];
    const net = lastMoney(rest);
    if (!on || !code || net == null || !Number.isFinite(qty) || qty <= 0) {
      skipped += 1;
      continue;
    }

    const key = `${on}:${doc}`;
    let bill = groups.get(key);
    if (!bill) {
      bill = { key, on, doc, payment, lines: [] };
      groups.set(key, bill);
      order.push(key);
    }
    bill.lines.push({ code, qty, net: Math.round(net * 100) / 100 });
  }

  const bills = order.map((key) => groups.get(key)!);
  return {
    bills,
    lineCount: bills.reduce((sum, bill) => sum + bill.lines.length, 0),
    skipped,
  };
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

function linesFromWorkbook(buffer: ArrayBuffer): string[] {
  const workbook = XLSX.read(buffer, { type: "array", cellDates: false, raw: false });
  const lines: string[] = [];
  for (const name of workbook.SheetNames) {
    const sheet = workbook.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<(string | number | boolean | null)[]>(sheet, {
      header: 1,
      raw: false,
      defval: "",
    });
    for (const row of rows) {
      const cells = (row ?? []).map((cell) => String(cell ?? "").trim()).filter(Boolean);
      if (cells.length) lines.push(cells.join(" "));
    }
  }
  return lines;
}

export async function parseLegacySalesFile(file: File): Promise<LegacyParse> {
  const buffer = await file.arrayBuffer();
  const name = file.name.toLowerCase();
  const lines = name.endsWith(".pdf") ? await linesFromPdf(buffer) : linesFromWorkbook(buffer);
  const parsed = billsFromTextLines(lines);
  if (parsed.bills.length === 0) {
    throw new Error(
      "No bills found. The file needs a date, a document number, an item code, and a net amount (the itemwise tax report)."
    );
  }
  return parsed;
}

type RpcClient = {
  rpc: (
    fn: string,
    args: { p_bills: unknown }
  ) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
};

export async function importLegacyBills(
  client: RpcClient,
  bills: LegacyBill[],
  onProgress?: (done: number, total: number) => void
): Promise<LegacyImportResult> {
  const chunkSize = 25;
  const totals: LegacyImportResult = {
    imported: 0,
    updated: 0,
    alreadyThere: 0,
    lines: 0,
    itemsAdded: 0,
  };

  for (let start = 0; start < bills.length; start += chunkSize) {
    const slice = bills.slice(start, start + chunkSize).map((bill) => ({
      key: bill.key,
      on: bill.on,
      payment: bill.payment,
      lines: bill.lines.map((line) => ({
        code: line.code,
        qty: line.qty,
        net: line.net,
      })),
    }));
    const { data, error } = await client.rpc("import_legacy_bills", { p_bills: slice });
    if (error) {
      const missing = /import_legacy_bills|schema cache|could not find the function/i.test(error.message);
      throw new Error(
        missing
          ? "The database update for old sales is not in place yet. Run migrations 040 and 045 in the Supabase SQL editor, then import again."
          : error.message
      );
    }
    const row = (data ?? {}) as RpcResult;
    totals.imported += Number(row.imported ?? 0);
    totals.updated += Number(row.updated ?? 0);
    totals.alreadyThere += Number(row.already_there ?? 0);
    totals.lines += Number(row.lines ?? 0);
    totals.itemsAdded += Number(row.items_added ?? 0);
    onProgress?.(Math.min(start + slice.length, bills.length), bills.length);
  }

  return totals;
}
