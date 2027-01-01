"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AuthPage } from "@/components/layout/auth-page";
import { completePasswordRecovery } from "@/services/auth/auth-service";

export default function PasswordRecoveryPage() {
  const started = useRef(false);
  const [message, setMessage] = useState("Validando o link de recuperação…");

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void completePasswordRecovery()
      .then((valid) => {
        if (valid) {
          window.location.replace("/update-password");
        } else {
          window.location.replace("/auth/status?state=invalid");
        }
      })
      .catch(() => setMessage("Não foi possível validar o link. Tente solicitar um novo e-mail."));
  }, []);

  return <AuthPage title="Recuperando acesso" description="Validando o link enviado ao seu e-mail."><p className="text-sm text-slate-700" role="status">{message}</p><Link href="/forgot-password" className="text-center text-sm font-semibold text-blue-700 hover:underline">Solicitar um novo link</Link></AuthPage>;
}
