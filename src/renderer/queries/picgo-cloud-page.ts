import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  PICGO_CLOUD_PAGE_LIST_LIMIT,
  type IPicGoCloudPageAccess,
  type IPicGoCloudPageListResult
} from '#/types/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { PicGoCloudPageRequestError } from '@/utils/cloud-page-error'
import { PICGO_CLOUD_PAGE_ACCESS_STALE_TIME_MS } from '@/utils/consts'
import { rendererQueryClient } from './query-client'

export const PicGoCloudPageQueryKeys = {
  access: (user: string) => ['picgo-cloud', 'page', 'access', user] as const,
  listAll: ['picgo-cloud', 'page', 'list'] as const,
  list: (user: string) => ['picgo-cloud', 'page', 'list', user] as const
}

async function fetchPicGoCloudPageAccess (): Promise<IPicGoCloudPageAccess> {
  const result = await cloudPageAdapter.getAccess()
  if (!result.success) {
    throw new PicGoCloudPageRequestError(result.error, result.code)
  }
  return result.data
}

async function fetchPicGoCloudPageList (offset: number, search: string): Promise<IPicGoCloudPageListResult> {
  const result = await cloudPageAdapter.list({ limit: PICGO_CLOUD_PAGE_LIST_LIMIT, offset, search })
  if (!result.success) {
    throw new PicGoCloudPageRequestError(result.error, result.code)
  }
  return result.data
}

/** Whether the signed-in account can author pages. `user` keys the cache by account; pass `null` when signed out. */
export function usePicGoCloudPageAccessQuery (user: string | null | undefined) {
  return useQuery({
    queryKey: PicGoCloudPageQueryKeys.access(user ?? ''),
    queryFn: fetchPicGoCloudPageAccess,
    enabled: Boolean(user),
    retry: false,
    staleTime: PICGO_CLOUD_PAGE_ACCESS_STALE_TIME_MS
  })
}

/** One numbered page (1-based) of the account's pages in PicGo Cloud, optionally filtered by title. Nothing about the list is stored locally. */
export function usePicGoCloudPageListQuery (user: string, page: number, search: string) {
  return useQuery({
    queryKey: [...PicGoCloudPageQueryKeys.list(user), search, page] as const,
    queryFn: async () => await fetchPicGoCloudPageList((page - 1) * PICGO_CLOUD_PAGE_LIST_LIMIT, search),
    placeholderData: keepPreviousData,
    retry: false
  })
}

export async function invalidatePicGoCloudPageListQuery () {
  await rendererQueryClient.invalidateQueries({ queryKey: PicGoCloudPageQueryKeys.listAll })
}
