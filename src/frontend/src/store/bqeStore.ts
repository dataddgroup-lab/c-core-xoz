// ─────────────────────────────────────────────────────────────────────────────
// BQE Store — Isolated localStorage-backed state for BQE Scenario Importer
// DO NOT import from or modify appStore.ts
// ─────────────────────────────────────────────────────────────────────────────

import type {
  BQEDataMart,
  BQEImportResult,
  BQEScenario,
} from "@/pages/bqe/bqeTypes";
import { useCallback, useEffect, useState } from "react";

// ── Storage key constants ─────────────────────────────────────────────────────

export const BQE_STORE_KEYS = {
  dataMart: "bqe_data_mart",
  scenarios: "bqe_scenarios",
  rollbackSnapshot: "bqe_rollback_snapshot",
  importHistory: "bqe_import_history",
} as const;

// ── Generic localStorage helpers ──────────────────────────────────────────────

function readLS<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLS<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota exceeded or private browsing — silently ignore
  }
}

function removeLS(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

// ── useBQEDataMart ────────────────────────────────────────────────────────────

export function useBQEDataMart(): {
  mart: BQEDataMart | null;
  setMart: (mart: BQEDataMart) => void;
  clearMart: () => void;
} {
  const [mart, setMartState] = useState<BQEDataMart | null>(() =>
    readLS<BQEDataMart | null>(BQE_STORE_KEYS.dataMart, null),
  );

  const setMart = useCallback((newMart: BQEDataMart) => {
    setMartState(newMart);
    writeLS(BQE_STORE_KEYS.dataMart, newMart);
  }, []);

  const clearMart = useCallback(() => {
    setMartState(null);
    removeLS(BQE_STORE_KEYS.dataMart);
  }, []);

  // Sync if storage was changed externally (e.g. another tab)
  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === BQE_STORE_KEYS.dataMart) {
        setMartState(
          e.newValue ? (JSON.parse(e.newValue) as BQEDataMart) : null,
        );
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return { mart, setMart, clearMart };
}

// ── useBQEScenarios ───────────────────────────────────────────────────────────

export function useBQEScenarios(): {
  scenarios: BQEScenario[];
  addScenario: (scenario: BQEScenario) => void;
  updateScenario: (id: string, patch: Partial<BQEScenario>) => void;
  deleteScenario: (id: string) => void;
  getScenario: (id: string) => BQEScenario | undefined;
} {
  const [scenarios, setScenariosState] = useState<BQEScenario[]>(() =>
    readLS<BQEScenario[]>(BQE_STORE_KEYS.scenarios, []),
  );

  const persist = useCallback((next: BQEScenario[]) => {
    setScenariosState(next);
    writeLS(BQE_STORE_KEYS.scenarios, next);
  }, []);

  const addScenario = useCallback(
    (scenario: BQEScenario) => {
      persist([...scenarios, scenario]);
    },
    [scenarios, persist],
  );

  const updateScenario = useCallback(
    (id: string, patch: Partial<BQEScenario>) => {
      persist(
        scenarios.map((s) =>
          s.id === id
            ? { ...s, ...patch, updatedAt: new Date().toISOString() }
            : s,
        ),
      );
    },
    [scenarios, persist],
  );

  const deleteScenario = useCallback(
    (id: string) => {
      persist(scenarios.filter((s) => s.id !== id));
    },
    [scenarios, persist],
  );

  const getScenario = useCallback(
    (id: string) => scenarios.find((s) => s.id === id),
    [scenarios],
  );

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === BQE_STORE_KEYS.scenarios) {
        setScenariosState(
          e.newValue ? (JSON.parse(e.newValue) as BQEScenario[]) : [],
        );
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return {
    scenarios,
    addScenario,
    updateScenario,
    deleteScenario,
    getScenario,
  };
}

// ── useBQEImportHistory ───────────────────────────────────────────────────────

export function useBQEImportHistory(): {
  history: BQEImportResult[];
  addImportResult: (result: BQEImportResult) => void;
  clearHistory: () => void;
} {
  const [history, setHistoryState] = useState<BQEImportResult[]>(() =>
    readLS<BQEImportResult[]>(BQE_STORE_KEYS.importHistory, []),
  );

  const addImportResult = useCallback(
    (result: BQEImportResult) => {
      const next = [result, ...history].slice(0, 50); // keep last 50
      setHistoryState(next);
      writeLS(BQE_STORE_KEYS.importHistory, next);
    },
    [history],
  );

  const clearHistory = useCallback(() => {
    setHistoryState([]);
    removeLS(BQE_STORE_KEYS.importHistory);
  }, []);

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === BQE_STORE_KEYS.importHistory) {
        setHistoryState(
          e.newValue ? (JSON.parse(e.newValue) as BQEImportResult[]) : [],
        );
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return { history, addImportResult, clearHistory };
}

// ── useBQERollback ────────────────────────────────────────────────────────────

export function useBQERollback(): {
  snapshot: BQEDataMart | null;
  saveSnapshot: (mart: BQEDataMart) => void;
  restoreSnapshot: () => BQEDataMart | null;
  clearSnapshot: () => void;
} {
  const [snapshot, setSnapshotState] = useState<BQEDataMart | null>(() =>
    readLS<BQEDataMart | null>(BQE_STORE_KEYS.rollbackSnapshot, null),
  );

  const saveSnapshot = useCallback((mart: BQEDataMart) => {
    setSnapshotState(mart);
    writeLS(BQE_STORE_KEYS.rollbackSnapshot, mart);
  }, []);

  const restoreSnapshot = useCallback((): BQEDataMart | null => {
    const stored = readLS<BQEDataMart | null>(
      BQE_STORE_KEYS.rollbackSnapshot,
      null,
    );
    return stored;
  }, []);

  const clearSnapshot = useCallback(() => {
    setSnapshotState(null);
    removeLS(BQE_STORE_KEYS.rollbackSnapshot);
  }, []);

  useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key === BQE_STORE_KEYS.rollbackSnapshot) {
        setSnapshotState(
          e.newValue ? (JSON.parse(e.newValue) as BQEDataMart) : null,
        );
      }
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  return { snapshot, saveSnapshot, restoreSnapshot, clearSnapshot };
}
