"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type LoginFormProps = {
  initialMode: "login" | "signup";
  initialError?: string;
};

function getAuthErrorMessage(error: unknown) {
  if (error instanceof Error && /failed to fetch|fetch failed|networkerror/i.test(error.message)) {
    return "Could not reach Supabase. Check that the project URL and publishable key belong to the same active project, then check your internet connection.";
  }

  if (error instanceof Error && /unsupported provider/i.test(error.message)) {
    return "Google sign-in is not enabled yet. Enable the Google provider in your Supabase Auth settings.";
  }

  return error instanceof Error ? error.message : "Unable to authenticate. Please try again.";
}

export default function LoginForm({ initialMode, initialError = "" }: LoginFormProps) {
  const router = useRouter();
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(initialError);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");

    try {
      const supabase = createClient();
      const result =
        mode === "signup"
          ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } })
          : await supabase.auth.signInWithPassword({ email, password });

      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) {
        setNotice("Check your email to confirm your account, then sign in.");
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch (submitError) {
      setError(getAuthErrorMessage(submitError));
    } finally {
      setBusy(false);
    }
  }

  async function signInWithGoogle() {
    setError("");
    setBusy(true);
    try {
      const supabase = createClient();
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });
      if (authError) throw authError;
    } catch (authError) {
      setError(getAuthErrorMessage(authError));
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-5 py-10">
      <section className="w-full max-w-md rounded-3xl bg-white p-7 shadow-sm sm:p-9">
        <Link className="text-lg font-bold text-[#167c63]" href="/">ChatSeller</Link>
        <h1 className="mt-7 text-2xl font-bold">{mode === "signup" ? "Create your account" : "Welcome back"}</h1>
        <p className="mt-2 text-sm text-[#64736d]">{mode === "signup" ? "Start setting up your shop assistant." : "Sign in to manage your business."}</p>
        <button className="mt-6 w-full rounded-xl border border-emerald-900/15 px-4 py-3 font-semibold hover:bg-[#f7f8f6] disabled:opacity-60" disabled={busy} onClick={signInWithGoogle} type="button">
          {busy ? "Please wait…" : "Continue with Google"}
        </button>
        <div className="my-5 flex items-center gap-3 text-xs text-[#64736d]"><span className="h-px flex-1 bg-emerald-900/10" />OR EMAIL<span className="h-px flex-1 bg-emerald-900/10" /></div>
        <form className="space-y-4" onSubmit={submit}>
          <label className="block text-sm font-semibold" htmlFor="email">Email address
            <input autoComplete="email" className="mt-2 w-full rounded-xl border border-emerald-900/15 px-4 py-3 font-normal outline-none focus:border-[#167c63]" id="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} />
          </label>
          <label className="block text-sm font-semibold" htmlFor="password">Password
            <input autoComplete={mode === "signup" ? "new-password" : "current-password"} className="mt-2 w-full rounded-xl border border-emerald-900/15 px-4 py-3 font-normal outline-none focus:border-[#167c63]" id="password" minLength={8} onChange={(event) => setPassword(event.target.value)} required type="password" value={password} />
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          {notice && <p className="text-sm text-[#167c63]" role="status">{notice}</p>}
          <button className="w-full rounded-xl bg-[#167c63] px-4 py-3 font-semibold text-white disabled:opacity-60" disabled={busy} type="submit">
            {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-[#64736d]">
          {mode === "signup" ? "Already have an account?" : "New to ChatSeller?"}{" "}
          <button className="font-semibold text-[#167c63]" onClick={() => { setMode(mode === "signup" ? "login" : "signup"); setError(""); setNotice(""); }} type="button">
            {mode === "signup" ? "Sign in" : "Create an account"}
          </button>
        </p>
      </section>
    </main>
  );
}
