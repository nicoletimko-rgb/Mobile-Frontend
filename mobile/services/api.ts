const base = process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '');

export const recipePhotoUrl = (id: number) => base + `/recipes/${id}/photo`;

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  if (!base) throw new Error('Set EXPO_PUBLIC_API_URL in mobile/.env and restart Expo.');
  let response: Response;
  try {
    response = await fetch(base + path, {
      method, headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your Wi-Fi and API address, then retry.');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.message ?? 'The server could not complete this request.');
  return result as T;
}

export function localDate(day = new Date()) {
  return [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'),
    String(day.getDate()).padStart(2, '0')].join('-');
}

export function plusDays(day: string, days: number) {
  const value = new Date(day + 'T12:00:00');
  value.setDate(value.getDate() + days);
  return localDate(value);
}

export function monday(day = localDate()) {
  return plusDays(day, -((new Date(day + 'T12:00:00').getDay() + 6) % 7));
}

export function money(cents: number) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
}

export function cents(value: string) {
  const match = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) throw new Error('Enter a dollar amount such as 4.99.');
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export const qty = (value: string) => Number(value).toLocaleString('en-US', { maximumFractionDigits: 4 });
export const units = 'g, kg, oz, lb, mL, L, cup, tbsp, tsp, fl oz, each';
