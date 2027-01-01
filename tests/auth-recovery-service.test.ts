import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { requestPasswordReset } from "../src/services/auth/auth-service";

vi.mock("@supabase/supabase-js", () => ({ createClient: vi.fn() }));
vi.mock("../src/lib/env", () => ({
  getPublicEnv: () => ({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "public-test-key" }),
}));

const resetPasswordForEmail = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("window", { location: { origin: "https://app.example" } });
  vi.mocked(createSupabaseClient).mockReturnValue({ auth: { resetPasswordForEmail } } as never);
  resetPasswordForEmail.mockResolvedValue({ error: null });
});

afterEach(() => vi.unstubAllGlobals());

describe("solicitação de recuperação", () => {
  it("usa fluxo implícito somente no envio do e-mail para funcionar entre navegadores", async () => {
    await requestPasswordReset("usuario@example.com");

    expect(createSupabaseClient).toHaveBeenCalledWith(
      "https://example.supabase.co",
      "public-test-key",
      { auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
    );
    expect(resetPasswordForEmail).toHaveBeenCalledWith("usuario@example.com", {
      redirectTo: "https://app.example/auth/recovery",
    });
  });
});
