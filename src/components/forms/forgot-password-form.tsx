"use client";

import { useState, type FormEvent } from "react";
import { Field, FormMessage, SubmitButton, inputClass } from "./form-controls";
import { getAuthErrorMessage, requestPasswordReset } from "@/services/auth/auth-service";
import { forgotPasswordSchema } from "@/utils/auth-validation";

export function ForgotPasswordForm() {
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [emailError, setEmailError] = useState<string>();
  const [requestError, setRequestError] = useState<string>();
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (pending) return;
    const form = new FormData(event.currentTarget);
    const parsed = forgotPasswordSchema.safeParse({ email: form.get("email") });
    if (!parsed.success) { setEmailError(parsed.error.issues[0]?.message); return; }
    setEmailError(undefined); setRequestError(undefined); setPending(true);
    try {
      const { error } = await requestPasswordReset(parsed.data.email);
      if (error) {
        setRequestError(getAuthErrorMessage(error));
        return;
      }
      setSent(true);
    } catch (error) {
      setRequestError(getAuthErrorMessage(error));
    } finally {
      setPending(false);
    }
  }
  if (sent) return <FormMessage tone="success">Se houver uma conta vinculada a esse e-mail, você receberá as instruções para criar uma nova senha.</FormMessage>;
  return <form onSubmit={handleSubmit} className="grid gap-5" noValidate>{requestError ? <FormMessage>{requestError}</FormMessage> : null}<Field label="E-mail" error={emailError}><input className={inputClass(Boolean(emailError))} name="email" type="email" autoComplete="email" inputMode="email" aria-invalid={Boolean(emailError)} /></Field><SubmitButton pending={pending}>Enviar instruções</SubmitButton></form>;
}
