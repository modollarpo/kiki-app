"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { useKikiStore } from "@/store";
import { useAuth } from "@/hooks/useAuth";
import { K } from "@/lib/kdls";
import { Button, Card, Input } from "@/components/ui";
import Image from "next/image";

export default function LoginPage() {
  const router = useRouter();
  const { addToast } = useKikiStore();
  const { login, loading: authLoading, error: authError, mfaRequired } = useAuth();
  const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  const demoEmail = process.env.NEXT_PUBLIC_DEMO_USER_EMAIL;
  const demoPassword = process.env.NEXT_PUBLIC_DEMO_USER_PASSWORD;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [screen, setScreen] = useState<"login"|"forgot"|"sso">("login");
  const [emailSent, setEmailSent] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(false);
  const [mfaCode, setMfaCode] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string; mfaCode?: string }>({});
  const [ssoAvailable, setSsoAvailable] = useState<{ google: boolean; linkedin: boolean } | null>(null);

  const validateEmail = (v: string) => {
    if (!v) return "Email is required";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "Enter a valid email address";
    return undefined;
  };

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/sso/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setSsoAvailable(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const ssoTab = Boolean(ssoAvailable && (ssoAvailable.google || ssoAvailable.linkedin));
  const tabList: Array<"login" | "forgot" | "sso"> = ["login", "forgot"];
  if (ssoTab) tabList.push("sso");
  const ssoProviders = [
    ...(ssoAvailable?.google ? [{ id: "google", label: "Google Workspace", color: "#4285F4" }] : []),
    ...(ssoAvailable?.linkedin ? [{ id: "linkedin", label: "LinkedIn", color: "#0A66C2" }] : []),
  ];

  const validatePassword = (v: string) => {
    if (!v) return "Password is required";
    if (v.length < 8) return "Password must be at least 8 characters";
    return undefined;
  };

  const handleLogin = async () => {
    const emailErr = validateEmail(email);
    const passErr = validatePassword(password);
    const mfaErr = mfaRequired && !mfaCode.trim() ? "Authenticator code is required" : undefined;
    setErrors({ email: emailErr, password: passErr, mfaCode: mfaErr });
    if (emailErr || passErr || mfaErr) return;

    const success = await login(email, password, mfaRequired ? mfaCode.trim() : undefined);
    if (success) {
      addToast("success", "Signed in successfully. Welcome back.");
      router.push("/dashboard");
    }
  };

  const handleForgotPassword = async () => {
    if (!email) {
      setErrors({ email: "Enter your email to reset password" });
      return;
    }
    const emailErr = validateEmail(email);
    if (emailErr) { setErrors({ email: emailErr }); return; }
    setSendingReset(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        addToast("error", data?.error || "Failed to send reset link");
        return;
      }
      setEmailSent(true);
    } catch {
      addToast("error", "Failed to send reset link");
    } finally {
      setSendingReset(false);
    }
  };

  const handleProviderLogin = (provider: string) => {
    if (provider === "Google Workspace") {
      window.location.href = "/api/auth/sso/google";
    } else if (provider === "LinkedIn") {
      window.location.href = "/api/auth/sso/linkedin";
    }
  };

  return (
    <div className="min-h-dvh flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-x-hidden" style={{ background: K.void }}>
      <div className="absolute inset-0 opacity-40 pointer-events-none" style={{ backgroundImage:`radial-gradient(circle,${K.g800} 1px,transparent 1px)`, backgroundSize:"32px 32px" }} />
      <div className="absolute pointer-events-none max-w-full overflow-hidden" style={{ top:"30%", left:"50%", transform:"translateX(-50%)", width:600, height:400, borderRadius:"50%", background:`radial-gradient(circle,${K.blueT} 0%,transparent 70%)`, filter:"blur(60px)" }} />

      <div className="relative text-center mb-8">
        <div className="inline-block cursor-pointer" onClick={() => router.push("/")}>
          <Image src="/images/kiki.png" alt="KIKI" width={44} height={44} className="block rounded-sm mx-auto mb-3" style={{ margin:3 }} />
        </div>
        <p className="font-semibold text-h4 text-t1">KIKI<span className="text-kblue">.</span>Agent</p>
        <p className="font-sans text-caption tracking-[0.05em] text-t3 mt-1">AUTONOMOUS LTV CAMPAIGN PLATFORM</p>
      </div>

      <div className="relative flex gap-1 mb-6 p-1 rounded-sm bg-g850">
        {tabList.map(s => (
          <button key={s} onClick={() => { setScreen(s); setErrors({}); }}
            className="px-3.5 py-[5px] font-sans text-caption font-semibold tracking-[0.06em] rounded-sm border-none uppercase cursor-pointer"
            style={{ background:screen===s?K.blue:"transparent", color:screen===s?"#FFFFFF":K.t3 }}>
            {s === "sso" ? "SSO" : s}
          </button>
        ))}
      </div>

      {screen === "login" && (
        <div className="relative w-full max-w-[380px]">
          <Card accent={K.blue}>
            <p className="font-sans font-bold text-h4 text-t1 mb-1.5">Sign in to your account</p>
            <p className="font-sans text-small text-t3 mb-[22px]">Enterprise-grade ad platform. GDPR & CCPA compliant.</p>

            {authError && (
              <div className="px-3.5 py-2.5 rounded-sm mb-4" style={{ background:K.dangerT, border:`1px solid ${K.danger}40` }}>
                <p className="font-sans text-caption text-kdanger">{authError}</p>
              </div>
            )}

            <Input label="Work Email" type="email" placeholder="you@company.com" value={email} onChange={v => { setEmail(v); setErrors(e => ({...e, email: undefined})); }} error={errors.email} style={{ marginBottom:12 }} />
            <div className="mb-1.5">
              <div className="flex items-center justify-between mb-1.5">
                <p className="font-sans text-caption tracking-[0.06em] text-t3 uppercase">Password</p>
                <button onClick={() => setScreen("forgot")} className="font-sans text-caption bg-transparent border-none cursor-pointer" style={{ color: K.tBlue }}>Forgot?</button>
              </div>
              <Input type="password" placeholder="••••••••" value={password} onChange={v => { setPassword(v); setErrors(e => ({...e, password: undefined})); }} error={errors.password} suffix="👁" />
            </div>
            {mfaRequired && (
              <div className="mb-3">
                <Input
                  label="Authenticator Code"
                  placeholder="123456 or backup code"
                  value={mfaCode}
                  onChange={v => { setMfaCode(v); setErrors(e => ({ ...e, mfaCode: undefined })); }}
                  error={errors.mfaCode}
                />
                <p className="font-sans text-caption text-t3 mt-1">Open your authenticator app and enter the 6-digit code.</p>
              </div>
            )}
            <div className="flex items-center gap-2 mb-5 mt-2 cursor-pointer" onClick={() => setKeepSignedIn(!keepSignedIn)}>
              <div className="flex-shrink-0 flex items-center justify-center w-[14px] h-[14px] rounded-sm transition-all duration-150" style={{ border:`2px solid ${keepSignedIn ? K.blue : K.control}`, background: keepSignedIn ? K.blue : "transparent" }}>
                {keepSignedIn && <span className="text-white text-caption font-bold">✓</span>}
              </div>
              <span className="font-sans text-caption text-t3">Keep me signed in for 30 days</span>
            </div>
            <Button full size="lg" loading={authLoading} onClick={handleLogin}>Sign In →</Button>
            {DEMO_MODE && demoEmail && demoPassword && (
              <Button full variant="ghost" size="sm" onClick={() => { setEmail(demoEmail); setPassword(demoPassword); setTimeout(() => handleLogin(), 100); }} className="mt-3">🚀 Demo Login ({demoEmail})</Button>
            )}
            <div className="my-3 h-px" style={{ background:`linear-gradient(90deg,transparent,${K.control},transparent)` }} />
            {ssoTab && (
              <Button full variant="secondary" size="md" onClick={() => setScreen("sso")} icon={<span>⬡</span>}>Sign in with SSO</Button>
            )}
            <p className="font-sans text-caption text-t4 text-center mt-4">
              No account?{" "}
              <span style={{ color: K.tBlue, cursor:"pointer" }} onClick={() => router.push("/auth/signup")}>Create account →</span>
            </p>
          </Card>
        </div>
      )}

      {screen === "forgot" && (
        <div className="relative w-full max-w-[380px]">
          <Card>
            {emailSent ? (
              <div className="text-center py-4">
                <div className="text-display mb-4">✉</div>
                <p className="font-sans font-bold text-h4 text-t1 mb-2">Check your inbox</p>
                <p className="font-sans text-small text-t3 leading-[1.6]">We sent a reset link to <span className="text-t1">{email}</span>. Expires in 15 min.</p>
                <Button variant="ghost" size="md" className="mt-5" onClick={() => { setEmailSent(false); setScreen("login"); }}>← Back to sign in</Button>
              </div>
            ) : (
              <>
                <p className="font-sans font-bold text-h4 text-t1 mb-1.5">Reset your password</p>
                <p className="font-sans text-small text-t3 mb-[22px] leading-[1.5]">Enter your work email and we&apos;ll send a secure reset link.</p>
                <Input label="Work Email" type="email" placeholder="you@company.com" value={email} onChange={v => { setEmail(v); setErrors({}); }} error={errors.email} style={{ marginBottom:16 }} />
                <Button full size="lg" onClick={handleForgotPassword}>Send Reset Link →</Button>
                <p className="font-sans text-caption text-t4 text-center mt-3.5">
                  <span style={{ color: K.tBlue, cursor:"pointer" }} onClick={() => setScreen("login")}>← Back to sign in</span>
                </p>
              </>
            )}
          </Card>
        </div>
      )}

      {screen === "sso" && (
        <div className="relative w-full max-w-[380px]">
          <Card accent={K.oaas}>
            <p className="font-sans font-bold text-h4 text-t1 mb-1.5">Single Sign-On</p>
            <p className="font-sans text-small text-t3 mb-[22px]">Continue with your identity provider</p>
            <div className="flex gap-2.5">
              {ssoProviders.map(p => (
                <button key={p.id} onClick={() => handleProviderLogin(p.label)}
                  className="flex-1 px-2 py-2 rounded-sm font-sans text-caption text-t2 cursor-pointer text-center transition-all duration-150"
                  style={{ background:K.g850, border:`1px solid ${K.control}` }}
                  onMouseEnter={e => { e.currentTarget.style.background = K.g800; e.currentTarget.style.borderColor = K.blue4; }}
                  onMouseLeave={e => { e.currentTarget.style.background = K.g850; e.currentTarget.style.borderColor = K.control; }}>
                  <div className="w-6 h-6 rounded-full mx-auto mb-[5px] flex items-center justify-center font-semibold text-caption" style={{ background:`${p.color}18`, color:p.color }}>{p.label[0]}</div>
                  {p.label}
                </button>
              ))}
            </div>
            <p className="font-sans text-caption text-t4 text-center mt-3.5">
              <span style={{ color: K.tBlue, cursor:"pointer" }} onClick={() => setScreen("login")}>← Use email instead</span>
            </p>
          </Card>
        </div>
      )}

      <p className="relative mt-8 font-sans text-caption tracking-[0.06em] text-t3">
        BY SIGNING IN YOU AGREE TO OUR{" "}
        <span style={{ color:K.t3, cursor:"pointer" }} onClick={() => router.push("/terms")}>TERMS OF SERVICE</span>
        {" & "}
        <span style={{ color:K.t3, cursor:"pointer" }} onClick={() => router.push("/privacy")}>PRIVACY POLICY</span>
      </p>
    </div>
  );
}
