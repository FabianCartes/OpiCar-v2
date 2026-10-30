export type DataChange = { entity: 'reviews' | 'favorites' | 'packages' | 'profile'; userId?: string };
const listeners = new Set<(change: DataChange) => void>();

export function onDataChange(listener: (change: DataChange) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function emitDataChange(change: DataChange): void {
  listeners.forEach(listener => listener(change));
}
