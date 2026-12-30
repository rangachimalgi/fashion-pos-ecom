"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, FileSpreadsheet, Plus, Search } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { listPurchases, type PurchaseSummary } from "@/lib/purchases";
import { listLegacyPurchaseBills, purchaseDetailHref } from "@/lib/legacyPurchaseImport";
import { periodLabel } from "@/lib/salesReport";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

function inr(value: number) {
  return `₹${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

type ListedPurchase = PurchaseSummary & { legacy?: boolean };

export default function PurchasesPage() {
  const router = useRouter();
  const [purchases, setPurchases] = useState<ListedPurchase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      listPurchases(supabase),
      listLegacyPurchaseBills(supabase).catch(() => []),
    ])
      .then(([live, legacy]) => {
        if (cancelled) return;
        const oldBills: ListedPurchase[] = legacy.map((bill) => ({
          id: bill.id,
          entry_no: Number(bill.doc) || 0,
          entry_date: bill.date,
          supplier_name: bill.supplier,
          supplier_invoice_no: bill.invoiceNo || null,
          supplier_invoice_date: null,
          total_pieces: bill.pieces,
          net_invoice: bill.value,
          declared_total: null,
          legacy: true,
        }));
        const merged = [...live, ...oldBills].sort((a, b) => {
          if (a.entry_date !== b.entry_date) return a.entry_date < b.entry_date ? 1 : -1;
          return b.entry_no - a.entry_no;
        });
        setPurchases(merged);
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Could not load purchases");
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return purchases;
    return purchases.filter((purchase) =>
      [purchase.supplier_name, purchase.supplier_invoice_no, String(purchase.entry_no)]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [purchases, query]);

  const totals = useMemo(
    () =>
      shown.reduce(
        (sum, purchase) => ({
          pieces: sum.pieces + purchase.total_pieces,
          amount: sum.amount + purchase.net_invoice,
        }),
        { pieces: 0, amount: 0 }
      ),
    [shown]
  );

  return (
    <div className="px-4 py-6 md:px-6">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <p className="max-w-xl text-sm text-muted-foreground">
          Every supplier bill you enter, plus bills brought in from the old purchase report. Saving a
          new purchase creates the products and sizes and adds the stock. Old-report bills do not
          change stock.
        </p>
        <div className="relative ml-auto">
          <Search className="absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Supplier, invoice no, entry no"
            className="h-9 w-64 bg-white pl-8"
          />
        </div>
        <Link
          href="/admin/import"
          className={cn(buttonVariants({ variant: "outline" }), "gap-1.5 bg-white")}
        >
          <FileSpreadsheet className="size-4" />
          Import
        </Link>
        <Link href="/admin/purchases/new" className={cn(buttonVariants(), "gap-1.5")}>
          <Plus className="size-4" />
          New purchase
        </Link>
      </div>

      {error ? (
        <p className="mb-4 rounded-xl border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm whitespace-pre-wrap text-destructive">
          {error}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Entry no.</TableHead>
              <TableHead>Date</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Supplier invoice</TableHead>
              <TableHead className="text-right">Pieces</TableHead>
              <TableHead className="text-right">Net invoice</TableHead>
              <TableHead className="w-8" aria-hidden />
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                  Loading…
                </TableCell>
              </TableRow>
            ) : shown.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                  {purchases.length === 0 ? "No purchases yet." : "Nothing matches your search."}
                </TableCell>
              </TableRow>
            ) : (
              shown.map((purchase) => {
                const href = purchaseDetailHref(purchase.id);
                return (
                  <TableRow
                    key={purchase.id}
                    tabIndex={0}
                    onClick={() => router.push(href)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") router.push(href);
                    }}
                    className="group cursor-pointer outline-none transition-colors hover:bg-muted/40 focus-visible:bg-muted/40"
                  >
                    <TableCell className="font-medium">
                      <Link
                        href={href}
                        onClick={(event) => event.stopPropagation()}
                        className="hover:underline"
                      >
                        #{purchase.entry_no}
                      </Link>
                      {purchase.legacy ? (
                        <span className="ml-2 text-[11px] font-normal text-muted-foreground">Old</span>
                      ) : null}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{periodLabel(purchase.entry_date, "day")}</TableCell>
                    <TableCell>{purchase.supplier_name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {purchase.supplier_invoice_no || "—"}
                      {purchase.supplier_invoice_date
                        ? ` · ${periodLabel(purchase.supplier_invoice_date, "day")}`
                        : ""}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{purchase.total_pieces}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {inr(purchase.net_invoice)}
                    </TableCell>
                    <TableCell className="pr-3 text-right">
                      <ChevronRight className="inline size-4 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
          {!loading && shown.length > 0 ? (
            <TableFooter>
              <TableRow>
                <TableCell colSpan={4} className="font-semibold">
                  Total ({shown.length} purchase{shown.length === 1 ? "" : "s"})
                </TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{totals.pieces}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{inr(totals.amount)}</TableCell>
                <TableCell />
              </TableRow>
            </TableFooter>
          ) : null}
        </Table>
      </div>
    </div>
  );
}
