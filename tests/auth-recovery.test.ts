import { describe, expect, it } from "vitest";
import { parsePasswordRecoveryFragment } from "../src/utils/auth-recovery";

describe("link de recuperação de senha", () => {
  it("extrai a sessão de um link de recuperação válido", () => {
    expect(parsePasswordRecoveryFragment("#access_token=acesso&refresh_token=renovacao&type=recovery"))
      .toEqual({ access_token: "acesso", refresh_token: "renovacao" });
  });

  it("não aceita links expirados ou de outro tipo", () => {
    expect(parsePasswordRecoveryFragment("#error=access_denied&error_code=otp_expired")).toBeNull();
    expect(parsePasswordRecoveryFragment("#access_token=acesso&refresh_token=renovacao&type=signup")).toBeNull();
    expect(parsePasswordRecoveryFragment("#access_token=acesso&type=recovery")).toBeNull();
  });
});
