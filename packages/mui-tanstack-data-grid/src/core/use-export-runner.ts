/**
 * The export runner: the state of the running export (phase, progress, controller) and the
 * policy for starting one while another runs (`exportConcurrency`: cancel and restart,
 * queue, or ignore). Moved out of useDataTable unchanged.
 */
import { useCallback, useRef, useState } from 'react';

import type { ExportConcurrencyMode, ExportPhase, ExportProgressPayload, ExportStateChange } from '../types/export.types';
import type { Ref } from './api/context';

export interface ExportRunnerOptions {
    exportConcurrency: ExportConcurrencyMode;
    onExportProgressRef: Ref<((progress: ExportProgressPayload) => void) | undefined>;
    onExportStateChangeRef: Ref<((state: ExportStateChange) => void) | undefined>;
    onExportCancelRef: Ref<(() => void) | undefined>;
    onExportErrorRef: Ref<((error: { message: string; code: string }) => void) | undefined>;
}

export function useExportRunner(options: ExportRunnerOptions) {
    const { exportConcurrency, onExportProgressRef, onExportStateChangeRef, onExportCancelRef, onExportErrorRef } = options;
    const [exportPhase, setExportPhase] = useState<ExportPhase | null>(null);
    const [exportProgress, setExportProgress] = useState<ExportProgressPayload>({});
    const [exportController, setExportController] = useState<AbortController | null>(null);
    const [, setQueuedExportCount] = useState(0);
    const exportControllerRef = useRef<AbortController | null>(null);
    const exportQueueRef = useRef<Promise<void>>(Promise.resolve());

const setExportControllerSafely = useCallback(
    (value: AbortController | null | ((current: AbortController | null) => AbortController | null)) => {
        setExportController((current) => {
            const next = typeof value === 'function' ? (value as any)(current) : value;
            exportControllerRef.current = next;
            return next;
        });
    },
    [],
);

const handleExportProgressInternal = useCallback((p: ExportProgressPayload) => {
    setExportProgress(p || {});
    onExportProgressRef.current?.(p);
}, [onExportProgressRef]);

const handleExportStateChangeInternal = useCallback((s: ExportStateChange) => {
    setExportPhase(s.phase);
    if (s.processedRows !== undefined || s.totalRows !== undefined || s.percentage !== undefined) {
        setExportProgress({ processedRows: s.processedRows, totalRows: s.totalRows, percentage: s.percentage });
    }
    onExportStateChangeRef.current?.(s);
}, [onExportStateChangeRef]);

const runExportWithPolicy = useCallback(
    async (options: {
        format: 'csv' | 'excel';
        filename: string;
        mode: 'client' | 'server';
        execute: (controller: AbortController) => Promise<void>;
    }) => {
        const { format, filename, mode, execute } = options;
        const startExecution = async () => {
            const controller = new AbortController();
            setExportProgress({});
            setExportControllerSafely(controller);
            try {
                await execute(controller);
            } finally {
                setExportControllerSafely((cur) => (cur === controller ? null : cur));
            }
        };

        if (exportConcurrency === 'queue') {
            setQueuedExportCount((p) => p + 1);
            const runQueued = async () => {
                setQueuedExportCount((p) => Math.max(0, p - 1));
                await startExecution();
            };
            const queuedPromise = exportQueueRef.current.catch(() => undefined).then(runQueued);
            exportQueueRef.current = queuedPromise;
            return queuedPromise;
        }

        const active = exportControllerRef.current;
        if (active) {
            if (exportConcurrency === 'ignoreIfRunning') {
                handleExportStateChangeInternal({
                    phase: 'error',
                    mode,
                    format,
                    filename,
                    message: 'An export is already running',
                    code: 'EXPORT_IN_PROGRESS',
                });
                onExportErrorRef.current?.({ message: 'An export is already running', code: 'EXPORT_IN_PROGRESS' });
                return;
            }
            if (exportConcurrency === 'cancelAndRestart') active.abort();
        }
        await startExecution();
    },
    [exportConcurrency, handleExportStateChangeInternal, onExportErrorRef, setExportControllerSafely],
);

const handleCancelExport = useCallback(() => {
    const active = exportControllerRef.current;
    if (!active) return;
    active.abort();
    setExportControllerSafely((cur) => (cur === active ? null : cur));
    onExportCancelRef.current?.();
}, [onExportCancelRef, setExportControllerSafely]);

    return {
        exportPhase,
        exportProgress,
        isExporting: exportController !== null,
        exportControllerRef,
        runExportWithPolicy,
        handleCancelExport,
        handleExportProgressInternal,
        handleExportStateChangeInternal,
    };
}
