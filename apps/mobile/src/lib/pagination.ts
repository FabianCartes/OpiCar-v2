import { requireSuccess } from './serviceErrors';

export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
  message = 'No se pudieron cargar los datos.'
): Promise<T[]> {
  const rows: T[] = [];
  // Advance by returned rows, so a lower server-side max_rows cannot truncate data.
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + 499);
    requireSuccess(error, message);
    if (!data?.length) return rows;
    rows.push(...data as T[]);
  }
}
