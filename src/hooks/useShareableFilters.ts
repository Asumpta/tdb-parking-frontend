import { useCallback, useEffect, useRef, useState } from "react";

export interface ParkingFilters {
  groundId: string;
  date: string;
}

function localDate(offset = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function supportedDate(value: string | null): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return localDate();
  const parsed = new Date(`${value}T12:00:00`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return localDate();
  return value >= localDate() && value <= localDate(6) ? value : localDate();
}

function readFilters(defaultGroundId = ""): ParkingFilters {
  const params = new URLSearchParams(window.location.search);
  return {
    groundId: params.get("ground") || defaultGroundId,
    date: supportedDate(params.get("date")),
  };
}

function writeFilters(filters: ParkingFilters, replace: boolean): void {
  const url = new URL(window.location.href);
  url.searchParams.set("ground", filters.groundId);
  url.searchParams.set("date", filters.date);
  const nextUrl = `${url.pathname}${url.search}${url.hash}`;
  if (replace) window.history.replaceState({}, "", nextUrl);
  else window.history.pushState({}, "", nextUrl);
}

export function useShareableFilters(defaultGroundId = "") {
  const [filters, setFilters] = useState(() => readFilters(defaultGroundId));
  const filtersRef = useRef(filters);

  useEffect(() => {
    function onPopState() {
      const next = readFilters(defaultGroundId);
      filtersRef.current = next;
      setFilters(next);
    }

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [defaultGroundId]);

  useEffect(() => {
    if (!filters.groundId && defaultGroundId) {
      const next = { ...filters, groundId: defaultGroundId };
      filtersRef.current = next;
      setFilters(next);
      if (new URLSearchParams(window.location.search).has("date")) writeFilters(next, true);
    }
  }, [defaultGroundId, filters]);

  const updateGround = useCallback((groundId: string, replace = false) => {
    const current = filtersRef.current;
    if (current.groundId === groundId) return;
    const next = { ...current, groundId };
    filtersRef.current = next;
    setFilters(next);
    writeFilters(next, replace);
  }, []);

  const updateDate = useCallback((date: string) => {
    const current = filtersRef.current;
    if (current.date === date) return;
    const next = { ...current, date };
    filtersRef.current = next;
    setFilters(next);
    writeFilters(next, false);
  }, []);

  const ensureGround = useCallback((groundIds: string[], fallbackGroundId: string) => {
    const current = filtersRef.current;
    if (groundIds.includes(current.groundId) || !fallbackGroundId) return;
    const next = { ...current, groundId: fallbackGroundId };
    filtersRef.current = next;
    setFilters(next);
    writeFilters(next, true);
  }, []);

  return {
    groundId: filters.groundId,
    date: filters.date,
    updateGround,
    updateDate,
    ensureGround,
  };
}
