import { useEffect, useState } from "react";
import { toast } from "sonner";
import { api } from "../api.js";
import { formatCountdown, formatDate, formatDuration, formatTime } from "../format.js";

export default function HoldPanel({ hold, onDone }) {
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(null);

  const remaining = hold.expiresAt - now;
  const expired = remaining <= 0;

  useEffect(() => {
    if (expired) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [expired]);

  const confirm = async () => {
    setBusy("confirm");
    try {
      const res = await api.confirmReservation(hold.reservationId);
      if (res.confirmed) {
        toast.success(`Room ${hold.roomNumber} is booked.`, {
          description: `${formatDate(hold.date)}, ${formatTime(hold.start)} – ${formatTime(hold.end)}`,
        });
        onDone(true);
      } else {
        toast.error(res.status_message);
        onDone(false);
      }
    } catch (e) {
      toast.error(e.message);
      setBusy(null);
    }
  };

  const release = async () => {
    setBusy("release");
    try {
      await api.cancelReservation(hold.reservationId);
      toast("Hold released.");
    } catch (e) {
      if (!expired) toast.error(e.message);
    }
    onDone(false);
  };

  const urgent = !expired && remaining < 60_000;

  return (
    <section className="sheet" role="region" aria-label="Your held time">
      <div className="sheet-inner">
        <div className="sheet-summary">
          <div className="sheet-eyebrow">{expired ? "Hold expired" : "Held for you"}</div>
          <div className="sheet-title">
            Room {hold.roomNumber}
            <span className="muted"> · Floor {hold.floor}</span>
          </div>
          <div className="sheet-meta">
            {formatDate(hold.date)}, {formatTime(hold.start)} – {formatTime(hold.end)}
            <span className="muted"> · {formatDuration(hold.minutes)}</span>
          </div>
        </div>

        {expired ? (
          <div className="sheet-actions">
            <p className="sheet-note">Your 10-minute hold ran out. Search again to pick a time.</p>
            <button type="button" className="btn btn-primary" onClick={release} disabled={!!busy}>
              Search again
            </button>
          </div>
        ) : (
          <div className="sheet-actions">
            <div
              className={`countdown${urgent ? " countdown-urgent" : ""}`}
              role="timer"
              aria-label={`${formatCountdown(remaining)} left to confirm`}
            >
              <span className="countdown-value">{formatCountdown(remaining)}</span>
              <span className="countdown-label">left to confirm</span>
            </div>
            <button type="button" className="btn btn-ghost" onClick={release} disabled={!!busy}>
              {busy === "release" ? "Releasing…" : "Release"}
            </button>
            <button type="button" className="btn btn-primary" onClick={confirm} disabled={!!busy}>
              {busy === "confirm" ? "Confirming…" : "Confirm reservation"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
