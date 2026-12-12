import { useQuery } from '@tanstack/react-query'
import type { IPicGoCloudPageAccess, IPicGoCloudPageStatusResult } from '#/types/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { PicGoCloudPageRequestError } from '@/utils/cloud-page-error'
import {
  PICGO_CLOUD_PAGE_ACCESS_STALE_TIME_MS,
  PICGO_CLOUD_PAGE_STATUS_STALE_TIME_MS
} from '@/utils/consts'
import { rendererQueryClient } from './query-client'

export const PicGoCloudPageQueryKeys = {
  all: ['picgo-cloud', 'page'] as const,
  access: (user: string) => ['picgo-cloud', 'page', 'access', user] as const,
  statusAll: ['picgo-cloud', 'page', 'status'] as const,
  status: (filePath: string) => ['picgo-cloud', 'page', 'status', filePath] as const
}

async function fetchPicGoCloudPageAccess (): Promise<IPicGoCloudPageAccess> {
  const result = await cloudPageAdapter.getAccess()
  if (!result.success) {
    throw new PicGoCloudPageRequestError(result.error, result.code)
  }
  return result.data
}

async function fetchPicGoCloudPageStatus (filePath: string): Promise<IPicGoCloudPageStatusResult> {
  const result = await cloudPageAdapter.getStatus(filePath)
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

export function usePicGoCloudPageStatusQuery (filePath: string, enabled = true) {
  return useQuery({
    queryKey: PicGoCloudPageQueryKeys.status(filePath),
    queryFn: async () => await fetchPicGoCloudPageStatus(filePath),
    enabled,
    retry: false,
    staleTime: PICGO_CLOUD_PAGE_STATUS_STALE_TIME_MS,
    refetchOnWindowFocus: false
  })
}

export async function invalidatePicGoCloudPageStatusQuery (filePath?: string) {
  await rendererQueryClient.invalidateQueries({
    queryKey: filePath ? PicGoCloudPageQueryKeys.status(filePath) : PicGoCloudPageQueryKeys.statusAll
  })
}
