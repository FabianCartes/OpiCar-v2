type Review = { id: string; rating: number; body: string; updated_at?: string };

/** Revision for cache invalidation, not a signature or authentication primitive. */
export function reviewFingerprint(reviews: Pick<Review, 'id' | 'rating' | 'body' | 'updated_at'>[]): string {
  const value = JSON.stringify([...reviews].sort((a, b) => a.id.localeCompare(b.id))
    .map(review => [review.id, review.rating, review.body, review.updated_at || '']));
  let hash = 2166136261;
  let second = 5381;
  for (let i = 0; i < value.length; i++) {
    hash = Math.imul(hash ^ value.charCodeAt(i), 16777619);
    second = Math.imul(second, 33) ^ value.charCodeAt(i);
  }
  return `v1:${(hash >>> 0).toString(16)}:${(second >>> 0).toString(16)}:${value.length}`;
}
