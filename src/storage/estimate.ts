import { calculateEstimate, type Estimate } from '../scenario/estimate';

const storageKey = 'demo.estimate';
const schemaVersion = 1;

export function readEstimate(): Estimate | null {
  const saved = localStorage.getItem(storageKey);
  if (saved === null) return null;

  const snapshot: unknown = JSON.parse(saved);
  if (typeof snapshot !== 'object' || snapshot === null ||
      !('schemaVersion' in snapshot) || snapshot.schemaVersion !== schemaVersion ||
      !('quantity' in snapshot) || typeof snapshot.quantity !== 'number' ||
      !('unitPrice' in snapshot) || typeof snapshot.unitPrice !== 'number') {
    throw new Error('Invalid estimate snapshot');
  }

  const calculation = calculateEstimate({ quantity: snapshot.quantity, unitPrice: snapshot.unitPrice });
  if ('errors' in calculation) throw new Error('Invalid estimate values');
  return calculation.estimate;
}

export function saveEstimate({ quantity, unitPrice }: Estimate): void {
  localStorage.setItem(storageKey, JSON.stringify({ schemaVersion, quantity, unitPrice }));
}

export function clearEstimate(): void {
  localStorage.removeItem(storageKey);
}
