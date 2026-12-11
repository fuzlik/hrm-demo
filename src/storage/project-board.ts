import { initialProjectBoard, withProjectDiagram } from '../demo-data/project-board-diagram';
import type { ProjectBoardState } from '../scenario/project-board';
import { boardFileDirectory, boardsMatch, isRecord, mergeBoard, parseBoard, parseBoardEdit, type BoardEdit } from '../scenario/project-board-snapshot';

type Cache = { board: ProjectBoardState; base: ProjectBoardState; pending?: BoardEdit };
type SaveStatus = 'loading' | 'saving' | 'file' | 'browser' | 'retry' | 'unsaved';
type Snapshot = { board: ProjectBoardState; status: SaveStatus; ready: boolean };
const projectBoardKey = (programId: string) => `hrm.project-board.v1.${programId}`;

function parseCache(raw: string | null): Cache | undefined {
  const stored: unknown = JSON.parse(raw ?? 'null');
  if (!isRecord(stored)) return;
  return {
    board: withProjectDiagram(parseBoard(stored.board ?? stored)),
    base: stored.base ? withProjectDiagram(parseBoard(stored.base)) : initialProjectBoard,
    pending: import.meta.env.DEV && stored.pending ? parseBoardEdit(stored.pending) : undefined,
  };
}

function readCache(programId: string): Cache {
  const key = projectBoardKey(programId);
  if (import.meta.env.DEV) {
    try {
      const draft = parseCache(sessionStorage.getItem(key));
      if (draft) return draft;
    } catch { /* Other saved data can be loaded independently of this tab's draft. */ }
  }
  try {
    const stored = parseCache(localStorage.getItem(key));
    if (stored) return stored;
  } catch { /* The file on disk can still be loaded. */ }
  return { board: initialProjectBoard, base: initialProjectBoard };
}

function saveCache(programId: string, cache: Cache) {
  const key = projectBoardKey(programId);
  const data = JSON.stringify(cache);
  let savedInTab = false;
  if (import.meta.env.DEV) {
    try {
      if (cache.pending || !boardsMatch(cache.board, cache.base)) {
        sessionStorage.setItem(key, data);
        savedInTab = true;
      } else {
        sessionStorage.removeItem(key);
      }
    } catch { /* A shared browser copy may still be available. */ }
  }
  try {
    localStorage.setItem(key, data);
    return true;
  } catch {
    return savedInTab;
  }
}

async function fetchBoardFile(programId: string, edit?: BoardEdit) {
  const url = `${import.meta.env.BASE_URL}${boardFileDirectory}/${encodeURIComponent(programId)}.json`;
  const options: RequestInit = edit
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(edit) }
    : { cache: 'no-store' };
  const send = () => fetch(url, { ...options, signal: AbortSignal.timeout(10_000) });
  let response = await send();
  for (let attempt = 0; edit && response.status === 409 && attempt < 2; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 120 * (attempt + 1)));
    response = await send();
  }
  if (!edit && (response.status === 404 || (response.ok && !response.headers.get('Content-Type')?.includes('application/json')))) {
    return initialProjectBoard;
  }
  if (!response.ok) throw new Error('Could not access project board file');
  return withProjectDiagram(parseBoard(await response.json()));
}

function createBoardStore(programId: string) {
  const cached = readCache(programId);
  let base = cached.base;
  let pending = cached.pending;
  let snapshot: Snapshot = { board: cached.board, status: 'loading', ready: false };
  let request: Promise<void> | undefined;
  const listeners = new Set<() => void>();

  function publish(board: ProjectBoardState, status: SaveStatus, ready = snapshot.ready) {
    snapshot = { board, status, ready };
    listeners.forEach((listen) => listen());
  }

  function browserStatus(board: ProjectBoardState, persisted: boolean): SaveStatus {
    return boardsMatch(board, base) ? 'file' : persisted ? 'browser' : 'unsaved';
  }

  function sync() {
    if (request) return;
    const before = base;
    const draft = snapshot.board;
    if (import.meta.env.DEV && !pending && !boardsMatch(before, draft)) {
      pending = { id: crypto.randomUUID(), before, after: draft };
    }
    const edit = pending;
    if (edit) {
      // An interrupted response may follow a successful write. Retry the identical batch.
      saveCache(programId, { board: draft, base, pending });
      publish(draft, 'saving');
    }

    let completed = false;
    request = fetchBoardFile(programId, edit).then((file) => {
      const board = mergeBoard(file, edit?.after ?? before, snapshot.board);
      base = file;
      pending = undefined;
      const persisted = saveCache(programId, { board, base });
      publish(board, import.meta.env.DEV && !boardsMatch(board, base) ? 'saving' : browserStatus(board, persisted), true);
      completed = true;
    }).catch(() => {
      const persisted = saveCache(programId, { board: snapshot.board, base, pending });
      publish(snapshot.board, import.meta.env.DEV ? (persisted ? 'retry' : 'unsaved') : (persisted ? 'browser' : 'unsaved'), true);
    }).finally(() => {
      request = undefined;
      if (completed && import.meta.env.DEV && !boardsMatch(snapshot.board, base)) sync();
    });
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listen: () => void) {
      listeners.add(listen);
      return () => { listeners.delete(listen); };
    },
    sync,
    syncCache(event: StorageEvent) {
      if (import.meta.env.DEV || request || event.key !== projectBoardKey(programId) || !event.newValue) return;
      const cached = readCache(programId);
      base = cached.base;
      publish(cached.board, browserStatus(cached.board, true));
    },
    change(update: (current: ProjectBoardState) => ProjectBoardState) {
      const board = update(snapshot.board);
      if (boardsMatch(snapshot.board, board)) return;
      const persisted = saveCache(programId, { board, base, pending });
      publish(board, import.meta.env.DEV ? 'saving' : browserStatus(board, persisted));
      if (import.meta.env.DEV) sync();
    },
  };
}

const boardStores = new Map<string, ReturnType<typeof createBoardStore>>();

export function getBoardStore(programId: string) {
  const existing = boardStores.get(programId);
  if (existing) return existing;
  const store = createBoardStore(programId);
  boardStores.set(programId, store);
  return store;
}
