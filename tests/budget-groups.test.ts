import { describe, expect, it } from "vitest";
import { buildBudgetGroups } from "../src/domain/budget-groups";

describe("orçamento por grupo", () => {
  it("consolida planejamento legado das subcategorias no grupo sem perder centavos", () => {
    const groups = buildBudgetGroups([
      { id: "parent", name: "Transporte", parentId: null, plannedAmountMinor: 1001, kind: "expense" },
      { id: "child", name: "Seguro", parentId: "parent", plannedAmountMinor: 324617, kind: "expense" },
    ], "expense");
    expect(groups).toHaveLength(1);
    expect(groups[0].planned).toBe(325618);
    expect(groups[0].children.map((row) => row.name)).toEqual(["Seguro"]);
  });
  it("mantém receita e despesa separadas", () => {
    const rows = [
      { id: "salary", name: "Salário", parentId: null, plannedAmountMinor: 10000, kind: "income" as const },
      { id: "rent", name: "Moradia", parentId: null, plannedAmountMinor: 2000, kind: "expense" as const },
    ];
    expect(buildBudgetGroups(rows, "income").map((group) => group.root.id)).toEqual(["salary"]);
    expect(buildBudgetGroups(rows, "expense").map((group) => group.root.id)).toEqual(["rent"]);
  });
});
