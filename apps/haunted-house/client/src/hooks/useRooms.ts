/**
 * Custom hook for fetching and managing room data
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { Room, fetchRooms } from '../api/scanner-server';

export interface UseRoomsResult {
  rooms: Room[];
  loading: boolean;
  error: Error | null;
  /** `silent` keeps current rooms visible (no loading flash) and ignores failures. */
  refetch: (opts?: { silent?: boolean }) => Promise<void>;
  setRoomGhost: (filename: string, hasGhost: boolean) => void;
}

export function useRooms(): UseRoomsResult {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const mounted = useRef(true);
  const requestId = useRef(0);

  const loadRooms = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent === true;
    const id = ++requestId.current;
    if (!silent) {
      setLoading(true);
      setError(null);
    }
    try {
      const data = await fetchRooms();
      if (!mounted.current || id !== requestId.current) return;
      setRooms(data);
    } catch (err) {
      if (!mounted.current || id !== requestId.current) return;
      if (silent) return; // keep the optimistic state; the next refetch reconciles
      // No rooms are shown when the fetch fails (Requirement 3.7)
      setRooms([]);
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      if (mounted.current && id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    loadRooms();
    return () => {
      mounted.current = false;
    };
  }, [loadRooms]);

  /** Immediately set a room's ghost flag (idempotent), without refetching. */
  const setRoomGhost = useCallback((filename: string, hasGhost: boolean) => {
    setRooms((prev) =>
      prev.some((r) => r.filename === filename && r.hasGhost !== hasGhost)
        ? prev.map((r) => (r.filename === filename ? { ...r, hasGhost } : r))
        : prev
    );
  }, []);

  return { rooms, loading, error, refetch: loadRooms, setRoomGhost };
}
