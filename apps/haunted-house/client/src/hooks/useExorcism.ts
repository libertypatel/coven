/**
 * Starts exorcisms and tracks which rooms are currently being exorcised.
 *
 * Flow (Requirement 4.1): the server runs the workflow inside the POST
 * request and events emitted before an SSE client connects are lost, so the
 * SSE connection is opened first and the POST is sent once it is open (or
 * after a short timeout / connection error). The stream is not closed when
 * the POST resolves; the `done` event or a stream error closes it.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CovenEvent, subscribeToExorcismEvents, triggerExorcism } from '../api/scanner-server';

const OPEN_TIMEOUT_MS = 3000;

export type ExorcismStreamEvent =
  | CovenEvent
  | { type: 'done'; data: { hasGhost: boolean } };

export interface UseExorcismOptions {
  /** Called for each SSE event (consumed by tasks 9.2 / 9.3). */
  onEvent?: (filename: string, event: ExorcismStreamEvent) => void;
  /** Called when the POST resolves successfully (task 9.4). */
  onComplete?: (filename: string, result: { status: 'approved' | 'rejected'; hasGhost: boolean }) => void;
  /** Called when the POST fails (task 9.5). */
  onError?: (filename: string, error: Error) => void;
  /** Called at most once per exorcism when the SSE stream fails (task 9.5). */
  onStreamError?: (filename: string, error: Error) => void;
  /** Called synchronously when an exorcism actually starts. */
  onStart?: (filename: string) => void;
}

export function useExorcism(options: UseExorcismOptions = {}) {
  const [exorcising, setExorcising] = useState<Set<string>>(new Set());
  // Ref guard so rapid double clicks cannot start two exorcisms before re-render.
  const activeRef = useRef<Set<string>>(new Set());
  const streamsRef = useRef<Map<string, () => void>>(new Map());
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const finish = useCallback((filename: string) => {
    if (!activeRef.current.delete(filename)) return;
    setExorcising((prev) => {
      const next = new Set(prev);
      next.delete(filename);
      return next;
    });
  }, []);

  const startExorcism = useCallback(
    (filename: string) => {
      if (activeRef.current.has(filename)) return;

      activeRef.current.add(filename);
      setExorcising((prev) => new Set(prev).add(filename));
      optionsRef.current.onStart?.(filename);

      // Close a stream left over from a previous exorcism of the same file.
      streamsRef.current.get(filename)?.();
      streamsRef.current.delete(filename);

      let posted = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const post = () => {
        if (posted) return;
        posted = true;
        if (timer) clearTimeout(timer);
        if (!activeRef.current.has(filename)) return; // unmounted meanwhile
        triggerExorcism(filename).then(
          (result) => {
            finish(filename);
            optionsRef.current.onComplete?.(filename, result);
          },
          (err) => {
            console.error(`Exorcism request failed for ${filename}:`, err);
            finish(filename);
            streamsRef.current.get(filename)?.();
            streamsRef.current.delete(filename);
            optionsRef.current.onError?.(filename, err instanceof Error ? err : new Error(String(err)));
          }
        );
      };

      let streamErrorReported = false;
      const unsubscribe = subscribeToExorcismEvents(
        filename,
        (event) => {
          optionsRef.current.onEvent?.(filename, event);
          if (event.type === 'done') {
            // The api layer closed the EventSource; the exorcism is over
            // regardless of whether the POST response has arrived yet.
            streamsRef.current.delete(filename);
            finish(filename);
          }
        },
        // SSE failures: report once, close the stream, and still send the POST
        // (authoritative). Errors after the exorcism ended are ignored.
        (err) => {
          if (!streamErrorReported && activeRef.current.has(filename)) {
            streamErrorReported = true;
            console.error(`Exorcism event stream failed for ${filename}:`, err);
            streamsRef.current.get(filename)?.();
            streamsRef.current.delete(filename);
            optionsRef.current.onStreamError?.(filename, err);
          }
          post();
        },
        () => {},
        post
      );
      streamsRef.current.set(filename, unsubscribe);
      timer = setTimeout(post, OPEN_TIMEOUT_MS);
    },
    [finish]
  );

  // Close any open streams on unmount.
  useEffect(() => {
    const active = activeRef.current;
    const streams = streamsRef.current;
    return () => {
      active.clear();
      streams.forEach((unsubscribe) => unsubscribe());
      streams.clear();
    };
  }, []);

  return { exorcising, startExorcism };
}
