import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "../api.js";
import {
  formatDate,
  formatDateTime,
  formatDuration,
  formatTime,
  normalizeStatus,
  timeToMinutes,
} from "../format.js";

const STATUS_LABEL = {
  pending: "Pending",
  confirmed: "Confirmed",
  checkedin: "Checked in",
  completed: "Completed",
  cancelled: "Cancelled",
  expired: "Expired",
};

const ACTIONS = {
  pending: ["cancel"],
  confirmed: ["checkin", "cancel"],
  checkedin: ["checkout"],
  completed: [],
  cancelled: [],
  expired: [],
  unknown: ["checkin", "checkout", "cancel"],
};

function summarize(details) {
  if (!details || details.length === 0) return null;
  const slots = details
    .slice()
    .sort(
      (a, b) =>
        String(a.AvailableDate).localeCompare(String(b.AvailableDate)) ||
        timeToMinutes(a.StartTime) - timeToMinutes(b.StartTime)
    );
  const first = slots[0];
  const last = slots[slots.length - 1];
  return {
    roomNumber: first.RoomNumber,
    floor: first.Floor,
    seats: first.Seats,
    whiteboard: !!first.Whiteboard,
    date: String(first.AvailableDate).slice(0, 10),
    start: first.StartTime,
    end: last.EndTime,
    slots,
  };
}

export default function MyReservations({ user, version, onChanged }) {
  const [list, setList] = useState(null);
  const [details, setDetails] = useState({});
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    try {
      const res = await api.getUserReservations(user.AppUserID);
      const rows = (res.data || [])
        .slice()
        .sort((a, b) => String(b.ReservationDateTime).localeCompare(String(a.ReservationDateTime)));
      setList(rows);
      setError("");
      const entries = await Promise.all(
        rows.slice(0, 40).map(async (r) => {
          try {
            const d = await api.getReservationDetails(r.ReservationID);
            return [r.ReservationID, summarize(d.data)];
          } catch {
            return [r.ReservationID, null];
          }
        })
      );
      setDetails(Object.fromEntries(entries));
    } catch (err) {
      setError(err.message);
      setList([]);
    }
  }, [user.AppUserID]);

  useEffect(() => {
    load();
  }, [load, version]);

  const upcoming = [];
  const past = [];
  for (const r of list || []) {
    const s = normalizeStatus(r.ReservationStatus);
    (["completed", "cancelled", "expired"].includes(s) ? past : upcoming).push(r);
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>My reservations</h1>
      </div>

      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {!list && !error && <p className="muted">Loading your reservations…</p>}

      {list && list.length === 0 && !error && (
        <div className="empty">
          <p className="empty-title">No reservations yet</p>
          <p className="muted">Book a room from "Find a room".</p>
        </div>
      )}

      {upcoming.length > 0 && (
        <ReservationGroup
          title="Current"
          rows={upcoming}
          details={details}
          open={open}
          setOpen={setOpen}
          onChanged={onChanged}
        />
      )}
      {past.length > 0 && (
        <ReservationGroup
          title="Past and cancelled"
          rows={past}
          details={details}
          open={open}
          setOpen={setOpen}
          onChanged={onChanged}
        />
      )}
    </div>
  );
}

function ReservationGroup({ title, rows, details, open, setOpen, onChanged }) {
  return (
    <section className="group">
      <h2 className="group-title">{title}</h2>
      <ul className="res-list">
        {rows.map((r) => (
          <ReservationRow
            key={r.ReservationID}
            row={r}
            summary={details[r.ReservationID]}
            isOpen={open === r.ReservationID}
            toggle={() => setOpen(open === r.ReservationID ? null : r.ReservationID)}
            onChanged={onChanged}
          />
        ))}
      </ul>
    </section>
  );
}

function ReservationRow({ row, summary, isOpen, toggle, onChanged }) {
  const status = normalizeStatus(row.ReservationStatus);
  const label = STATUS_LABEL[status] || row.ReservationStatus || "Unknown";
  const actions = ACTIONS[status];
  const [busy, setBusy] = useState(null);

  const run = async (kind) => {
    setBusy(kind);
    try {
      const fn = { checkin: api.checkIn, checkout: api.checkOut, cancel: api.cancelReservation }[kind];
      const res = await fn(row.ReservationID);
      toast.success(res.status_message);
      onChanged();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(null);
    }
  };

  const panelId = `res-${row.ReservationID}`;

  return (
    <li className={`card res${isOpen ? " res-open" : ""}`}>
      <button
        type="button"
        className="res-head"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={toggle}
      >
        <div className="res-main">
          <div className="res-title">
            {summary ? `Room ${summary.roomNumber}` : `Reservation #${row.ReservationID}`}
          </div>
          <div className="res-meta">
            {summary
              ? `${formatDate(summary.date)}, ${formatTime(summary.start)} – ${formatTime(summary.end)}`
              : `Made ${formatDateTime(row.ReservationDateTime)}`}
          </div>
        </div>
        <span className={`badge status-${status}`}>{label}</span>
        <span className="chevron" aria-hidden="true" />
      </button>

      {isOpen && (
        <div className="res-body" id={panelId}>
          <dl className="facts">
            {summary && (
              <>
                <div>
                  <dt>Floor</dt>
                  <dd>{summary.floor}</dd>
                </div>
                <div>
                  <dt>Seats</dt>
                  <dd>{summary.seats}</dd>
                </div>
                <div>
                  <dt>Whiteboard</dt>
                  <dd>{summary.whiteboard ? "Yes" : "No"}</dd>
                </div>
              </>
            )}
            <div>
              <dt>Length</dt>
              <dd>{formatDuration(row.TotalTimeReserved)}</dd>
            </div>
            <div>
              <dt>Booked</dt>
              <dd>{formatDateTime(row.ReservationDateTime)}</dd>
            </div>
            <div>
              <dt>Reservation</dt>
              <dd>#{row.ReservationID}</dd>
            </div>
          </dl>

          {summary && summary.slots.length > 0 && (
            <div className="slot-list" aria-label="Reserved time slots">
              {summary.slots.map((s, i) => (
                <span key={i} className="slot slot-static">
                  {formatTime(s.StartTime)}
                </span>
              ))}
            </div>
          )}

          {actions.length > 0 && (
            <div className="res-actions">
              {actions.includes("checkin") && (
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => run("checkin")}>
                  {busy === "checkin" ? "Checking in…" : "Check in"}
                </button>
              )}
              {actions.includes("checkout") && (
                <button type="button" className="btn btn-primary" disabled={!!busy} onClick={() => run("checkout")}>
                  {busy === "checkout" ? "Checking out…" : "Check out"}
                </button>
              )}
              {actions.includes("cancel") && (
                <ConfirmButton busy={busy === "cancel"} disabled={!!busy} onConfirm={() => run("cancel")} />
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function ConfirmButton({ busy, disabled, onConfirm }) {
  const [armed, setArmed] = useState(false);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  const click = () => {
    if (armed) {
      clearTimeout(timer.current);
      setArmed(false);
      onConfirm();
      return;
    }
    setArmed(true);
    timer.current = setTimeout(() => setArmed(false), 3000);
  };

  return (
    <button
      type="button"
      className={`btn ${armed ? "btn-danger" : "btn-ghost"}`}
      disabled={disabled}
      onClick={click}
    >
      {busy ? "Cancelling…" : armed ? "Tap again to cancel" : "Cancel reservation"}
    </button>
  );
}
