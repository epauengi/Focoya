import { apiRequest } from "@/auth/session";

export type AdminPage<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type UserRole = "USER" | "ADMIN";
export type UserStatus = "ACTIVE" | "SUSPENDED";
export type RoomVisibility = "PUBLIC" | "PRIVATE";
export type StudySessionStatus = "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
export type WishCategory = "EXAM" | "GRADE" | "HABIT" | "WELLBEING" | "OTHER";
export type CharacterItemCategory =
  | "SKIN"
  | "HEADGEAR"
  | "OUTFIT"
  | "ACCESSORY"
  | "BODY_TONE"
  | "AURA"
  | "AVATAR_FRAME";
export type ItemRarity = "COMMON" | "RARE" | "LEGENDARY";

export type OverviewResponse = {
  days: number;
  totalUsers: number;
  newUsersInRange: number;
  suspendedUsers: number;
  totalFocusMinutes: number;
  completedSessions: number;
  cancelledSessions: number;
  activePublicRooms: number;
  activePrivateRooms: number;
  visibleWishes: number;
  rejectedWishes: number;
  live: {
    onlineStudyUsers: number;
    activeStudyRoomsWithMembers: number;
    liveGameRooms: number;
    liveCaroRooms: number;
    liveGameParticipants: number;
  };
  alerts: {
    rejectedWishesCount: number;
    flaggedSessionsLast7Days: number;
    suspendedUsersCount: number;
  };
  dailySeries: Array<{
    date: string;
    newUsers: number;
    studyMinutes: number;
    completedSessions: number;
  }>;
};

export type AdminUserSummary = {
  id: string;
  email: string;
  displayName: string;
  avatarKey: string | null;
  role: UserRole;
  status: UserStatus;
  suspendedUntil: string | null;
  suspensionReason: string | null;
  totalXp: number;
  level: number;
  focusCoins: number;
  currentStreak: number;
  totalMinutes: number;
  completedSessions: number;
  activePrivateRooms: number;
  createdAt: string;
};

export type AdminUserDetail = {
  id: string;
  email: string;
  displayName: string;
  bio: string | null;
  avatarKey: string | null;
  role: UserRole;
  status: UserStatus;
  suspendedUntil: string | null;
  suspensionReason: string | null;
  totalXp: number;
  level: number;
  levelTitle: string;
  focusCoins: number;
  currentStreak: number;
  longestStreak: number;
  dailyGoalMinutes: number;
  totalMinutes: number;
  completedSessions: number;
  ownedRooms: Array<{
    id: string;
    name: string;
    inviteCode: string | null;
    maxSlots: number;
    active: boolean;
    createdAt: string;
  }>;
  badges: Array<{ id: string; code: string; name: string; unlockedAt: string }>;
  characterItems: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    source: string;
    unlockedAt: string;
  }>;
  recentSessions: Array<{
    id: string;
    roomName: string;
    status: StudySessionStatus;
    durationMinutes: number | null;
    xpEarned: number;
    startedAt: string;
  }>;
  recentWishes: Array<{
    id: string;
    content: string;
    category: string;
    anonymous: boolean;
    rejected: boolean;
    fulfilled: boolean;
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
};

export type AdminRoomItem = {
  id: string;
  name: string;
  description: string | null;
  themeKey: string;
  sceneKey: string | null;
  ambientTrackKey: string | null;
  visibility: RoomVisibility;
  inviteCode: string | null;
  ownerId: string | null;
  ownerDisplayName: string | null;
  ownerEmail: string | null;
  maxSlots: number;
  onlineCount: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

export type AdminLiveRoom = {
  roomId: string;
  roomName: string;
  maxSlots: number;
  onlineMembers: Array<{
    userId: string;
    displayName: string;
    avatarKey: string | null;
    status: "STUDYING" | "BREAK" | "IDLE";
  }>;
  recentMessages: Array<{
    id: string;
    senderId: string;
    senderDisplayName: string;
    content: string;
    sentAt: string;
  }>;
};

export type AdminWishItem = {
  id: string;
  content: string;
  category: WishCategory;
  paperColor: string;
  inkColor: string;
  anonymous: boolean;
  fulfilled: boolean;
  rejected: boolean;
  rejectionReason: string | null;
  blessingCount: number;
  authorId: string | null;
  authorDisplayName: string;
  authorEmail: string | null;
  seededSample: boolean;
  createdAt: string;
};

export type AdminCharacterItem = {
  id: string;
  code: string;
  shortCode: string;
  name: string;
  description: string | null;
  category: CharacterItemCategory;
  rarity: ItemRarity;
  priceCoins: number;
  isDefault: boolean;
  featured: boolean;
  available: boolean;
  sortOrder: number;
  ownerCount: number;
};

export type AdminBadgeItem = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  iconKey: string | null;
  conditionType: string;
  conditionValue: number;
  unlockCount: number;
};

export type AdminStudySessionItem = {
  id: string;
  userId: string;
  userDisplayName: string;
  userEmail: string;
  roomId: string;
  roomName: string;
  status: StudySessionStatus;
  durationMinutes: number | null;
  xpEarned: number;
  flaggedMaxCap: boolean;
  startedAt: string;
  endedAt: string | null;
};

export type AdminLiveGameRoom = {
  id: string;
  gameKey: string;
  gameName: string;
  name: string;
  visibility: string;
  inviteCode: string | null;
  status: string;
  hostDisplayName: string;
  seatedCount: number;
  botCount: number;
  maxPlayers: number;
  spectatorCount: number;
  participantCount: number;
  createdAt: string;
};

export type AdminGameCatalogItem = {
  gameKey: string;
  name: string;
  category: string;
  minPlayers: number;
  maxPlayers: number;
  disabled: boolean;
  maintenanceReason: string | null;
  liveRoomCount: number;
};

export type AdminMediaPreset = {
  id: string;
  externalKey: string;
  provider: "YOUTUBE" | "SPOTIFY" | "SOUNDCLOUD";
  mediaType: string;
  externalId: string;
  canonicalUrl: string;
  embedUrl: string;
  title: string;
  authorName: string | null;
  thumbnailUrl: string | null;
  category: string | null;
  active: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type AdminAuditLogItem = {
  id: string;
  actorId: string;
  actorEmail: string;
  actorDisplayName: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  metadataJson: string | null;
  createdAt: string;
};

function qs(params: Record<string, string | number | boolean | undefined | null>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") {
      sp.set(k, String(v));
    }
  }
  const built = sp.toString();
  return built ? `?${built}` : "";
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const res = await apiRequest(path, { signal });
  return (await res.json()) as T;
}

async function sendJson<T>(path: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<T> {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = JSON.stringify(body);
  }
  const res = await apiRequest(path, init);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const adminApi = {
  getOverview: (days: number, signal?: AbortSignal) =>
    getJson<OverviewResponse>(`/admin/overview${qs({ days })}`, signal),

  listUsers: (params: { q?: string; role?: string; status?: string; page?: number; size?: number }, signal?: AbortSignal) =>
    getJson<AdminPage<AdminUserSummary>>(`/admin/users${qs(params)}`, signal),
  getUserDetail: (userId: string, signal?: AbortSignal) =>
    getJson<AdminUserDetail>(`/admin/users/${userId}`, signal),
  updateUserRole: (userId: string, role: UserRole, reason: string) =>
    sendJson<AdminUserSummary>(`/admin/users/${userId}/role`, "PATCH", { role, reason }),
  updateUserStatus: (userId: string, status: UserStatus, suspendedUntil: string | null, reason: string) =>
    sendJson<AdminUserSummary>(`/admin/users/${userId}/status`, "PATCH", { status, suspendedUntil, reason }),
  updateUserProfile: (userId: string, payload: { displayName?: string; bio?: string; reason: string }) =>
    sendJson<AdminUserSummary>(`/admin/users/${userId}/profile`, "PATCH", payload),
  adjustUserGamification: (userId: string, deltaCoins: number, deltaXp: number, reason: string) =>
    sendJson<AdminUserSummary>(`/admin/users/${userId}/gamification-adjust`, "POST", { deltaCoins, deltaXp, reason }),
  grantUserItem: (userId: string, itemId: string, reason: string) =>
    sendJson<void>(`/admin/users/${userId}/character-items/${itemId}`, "POST", { reason }),
  revokeUserItem: (userId: string, itemId: string, reason: string) =>
    sendJson<void>(`/admin/users/${userId}/character-items/${itemId}${qs({ reason })}`, "DELETE"),
  grantUserBadge: (userId: string, badgeId: string, reason: string) =>
    sendJson<void>(`/admin/users/${userId}/badges/${badgeId}`, "POST", { reason }),
  revokeUserBadge: (userId: string, badgeId: string, reason: string) =>
    sendJson<void>(`/admin/users/${userId}/badges/${badgeId}${qs({ reason })}`, "DELETE"),

  listRooms: (
    params: { visibility?: string; active?: string; theme?: string; q?: string; page?: number; size?: number },
    signal?: AbortSignal,
  ) => getJson<AdminPage<AdminRoomItem>>(`/admin/rooms${qs(params)}`, signal),
  createPublicRoom: (payload: {
    name: string;
    description?: string;
    themeKey: string;
    sceneKey?: string;
    maxSlots: number;
  }) => sendJson<AdminRoomItem>("/admin/rooms", "POST", payload),
  updateRoom: (
    roomId: string,
    payload: {
      name?: string;
      description?: string;
      themeKey?: string;
      sceneKey?: string;
      maxSlots?: number;
      active?: boolean;
      reason?: string;
    },
  ) => sendJson<AdminRoomItem>(`/admin/rooms/${roomId}`, "PATCH", payload),
  getRoomLive: (roomId: string, signal?: AbortSignal) =>
    getJson<AdminLiveRoom>(`/admin/rooms/${roomId}/live`, signal),
  kickRoomUser: (roomId: string, userId: string, reason: string) =>
    sendJson<{ kicked: boolean }>(`/admin/rooms/${roomId}/kick/${userId}`, "POST", { reason }),
  clearRoomChat: (roomId: string, reason: string) =>
    sendJson<{ clearedCount: number }>(`/admin/rooms/${roomId}/chat${qs({ reason })}`, "DELETE"),

  listWishes: (
    params: { status?: string; category?: string; q?: string; page?: number; size?: number },
    signal?: AbortSignal,
  ) => getJson<AdminPage<AdminWishItem>>(`/admin/wishes${qs(params)}`, signal),
  moderateWish: (wishId: string, rejected: boolean, rejectionReason?: string) =>
    sendJson<AdminWishItem>(`/admin/wishes/${wishId}/moderation`, "PATCH", { rejected, rejectionReason }),
  deleteWish: (wishId: string, reason: string) =>
    sendJson<void>(`/admin/wishes/${wishId}${qs({ reason })}`, "DELETE"),

  listShopItems: (
    params: { category?: string; rarity?: string; available?: string; q?: string },
    signal?: AbortSignal,
  ) => getJson<AdminCharacterItem[]>(`/admin/character-items${qs(params)}`, signal),
  updateShopItem: (
    itemId: string,
    payload: {
      name?: string;
      description?: string;
      priceCoins?: number;
      rarity?: ItemRarity;
      isDefault?: boolean;
      featured?: boolean;
      available?: boolean;
      sortOrder?: number;
      reason?: string;
    },
  ) => sendJson<AdminCharacterItem>(`/admin/character-items/${itemId}`, "PATCH", payload),

  listBadges: (signal?: AbortSignal) => getJson<AdminBadgeItem[]>("/admin/badges", signal),
  createBadge: (payload: {
    code: string;
    name: string;
    description?: string;
    iconKey: string;
    conditionType: string;
    conditionValue: number;
  }) => sendJson<AdminBadgeItem>("/admin/badges", "POST", payload),
  updateBadge: (
    badgeId: string,
    payload: {
      name?: string;
      description?: string;
      iconKey?: string;
      conditionType?: string;
      conditionValue?: number;
    },
  ) => sendJson<AdminBadgeItem>(`/admin/badges/${badgeId}`, "PATCH", payload),

  listStudySessions: (
    params: { status?: string; flaggedOnly?: boolean; page?: number; size?: number },
    signal?: AbortSignal,
  ) => getJson<AdminPage<AdminStudySessionItem>>(`/admin/study-sessions${qs(params)}`, signal),
  revokeStudySession: (sessionId: string, reason: string) =>
    sendJson<AdminStudySessionItem>(`/admin/study-sessions/${sessionId}/revoke`, "POST", { reason }),

  listLiveGames: (signal?: AbortSignal) => getJson<AdminLiveGameRoom[]>("/admin/games/live", signal),
  closeLiveGame: (gameKey: string, roomId: string, reason: string) =>
    sendJson<{ closed: boolean }>(`/admin/games/live/${gameKey}/${roomId}${qs({ reason })}`, "DELETE"),
  listGameCatalog: (signal?: AbortSignal) => getJson<AdminGameCatalogItem[]>("/admin/games/catalog", signal),
  setGameMaintenance: (gameKey: string, disabled: boolean, reason: string) =>
    sendJson<unknown>(`/admin/games/catalog/${gameKey}`, "PATCH", { disabled, reason }),

  listMediaPresets: (signal?: AbortSignal) => getJson<AdminMediaPreset[]>("/admin/media-presets", signal),
  createMediaPreset: (payload: { url: string; title?: string; category?: string; sortOrder?: number; active?: boolean }) =>
    sendJson<AdminMediaPreset>("/admin/media-presets", "POST", payload),
  updateMediaPreset: (
    presetId: string,
    payload: { title?: string; category?: string; sortOrder?: number; active?: boolean },
  ) => sendJson<AdminMediaPreset>(`/admin/media-presets/${presetId}`, "PATCH", payload),
  deleteMediaPreset: (presetId: string) =>
    sendJson<void>(`/admin/media-presets/${presetId}`, "DELETE"),

  listAuditLogs: (
    params: { action?: string; targetType?: string; q?: string; page?: number; size?: number },
    signal?: AbortSignal,
  ) => getJson<AdminPage<AdminAuditLogItem>>(`/admin/audit-logs${qs(params)}`, signal),
};
