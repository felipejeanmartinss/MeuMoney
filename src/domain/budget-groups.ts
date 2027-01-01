import { assertMinorUnits } from "./money";
import type { CategoryKind } from "@/types/database";

export type BudgetGroupCategory = {
  id: string; name: string; parentId: string | null;
  plannedAmountMinor: number; kind: CategoryKind;
};

export type BudgetGroup = {
  root: BudgetGroupCategory;
  children: BudgetGroupCategory[];
  planned: number;
};

/** Existing subcategory plans are folded into their parent when switching to group planning. */
export function buildBudgetGroups(categories: BudgetGroupCategory[], kind: CategoryKind): BudgetGroup[] {
  const byId = new Map(categories.map((row) => [row.id, row]));
  const groups = new Map<string, BudgetGroup>();
  for (const category of categories.filter((row) => row.kind === kind)) {
    let root = category;
    const seen = new Set([category.id]);
    while (root.parentId && byId.has(root.parentId) && !seen.has(root.parentId)) {
      root = byId.get(root.parentId)!;
      seen.add(root.id);
    }
    const group = groups.get(root.id) ?? { root, children: [], planned: 0 };
    group.planned = assertMinorUnits(group.planned + category.plannedAmountMinor);
    if (category.id !== root.id) group.children.push(category);
    groups.set(root.id, group);
  }
  return [...groups.values()].sort((left, right) => right.planned - left.planned || left.root.name.localeCompare(right.root.name, "pt-BR"));
}
