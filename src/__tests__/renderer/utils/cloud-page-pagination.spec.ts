import { describe, expect, it } from 'vitest'
import { getVisiblePageNumbers } from '@/components/main/cloud/cloud-page-utils'

describe('getVisiblePageNumbers', () => {
  it('lists every page when there are seven or fewer', () => {
    expect(getVisiblePageNumbers(1, 1)).toEqual([1])
    expect(getVisiblePageNumbers(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })

  it('keeps five numbered slots plus first and last near the start', () => {
    expect(getVisiblePageNumbers(1, 20)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 20])
    expect(getVisiblePageNumbers(3, 20)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 20])
  })

  it('centers a window on the current page in the middle', () => {
    expect(getVisiblePageNumbers(10, 20)).toEqual([1, 'ellipsis', 9, 10, 11, 'ellipsis', 20])
  })

  it('keeps five numbered slots plus first and last near the end', () => {
    expect(getVisiblePageNumbers(20, 20)).toEqual([1, 'ellipsis', 16, 17, 18, 19, 20])
    expect(getVisiblePageNumbers(18, 20)).toEqual([1, 'ellipsis', 16, 17, 18, 19, 20])
  })
})
