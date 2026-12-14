import { getSession, getSessionGeneration, subscribeSession } from '../../auth/session';
import { normalizeCaroInviteCode } from './caroTypes';

type CaroInviteAccess = Readonly<{
  roomId: string;
  inviteCode: string;
  userId: string;
  generation: number;
}>;

let currentAccess: CaroInviteAccess | null = null;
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

export function grantCaroAccess(roomId: string, rawCode: string, userId: string, generation: number) {
  if (!isSameUser(userId, generation)) return;
  const inviteCode = normalizeCaroInviteCode(rawCode);
  currentAccess = { roomId, inviteCode, userId, generation };
  notify();
}

export function getCaroAccess(roomId: string | undefined): CaroInviteAccess | null {
  if (!currentAccess || !roomId) return null;
  if (!isSameUser(currentAccess.userId, currentAccess.generation)) {
    clearCaroAccess();
    return null;
  }
  return currentAccess.roomId.toLowerCase() === roomId.toLowerCase() ? currentAccess : null;
}

export function clearCaroAccess() {
  if (currentAccess === null) return;
  currentAccess = null;
  notify();
}

export function subscribeCaroAccess(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function retainCaroAccessForPath(pathname: string) {
  if (!currentAccess) return;
  const match = /^\/games\/caro\/([^/]+)\/?$/.exec(pathname);
  if (!match || match[1].toLowerCase() !== currentAccess.roomId.toLowerCase()) {
    clearCaroAccess();
  }
}

subscribeSession(() => {
  if (currentAccess && !isSameUser(currentAccess.userId, currentAccess.generation)) {
    clearCaroAccess();
  }
});
