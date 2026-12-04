interface Props {
  currentRoom: number;
  solvedRooms: boolean[];
}

export function RoomTracker({ currentRoom, solvedRooms }: Props) {
  return (
    <div className="room-tracker">
      <strong>Room {currentRoom} of 3</strong>
      <ul aria-label="Rooms">
        {[1, 2, 3].map((n) => (
          <li key={n} className={solvedRooms[n - 1] ? 'solved' : ''}>
            Room {n}: {solvedRooms[n - 1] ? 'solved ✓' : 'locked'}
          </li>
        ))}
      </ul>
    </div>
  );
}
