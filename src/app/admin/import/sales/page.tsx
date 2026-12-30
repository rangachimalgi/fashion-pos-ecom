"use client";

import { useState, type ChangeEvent } from "react";
import Link from "next/link";
import { FileSpreadsheet } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { formatInr } from "@/lib/formatOrder";
import {
  importLegacyBills,
  parseLegacySalesFile,
  type LegacyBill,
  type LegacyImportResult,
} from "@/lib/legacySalesImport";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function billTotal(bill: LegacyBill) {
  return bill.lines.reduce((sum, line) => sum + line.net, 0);
}

export default function ImportOldSalesPage() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [bills, setBills] = useState<LegacyBill[] | null>(null);
  const [lineCount, setLineCount] = useState(0);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setParsing(true);
    setError(null);
    setResult(null);
    setBills(null);
    setFileName(file.name);
    try {
      const parsed = await parseLegacySalesFile(file);
      setBills(parsed.bills);
      setLineCount(parsed.lineCount);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file");
    } finally {
      setParsing(false);
    }
  };

  const handleImport = async () => {
    if (!bills || bills.length === 0) return;
    setSaving(true);
    setError(null);
    setResult(null);
    setProgress(null);
    try {
      const saved: LegacyImportResult = await importLegacyBills(supabase, bills, (done, total) => {
        setProgress(`Saving bills ${done} of ${total}`);
      });
      const parts: string[] = [];
      if (saved.imported > 0) {
        parts.push(`Brought in ${saved.imported} bill${saved.imported === 1 ? "" : "s"}.`);
      }
      if (saved.updated > 0) {
        parts.push(
          `Rewrote ${saved.updated} bill${saved.updated === 1 ? "" : "s"} that ${saved.updated === 1 ? "was" : "were"} already in.`
        );
      }
      if (saved.imported === 0 && saved.updated === 0) {
        parts.push("No bills were saved.");
      }
      parts.push(`${saved.lines} line${saved.lines === 1 ? "" : "s"} written.`);
      if (saved.alreadyThere > 0) {
        parts.push(`${saved.alreadyThere} were already in, so they were left as they are.`);
      }
      if (saved.itemsAdded > 0) {
        parts.push(
          `${saved.itemsAdded} item code${saved.itemsAdded === 1 ? "" : "s"} were not in the shop, so they were added with zero stock.`
        );
      }
      setResult(parts.join(" "));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import these bills");
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  const preview = (bills ?? []).slice(0, 8);
  const first = bills?.[0]?.on;
  const last = bills?.[bills.length - 1]?.on;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-6">
      <div>
        <Link href="/admin/home" className="text-xs text-muted-foreground hover:text-foreground">
          Home
        </Link>
        <h2 className="mt-1 text-lg font-semibold tracking-tight">Import old sales</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Use the itemwise tax report from the previous software (Date, Doc no, Item code, Net
          amount). Each document becomes one past bill. Shelf stock is not changed, and the cash
          drawer is not changed. Import the stock list first so today’s barcodes match. A code that
          already sold out is added with quantity 0, only so the old bill can be saved. Quick-item
          codes such as A1 and A2 are kept, and sales returns stay negative. Importing the same
          file again rewrites bills that were already brought in.
        </p>
      </div>

      <label className="flex cursor-pointer items-center gap-3 self-start rounded-xl border border-dashed border-border bg-white px-4 py-3 text-sm hover:bg-muted/30">
        <FileSpreadsheet className="size-4 text-muted-foreground" />
        <span>{parsing ? "Reading…" : fileName ?? "Choose the tax report (PDF or Excel)"}</span>
        <input
          type="file"
          accept=".pdf,.xlsx,.xls,.csv"
          className="sr-only"
          disabled={parsing || saving}
          onChange={handleFile}
        />
      </label>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>
      ) : null}
      {result ? (
        <p className="rounded-xl border border-border bg-white px-3 py-2 text-sm">{result}</p>
      ) : null}

      {bills ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {bills.length} bills, {lineCount} lines
              {first && last ? ` · ${first} to ${last}` : ""}
            </p>
            <Button type="button" disabled={saving || bills.length === 0} onClick={handleImport}>
              {saving ? progress ?? "Saving…" : "Import bills"}
            </Button>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Doc</TableHead>
                  <TableHead>Pay</TableHead>
                  <TableHead className="text-right">Lines</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.map((bill) => (
                  <TableRow key={bill.key}>
                    <TableCell>{bill.on}</TableCell>
                    <TableCell>{bill.doc}</TableCell>
                    <TableCell>{bill.payment}</TableCell>
                    <TableCell className="text-right tabular-nums">{bill.lines.length}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInr(billTotal(bill))}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {bills.length > preview.length ? (
            <p className="text-xs text-muted-foreground">
              Showing the first {preview.length}. Import includes every bill in the file.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
