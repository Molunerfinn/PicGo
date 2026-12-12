import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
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

async function fetchPicGoCloudPageList (offset: number): Promise<IPicGoCloudPageListResult> {
  const result = await cloudPageAdapter.list({ limit: PICGO_CLOUD_PAGE_LIST_LIMIT, offset })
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

/** The account's pages in PicGo Cloud, one request per loaded batch. Nothing about the list is stored locally. */
export function usePicGoCloudPageListQuery (user: string) {
  return useInfiniteQuery({
    queryKey: PicGoCloudPageQueryKeys.list(user),
    queryFn: async ({ pageParam }) => await fetchPicGoCloudPageList(pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.hasMore ? lastPage.offset + lastPage.items.length : undefined,
    retry: false
  })
}

export async function invalidatePicGoCloudPageListQuery () {
  await rendererQueryClient.invalidateQueries({ queryKey: PicGoCloudPageQueryKeys.listAll })
}
