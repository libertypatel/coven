import React, { useState, useCallback, useEffect, useRef } from 'react';
import { MansionGrid } from './components/MansionGrid';
import { SeanceLog } from './components/SeanceLog';
import { ReplayControls } from './components/ReplayControls';
import { useRooms } from './hooks/useRooms';
import { useExorcism } from './hooks/useExorcism';
import { useReplay } from './hooks/useReplay';
import { CovenEvent, fetchReplayLog } from './api/scanner-server';

type SeanceEvent =
  | CovenEvent
  | { type: 'done'; data: { hasGhost: boolean } }
  | { type: 'error'; message: string };

const App: React.FC = () => {
  const { rooms, loading, error, refetch, setRoomGhost } = useRooms();

  // Set of filenames that have stored replay logs
  const [replayLogs, setReplayLogs] = useState<Set<string>>(new Set());

  // Req 6.4: a stored log may exist from an earlier session (server keeps logs in memory for its
  // lifetime), so probe GET /exorcise/:filename/log for each room once; 404/failure means none.
  const probed = useRef<Set<string>>(new Set());
  const roomNamesKey = rooms.map((r) => r.filename).join('\n');
  useEffect(() => {
    let cancelled = false;
    const names = roomNamesKey ? roomNamesKey.split('\n') : [];
    for (const name of names) {
      if (probed.current.has(name)) continue;
      probed.current.add(name);
      Promise.resolve()
        .then(() => fetchReplayLog(name))
        .then(() => {
          if (!cancelled) setReplayLogs((prev) => (prev.has(name) ? prev : new Set(prev).add(name)));
        })
        .catch(() => {
          probed.current.delete(name); // allow a later re-probe (e.g. after remount/refetch)
        });
    }
    return () => {
      cancelled = true;
    };
  }, [roomNamesKey]);

  // SSE / replay events shown in the Séance Log
  const [seanceEvents, setSeanceEvents] = useState<SeanceEvent[]>([]);
  const [isSeanceActive, setIsSeanceActive] = useState(false);

  // Replay state: the hook fetches the stored log for the active filename (Req 6.5, 6.6)
  const [replayFilename, setReplayFilename] = useState<string | null>(null);
  const [replayAttempt, setReplayAttempt] = useState(0);
  const replay = useReplay(replayFilename, replayAttempt);
  // Replay mode starts only once the log has loaded (Req 6.7: no replay mode on failure)
  const isReplaying = replayFilename !== null && replay.events.length > 0;
  const replayIndex = replay.currentIndex;
  // Reveal events progressively; live exorcism events stay untouched in seanceEvents.
  const displayEvents: SeanceEvent[] = isReplaying
    ? replay.events.slice(0, replayIndex + 1)
    : seanceEvents;

  const handleReplayClick = useCallback((filename: string) => {
    setReplayFilename(filename);
    setReplayAttempt((n) => n + 1);
  }, []);

  // Applied from both the SSE `done` event and the POST result. Idempotent, so
  // either arrival order (or both) yields the same end state (Requirement 5.8).
  const applyOutcome = useCallback(
    (filename: string, hasGhost: boolean) => {
      setRoomGhost(filename, hasGhost);
      setReplayLogs((prev) => (prev.has(filename) ? prev : new Set(prev).add(filename)));
      refetch({ silent: true });
    },
    [refetch, setRoomGhost]
  );

  // Starting an exorcism ends any replay and clears the live log.
  const { exorcising, startExorcism } = useExorcism({
    onStart: () => {
      setSeanceEvents([]);
      setIsSeanceActive(true);
      setReplayFilename(null);
    },
    onEvent: (filename, event) => {
      setSeanceEvents((prev) => [...prev, event]);
      if (event.type === 'done') applyOutcome(filename, event.data.hasGhost);
    },
    onComplete: (filename, result) => applyOutcome(filename, result.hasGhost),
    // Task 9.5: generic user-facing messages; technical details go to console.error in the hook.
    onError: () =>
      setSeanceEvents((prev) => [...prev, { type: 'error', message: 'The exorcism failed. Please try again.' }]),
    onStreamError: () =>
      setSeanceEvents((prev) => [
        ...prev,
        { type: 'error', message: 'Lost connection to the séance. Live events may be missing.' },
      ]),
  });
  const handleGhostClick = startExorcism;

  const panelRef = useRef<HTMLElement | null>(null);
  const lastReplayName = useRef<string | null>(null);

  // Focus: move to Next when a replay starts; return to the room's Replay button when it closes.
  useEffect(() => {
    if (isReplaying) {
      panelRef.current?.querySelector<HTMLButtonElement>('.replay-controls__next')?.focus();
    }
  }, [isReplaying, replayFilename, replayAttempt]);
  useEffect(() => {
    if (replayFilename !== null) {
      lastReplayName.current = replayFilename;
    } else if (lastReplayName.current) {
      const name = lastReplayName.current;
      lastReplayName.current = null;
      const btn = Array.from(document.querySelectorAll<HTMLButtonElement>('button.replay-button')).find(
        (b) => b.getAttribute('aria-label') === `Replay exorcism for ${name}` && !b.disabled
      );
      btn?.focus();
    }
  }, [replayFilename]);

  const showSeancePanel = isSeanceActive || seanceEvents.length > 0 || replayFilename !== null;

  return (
    <div className="app">
      <header>
        <h1>🏚️ Haunted House</h1>
        <p style={{ marginTop: '0.5rem', color: '#a0a0c0', fontSize: '1rem' }}>
          Click a 👻 to exorcise the ghost
        </p>
      </header>

      <main style={{ display: 'flex', flex: 1, overflow: 'hidden', gap: 0 }}>
        {/* Mansion grid — left/main area */}
        <div style={{ flex: 1, overflow: 'auto' }}>
          <MansionGrid
            rooms={rooms}
            loading={loading}
            error={error}
            replayLogs={replayLogs}
            exorcising={exorcising}
            onGhostClick={handleGhostClick}
            onReplayClick={handleReplayClick}
          />
        </div>

        {/* Séance log — right panel, shown when active */}
        {showSeancePanel && (
          <aside
            ref={panelRef}
            aria-label="Séance Log panel"
            style={{
              width: '360px',
              flexShrink: 0,
              display: 'flex',
              flexDirection: 'column',
              borderLeft: '2px solid #4a4a6a',
              background: 'rgba(10, 10, 20, 0.9)',
            }}
          >
            <div
              style={{
                padding: '12px 16px',
                borderBottom: '1px solid #3a3a5a',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontWeight: 600, color: '#c8c8ff', fontSize: '14px' }}>
                🕯️ Séance Log
                {replayFilename && (
                  <span style={{ color: '#a0a0c0', fontWeight: 400, marginLeft: '8px' }}>
                    — {replayFilename}
                  </span>
                )}
              </span>
              <button
                onClick={() => {
                  if (replayFilename !== null) {
                    // Closing a replay returns to the live log (if any) without clearing it
                    setReplayFilename(null);
                    return;
                  }
                  setIsSeanceActive(false);
                  setSeanceEvents([]);
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#b8b8d0',
                  cursor: 'pointer',
                  fontSize: '18px',
                  lineHeight: 1,
                  padding: '2px 6px',
                  minWidth: '32px',
                  minHeight: '32px',
                }}
                aria-label="Close Séance Log"
                title="Close"
              >
                ×
              </button>
            </div>

            <div style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
              {replayFilename && replay.isLoading ? (
                <p role="status" style={{ padding: '16px', color: '#a0a0c0' }}>Loading replay…</p>
              ) : replayFilename && replay.error ? (
                <p role="alert" style={{ padding: '16px', color: '#ff8888' }}>{replay.error}</p>
              ) : (
                <SeanceLog
                  events={displayEvents}
                  isActive={isSeanceActive}
                  currentReplayIndex={replayIndex}
                  isReplaying={isReplaying}
                />
              )}
            </div>

            {isReplaying && (
              <ReplayControls
                currentIndex={replayIndex}
                total={replay.events.length}
                onNext={replay.next}
              />
            )}
          </aside>
        )}
      </main>
    </div>
  );
};

export type { SeanceEvent };
export default App;
