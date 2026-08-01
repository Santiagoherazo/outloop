import { describe, it, expect, vi } from 'vitest'
import { GetSiteSettings, UpdateSiteSettings } from '../index'
import { ValidationError } from '@outloop/domain'
import type { ISiteSettingsRepository, SiteSettings } from '@outloop/domain'

const makeSettings = (overrides: Partial<SiteSettings> = {}): SiteSettings => ({
  siteName: 'Outloop',
  tagline: 'Conecta con personas que vibran igual',
  logoUrl: null,
  faviconUrl: null,
  primaryColor: null,
  supportEmail: null,
  contactPhone: null,
  updatedAt: null,
  ...overrides,
})

function makeRepo(overrides: Partial<ISiteSettingsRepository> = {}): ISiteSettingsRepository {
  return {
    get: vi.fn().mockResolvedValue(makeSettings()),
    update: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('GetSiteSettings', () => {
  it('returns the current settings', async () => {
    const repo = makeRepo()
    const result = await new GetSiteSettings(repo).execute()
    expect(result.siteName).toBe('Outloop')
  })
})

describe('UpdateSiteSettings', () => {
  it('updates the fields passed in', async () => {
    const repo = makeRepo()
    await new UpdateSiteSettings(repo).execute({ siteName: 'Nueva marca', logoUrl: 'https://x.co/logo.png' })
    expect(repo.update).toHaveBeenCalledWith({ siteName: 'Nueva marca', logoUrl: 'https://x.co/logo.png' })
  })

  it('rejects an empty site name', async () => {
    const repo = makeRepo()
    await expect(new UpdateSiteSettings(repo).execute({ siteName: '  ' })).rejects.toThrow(ValidationError)
    expect(repo.update).not.toHaveBeenCalled()
  })

  it('rejects an invalid support email', async () => {
    const repo = makeRepo()
    await expect(
      new UpdateSiteSettings(repo).execute({ supportEmail: 'not-an-email' })
    ).rejects.toThrow(ValidationError)
    expect(repo.update).not.toHaveBeenCalled()
  })

  it('rejects an invalid hex color', async () => {
    const repo = makeRepo()
    await expect(
      new UpdateSiteSettings(repo).execute({ primaryColor: 'yellow' })
    ).rejects.toThrow(ValidationError)
    expect(repo.update).not.toHaveBeenCalled()
  })

  it('accepts a valid hex color', async () => {
    const repo = makeRepo()
    await new UpdateSiteSettings(repo).execute({ primaryColor: '#FFD23F' })
    expect(repo.update).toHaveBeenCalledWith({ primaryColor: '#FFD23F' })
  })
})
