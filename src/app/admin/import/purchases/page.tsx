"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { FileSpreadsheet } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { formatInr } from "@/lib/formatOrder";
import {
  importLegacyPurchases,
  listLegacyPurchaseImports,
  parseLegacyPurchaseFile,
  type LegacyPurchaseImportInfo,
  type LegacyPurchaseLine,
} from "@/lib/legacyPurchaseImport";
import { rangeLabel } from "@/lib/salesReport";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

function lineValue(lines: LegacyPurchaseLine[]) {
  return lines.reduce((sum, line) => sum + line.value, 0);
}

export default function ImportOldPurchasesPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [fileName, setFileName] = useState<string | null>(null);
  const [lines, setLines] = useState<LegacyPurchaseLine[] | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [saved, setSaved] = useState<LegacyPurchaseImportInfo[]>([]);

  const rangeInvalid = Boolean(from && to && from > to);

  const refreshSaved = () => {
    listLegacyPurchaseImports(supabase)
      .then(setSaved)
      .catch(() => setSaved([]));
  };

  useEffect(() => {
    refreshSaved();
  }, []);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setParsing(true);
    setError(null);
    setResult(null);
    setLines(null);
    setFileName(file.name);
    try {
      const parsed = await parseLegacyPurchaseFile(file);
      setLines(parsed.lines);
      if (parsed.from) setFrom(parsed.from);
      if (parsed.to) setTo(parsed.to);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file");
    } finally {
      setParsing(false);
    }
  };

  const handleImport = async () => {
    if (!lines || lines.length === 0 || !from || !to || rangeInvalid) return;
    setSaving(true);
    setError(null);
    setResult(null);
    try {
      const savedResult = await importLegacyPurchases(supabase, from, to, lines);
      const span = rangeLabel(savedResult.from, savedResult.to);
      setResult(
        savedResult.replaced
          ? `Replaced the purchase report for ${span} with ${savedResult.saved} row${savedResult.saved === 1 ? "" : "s"}.`
          : `Saved ${savedResult.saved} row${savedResult.saved === 1 ? "" : "s"} for ${span}. Open the Purchases report for those dates to see them.`
      );
      refreshSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import this purchase report");
    } finally {
      setSaving(false);
    }
  };

  const preview = (lines ?? []).slice(0, 10);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-6">
      <div>
        <Link href="/admin/home" className="text-xs text-muted-foreground hover:text-foreground">
          Home
        </Link>
        <h2 className="mt-1 text-lg font-semibold tracking-tight">Import old purchases</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Use the purchase report from the previous software (Date, Doc no, Supplier, Item, Qty,
          Mtrs, ITEMVAL). Catalog import already brought the stock in, so this file only fills the
          Purchases report. Stock is not changed. Importing the same dates again replaces that
          period.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          From
          <Input
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
            className="h-8 w-40"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          To
          <Input
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
            className="h-8 w-40"
          />
        </label>
      </div>
      {rangeInvalid ? (
        <p className="text-sm text-destructive">The start date is after the end date.</p>
      ) : null}

      <label className="flex cursor-pointer items-center gap-3 self-start rounded-xl border border-dashed border-border bg-white px-4 py-3 text-sm hover:bg-muted/30">
        <FileSpreadsheet className="size-4 text-muted-foreground" />
        <span>{parsing ? "Reading…" : fileName ?? "Choose the purchase report (PDF or Excel)"}</span>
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
        <p className="rounded-xl border border-border bg-white px-3 py-2 text-sm">
          {result}{" "}
          <Link href="/admin/reports/purchases" className="underline underline-offset-2">
            Open Purchases report
          </Link>
        </p>
      ) : null}

      {lines ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {lines.length} row{lines.length === 1 ? "" : "s"} · {formatInr(lineValue(lines))}
              {from && to ? ` · ${rangeLabel(from, to)}` : ""}
            </p>
            <Button
              type="button"
              disabled={saving || lines.length === 0 || !from || !to || rangeInvalid}
              onClick={handleImport}
            >
              {saving ? "Saving…" : "Import purchase report"}
            </Button>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Doc</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Mtrs</TableHead>
                  <TableHead className="text-right">ITEMVAL</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.map((row, index) => (
                  <TableRow key={`${row.date}:${row.doc}:${row.item}:${index}`}>
                    <TableCell>{row.date}</TableCell>
                    <TableCell>{row.doc}</TableCell>
                    <TableCell>{row.supplier}</TableCell>
                    <TableCell>{row.item}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.qty}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.mtrs || "—"}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInr(row.value)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {lines.length > preview.length ? (
            <p className="text-xs text-muted-foreground">
              Showing the first {preview.length}. Import includes every row in the file.
            </p>
          ) : null}
        </div>
      ) : null}

      {saved.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold">Already brought in</h3>
          <div className="overflow-hidden rounded-xl border border-border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Period</TableHead>
                  <TableHead className="text-right">Rows</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">ITEMVAL</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {saved.map((item) => (
                  <TableRow key={`${item.from}:${item.to}`}>
                    <TableCell>{rangeLabel(item.from, item.to)}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.lineCount}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.qty}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInr(item.value)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
