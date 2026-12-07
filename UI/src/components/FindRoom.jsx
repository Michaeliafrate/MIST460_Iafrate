import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "../api.js";
import {
  HOLD_MINUTES,
  MAX_SLOTS,
  SLOT_MINUTES,
  formatDate,
  formatDuration,
  formatTime,
  timeToMinutes,
  todayISO,
} from "../format.js";

const EMPTY_SELECTION = { roomKey: null, from: null, to: null };

export default function FindRoom({ user, hold, onHeld }) {
  const [filters, setFilters] = useState({
    available_date: todayISO(),
    start_time: "",
    end_time: "",
    seats: "",
    whiteboard: "any",
  });
  const [rows, setRows] = useState(null);
  const [loading, setLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [selection, setSelection] = useState(EMPTY_SELECTION);
  const [holding, setHolding] = useState(false);

  const set = (key) => (e) => setFilters((f) => ({ ...f, [key]: e.target.value }));

  const search = async (e) => {
    e?.preventDefault();
    if (filters.start_time && filters.end_time && filters.end_time <= filters.start_time) {
      setSearchError("End time must be after start time.");
      return;
    }
    setSearchError("");
    setLoading(true);
    setSelection(EMPTY_SELECTION);
    try {
      const res = await api.checkRoomAvailability({
        available_date: filters.available_date,
        start_time: filters.start_time,
        end_time: filters.end_time,
        seats: filters.seats,
        whiteboard: filters.whiteboard === "any" ? "" : filters.whiteboard,
      });
      setRows(res.data || []);
    } catch (err) {
      setSearchError(err.message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    search();
  }, []);

  const rooms = useMemo(() => {
    if (!rows) return [];
    const byKey = new Map();
    for (const r of rows) {
      const key = `${r.RoomID}|${String(r.AvailableDate).slice(0, 10)}`;
      if (!byKey.has(key)) {
        byKey.set(key, {
          key,
          roomId: r.RoomID,
          roomNumber: r.RoomNumber,
          floor: r.Floor,
          seats: r.Seats,
          whiteboard: !!r.Whiteboard,
          date: String(r.AvailableDate).slice(0, 10),
          slots: [],
        });
      }
      byKey.get(key).slots.push(r);
    }
    const list = [...byKey.values()];
    for (const room of list) {
      room.slots.sort((a, b) => timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime));
    }
    return list.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        String(a.roomNumber).localeCompare(String(b.roomNumber), undefined, { numeric: true })
    );
  }, [rows]);

  const selectedRoom = rooms.find((r) => r.key === selection.roomKey) || null;
  const selectedSlots = selectedRoom
    ? selectedRoom.slots.slice(
        Math.min(selection.from, selection.to),
        Math.max(selection.from, selection.to) + 1
      )
    : [];

  const isContiguous = (slots, i, j) => {
    for (let k = i; k < j; k++) {
      if (timeToMinutes(slots[k].EndTime) !== timeToMinutes(slots[k + 1].StartTime)) return false;
    }
    return true;
  };

  const clickSlot = (room, index) => {
    if (hold) {
      toast("Finish or release your current hold first.");
      return;
    }
    const sameRoom = selection.roomKey === room.key;
    const single = sameRoom && selection.from === selection.to;

    if (!sameRoom || !single) {
      setSelection({ roomKey: room.key, from: index, to: index });
      return;
    }
    if (index === selection.from) {
      setSelection(EMPTY_SELECTION);
      return;
    }
    const i = Math.min(selection.from, index);
    const j = Math.max(selection.from, index);
    if (j - i + 1 > MAX_SLOTS) {
      toast.error("Reservations can be at most 2 hours.");
      return;
    }
    if (!isContiguous(room.slots, i, j)) {
      toast.error("Pick one continuous block of time.");
      setSelection({ roomKey: room.key, from: index, to: index });
      return;
    }
    setSelection({ roomKey: room.key, from: selection.from, to: index });
  };

  const holdSelection = async () => {
    if (!selectedRoom || selectedSlots.length === 0) return;
    setHolding(true);
    let reservationId = null;
    try {
      const started = await api.startReservation(user.AppUserID);
      reservationId = started.reservation_id;
      const expiresAt = Date.now() + HOLD_MINUTES * 60_000;
      for (const slot of selectedSlots) {
        await api.holdSlot(reservationId, slot.RoomAvailabilityID);
      }
      onHeld({
        reservationId,
        roomNumber: selectedRoom.roomNumber,
        floor: selectedRoom.floor,
        date: selectedRoom.date,
        start: selectedSlots[0].StartTime,
        end: selectedSlots[selectedSlots.length - 1].EndTime,
        minutes: selectedSlots.length * SLOT_MINUTES,
        expiresAt,
      });
      setSelection(EMPTY_SELECTION);
    } catch (err) {
      toast.error(err.message);
      if (reservationId) api.cancelReservation(reservationId).catch(() => {});
      search();
    } finally {
      setHolding(false);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Find a room</h1>
        <p className="muted">
          Pick a start and end time on a room. Up to 2 hours, in 15-minute steps.
        </p>
      </div>

      <form className="card search" onSubmit={search}>
        <label className="field">
          <span className="field-label">Date</span>
          <input type="date" required value={filters.available_date} onChange={set("available_date")} />
        </label>
        <label className="field">
          <span className="field-label">From</span>
          <input type="time" step={SLOT_MINUTES * 60} value={filters.start_time} onChange={set("start_time")} />
        </label>
        <label className="field">
          <span className="field-label">To</span>
          <input type="time" step={SLOT_MINUTES * 60} value={filters.end_time} onChange={set("end_time")} />
        </label>
        <label className="field">
          <span className="field-label">Students</span>
          <input
            type="number"
            min="1"
            inputMode="numeric"
            placeholder="Any"
            value={filters.seats}
            onChange={set("seats")}
          />
        </label>
        <label className="field">
          <span className="field-label">Whiteboard</span>
          <select value={filters.whiteboard} onChange={set("whiteboard")}>
            <option value="any">Any</option>
            <option value="true">Yes</option>
            <option value="false">No</option>
          </select>
        </label>
        <button type="submit" className="btn btn-primary search-btn" disabled={loading}>
          {loading ? "Searching…" : "Search"}
        </button>
      </form>

      {searchError && (
        <p className="form-error" role="alert">
          {searchError}
        </p>
      )}

      {hold && (
        <p className="notice">
          You're holding Room {hold.roomNumber}. Confirm or release it before picking another time.
        </p>
      )}

      {rows && !loading && rooms.length === 0 && !searchError && (
        <div className="empty">
          <p className="empty-title">No rooms match</p>
          <p className="muted">Try a different time, fewer students, or "Any" whiteboard.</p>
        </div>
      )}

      <div className="results" aria-busy={loading}>
        {rooms.map((room) => {
          const active = room.key === selection.roomKey;
          const lo = active ? Math.min(selection.from, selection.to) : -1;
          const hi = active ? Math.max(selection.from, selection.to) : -1;
          return (
            <article key={room.key} className={`card room${active ? " room-active" : ""}`}>
              <header className="room-head">
                <div>
                  <h2 className="room-title">Room {room.roomNumber}</h2>
                  <div className="room-meta">
                    Floor {room.floor} · {room.seats} seats
                    {rooms.some((r) => r.date !== room.date) && <> · {formatDate(room.date)}</>}
                  </div>
                </div>
                <span className={`badge ${room.whiteboard ? "badge-accent" : "badge-quiet"}`}>
                  {room.whiteboard ? "Whiteboard" : "No whiteboard"}
                </span>
              </header>

              <div className="slots" role="group" aria-label={`Open times for room ${room.roomNumber}`}>
                {room.slots.map((slot, i) => {
                  const selected = i >= lo && i <= hi;
                  return (
                    <button
                      key={slot.RoomAvailabilityID}
                      type="button"
                      className="slot"
                      aria-pressed={selected}
                      disabled={!!hold || holding}
                      onClick={() => clickSlot(room, i)}
                    >
                      {formatTime(slot.StartTime)}
                    </button>
                  );
                })}
              </div>

              {active && selectedSlots.length > 0 && (
                <div className="room-foot">
                  <div>
                    <strong>
                      {formatTime(selectedSlots[0].StartTime)} –{" "}
                      {formatTime(selectedSlots[selectedSlots.length - 1].EndTime)}
                    </strong>
                    <span className="muted"> · {formatDuration(selectedSlots.length * SLOT_MINUTES)}</span>
                    {selectedSlots.length === 1 && (
                      <div className="hint">Tap an end time to make it longer.</div>
                    )}
                  </div>
                  <button type="button" className="btn btn-primary" onClick={holdSelection} disabled={holding}>
                    {holding ? "Holding…" : "Hold this time"}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
