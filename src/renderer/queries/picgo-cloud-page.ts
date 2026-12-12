import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  PICGO_CLOUD_PAGE_LIST_LIMIT,
  type IPicGoCloudPageListResult
} from '#/types/cloudPage'
import { cloudPageAdapter } from '@/adapters/cloud-page'
import { PicGoCloudPageRequestError } from '@/utils/cloud-page-error'
import { rendererQueryClient } from './query-client'

export const PicGoCloudPageQueryKeys = {
  listAll: ['picgo-cloud', 'page', 'list'] as const,
  list: (user: string) => ['picgo-cloud', 'page', 'list', user] as const
}

async function fetchPicGoCloudPageList (offset: number, search: string): Promise<IPicGoCloudPageListResult> {
  const result = await cloudPageAdapter.list({ limit: PICGO_CLOUD_PAGE_LIST_LIMIT, offset, search })
  if (!result.success) {
    throw new PicGoCloudPageRequestError(result.error, result.code)
  }
  return result.data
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
