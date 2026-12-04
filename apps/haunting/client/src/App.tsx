import { useGame } from './hooks/useGame';
import { useGameEvents } from './hooks/useGameEvents';
import { useReplay } from './hooks/useReplay';
import { StoryView } from './components/StoryView';
import { RoomTracker } from './components/RoomTracker';
import { AnswerForm } from './components/AnswerForm';
import { SeanceLog } from './components/SeanceLog';
import { ReplayControls } from './components/ReplayControls';

export default function App() {
  const game = useGame();
  const live = useGameEvents();
  const replay = useReplay();
  const snap = game.snapshot;

  const logEvents = replay.active ? replay.events.slice(0, replay.currentIndex + 1) : live.events;

  return (
    <div className="app">
      <main>
        <h1>The Haunting</h1>
        {snap && <RoomTracker currentRoom={snap.currentRoom} solvedRooms={snap.solvedRooms} />}
        <StoryView story={game.story} vote={game.vote} complete={!!snap?.complete} />
        {game.error && <p className="error" role="alert">{game.error}</p>}
        {snap?.complete ? (
          <button type="button" onClick={() => void game.start()}>Play again</button>
        ) : (
          <AnswerForm disabled={game.busy || !snap} onSubmit={(a) => void game.answer(a)} />
        )}
        <ReplayControls
          canReplay={(snap?.turnCount ?? 0) > 0}
          active={replay.active}
          currentIndex={replay.currentIndex}
          total={replay.events.length}
          onReplay={() => void replay.begin()}
          onNext={replay.next}
          onStop={replay.stop}
        />
        {replay.error && <p className="error" role="alert">{replay.error}</p>}
      </main>
      <SeanceLog events={logEvents} connectionLost={live.connectionLost} replaying={replay.active} />
    </div>
  );
}
