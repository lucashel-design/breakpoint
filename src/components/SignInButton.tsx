"use client";

import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import { signInWithGitHub } from "@/app/auth/actions";
import { HudButton } from "@/components/hud/HudButton";

/**
 * Two bugs this avoids:
 * 1. A click before hydration did nothing (the old button only had onClick).
 *    A form with a Server Action submits even without JavaScript.
 * 2. Coming back from GitHub with the Back button restored the page from the
 *    back/forward cache with the button stuck on "Redirecting…". On `pageshow`
 *    from that cache, the form is remounted fresh (new key).
 */
export function SignInButton() {
  const [instance, setInstance] = useState(0);

  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setInstance((n) => n + 1);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  return <SignInForm key={instance} />;
}

function SignInForm() {
  // useActionState keeps the progressive enhancement and shows the error
  // returned when the sign-in rate limit is hit (ADR 015).
  const [state, action] = useActionState(signInWithGitHub, null);
  return (
    <form action={action} className="flex flex-col items-start gap-3">
      <Submit />
      {state?.error && (
        <p role="alert" className="text-critical">
          {state.error}
        </p>
      )}
    </form>
  );
}

function Submit() {
  const { pending } = useFormStatus();
  return (
    <HudButton type="submit" variant="primary" aria-busy={pending}>
      {pending ? "Redirecting…" : "Sign in with GitHub"}
    </HudButton>
  );
}
