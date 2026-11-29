/**
 * `useGridApi(apiRef)` — the grid's API for a component rendered OUTSIDE the grid (a sidebar,
 * another page section). Returns `null` until the grid has mounted, then re-renders the caller
 * after every grid render, so whatever it reads from the API stays current.
 */
import { useEffect, useReducer, type RefObject } from 'react';

import type { DataTableApi } from '../../types/api.types';

const isReady = (api: DataTableApi<any> | null | undefined): boolean => typeof api?.table?.getTable === 'function';

export function useGridApi<T extends Record<string, any> = Record<string, any>>(
    apiRef: RefObject<DataTableApi<T> | null>,
): DataTableApi<T> | null {
    const [, rerender] = useReducer((n: number) => n + 1, 0);

    useEffect(() => {
        let unsubscribe: (() => void) | undefined;
        let frame = 0;
        const attach = () => {
            const api = apiRef.current;
            if (typeof api?.subscribe === 'function') {
                unsubscribe = api.subscribe(rerender);
                rerender();
                return;
            }
            // The grid isn't mounted yet (rendered conditionally / later): look again next frame.
            frame = requestAnimationFrame(attach);
        };
        attach();
        return () => {
            unsubscribe?.();
            cancelAnimationFrame(frame);
        };
    }, [apiRef]);

    const api = apiRef.current;
    return isReady(api) ? api : null;
}
