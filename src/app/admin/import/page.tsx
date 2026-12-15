"use client";

import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import Link from "next/link";
import { FileSpreadsheet } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { STORE_DEPARTMENTS, type StoreDepartment } from "@/lib/categories";
import { categoriesForDepartment, useStoreCategories } from "@/lib/storeCategories";
import {
  columnMapFromParsed,
  importInvoiceLines,
  linesFromParsed,
  parseInvoiceFile,
  suggestTypeColumn,
  type ImportColumnMap,
  type InvoiceLine,
  type ParsedInvoice,
} from "@/lib/invoiceImport";
import { cn } from "@/lib/utils";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export default function AdminImportPage() {
  const [parsed, setParsed] = useState<ParsedInvoice | null>(null);
  const [columns, setColumns] = useState<ImportColumnMap | null>(null);
  const [typeCol, setTypeCol] = useState(0);
  const [overrides, setOverrides] = useState<Record<number, string>>({});
  const [fileName, setFileName] = useState<string | null>(null);
  const [department, setDepartment] = useState<StoreDepartment>("Men");
  const [addStock, setAddStock] = useState(true);
  const [posOnly, setPosOnly] = useState(true);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  const categoryRows = useStoreCategories();
  const departmentCategories = categoriesForDepartment(department, categoryRows);

  const guessedLines = useMemo(() => {
    if (!parsed) return null;
    return linesFromParsed(parsed, typeCol, departmentCategories, columns ?? undefined);
  }, [parsed, typeCol, departmentCategories, columns]);

  const lines = useMemo(() => {
    if (!guessedLines) return null;
    return guessedLines.map((line) => {
      const override = overrides[line.row];
      if (!override) return line;
      const next: InvoiceLine = { ...line, category: override };
      if (next.error?.startsWith("Could not match a category")) {
        next.error = null;
      }
      return next;
    });
  }, [guessedLines, overrides]);

  const validCount = useMemo(
    () =>
      (lines ?? []).filter((line) => !line.error && (parsed?.kind === "stock" || line.category))
        .length,
    [lines, parsed?.kind]
  );
  const errorCount = (lines?.length ?? 0) - validCount;

  useEffect(() => {
    setOverrides({});
  }, [typeCol, department]);

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setParsing(true);
    setError(null);
    setResult(null);
    setParsed(null);
    setColumns(null);
    setOverrides({});
    setFileName(file.name);

    try {
      const next = await parseInvoiceFile(file);
      setParsed(next);
      setColumns(columnMapFromParsed(next));
      setTypeCol(suggestTypeColumn(next));
      setPosOnly(next.kind === "stock");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that file");
    } finally {
      setParsing(false);
    }
  };

  const handleImport = async () => {
    if (!lines?.length || saving) return;
    setSaving(true);
    setError(null);
    setResult(null);
    try {
      const summary = await importInvoiceLines(
        supabase,
        lines,
        parsed?.kind === "stock" ? null : department,
        addStock,
        {
          mode: parsed?.kind === "stock" ? "set" : "add",
          posOnly: parsed?.kind === "stock" ? posOnly : false,
        }
      );
      const costNote =
        summary.costsUpdated > 0
          ? ` Filled cost on ${summary.costsUpdated} item code(s).${
              summary.notInShop > 0
                ? ` ${summary.notInShop} code(s) are not in the shop yet, so import the sale-rate file first.`
                : ""
            }`
          : "";
      setResult(
        `Created ${summary.productsCreated} product(s), ${summary.variantsCreated} new barcode row(s), updated stock on ${summary.stockUpdated}, set category on ${summary.categoriesUpdated}. Skipped ${summary.skipped} row(s).` +
          costNote +
          (parsed?.kind === "stock" && summary.productsCreated > 0
            ? " Scanning the item code on the hang tag will find it."
            : "")
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 px-4 py-6 md:px-6">
      <p className="max-w-2xl text-sm text-muted-foreground">
        Upload a supplier invoice or the shop&apos;s current stock list as Excel, CSV, or
        PDF. Item code is saved as the barcode, so scanning the hang tag finds the piece.
        Selling price is SALERATE or MRP. Piece count is NO or Qty. If the next file uses
        different headings, point at the columns below before importing. PDFs must be text,
        not a photo.
      </p>

      <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Invoice file</label>
            <Input
              type="file"
              accept=".xlsx,.xls,.csv,.pdf,application/pdf,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              onChange={handleFile}
              disabled={parsing || saving}
            />
            {fileName ? (
              <p className="text-[11px] text-muted-foreground">{fileName}</p>
            ) : null}
          </div>
          {parsed?.kind === "stock" ? (
            <p className="max-w-xs pb-1 text-xs text-muted-foreground">
              No department. Men, Women, and Kids can be set later.
            </p>
          ) : (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Department</label>
              <select
                value={department}
                onChange={(event) => setDepartment(event.target.value as StoreDepartment)}
                className="flex h-8 min-w-32 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none"
              >
                {STORE_DEPARTMENTS.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </div>
          )}
          {parsed && parsed.kind !== "stock" ? (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                Type is in this column
              </label>
              <select
                value={typeCol}
                onChange={(event) => setTypeCol(Number(event.target.value))}
                className="flex h-8 min-w-44 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none"
              >
                {parsed.headers.map((header) => (
                  <option key={header.index} value={header.index}>
                    {header.label}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <Button
            type="button"
            disabled={!validCount || saving || parsing}
            onClick={handleImport}
            className="gap-1.5"
          >
            <FileSpreadsheet className="size-3.5" />
            {saving ? "Importing…" : validCount ? `Import ${validCount}` : "Import"}
          </Button>
        </div>
        {parsed && columns ? (
          <div className="flex flex-col gap-3 border-t border-border/70 pt-3 sm:flex-row sm:flex-wrap sm:items-end">
            <ColumnSelect
              label="Barcode"
              value={columns.eanCol}
              headers={parsed.headers}
              onChange={(eanCol) => setColumns({ ...columns, eanCol })}
            />
            <ColumnSelect
              label="Name"
              value={columns.nameCol}
              headers={parsed.headers}
              onChange={(nameCol) => setColumns({ ...columns, nameCol })}
            />
            <ColumnSelect
              label="Selling price"
              value={columns.mrpCol}
              headers={parsed.headers}
              onChange={(mrpCol) => setColumns({ ...columns, mrpCol })}
            />
            <ColumnSelect
              label="Quantity"
              value={columns.qtyCol}
              headers={parsed.headers}
              onChange={(qtyCol) => setColumns({ ...columns, qtyCol })}
            />
            <ColumnSelect
              label="Cost"
              value={columns.rateCol}
              headers={parsed.headers}
              onChange={(rateCol) => setColumns({ ...columns, rateCol })}
            />
          </div>
        ) : null}
        {parsed?.kind === "stock" && columns && columns.mrpCol < 0 && columns.rateCol >= 0 ? (
          <p className="text-sm text-muted-foreground">
            This file has the cost, not the selling price. It fills cost onto item codes
            already saved from the sale-rate list. The tag price and the quantity stay as
            they are. Import the sale-rate file first.
          </p>
        ) : null}
        <label className="flex items-start gap-2 text-sm text-muted-foreground">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={addStock}
            onChange={(event) => setAddStock(event.target.checked)}
          />
          <span>
            {parsed?.kind === "stock" ? (
              <>
                Set stock to these quantities.{" "}
                <span className="text-foreground">
                  A current stock list replaces the count. Uncheck this if the pieces are
                  already in stock and you only want missing codes added.
                </span>
              </>
            ) : (
              <>
                Add quantities to stock.{" "}
                <span className="text-foreground">
                  Uncheck this if you are re-uploading the same sheet only to fix Tshirts →
                  the right type. Leave it checked for a new delivery.
                </span>
              </>
            )}
          </span>
        </label>
        {parsed?.kind === "stock" ? (
          <label className="flex items-start gap-2 text-sm text-muted-foreground">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={posOnly}
              onChange={(event) => setPosOnly(event.target.checked)}
            />
            <span>
              Keep off the online shop.{" "}
              <span className="text-foreground">
                Billing can still scan them. Open a product later and choose Show in online
                shop when it is ready.
              </span>
            </span>
          </label>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive whitespace-pre-wrap">
          {error}
        </div>
      ) : null}
      {result ? (
        <div className="rounded-xl border border-border bg-muted/40 px-4 py-3 text-sm">
          {result}{" "}
          <Link href="/admin" className={cn(buttonVariants({ variant: "link" }), "h-auto p-0")}>
            Open catalog
          </Link>
        </div>
      ) : null}

      {parsing ? (
        <p className="text-sm text-muted-foreground">Reading sheet…</p>
      ) : null}

      {lines ? (
        <div className="overflow-hidden rounded-xl border border-border/80 bg-white shadow-sm">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-11 pl-4 text-xs text-muted-foreground">Row</TableHead>
                <TableHead className="h-11 text-xs text-muted-foreground">EAN</TableHead>
                <TableHead className="h-11 text-xs text-muted-foreground">Product</TableHead>
                <TableHead className="h-11 text-xs text-muted-foreground">Code</TableHead>
                <TableHead className="h-11 text-xs text-muted-foreground">Category</TableHead>
                <TableHead className="h-11 text-xs text-muted-foreground">Size</TableHead>
                <TableHead className="h-11 text-xs text-muted-foreground">Qty</TableHead>
                <TableHead className="h-11 text-xs text-muted-foreground">Cost</TableHead>
                <TableHead className="h-11 pr-4 text-xs text-muted-foreground">MRP</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {lines.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={9} className="py-10 text-center text-sm text-muted-foreground">
                    No product rows in that file.
                  </TableCell>
                </TableRow>
              ) : (
                lines.slice(0, 200).map((line) => (
                  <TableRow key={`${line.row}-${line.ean}`}>
                    <TableCell className="pl-4 text-xs text-muted-foreground">{line.row}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {line.ean || "—"}
                      {line.generatedEan ? (
                        <span className="ml-1 text-[10px] text-muted-foreground">(generated)</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="text-sm">
                      <p>{line.name || "—"}</p>
                      {line.error ? (
                        <p className="text-xs text-destructive">{line.error}</p>
                      ) : (
                        <p className="text-xs text-muted-foreground">
                          {line.brand}
                          {line.color ? ` · ${line.color}` : ""}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{line.style_code || "—"}</TableCell>
                    <TableCell>
                      {parsed?.kind === "stock" ? (
                        <span className="text-xs text-muted-foreground">Later</span>
                      ) : (
                        <select
                          value={line.category ?? ""}
                          onChange={(event) =>
                            setOverrides((current) => ({
                              ...current,
                              [line.row]: event.target.value,
                            }))
                          }
                          className={cn(
                            "flex h-8 w-full min-w-28 rounded-lg border bg-transparent px-2 text-xs outline-none",
                            line.category ? "border-input" : "border-destructive/40"
                          )}
                        >
                          <option value="">Pick…</option>
                          {line.category &&
                          !departmentCategories.some((entry) => entry.id === line.category) ? (
                            <option value={line.category}>{line.category}</option>
                          ) : null}
                          {departmentCategories.map((entry) => (
                            <option key={entry.id} value={entry.id}>
                              {entry.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">{line.size || "—"}</TableCell>
                    <TableCell className="text-sm">{line.qty}</TableCell>
                    <TableCell className="text-sm">
                      {line.cost ? `₹${line.cost}` : "—"}
                    </TableCell>
                    <TableCell className="pr-4 text-sm">
                      {line.mrp ? `₹${line.mrp}` : "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          {lines.length > 200 ? (
            <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
              Showing the first 200 of {lines.length} rows. Import still includes all of them.
            </p>
          ) : null}
          {errorCount > 0 ? (
            <p className="border-t border-border px-4 py-2 text-xs text-muted-foreground">
              {errorCount} row(s) skipped until the barcode, selling price, or category is fixed.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function ColumnSelect({
  label,
  value,
  headers,
  onChange,
}: {
  label: string;
  value: number;
  headers: { index: number; label: string }[];
  onChange: (index: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground">{label}</label>
      <select
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="flex h-8 min-w-36 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none"
      >
        <option value={-1}>Not in this file</option>
        {headers.map((header) => (
          <option key={header.index} value={header.index}>
            {header.label}
          </option>
        ))}
      </select>
    </div>
  );
}
