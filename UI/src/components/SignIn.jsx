import { useState } from "react";
import { toast } from "sonner";
import { api } from "../api.js";

const MIN_PASSWORD = 8;

export default function SignIn({ onSignIn }) {
  const [mode, setMode] = useState("signin");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const creating = mode === "create";

  const switchMode = (next) => {
    setMode(next);
    setError("");
    setPassword("");
    setConfirm("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    if (creating) {
      if (password.length < MIN_PASSWORD) {
        setError(`Password must be at least ${MIN_PASSWORD} characters.`);
        return;
      }
      if (password !== confirm) {
        setError("Passwords don't match.");
        return;
      }
    }

    setBusy(true);
    try {
      if (creating) {
        await api.registerUser({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
        });
      }
      const res = await api.authenticateUser(email.trim(), password);
      if (creating) toast.success(`Welcome, ${res.data.FirstName}! Your account is ready.`);
      onSignIn(res.data);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <div className="signin">
      <form className="card signin-card" onSubmit={submit}>
        <div className="brand brand-lg">
          <span className="brand-mark" aria-hidden="true" />
          StudyroomSniffer
        </div>
        <p className="muted signin-sub">
          {creating ? "Create an account to find and reserve a study room." : "Sign in to find and reserve a study room."}
        </p>

        {creating && (
          <div className="field-row">
            <label className="field">
              <span className="field-label">First name</span>
              <input
                autoComplete="given-name"
                required
                maxLength={50}
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
              />
            </label>
            <label className="field">
              <span className="field-label">Last name</span>
              <input
                autoComplete="family-name"
                required
                maxLength={50}
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
              />
            </label>
          </div>
        )}

        <label className="field">
          <span className="field-label">Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            maxLength={100}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="field-label">Password</span>
          <input
            type="password"
            autoComplete={creating ? "new-password" : "current-password"}
            required
            maxLength={100}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {creating && <span className="hint">At least {MIN_PASSWORD} characters.</span>}
        </label>

        {creating && (
          <label className="field">
            <span className="field-label">Confirm password</span>
            <input
              type="password"
              autoComplete="new-password"
              required
              maxLength={100}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </label>
        )}

        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {creating ? (busy ? "Creating account…" : "Create account") : busy ? "Signing in…" : "Sign in"}
        </button>

        <p className="signin-switch muted">
          {creating ? "Already have an account?" : "New here?"}{" "}
          <button
            type="button"
            className="link-btn"
            disabled={busy}
            onClick={() => switchMode(creating ? "signin" : "create")}
          >
            {creating ? "Sign in" : "Create an account"}
          </button>
        </p>
      </form>
    </div>
  );
}
