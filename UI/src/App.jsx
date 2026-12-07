import { useCallback, useState } from "react";
import { Toaster } from "sonner";
import { api } from "./api.js";
import { load, save } from "./storage.js";
import SignIn from "./components/SignIn.jsx";
import FindRoom from "./components/FindRoom.jsx";
import MyReservations from "./components/MyReservations.jsx";
import RoomStatus from "./components/RoomStatus.jsx";
import HoldPanel from "./components/HoldPanel.jsx";

const TABS = [
  { id: "find", label: "Find a room" },
  { id: "mine", label: "My reservations" },
  { id: "status", label: "Room status" },
];

export default function App() {
  const [user, setUser] = useState(() => load("user"));
  const [tab, setTab] = useState(() => load("tab", "find"));
  const [hold, setHold] = useState(() => load("hold"));
  const [reservationsVersion, setReservationsVersion] = useState(0);

  const changeTab = (id) => {
    setTab(id);
    save("tab", id);
  };

  const updateHold = useCallback((next) => {
    setHold(next);
    save("hold", next);
  }, []);

  const signIn = (u) => {
    setUser(u);
    save("user", u);
  };

  const signOut = () => {
    if (hold && hold.expiresAt > Date.now()) {
      api.cancelReservation(hold.reservationId).catch(() => {});
    }
    updateHold(null);
    setUser(null);
    save("user", null);
    changeTab("find");
  };

  const onReservationsChanged = useCallback(() => setReservationsVersion((v) => v + 1), []);

  return (
    <>
      <Toaster position="top-center" richColors closeButton />
      {!user ? (
        <SignIn onSignIn={signIn} />
      ) : (
        <div className="app">
          <header className="topbar">
            <div className="topbar-inner">
              <div className="brand">
                <span className="brand-mark" aria-hidden="true" />
                StudyroomSniffer
              </div>
              <nav className="tabs" aria-label="Main">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className="tab"
                    aria-current={tab === t.id ? "page" : undefined}
                    onClick={() => changeTab(t.id)}
                  >
                    {t.label}
                  </button>
                ))}
              </nav>
              <div className="user">
                <span className="user-name">
                  {user.FirstName} {user.LastName}
                </span>
                <button type="button" className="btn btn-ghost btn-sm" onClick={signOut}>
                  Sign out
                </button>
              </div>
            </div>
          </header>

          <main className="content">
            {tab === "find" && (
              <FindRoom user={user} hold={hold} onHeld={updateHold} />
            )}
            {tab === "mine" && (
              <MyReservations
                user={user}
                version={reservationsVersion}
                onChanged={onReservationsChanged}
              />
            )}
            {tab === "status" && <RoomStatus />}
          </main>

          {hold && (
            <HoldPanel
              hold={hold}
              onDone={(confirmed) => {
                updateHold(null);
                onReservationsChanged();
                if (confirmed) changeTab("mine");
              }}
            />
          )}
        </div>
      )}
    </>
  );
}
