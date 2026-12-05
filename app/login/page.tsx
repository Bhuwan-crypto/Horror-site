"use client";

import { useState, type FormEvent } from "react";
import { createClient } from "../../lib/supabase/client";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const [supabase] = useState(() => createClient());
  const router = useRouter();

  const [isSignup, setIsSignup] = useState(false);
  const [username, setUsername] = useState("");
  const [gender, setGender] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [guestName, setGuestName] = useState("");
  const [showGuestInput, setShowGuestInput] = useState(false);

  const handleAuth = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setLoading(true);
    setError("");
    setMessage("");

    try {
      if (isSignup) {
        if (!username.trim() || !gender) {
          throw new Error("Please enter your username and select your gender.");
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              username: username.trim(),
              gender,
            },
            emailRedirectTo: `${window.location.origin}/auth/callback`,
          },
        });

        if (error) throw error;

        if (data.session) {
          router.push("/");
          router.refresh();
        } else {
          setMessage("Account created! Check your email to verify it.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;

        router.push("/");
        router.refresh();
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Authentication failed."
      );
    } finally {
      setLoading(false);
    }
  };

  // GUEST LOGIN
  const handleGuestLogin = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const name = guestName.trim();

    if (name.length < 2) {
      setError("Name must contain at least 2 characters.");
      return;
    }

    if (name.length > 20) {
      setError("Name must be 20 characters or less.");
      return;
    }

    router.push(`/?guest=1&name=${encodeURIComponent(name)}`);
  };

  return (
    <main className="auth-page">
      <div className="auth-box">
        <h1>☠ THE ENTITY</h1>

        <p className="auth-subtitle">
          {showGuestInput
            ? "A new identity enters the darkness."
            : isSignup
            ? "Create your identity... if you dare."
            : "Your secrets are waiting."}
        </p>

        {!showGuestInput ? (
          <>
            {/* LOGIN / SIGNUP */}
            <form onSubmit={handleAuth}>
              {isSignup && (
                <>
                  <input
                    type="text"
                    placeholder="Choose a username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    minLength={3}
                    maxLength={20}
                    required
                  />

                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    required
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                    <option value="Prefer not to say">Prefer not to say</option>
                  </select>
                </>
              )}

              <input
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              <input
                type="password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={6}
                required
              />

              {error && <p className="auth-error">{error}</p>}
              {message && <p className="auth-message">{message}</p>}

              <button type="submit" disabled={loading}>
                {loading
                  ? "PLEASE WAIT..."
                  : isSignup
                  ? "CREATE ACCOUNT"
                  : "ENTER THE DARKNESS"}
              </button>
            </form>

            <p className="auth-switch">
              {isSignup ? "Already have an account?" : "New here?"}

              <button
                type="button"
                onClick={() => {
                  setIsSignup(!isSignup);
                  setError("");
                  setMessage("");
                }}
              >
                {isSignup ? " LOGIN" : " SIGN UP"}
              </button>
            </p>

            <div className="auth-divider">OR</div>

            <button
              type="button"
              className="guest-button"
              onClick={() => {
                setShowGuestInput(true);
                setError("");
                setMessage("");
              }}
            >
              CONTINUE AS GUEST
            </button>
          </>
        ) : (
          /* GUEST LOGIN ONLY */
          <div className="guest-form">
            <div className="guest-heading">
              <span className="guest-icon">☠</span>
              <h2>GUEST IDENTITY</h2>
              <p>What should I call you?</p>
            </div>

            <form onSubmit={handleGuestLogin}>
              <label htmlFor="guest-name">DISPLAY NAME</label>

              <input
                id="guest-name"
                type="text"
                value={guestName}
                onChange={(e) => {
                  setGuestName(e.target.value);
                  setError("");
                }}
                minLength={2}
                maxLength={20}
                autoFocus
                required
              />

              <div className="guest-input-footer">
                <span>{guestName.length}/20</span>
              </div>

              {error && <p className="auth-error">{error}</p>}

              <button type="submit" className="guest-button">
                ENTER THE DARKNESS →
              </button>

              <button
                type="button"
                className="guest-back-button"
                onClick={() => {
                  setShowGuestInput(false);
                  setGuestName("");
                  setError("");
                }}
              >
                ← BACK TO LOGIN
              </button>
            </form>
          </div>
        )}
      </div>
    </main>
  );
}