import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { initialProjectBoard, withProjectDiagram } from '../demo-data/project-board-diagram.ts';
import { demoPrograms } from '../demo-data/programs.ts';
import {
  boardFileDirectory, isRecord, mergeBoard, parseBoard, parseBoardEdit, type BoardEdit,
} from '../scenario/project-board-snapshot.ts';

const sourceDirectory = 'src/demo-data/project-boards';
const programIds = new Set(demoPrograms.map(({ id }) => id));

function readBoardFile(file: string) {
  try {
    const value: unknown = JSON.parse(readFileSync(file, 'utf8'));
    const board = withProjectDiagram(parseBoard(value));
    const editIds = isRecord(value) && Array.isArray(value.appliedEditIds)
      ? value.appliedEditIds.filter((id): id is string => typeof id === 'string') : [];
    return { board, editIds };
  } catch (error) {
    if (isRecord(error) && error.code === 'ENOENT') return { board: initialProjectBoard, editIds: [] };
    throw error;
  }
}

function writeBoardFile(file: string, edit: BoardEdit) {
  mkdirSync(dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx' });
  } catch (error) {
    if (isRecord(error) && error.code === 'EEXIST') {
      try {
        const owner = Number(readFileSync(lock, 'utf8'));
        if (owner > 0) process.kill(owner, 0);
      } catch (ownerError) {
        if (isRecord(ownerError) && ownerError.code === 'ESRCH') rmSync(lock, { force: true });
      }
      return null;
    }
    throw error;
  }
  const pending = `${file}.${randomUUID()}.tmp`;
  try {
    const stored = readBoardFile(file);
    if (stored.editIds.includes(edit.id)) return stored.board;
    const board = mergeBoard(stored.board, edit.before, edit.after);
    const appliedEditIds = [...stored.editIds.slice(-255), edit.id];
    writeFileSync(pending, `${JSON.stringify({ ...board, appliedEditIds }, null, 2)}\n`, { flag: 'wx', flush: true });
    renameSync(pending, file);
    return board;
  } finally {
    rmSync(pending, { force: true });
    rmSync(lock, { force: true });
  }
}

function respond(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(body));
}

function isSameOrigin(request: IncomingMessage) {
  const { host, origin } = request.headers;
  return Boolean(host && (origin === `http://${host}` || origin === `https://${host}`));
}

async function receiveEdit(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 4 * 1024 * 1024) throw new Error('Project board request is too large');
    chunks.push(chunk);
  }
  return parseBoardEdit(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}

async function handleBoardFile(request: IncomingMessage, response: ServerResponse, file: string) {
  try {
    if (request.method === 'GET') {
      respond(response, 200, readBoardFile(file).board);
      return;
    }
    if (request.method !== 'POST') {
      respond(response, 405, { error: 'Method not allowed' });
      return;
    }
    if (!isSameOrigin(request) || !request.headers['content-type']?.startsWith('application/json')) {
      respond(response, 403, { error: 'A same-origin JSON request is required' });
      return;
    }
    let edit;
    try { edit = await receiveEdit(request); }
    catch {
      respond(response, 400, { error: 'Invalid project board edit' });
      return;
    }
    const board = writeBoardFile(file, edit);
    if (board) respond(response, 200, board);
    else respond(response, 409, { error: 'Project board is being saved' });
  } catch {
    respond(response, 500, { error: 'Could not access project board file' });
  }
}

export function projectBoardFiles(): Plugin {
  let directory: string;
  return {
    name: 'project-board-files',
    configResolved(config) {
      directory = resolve(config.root, sourceDirectory);
    },
    configureServer(server) {
      const prefix = `${server.config.base}${boardFileDirectory}/`;
      server.middlewares.use((request, response, next) => {
        const path = request.url?.split('?')[0];
        if (!path?.startsWith(prefix)) return next();
        const filename = path.slice(prefix.length);
        const programId = filename.slice(0, -5);
        if (!filename.endsWith('.json') || !programIds.has(programId)) {
          respond(response, 404, { error: 'Unknown program' });
          return;
        }
        void handleBoardFile(request, response, join(directory, filename));
      });
    },
    generateBundle() {
      for (const programId of programIds) {
        const filename = `${programId}.json`;
        const file = join(directory, filename);
        if (!existsSync(file)) continue;
        const { board } = readBoardFile(file);
        this.emitFile({ type: 'asset', fileName: `${boardFileDirectory}/${filename}`, source: JSON.stringify(board) });
      }
    },
  };
}
