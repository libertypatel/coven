/**
 * Custom hook for fetching and managing room data
 */

import { useState, useEffect } from 'react';
import { Room, fetchRooms } from '../api/scanner-server';

export interface UseRoomsResult {
  rooms: Room[];
  loading: boolean;
  error: Error | null;
  refetch: () => void;
}

export function useRooms(): UseRoomsResult {
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const loadRooms = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchRooms();
      setRooms(data);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Unknown error'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRooms();
  }, []);

  return {
    rooms,
    loading,
    error,
    refetch: loadRooms,
  };
}
