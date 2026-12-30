"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { listAdminOrders } from "@/lib/adminOrders";
import { addDays } from "@/lib/salesReport";
import type { AdminOrder, OrderSource } from "@/types/order";
import { OrdersList, type OrdersListFocus } from "@/components/admin/orders/OrdersList";

type Loaded = { key: number; orders: AdminOrder[]; error: string | null };

function parseSource(value: string | null): OrderSource | "all" {
  if (value === "POS" || value === "ONLINE") return value;
  return "all";
}

/** Midnight at the start of a shop day, as an ISO timestamp. */
function shopDayStart(ymd: string) {
  return new Date(`${ymd}T00:00:00+05:30`).toISOString();
}

function OrdersPageInner() {
  const searchParams = useSearchParams();
  const [reloadKey, setReloadKey] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  const focus = useMemo<OrdersListFocus>(() => {
    const from = searchParams.get("from");
    const to = searchParams.get("to") || from;
    const day = searchParams.get("day");
    return {
      from: day || from,
      to: day || to,
      source: parseSource(searchParams.get("source")),
      fromReport: searchParams.get("fromReport") === "1",
    };
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    const from = focus.from && /^\d{4}-\d{2}-\d{2}$/.test(focus.from) ? shopDayStart(focus.from) : undefined;
    const to =
      focus.to && /^\d{4}-\d{2}-\d{2}$/.test(focus.to) ? shopDayStart(addDays(focus.to, 1)) : undefined;
    const source = focus.source === "POS" || focus.source === "ONLINE" ? focus.source : undefined;
    listAdminOrders(supabase, { from, to, source })
      .then((orders) => {
        if (!cancelled) setLoaded({ key: reloadKey, orders, error: null });
      })
      .catch((err) => {
        console.error(err);
        if (cancelled) return;
        setLoaded({
          key: reloadKey,
          orders: [],
          error: err instanceof Error ? err.message : "Failed to load orders",
        });
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey, focus.from, focus.to, focus.source]);

  return (
    <OrdersList
      orders={loaded?.orders ?? []}
      loading={loaded?.key !== reloadKey}
      error={loaded?.error ?? null}
      onRefresh={() => setReloadKey((key) => key + 1)}
      focus={focus}
    />
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-6">
          <div className="h-9 w-72 animate-pulse rounded-lg bg-muted" />
          <div className="h-64 animate-pulse rounded-xl bg-muted/60" />
        </div>
      }
    >
      <OrdersPageInner />
    </Suspense>
  );
}
