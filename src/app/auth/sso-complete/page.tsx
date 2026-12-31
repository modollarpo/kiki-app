"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { auth } from "@/lib/api";
import { K } from "@/lib/kdls";

function readTokenFromFragment(): string | null {
  const hash = window.location.hash.startsWith("#") ? window.location.hash.slice(1) : window.location.hash;
  const token = new URLSearchParams(hash).get("token");
  return token && token.length > 0 ? token : null;
}

export default function SsoCompletePage() {
  const router = useRouter();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const finish = async () => {
      const token = readTokenFromFragment();
      // Remove the token from the address bar and history before any await.
      window.history.replaceState(null, "", window.location.pathname);
      if (!token) {
        router.replace("/auth/login");
        return;
      }
      try {
        const res = await auth.me(token);
        if (cancelled) return;
        useAuth.setState({ token, user: res.user, error: null, mfaRequired: false });
        router.replace("/dashboard");
      } catch {
        if (cancelled) return;
        setFailed(true);
        router.replace("/auth/login");
      }
    };

    void finish();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="min-h-screen flex items-center justify-center p-6" style={{ background: K.g950 }}>
      <p className="font-sans text-caption" style={{ color: K.t3 }} role="status">
        {failed ? "Sign-in could not be completed. Redirecting to login…" : "Completing sign-in…"}
      </p>
    </div>
  );
}
