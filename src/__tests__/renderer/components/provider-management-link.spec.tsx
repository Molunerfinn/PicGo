// @vitest-environment jsdom

import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, args?: Record<string, string>) =>
      key === 'PROVIDER_OPEN_MANAGEMENT_PAGE' ? `Open ${args?.providerName} management page` : key,
  }),
}))

vi.mock('@/utils/dataSender', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/dataSender')>()),
  openURL: vi.fn(),
}))

import { ProviderManagementLink } from '@/components/main/providers/provider-management-link'
import { openURL } from '@/utils/dataSender'

describe('ProviderManagementLink', () => {
  beforeEach(() => {
    vi.mocked(openURL).mockClear()
  })

  it('renders nothing when the provider has no management page', () => {
    const { container } = render(<ProviderManagementLink url={undefined} providerName="SM.MS" />)

    expect(container.firstChild).toBeNull()
  })

  it('opens the management page in the system browser on click', () => {
    render(<ProviderManagementLink url="https://s.ee/user/dashboard/" providerName="SM.MS" />)

    fireEvent.click(screen.getByRole('button', { name: 'Open SM.MS management page' }))

    expect(openURL).toHaveBeenCalledWith('https://s.ee/user/dashboard/')
  })
})
