import { useCallback, useEffect, useMemo, useState } from "react";
import type { TableSort } from "@/bindings.gen.ts";
import type { DataRow } from "@/components/data-grid/types.ts";
import { loadTable, type TablePage } from "@/features/table/api.ts";
import { toDataRows } from "@/features/table/table-rows.ts";
import { errorMessage } from "@/lib/error-message.ts";

export type TableRequest = {
  columns: string[] | null;
  filter: string;
  sort: TableSort[];
  limit: number;
  offset: number;
};

export type TableData = {
  request: TableRequest;
  page: TablePage | null;
  columns: readonly string[];
  rows: readonly DataRow[];
  error: string | null;
  loading: boolean;
  milliseconds: number | null;
  run: (changes: Partial<TableRequest>) => void;
  reload: () => void;
};

type Loaded = {
  request: TableRequest;
  page: TablePage | null;
  columns: readonly string[];
  rows: readonly DataRow[];
  error: string | null;
  milliseconds: number | null;
};

const noColumns: readonly string[] = [];
const noRows: readonly DataRow[] = [];

export function useTableData(
  connectionId: string,
  table: string,
  { limit, filter }: Pick<TableRequest, "limit" | "filter">,
  enabled: boolean,
): TableData {
  const [request, setRequest] = useState<TableRequest>({
    columns: null,
    filter,
    sort: [],
    limit,
    offset: 0,
  });
  const [loaded, setLoaded] = useState<Loaded | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let active = true;
    const started = performance.now();

    loadTable(connectionId, table, request).then(
      (page) => {
        if (active) {
          const columns = request.columns ?? page.columns.map(({ name }) => name);
          setLoaded({
            request,
            page,
            columns,
            rows: toDataRows(page.rows, columns),
            error: null,
            milliseconds: Math.round(performance.now() - started),
          });
        }
      },
      (error: unknown) => {
        if (active) {
          setLoaded((current) => ({
            request,
            page: current?.page ?? null,
            columns: current?.columns ?? noColumns,
            rows: current?.rows ?? noRows,
            error: errorMessage(error),
            milliseconds: null,
          }));
        }
      },
    );

    return () => {
      active = false;
    };
  }, [connectionId, table, request, enabled]);

  const run = useCallback((changes: Partial<TableRequest>) => {
    setRequest((current) => ({ ...current, ...changes }));
  }, []);

  const reload = useCallback(() => {
    setRequest((current) => ({ ...current }));
  }, []);

  return useMemo(
    () => ({
      request,
      page: loaded?.page ?? null,
      columns: loaded?.columns ?? noColumns,
      rows: loaded?.rows ?? noRows,
      error: loaded?.error ?? null,
      loading: enabled && loaded?.request !== request,
      milliseconds: loaded?.milliseconds ?? null,
      run,
      reload,
    }),
    [request, loaded, enabled, run, reload],
  );
}
