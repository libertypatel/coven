interface Props {
  currentRoom: number;
  solvedRooms: boolean[];
}

type RoomStatus = 'solved' | 'current' | 'locked';

function statusOf(n: number, currentRoom: number, solvedRooms: boolean[]): RoomStatus {
  if (solvedRooms[n - 1]) return 'solved';
  if (n === currentRoom) return 'current';
  return 'locked';
}

const ICON: Record<RoomStatus, string> = { solved: '🕯️', current: '🚪', locked: '🔒' };

export function RoomTracker({ currentRoom, solvedRooms }: Props) {
  return (
    <div className="room-tracker">
      <strong className="room-count">Room {currentRoom} of 3</strong>
      <ul aria-label="Rooms">
        {[1, 2, 3].map((n) => {
          const status = statusOf(n, currentRoom, solvedRooms);
          return (
            <li key={n} className={`room ${status}`}>
              <span className="room-icon" aria-hidden="true">{ICON[status]}</span>
              <span className="room-label">
                Room {n}: {status === 'solved' ? 'solved ✓' : status}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
