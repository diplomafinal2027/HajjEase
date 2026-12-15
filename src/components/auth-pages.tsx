import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Fingerprint, XCircle } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { errorMessage, meKey, safeNext, useMe } from "../lib/api";
import { forgotPasswordFn, loginFn, registerFn, resendVerificationFn, resetPasswordFn, verifyEmailFn } from "../server/auth.fn";
import { Brand, Eyebrow } from "./site";
import { Field, inputClass } from "./ui-kit";

export type AuthKind = "login" | "register" | "forgot" | "reset" | "verify";

const TITLES: Record<AuthKind, [string, string]> = {
  login: ["Welcome back", "Sign in to continue to your space."],
  register: ["Begin with HajjEase", "Create a place to keep your pilgrimage plans together."],
  forgot: ["Reset your password", "Enter your email and we'll send you a reset link."],
  reset: ["Choose a new password", "Choose a new password for your account."],
  verify: ["Verify your email", "Confirm your email address to secure your account."],
};

export function AuthPage({ kind, token, next }: { kind: AuthKind; token?: string | undefined; next?: string | undefined }) {
  const router = useRouter();
  const client = useQueryClient();
  const { data: me } = useMe();
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", password: "", confirm: "" });
  const [formError, setFormError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [sent, setSent] = useState(false);
  const [verifyState, setVerifyState] = useState<"idle" | "working" | "ok" | "failed">("idle");
  const verifyRan = useRef(false);
  const set = (patch: Partial<typeof form>) => {
    setFormError("");
    setForm((f) => ({ ...f, ...patch }));
  };
  const [title, copy] = TITLES[kind];

  useEffect(() => {
    if (kind !== "verify" || !token || verifyRan.current) return;
    verifyRan.current = true;
    setVerifyState("working");
    verifyEmailFn({ data: { token } })
      .then(async () => { setVerifyState("ok"); await client.invalidateQueries({ queryKey: meKey }); })
      .catch(() => setVerifyState("failed"));
  }, [kind, token, client]);

  const go = async (target: string) => {
    await client.invalidateQueries({ queryKey: meKey });
    await router.invalidate();
    router.history.push(target);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setFormError("");
    try {
      if (kind === "login") {
        const result = await loginFn({ data: { email: form.email, password: form.password } });
        await go(safeNext(next) ?? result.next);
      } else if (kind === "register") {
        await registerFn({ data: { fullName: form.fullName, email: form.email, password: form.password, ...(form.phone ? { phone: form.phone } : {}) } });
        toast.success("Account created. Welcome to HajjEase!");
        await go(safeNext(next) ?? "/verify-email");
      } else if (kind === "forgot") {
        await forgotPasswordFn({ data: { email: form.email } });
        setSent(true);
      } else if (kind === "reset") {
        if (form.password !== form.confirm) throw new Error("Passwords do not match.");
        if (!token) throw new Error("This reset link is missing its token. Request a new one.");
        await resetPasswordFn({ data: { token, password: form.password } });
        setSent(true);
      }
    } catch (error) {
      setFormError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      const result = await resendVerificationFn();
      toast.success(result.already ? "Your email is already verified." : "Verification email sent.");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const button = kind === "login" ? "Sign in" : kind === "register" ? "Create account" : kind === "forgot" ? "Send reset link" : "Save password";

  return (
    <div className="min-h-screen bg-background lg:grid lg:grid-cols-[1.02fr_.98fr]">
      <section className="relative hidden overflow-hidden bg-primary lg:flex lg:min-h-screen lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <img src="/hajj-ease-kaaba.jpg" alt="" width="1792" height="1008" fetchPriority="high" className="absolute inset-0 size-full object-cover opacity-35" />
        <div className="absolute inset-0 bg-linear-to-t from-primary via-primary/80 to-primary/50" />
        <div className="relative">
          <Brand inverse />
          <div className="mt-20 max-w-lg">
            <Eyebrow light>A journey held with care</Eyebrow>
            <p className="font-serif text-5xl leading-tight text-primary-foreground">A little more peace of mind, at every step.</p>
            <p className="mt-5 text-base leading-7 text-primary-foreground/70">Your plans, family details, documents, and itinerary — together in one thoughtful space.</p>
          </div>
        </div>
        <p className="relative text-xs text-primary-foreground/60">HajjEase</p>
      </section>
      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden"><Brand /></div>
          <Link to="/" className="hidden text-xs font-semibold text-primary hover:underline lg:inline-flex">← Back to HajjEase</Link>
          <div className="mt-2 rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
            <div className="mb-6 grid size-11 place-items-center rounded-xl bg-primary/8 text-primary"><Fingerprint className="size-5" /></div>
            <h1 className="font-serif text-3xl text-foreground">{title}</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{copy}</p>

            {kind === "verify" ? (
              <div className="mt-6 grid gap-4" aria-live="polite">
                {verifyState === "working" && <p className="text-sm text-muted-foreground">Verifying your email…</p>}
                {verifyState === "ok" && <p className="flex items-center gap-2 rounded-xl bg-success/10 p-4 text-sm font-medium text-success"><CheckCircle2 className="size-4" />Your email is verified. Thank you!</p>}
                {verifyState === "failed" && <p className="flex items-center gap-2 rounded-xl bg-destructive/10 p-4 text-sm font-medium text-destructive"><XCircle className="size-4" />This link is invalid or has expired.</p>}
                {verifyState === "idle" && <p className="rounded-xl bg-muted p-4 text-sm leading-6 text-muted-foreground">We sent a verification link to your email address. Open it to finish setting up your account.</p>}
                {me && !me.emailVerified && verifyState !== "ok" && <button type="button" onClick={() => void resend()} className="h-11 w-full rounded-xl border border-border text-sm font-semibold text-foreground">Resend verification email</button>}
                {me ? <Link to="/" className="text-sm font-semibold text-primary">Continue to HajjEase →</Link> : <Link to="/login" className="text-sm font-semibold text-primary">Sign in →</Link>}
              </div>
            ) : sent ? (
              <div className="mt-6 grid gap-4" aria-live="polite">
                <p className="flex items-start gap-2 rounded-xl bg-success/10 p-4 text-sm leading-6 text-success"><CheckCircle2 className="mt-0.5 size-4 shrink-0" />{kind === "forgot" ? "If an account exists for that email, a reset link is on its way. It expires in one hour." : "Your password has been changed. You can sign in now."}</p>
                <Link to="/login" className="text-sm font-semibold text-primary">Go to sign in →</Link>
              </div>
            ) : (
              <form onSubmit={submit} className="mt-6 grid gap-4">
                {formError && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive">{formError}</p>}
                {kind === "register" && <Field label="Full name"><input required autoComplete="name" value={form.fullName} onChange={(e) => set({ fullName: e.target.value })} placeholder="Your full name" className={inputClass} /></Field>}
                {kind !== "reset" && <Field label="Email address"><input required type="email" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} placeholder="you@example.com" className={inputClass} /></Field>}
                {kind === "register" && <Field label="Phone (optional)"><input autoComplete="tel" inputMode="tel" value={form.phone} onChange={(e) => set({ phone: e.target.value })} className={inputClass} /></Field>}
                {(kind === "login" || kind === "register" || kind === "reset") && (
                  <Field label={kind === "reset" ? "New password" : "Password"} help={kind !== "login" ? "At least 8 characters, with a letter and a number." : undefined}>
                    <div className="relative">
                      <input required type={showPassword ? "text" : "password"} minLength={kind === "login" ? 1 : 8} autoComplete={kind === "login" ? "current-password" : "new-password"} value={form.password} onChange={(e) => set({ password: e.target.value })} placeholder="At least 8 characters" className={`${inputClass} pr-12`} />
                      <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                  </Field>
                )}
                {kind === "reset" && <Field label="Confirm new password">
                  <div className="relative">
                    <input required type={showConfirm ? "text" : "password"} minLength={8} autoComplete="new-password" value={form.confirm} onChange={(e) => set({ confirm: e.target.value })} placeholder="Enter your password again" className={`${inputClass} pr-12`} />
                    <button type="button" onClick={() => setShowConfirm((visible) => !visible)} aria-label={showConfirm ? "Hide confirmation password" : "Show confirmation password"} aria-pressed={showConfirm} className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center rounded-r-xl text-muted-foreground hover:text-foreground focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring">
                      {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </Field>}
                <button type="submit" disabled={busy} className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60">{busy ? "Please wait…" : button}<ArrowRight className="size-4" /></button>
              </form>
            )}
            {kind === "login" && <div className="mt-5 flex justify-between gap-3 text-xs"><Link to="/forgot-password" className="font-semibold text-primary">Forgot password?</Link><Link to="/register" search={next ? { next } : {}} className="font-semibold text-primary">Create account</Link></div>}
            {kind === "register" && <p className="mt-5 text-center text-xs text-muted-foreground">Already have an account? <Link to="/login" search={next ? { next } : {}} className="font-semibold text-primary">Sign in</Link></p>}
          </div>
        </div>
      </section>
    </div>
  );
}
