"use client";

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { TitleStatus } from "@/shared/domain";
import type { UpdateTitleInput } from "@/shared/schemas";
import { STATUS_SINGULAR } from "@/shared/labels";
import { api, ApiError, type ListParams } from "./api-client";

export const keys = {
  titles: ["titles"] as const,
  list: (p: ListParams) => ["titles", "list", p] as const,
  detail: (id: string) => ["titles", "detail", id] as const,
  stats: (user?: string) => ["stats", user ?? "me"] as const,
  session: ["session"] as const,
};

export function useSession() {
  return useQuery({ queryKey: keys.session, queryFn: api.session, staleTime: 5 * 60_000 });
}

export function useStats(user?: string, enabled = true) {
  return useQuery({ queryKey: keys.stats(user), queryFn: () => api.stats(user), enabled });
}

export function useProfile(username?: string) {
  return useQuery({
    queryKey: ["profile", username],
    queryFn: () => api.profile(username as string),
    enabled: Boolean(username),
    retry: false,
  });
}

export function useTitles(params: ListParams, enabled = true) {
  return useInfiniteQuery({
    enabled,
    queryKey: keys.list(params),
    queryFn: ({ pageParam }) => api.list({ ...params, page: pageParam, limit: 48 }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    placeholderData: keepPreviousData,
  });
}

export function useTitleDetail(id: string | null) {
  return useQuery({ queryKey: keys.detail(id ?? ""), queryFn: () => api.detail(id as string), enabled: Boolean(id) });
}

export function errorMessage(e: unknown) {
  return e instanceof ApiError ? e.message : "Algo salió mal";
}

export function useInvalidateLibrary() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.titles });
    qc.invalidateQueries({ queryKey: ["stats"] });
  };
}

export function useUpdateTitle() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UpdateTitleInput }) => api.update(id, patch),
    onSuccess: (_t, vars) => {
      if (vars.patch.status) toast.success(`Movida a «${STATUS_SINGULAR[vars.patch.status as TitleStatus]}»`);
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}

export function useDeleteTitle() {
  const invalidate = useInvalidateLibrary();
  return useMutation({
    mutationFn: (id: string) => api.remove(id),
    onSuccess: () => {
      toast.success("Eliminada de tu lista");
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
