import { useCallback, useEffect, useState } from "react";
import { api } from "../api.js";
import { isOccupied } from "../format.js";

const REFRESH_MS = 30_000;

export default function RoomStatus() {
  const [rooms, setRooms] = useState(null);
  const [error, setError] = useState("");
  const [updatedAt, setUpdatedAt] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const res = await api.getOccupancyStatusForAllRooms();
      setRooms(res.data || []);
      setError("");
      setUpdatedAt(new Date());
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const sorted = (rooms || [])
    .slice()
    .sort((a, b) =>
      String(a.RoomNumber ?? a.RoomID).localeCompare(String(b.RoomNumber ?? b.RoomID), undefined, {
        numeric: true,
      })
    );
  const occupied = sorted.filter((r) => isOccupied(r.RoomOccupancyStatus)).length;

  return (
    <div className="page">
      <div className="page-head page-head-row">
        <div>
          <h1>Room status</h1>
          {rooms && (
            <p className="muted">
              <span className="legend legend-free">{sorted.length - occupied} available</span>
              <span className="legend legend-busy">{occupied} occupied</span>
            </p>
          )}
        </div>
        <div className="refresh">
          {updatedAt && (
            <span className="muted small">
              Updated {updatedAt.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
            </span>
          )}
          <button type="button" className="btn btn-ghost btn-sm" onClick={refresh}>
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}

      {!rooms && !error && <p className="muted">Loading rooms…</p>}

      <div className="status-grid">
        {sorted.map((r) => {
          const busy = isOccupied(r.RoomOccupancyStatus);
          return (
            <div key={r.RoomID} className={`status-tile ${busy ? "is-busy" : "is-free"}`}>
              <div className="status-room">Room {r.RoomNumber ?? r.RoomID}</div>
              {(r.Floor != null || r.Seats != null) && (
                <div className="status-meta">
                  {r.Floor != null && <>Floor {r.Floor}</>}
                  {r.Floor != null && r.Seats != null && " · "}
                  {r.Seats != null && <>{r.Seats} seats</>}
                </div>
              )}
              <div className="status-label">
                <span className="dot" aria-hidden="true" />
                {busy ? "Occupied" : "Available"}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
