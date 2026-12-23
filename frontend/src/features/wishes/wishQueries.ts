import { mutationOptions, queryOptions } from "@tanstack/react-query";
import { apiRequest } from "@/auth/session";
import { characterKey } from "../character/characterQueries";
import {
  parseWishItem,
  parseWishList,
  type CreateWishPayload,
  type WishCategory,
  type WishItem,
} from "./wishModel";

export type WishFilter = "all" | "mine" | "fulfilled" | "rejected";
export type WishSort = "recent" | "popular";

export const wishKeys = {
  all: ["wishes"] as const,
  list: (filter: WishFilter, category: WishCategory | "ALL", sort: WishSort) =>
    ["wishes", { filter, category, sort }] as const,
};

export function wishesQuery(
  filter: WishFilter = "all",
  category: WishCategory | "ALL" = "ALL",
  sort: WishSort = "recent",
) {
  return queryOptions({
    queryKey: wishKeys.list(filter, category, sort),
    staleTime: 15_000,
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ filter, sort });
      if (category !== "ALL") params.set("category", category);
      const res = await apiRequest(`/wishes?${params.toString()}`, { signal });
      return parseWishList(await res.json());
    },
  });
}

export function createWishMutation(userId?: string) {
  return mutationOptions({
    mutationFn: async (payload: CreateWishPayload): Promise<WishItem> => {
      const res = await apiRequest("/wishes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      return parseWishItem(await res.json());
    },
    onSuccess: (_created, _vars, _ctx, { client }) => {
      void client.invalidateQueries({ queryKey: wishKeys.all });
      if (userId) {
        void client.invalidateQueries({ queryKey: characterKey(userId) });
      }
    },
  });
}

export function toggleBlessMutation() {
  return mutationOptions({
    mutationFn: async (wishId: string): Promise<WishItem> => {
      const res = await apiRequest(`/wishes/${encodeURIComponent(wishId)}/bless`, {
        method: "POST",
      });
      return parseWishItem(await res.json());
    },
    onSuccess: (_updated, _vars, _ctx, { client }) => {
      void client.invalidateQueries({ queryKey: wishKeys.all });
    },
  });
}

export function toggleFulfillMutation() {
  return mutationOptions({
    mutationFn: async (wishId: string): Promise<WishItem> => {
      const res = await apiRequest(`/wishes/${encodeURIComponent(wishId)}/fulfill`, {
        method: "PATCH",
      });
      return parseWishItem(await res.json());
    },
    onSuccess: (_updated, _vars, _ctx, { client }) => {
      void client.invalidateQueries({ queryKey: wishKeys.all });
    },
  });
}

export function deleteWishMutation() {
  return mutationOptions({
    mutationFn: async (wishId: string): Promise<string> => {
      await apiRequest(`/wishes/${encodeURIComponent(wishId)}`, {
        method: "DELETE",
      });
      return wishId;
    },
    onSuccess: (_id, _vars, _ctx, { client }) => {
      void client.invalidateQueries({ queryKey: wishKeys.all });
    },
  });
}
