import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env";
import { createClient } from "@/services/supabase/client";
import type { Database } from "@/types/database";
import { parsePasswordRecoveryFragment } from "@/utils/auth-recovery";

type SignUpInput = { fullName: string; email: string; password: string };

export function getAuthErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("invalid login credentials")) return "E-mail ou senha incorretos.";
  if (message.includes("email not confirmed")) return "Confirme seu e-mail antes de entrar.";
  if (message.includes("user already registered")) return "Não foi possível concluir o cadastro. Tente entrar ou recuperar sua senha.";
  if (message.includes("password")) return "A senha não atende aos requisitos de segurança.";
  if (message.includes("rate limit")) return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
  return "Não foi possível concluir a operação. Tente novamente.";
}

export async function signUp({ fullName, email, password }: SignUpInput) {
  const supabase = createClient();
  return supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName },
      emailRedirectTo: `${window.location.origin}/auth/callback?next=/dashboard`,
    },
  });
}

export async function signIn(email: string, password: string) {
  return createClient().auth.signInWithPassword({ email, password });
}

export async function requestPasswordReset(email: string) {
  const env = getPublicEnv();
  const recoveryClient = createSupabaseClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
  return recoveryClient.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/auth/recovery`,
  });
}

export async function completePasswordRecovery() {
  const session = parsePasswordRecoveryFragment(window.location.hash);
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
  if (!session) return false;
  const { error } = await createClient().auth.setSession(session);
  return !error;
}

export async function updatePassword(password: string) {
  const supabase = createClient();
  const result = await supabase.auth.updateUser({ password });
  if (!result.error) await supabase.auth.signOut({ scope: "global" });
  return result;
}

export async function hasRecoverySession() {
  const { data } = await createClient().auth.getSession();
  return Boolean(data.session);
}
