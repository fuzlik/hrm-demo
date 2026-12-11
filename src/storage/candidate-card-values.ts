import type { CardValues } from '../scenario/card-template';

export type CandidateReview = {
  state: 'submitted' | 'returned' | 'approved';
  comments?: Record<string, string>;
};

export type CandidateAction = {
  id: string;
  at: string;
  actor: string;
  title: string;
  detail?: string;
};

export type CandidateFieldState = { hidden?: boolean; locked?: boolean; comment?: string; commentAuthor?: string };

type CandidateCardRecord = {
  format: 'candidate-card';
  values: CardValues;
  history: CandidateAction[];
  review?: CandidateReview;
  profile?: { stages?: string[]; fields?: Record<string, CandidateFieldState> };
};

const cardChanges = new EventTarget();
const cardChannel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('hrm.candidate-cards');
cardChannel?.addEventListener('message', ({ data }) => cardChanges.dispatchEvent(new CustomEvent('change', { detail: data })));

export function watchCandidateCards(programId: string, refresh: () => void) {
  function onChange(event: Event) {
    if ((event as CustomEvent).detail === programId) refresh();
  }
  cardChanges.addEventListener('change', onChange);
  return () => cardChanges.removeEventListener('change', onChange);
}

function notifyCardChange(programId: string) {
  cardChanges.dispatchEvent(new CustomEvent('change', { detail: programId }));
  cardChannel?.postMessage(programId);
}

function asCardRecord(value: unknown): CandidateCardRecord {
  if (value && typeof value === 'object' && 'format' in value && value.format === 'candidate-card') {
    return value as CandidateCardRecord;
  }
  return { format: 'candidate-card', values: value as CardValues ?? {}, history: [] };
}

function accessCardValues<T>(mode: IDBTransactionMode, access: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open('hrm.candidate-cards', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('values');
    opening.onerror = () => reject(opening.error);
    opening.onblocked = () => reject(new Error('Хранилище карточек недоступно'));
    opening.onsuccess = () => {
      const database = opening.result;
      const transaction = database.transaction('values', mode);
      const request = access(transaction.objectStore('values'));
      transaction.oncomplete = () => { database.close(); resolve(request.result); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
    };
  });
}

export async function readCandidateCard(programId: string, candidateId: string) {
  return asCardRecord(await accessCardValues('readonly', (store) => store.get([programId, candidateId])));
}

export async function readProgramCandidateValues(programId: string): Promise<Record<string, CardValues>> {
  const range = IDBKeyRange.bound([programId], [programId, []]);
  const values: Record<string, CardValues> = {};
  await accessCardValues('readonly', (store) => {
    const keys = store.getAllKeys(range);
    const records = store.getAll(range);
    records.onsuccess = () => {
      keys.result.forEach((key, index) => {
        values[(key as [string, string])[1]] = asCardRecord(records.result[index]).values;
      });
    };
    return records;
  });
  return values;
}

export async function updateCandidateCard(
  programId: string, candidateId: string, update: (current: CandidateCardRecord) => CandidateCardRecord,
) {
  let updated: CandidateCardRecord;
  let updateError: unknown;
  try {
    await accessCardValues('readwrite', (store) => {
      const key = [programId, candidateId];
      const request = store.get(key);
      request.onsuccess = () => {
        try {
          updated = update(asCardRecord(request.result));
          store.put(updated, key);
        } catch (error) {
          updateError = error;
          store.transaction.abort();
        }
      };
      return request;
    });
  } catch (error) {
    throw updateError ?? error;
  }
  notifyCardChange(programId);
  return updated!;
}

export function removeCandidateCard(programId: string, candidateId: string) {
  return accessCardValues('readwrite', (store) => store.delete([programId, candidateId]));
}

export function candidateAction(actor: string, title: string, detail?: string): CandidateAction {
  return { id: crypto.randomUUID(), at: new Date().toISOString(), actor, title, detail };
}

