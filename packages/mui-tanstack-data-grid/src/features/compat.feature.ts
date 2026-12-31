/**
 * Small v8-compatibility layer for the grid's own code (TanStack Table v9).
 *
 * v9 keeps state in store atoms (`table.atoms.<key>`, `table.store.state`) and has no
 * `table.getState()`. The grid reads the whole state in many places, so this feature adds
 * `getState()` back as a snapshot of the store, with column pinning mapped back to 1.x's
 * `left` / `right` (v9 says `start` / `end`). It also carries the grid's column options
 * (`type`, `align`, `valueGetter`, …) in the ColumnDef type map (see types/column.types.ts).
 */
import type { RefObject } from 'react';
import type { RowData, TableFeature, TableFeatures, TableState_All } from '@tanstack/react-table';

export interface CompatOptions {
    /** Whether `select` filters may list the data's distinct values (all data is local). */
    gridFacets?: boolean;
    /** Columns hidden only because the grid is too narrow (`minGridWidth`). */
    gridRoomHidden?: string[];
    /** The grid's scroll box, for parts drawn outside the grid. */
    gridContainer?: RefObject<HTMLElement | null>;
}

/** The state as the grid sees it: column pinning in 1.x's `left` / `right` terms. */
export type GridStateSnapshot = Omit<TableState_All, 'columnPinning'> & {
    columnPinning?: { left?: string[]; right?: string[] };
} & Record<string, any>;

export interface CompatInstance {
    /** A snapshot of every state slice (v8's `table.getState()`), pinning as left / right. */
    getState: () => GridStateSnapshot;
}

declare module '@tanstack/react-table' {
    interface Plugins {
        gridCompatFeature: TableFeature;
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface TableOptions_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
        gridCompatFeature: CompatOptions;
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface Table_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
        gridCompatFeature: CompatInstance;
    }
}

export const gridCompatFeature: TableFeature = {
    constructTableAPIs: (table: any) => {
        // Cached per store snapshot, so repeated reads return the same objects (memo deps).
        // The mapped pinning is cached by the raw pinning object too: a new snapshot (any slice
        // changed) must not hand out a new `columnPinning` — rows memoise on it.
        let lastRaw: any;
        let lastMapped: GridStateSnapshot;
        let lastPinRaw: any;
        let lastPinMapped: { left: string[]; right: string[] } | undefined;
        table.getState = (): GridStateSnapshot => {
            const raw = table.store.state;
            if (raw !== lastRaw) {
                lastRaw = raw;
                const cp = raw.columnPinning;
                if (cp !== lastPinRaw) {
                    lastPinRaw = cp;
                    lastPinMapped = cp ? { left: cp.start ?? [], right: cp.end ?? [] } : undefined;
                }
                lastMapped = cp ? { ...raw, columnPinning: lastPinMapped } : raw;
            }
            return lastMapped;
        };
    },
};
