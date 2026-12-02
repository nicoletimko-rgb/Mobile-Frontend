export type Lot = { id: number; name: string; unit: string; remaining: string; location: string; expires: string | null; purchased: string };
export type Ingredient = { name: string; amount: string | null; unit: string; optional: boolean };
export type Recipe = {
  id: number; title: string; ingredients: Ingredient[]; servings: string; instructions: string;
  notes: string; minutes: number; favorite: boolean; source_url: string;
  has_photo?: boolean;
};
export type Meal = { id: number; date: string; slot: string; status: string; servings: string; snapshot: Recipe };
export type ShoppingItem = {
  id: number; name: string; remaining: string; unit: string; checked: boolean;
  estimated_cents: number | null; source: string; recipes?: string[]; packages?: number | null;
  required?: string; owned?: string;
};
export type Preview = { items: ShoppingItem[]; unresolved: { name: string; recipe: string }[]; known_cents: number; unknown_count: number };
export type Spending = {
  total_cents: number; budget_cents: number | null; remaining_cents: number | null;
  trip_count: number; daily: Record<string, number>; stores: Record<string, number>; categories: Record<string, number>;
};
export type Purchase = { name: string; line_cents: number; quantity: string; package_size: string | null;
  unit: string; inventory: boolean; list_id: number | null; location: string; category: string };
export type Trip = { id: number; request: { date: string; store: string; total_cents: number; items: Purchase[] } };
