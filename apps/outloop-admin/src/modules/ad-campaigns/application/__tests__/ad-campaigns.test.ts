import { describe, it, expect, beforeEach } from 'vitest'
import { CreateAdCampaign, UpdateAdCampaign, ToggleAdCampaignActive, DeleteAdCampaign } from '../index'
import type { AdCampaign, IAdCampaignRepository } from '@outloop/domain'

function makeCampaign(overrides: Partial<AdCampaign> = {}): AdCampaign {
  return {
    id: 'c1',
    venueId: 'v1',
    subscriptionId: null,
    headline: 'Promo de prueba',
    subheadline: null,
    imageUrl: null,
    city: 'medellin',
    linkType: 'venue',
    linkPinId: null,
    linkExperienceId: null,
    startsAt: '2026-01-01T00:00:00.000Z',
    endsAt: '2026-01-31T00:00:00.000Z',
    active: true,
    impressions: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: null,
    ...overrides,
  }
}

class FakeRepo implements IAdCampaignRepository {
  campaigns: AdCampaign[] = [makeCampaign()]

  async findAll() { return this.campaigns }
  async create(input: Parameters<IAdCampaignRepository['create']>[0]) {
    this.campaigns.push(makeCampaign({
      id: `c${this.campaigns.length + 1}`,
      venueId: input.venueId,
      headline: input.headline,
      subheadline: input.subheadline ?? null,
      imageUrl: input.imageUrl ?? null,
      city: input.city,
      linkType: input.linkType,
      linkPinId: input.linkPinId ?? null,
      linkExperienceId: input.linkExperienceId ?? null,
      startsAt: input.startsAt,
      endsAt: input.endsAt,
    }))
  }
  async update(id: string, updates: Parameters<IAdCampaignRepository['update']>[1]) {
    const c = this.campaigns.find((x) => x.id === id)
    if (c) Object.assign(c, updates)
  }
  async delete(id: string) {
    this.campaigns = this.campaigns.filter((c) => c.id !== id)
  }
  async uploadImage() { return 'https://example.test/uploaded.png' }
}

const baseForm = {
  venueId: 'v1',
  headline: 'Nueva promo',
  subheadline: '',
  city: 'medellin',
  linkType: 'venue' as const,
  linkPinId: '',
  linkExperienceId: '',
  startsAt: '2026-02-01T00:00',
  endsAt: '2026-02-28T00:00',
  image: { kind: 'none' as const },
}

describe('CreateAdCampaign', () => {
  let repo: FakeRepo
  beforeEach(() => { repo = new FakeRepo() })

  it('crea la campaña con datos válidos', async () => {
    await new CreateAdCampaign(repo).execute(baseForm)
    expect(repo.campaigns).toHaveLength(2)
  })

  it('rechaza si falta el venue', async () => {
    await expect(new CreateAdCampaign(repo).execute({ ...baseForm, venueId: '' }))
      .rejects.toThrow(/venue/i)
  })

  it('rechaza si la fecha de fin no es posterior a la de inicio', async () => {
    await expect(new CreateAdCampaign(repo).execute({ ...baseForm, startsAt: '2026-02-28T00:00', endsAt: '2026-02-01T00:00' }))
      .rejects.toThrow(/posterior/i)
  })

  it('rechaza linkType=pin sin linkPinId', async () => {
    await expect(new CreateAdCampaign(repo).execute({ ...baseForm, linkType: 'pin', linkPinId: '' }))
      .rejects.toThrow(/pin/i)
  })

  it('sube el archivo y guarda la URL resultante cuando image.kind === "file"', async () => {
    await new CreateAdCampaign(repo).execute({
      ...baseForm,
      image: { kind: 'file', file: new Blob(['x']), filename: 'a.png' },
    })
    expect(repo.campaigns[1].imageUrl).toBe('https://example.test/uploaded.png')
  })

  it('limpia linkPinId/linkExperienceId si no corresponden al linkType elegido', async () => {
    await new CreateAdCampaign(repo).execute({
      ...baseForm,
      linkType: 'pin',
      linkPinId: 'p1',
      linkExperienceId: 'e1', // no debería persistirse: linkType es "pin"
    })
    expect(repo.campaigns[1].linkExperienceId).toBeNull()
    expect(repo.campaigns[1].linkPinId).toBe('p1')
  })
})

describe('UpdateAdCampaign', () => {
  let repo: FakeRepo
  beforeEach(() => { repo = new FakeRepo() })

  it('actualiza una campaña existente', async () => {
    await new UpdateAdCampaign(repo).execute('c1', { ...baseForm, headline: 'Título actualizado' })
    expect(repo.campaigns[0].headline).toBe('Título actualizado')
  })

  it('no toca imageUrl si image.kind es "none"', async () => {
    repo.campaigns[0].imageUrl = 'https://example.test/original.png'
    await new UpdateAdCampaign(repo).execute('c1', baseForm)
    expect(repo.campaigns[0].imageUrl).toBe('https://example.test/original.png')
  })

  it('lanza NotFoundError si el id no existe', async () => {
    await expect(new UpdateAdCampaign(repo).execute('no-existe', baseForm)).rejects.toThrow()
  })
})

describe('ToggleAdCampaignActive', () => {
  it('pausa y reactiva', async () => {
    const repo = new FakeRepo()
    await new ToggleAdCampaignActive(repo).execute('c1', false)
    expect(repo.campaigns[0].active).toBe(false)
    await new ToggleAdCampaignActive(repo).execute('c1', true)
    expect(repo.campaigns[0].active).toBe(true)
  })
})

describe('DeleteAdCampaign', () => {
  it('elimina la campaña', async () => {
    const repo = new FakeRepo()
    await new DeleteAdCampaign(repo).execute('c1')
    expect(repo.campaigns).toHaveLength(0)
  })
})
