"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { FileSpreadsheet } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { formatInr } from "@/lib/formatOrder";
import {
  importLegacyGst,
  listLegacyGstImports,
  parseLegacyGstFile,
  type LegacyGstImportInfo,
  type LegacyGstRow,
} from "@/lib/legacyGstImport";
import { presetRange, rangeLabel } from "@/lib/salesReport";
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

function rowNet(rows: LegacyGstRow[]) {
  return rows.reduce((sum, row) => sum + row.net, 0);
}

export default function ImportOldGstPage() {
  const lastMonth = presetRange("lastMonth");
  const [from, setFrom] = useState(lastMonth.from);
  const [to, setTo] = useState(lastMonth.to);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<LegacyGstRow[] | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [saved, setSaved] = useState<LegacyGstImportInfo[]>([]);

  const rangeInvalid = Boolean(from && to && from > to);

  const refreshSaved = () => {
    listLegacyGstImports(supabase)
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
    setRows(null);
    setFileName(file.name);
    try {
      const parsed = await parseLegacyGstFile(file);
      setRows(parsed.rows);
      if (parsed.from) setFrom(parsed.from);
      if (parsed.to) setTo(parsed.to);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file");
    } finally {
      setParsing(false);
    }
  };

  const handleImport = async () => {
    if (!rows || rows.length === 0 || !from || !to || rangeInvalid) return;
    setSaving(true);
    setError(null);
    setResult(null);
    try {
      const savedResult = await importLegacyGst(supabase, from, to, rows);
      const span = rangeLabel(savedResult.from, savedResult.to);
      setResult(
        savedResult.replaced
          ? `Replaced the GST report for ${span} with ${savedResult.saved} HSN row${savedResult.saved === 1 ? "" : "s"}.`
          : `Saved ${savedResult.saved} HSN row${savedResult.saved === 1 ? "" : "s"} for ${span}. Open the GST report for those dates to see them.`
      );
      refreshSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not import this GST report");
    } finally {
      setSaving(false);
    }
  };

  const preview = (rows ?? []).slice(0, 10);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-6">
      <div>
        <Link href="/admin/home" className="text-xs text-muted-foreground hover:text-foreground">
          Home
        </Link>
        <h2 className="mt-1 text-lg font-semibold tracking-tight">Import old GST</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Use the HSN summary from the previous software (HSN, quantity, total value, item discount,
          net value, taxable value). Set From and To to the same dates as that report, usually one
          month. Importing the same dates again replaces that period. Stock and the cash drawer are
          not changed. The GST report uses this file for those dates, so old bills are not counted
          twice.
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
        <span>{parsing ? "Reading…" : fileName ?? "Choose the HSN summary (PDF or Excel)"}</span>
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
          <Link href="/admin/reports/gst" className="underline underline-offset-2">
            Open GST report
          </Link>
        </p>
      ) : null}

      {rows ? (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {rows.length} HSN row{rows.length === 1 ? "" : "s"} · net {formatInr(rowNet(rows))}
              {from && to ? ` · ${rangeLabel(from, to)}` : ""}
            </p>
            <Button
              type="button"
              disabled={saving || rows.length === 0 || !from || !to || rangeInvalid}
              onClick={handleImport}
            >
              {saving ? "Saving…" : "Import GST report"}
            </Button>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-white">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>HSN</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Total value</TableHead>
                  <TableHead className="text-right">Item disc</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                  <TableHead className="text-right">Taxable</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {preview.map((row) => (
                  <TableRow key={row.hsn || "none"}>
                    <TableCell>{row.hsn || "(no HSN)"}</TableCell>
                    <TableCell className="text-right tabular-nums">{row.pieces}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInr(row.totalValue)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInr(row.itemDisc)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInr(row.net)}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInr(row.taxable)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {rows.length > preview.length ? (
            <p className="text-xs text-muted-foreground">
              Showing the first {preview.length}. Import includes every HSN row in the file.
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
                  <TableHead className="text-right">HSN rows</TableHead>
                  <TableHead className="text-right">Net</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {saved.map((item) => (
                  <TableRow key={`${item.from}:${item.to}`}>
                    <TableCell>{rangeLabel(item.from, item.to)}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.hsnCount}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatInr(item.net)}</TableCell>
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
