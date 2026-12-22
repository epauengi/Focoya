import { mutationOptions, queryOptions } from "@tanstack/react-query";
import {
  ApiError,
  apiRequest,
  getSession,
  getSessionGeneration,
  updateSessionAvatarKey,
} from "../../auth/session";
import { profileQuery } from "../profile/profileQueries";
import type { UserProfile } from "../profile/profile";
import {
  parseCharacterHub,
  parseCharacterItem,
  parseCharacterLoadout,
  parseCharacterPreset,
  type CharacterBaseStyle,
  type CharacterGender,
  type CharacterHubData,
  type CharacterMode,
  type ClaimQuestResult,
  type MysteryBoxResult,
  type UnlockItemResult,
} from "./characterModel";

export const characterKey = (userId: string | undefined) => ["character-hub", userId] as const;

const isCurrent = (userId: string, generation: number) =>
  getSession().user?.id === userId && getSessionGeneration() === generation;

function requireCurrent(userId: string, generation: number) {
  if (!isCurrent(userId, generation)) {
    throw new ApiError(401, "Vui lòng đăng nhập lại.");
  }
}

export type UpdateLoadoutPayload = {
  mode: CharacterMode;
  activePresetCode?: string | null;
  baseGender?: CharacterGender;
  baseStyle?: CharacterBaseStyle;
  bodyToneCode?: string;
  headgearCode?: string;
  outfitCode?: string;
  accessoryCode?: string;
  auraCode?: string;
  stageSceneKey?: string;
};

export function characterHubQuery(userId: string | undefined, timezone?: string) {
  const tz = timezone ?? (typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "Asia/Ho_Chi_Minh");
  return queryOptions({
    queryKey: characterKey(userId),
    enabled: Boolean(userId),
    staleTime: 15_000,
    queryFn: async ({ signal }) => {
      if (!userId) throw new ApiError(401, "Vui lòng đăng nhập lại.");
      const generation = getSessionGeneration();
      requireCurrent(userId, generation);
      const res = await apiRequest(
        `/character/me?timezone=${encodeURIComponent(tz)}`,
        { signal },
        userId,
      );
      const data = parseCharacterHub(await res.json());
      requireCurrent(userId, generation);
      return data;
    },
  });
}

export function updateLoadoutMutation(userId: string, generation: number) {
  return mutationOptions({
    mutationFn: async (payload: UpdateLoadoutPayload) => {
      requireCurrent(userId, generation);
      const res = await apiRequest(
        "/character/loadout",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        userId,
      );
      const loadout = parseCharacterLoadout(await res.json());
      requireCurrent(userId, generation);
      return loadout;
    },
    onSuccess: (loadout, _vars, _ctx, { client }) => {
      if (!isCurrent(userId, generation)) return;
      updateSessionAvatarKey(loadout.avatarKey);
      client.setQueryData<CharacterHubData>(characterKey(userId), (prev) =>
        prev ? { ...prev, loadout } : prev,
      );
      client.setQueryData<UserProfile>(profileQuery(userId).queryKey, (prev) =>
        prev ? { ...prev, avatarKey: loadout.avatarKey } : prev,
      );
      void client.invalidateQueries({ queryKey: profileQuery(userId).queryKey, exact: true });
    },
  });
}

export function unlockItemMutation(userId: string, generation: number) {
  return mutationOptions({
    mutationFn: async (itemCode: string): Promise<UnlockItemResult> => {
      requireCurrent(userId, generation);
      const res = await apiRequest(
        `/character/items/${encodeURIComponent(itemCode)}/unlock`,
        { method: "POST" },
        userId,
      );
      const raw = (await res.json()) as Record<string, unknown>;
      requireCurrent(userId, generation);
      return {
        item: parseCharacterItem(raw.item),
        unlockedCodes: Array.isArray(raw.unlockedCodes) ? raw.unlockedCodes.map(String) : [],
        focusCoins: typeof raw.focusCoins === "number" ? raw.focusCoins : 0,
      };
    },
    onSuccess: (result, _vars, _ctx, { client }) => {
      if (!isCurrent(userId, generation)) return;
      const unlocked = new Set(result.unlockedCodes);
      client.setQueryData<CharacterHubData>(characterKey(userId), (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          focusCoins: result.focusCoins,
          catalog: prev.catalog.map((item) =>
            unlocked.has(item.code) ? { ...item, owned: true } : item,
          ),
        };
      });
      void client.invalidateQueries({ queryKey: characterKey(userId) });
    },
  });
}

export function openMysteryBoxMutation(userId: string, generation: number) {
  return mutationOptions({
    mutationFn: async (): Promise<MysteryBoxResult> => {
      requireCurrent(userId, generation);
      const res = await apiRequest(
        "/character/mystery-box/open",
        { method: "POST" },
        userId,
      );
      const raw = (await res.json()) as Record<string, unknown>;
      requireCurrent(userId, generation);
      return {
        item: parseCharacterItem(raw.item),
        unlockedCodes: Array.isArray(raw.unlockedCodes) ? raw.unlockedCodes.map(String) : [],
        focusCoins: typeof raw.focusCoins === "number" ? raw.focusCoins : 0,
      };
    },
    onSuccess: (result, _vars, _ctx, { client }) => {
      if (!isCurrent(userId, generation)) return;
      const unlocked = new Set(result.unlockedCodes);
      client.setQueryData<CharacterHubData>(characterKey(userId), (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          focusCoins: result.focusCoins,
          catalog: prev.catalog.map((item) =>
            unlocked.has(item.code) ? { ...item, owned: true } : item,
          ),
        };
      });
      void client.invalidateQueries({ queryKey: characterKey(userId) });
    },
  });
}

export function createPresetMutation(userId: string, generation: number) {
  return mutationOptions({
    mutationFn: async (payload: {
      name: string;
      baseGender?: CharacterGender;
      baseStyle?: CharacterBaseStyle;
      bodyToneCode?: string;
      headgearCode?: string;
      outfitCode?: string;
      accessoryCode?: string;
      auraCode?: string;
    }) => {
      requireCurrent(userId, generation);
      const res = await apiRequest(
        "/character/presets",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
        userId,
      );
      const preset = parseCharacterPreset(await res.json());
      requireCurrent(userId, generation);
      return preset;
    },
    onSuccess: (preset, _vars, _ctx, { client }) => {
      if (!isCurrent(userId, generation)) return;
      client.setQueryData<CharacterHubData>(characterKey(userId), (prev) =>
        prev ? { ...prev, presets: [...prev.presets, preset] } : prev,
      );
    },
  });
}

export function applyPresetMutation(userId: string, generation: number) {
  return mutationOptions({
    mutationFn: async (presetId: string) => {
      requireCurrent(userId, generation);
      const res = await apiRequest(
        `/character/presets/${encodeURIComponent(presetId)}/apply`,
        { method: "POST" },
        userId,
      );
      const loadout = parseCharacterLoadout(await res.json());
      requireCurrent(userId, generation);
      return loadout;
    },
    onSuccess: (loadout, _vars, _ctx, { client }) => {
      if (!isCurrent(userId, generation)) return;
      updateSessionAvatarKey(loadout.avatarKey);
      client.setQueryData<CharacterHubData>(characterKey(userId), (prev) =>
        prev ? { ...prev, loadout } : prev,
      );
      client.setQueryData<UserProfile>(profileQuery(userId).queryKey, (prev) =>
        prev ? { ...prev, avatarKey: loadout.avatarKey } : prev,
      );
      void client.invalidateQueries({ queryKey: profileQuery(userId).queryKey, exact: true });
    },
  });
}

export function deletePresetMutation(userId: string, generation: number) {
  return mutationOptions({
    mutationFn: async (presetId: string) => {
      requireCurrent(userId, generation);
      await apiRequest(
        `/character/presets/${encodeURIComponent(presetId)}`,
        { method: "DELETE" },
        userId,
      );
      requireCurrent(userId, generation);
      return presetId;
    },
    onSuccess: (presetId, _vars, _ctx, { client }) => {
      if (!isCurrent(userId, generation)) return;
      client.setQueryData<CharacterHubData>(characterKey(userId), (prev) =>
        prev ? { ...prev, presets: prev.presets.filter((p) => p.id !== presetId) } : prev,
      );
    },
  });
}

export function claimQuestMutation(userId: string, generation: number, timezone?: string) {
  const tz = timezone ?? (typeof Intl !== "undefined" ? Intl.DateTimeFormat().resolvedOptions().timeZone : "Asia/Ho_Chi_Minh");
  return mutationOptions({
    mutationFn: async (questCode: string): Promise<ClaimQuestResult> => {
      requireCurrent(userId, generation);
      const res = await apiRequest(
        `/character/quests/${encodeURIComponent(questCode)}/claim?timezone=${encodeURIComponent(tz)}`,
        { method: "POST" },
        userId,
      );
      const raw = (await res.json()) as Record<string, unknown>;
      requireCurrent(userId, generation);
      return {
        questCode: typeof raw.questCode === "string" ? raw.questCode : questCode,
        coinsAwarded: typeof raw.coinsAwarded === "number" ? raw.coinsAwarded : 0,
        focusCoins: typeof raw.focusCoins === "number" ? raw.focusCoins : 0,
      };
    },
    onSuccess: (result, _vars, _ctx, { client }) => {
      if (!isCurrent(userId, generation)) return;
      client.setQueryData<CharacterHubData>(characterKey(userId), (prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          focusCoins: result.focusCoins,
          quests: prev.quests.map((q) =>
            q.code === result.questCode ? { ...q, claimed: true } : q,
          ),
        };
      });
    },
  });
}
