import { getSession, getSessionGeneration, subscribeSession } from '../../../auth/session';
import { normalizeGameInviteCode } from './gameTypes';

type GameInviteAccess = Readonly<{
  roomId: string;
  inviteCode: string;
  userId: string;
  generation: number;
}>;

let currentAccess: GameInviteAccess | null = null;
const listeners = new Set<() => void>();

function notify() {
  listeners.forEach((listener) => listener());
}

function isSameUser(userId: string, generation: number): boolean {
  const session = getSession();
  return session.status === 'authenticated'
    && session.user?.id === userId
    && getSessionGeneration() === generation;
}

export function grantGameAccess(roomId: string, rawCode: string, userId: string, generation: number) {
  if (!isSameUser(userId, generation)) return;
  const inviteCode = normalizeGameInviteCode(rawCode);
  currentAccess = { roomId, inviteCode, userId, generation };
  notify();
}

export function getGameAccess(roomId: string | undefined): GameInviteAccess | null {
  if (!currentAccess || !roomId) return null;
  if (!isSameUser(currentAccess.userId, currentAccess.generation)) {
    clearGameAccess();
    return null;
  }
  return currentAccess.roomId.toLowerCase() === roomId.toLowerCase() ? currentAccess : null;
}

export function clearGameAccess() {
  if (currentAccess === null) return;
  currentAccess = null;
  notify();
}

export function subscribeGameAccess(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function retainGameAccessForPath(pathname: string) {
  if (!currentAccess) return;
  const match = /^\/games\/[^/]+\/([^/]+)\/?$/.exec(pathname);
  if (!match || match[1].toLowerCase() !== currentAccess.roomId.toLowerCase()) {
    clearGameAccess();
  }
}

subscribeSession(() => {
  if (currentAccess && !isSameUser(currentAccess.userId, currentAccess.generation)) {
    clearGameAccess();
  }
});
