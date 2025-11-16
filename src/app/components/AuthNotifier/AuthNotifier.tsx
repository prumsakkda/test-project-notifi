// components/AuthNotifier.tsx
"use client";

import { supabase } from "@/app/lip/supabaseClient";
import { useEffect } from "react";


type Payload = {
  event: "login" | "logout" | "register";
  user: {
    id: string;
    email?: string | null;
    created_at?: string | null;
  };
  timestamp: string;
};

export default function AuthNotifier() {
  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        try {
          // event: "SIGNED_IN" | "SIGNED_OUT" | ...
          if (event === "SIGNED_IN") {
            const user = session?.user;
            if (!user) return;

            // Heuristic to detect "register" vs existing user:
            // If user's created_at is within last 60s => treat as register.
            const createdAt = (user as any).created_at;
            const now = Date.now();
            let isRegister = false;
            if (createdAt) {
              const createdMs = new Date(createdAt).getTime();
              if (!Number.isNaN(createdMs) && now - createdMs < 60 * 1000) {
                isRegister = true;
              }
            }

            const payload: Payload = {
              event: isRegister ? "register" : "login",
              user: {
                id: user.id,
                email: (user as any).email ?? null,
                created_at: createdAt ?? null,
              },
              timestamp: new Date().toISOString(),
            };

            await fetch("/api/notify-auth", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-webhook-secret": process.env.NEXT_PUBLIC_AUTH_NOTIFY_SECRET || "",
              },
              body: JSON.stringify(payload),
            }).catch((e) => {
              console.error("notify-auth error:", e);
            });
          } else if (event === "SIGNED_OUT") {
            const payload = {
              event: "logout",
              user: {
                id: session?.user?.id ?? "unknown",
                email: session?.user?.email ?? null,
              },
              timestamp: new Date().toISOString(),
            };
            await fetch("/api/notify-auth", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-webhook-secret": process.env.NEXT_PUBLIC_AUTH_NOTIFY_SECRET || "",
              },
              body: JSON.stringify(payload),
            }).catch((e) => {
              console.error("notify-auth error:", e);
            });
          }
        } catch (err) {
          console.error("AuthNotifier caught", err);
        }
      }
    );

    return () => {
      listener?.subscription?.unsubscribe();
    };
  }, []);

  return null;
}
