import type { IAdCampaignRepository, AdCampaign, AdCampaignLinkType } from '@outloop/domain'
import { NotFoundError, ValidationError } from '@outloop/domain'

/** La imagen se puede resolver subiendo un archivo (a Storage) o pegando una URL ya alojada en otro lado. */
export type CampaignImageInput =
  | { kind: 'file'; file: File | Blob; filename: string }
  | { kind: 'url'; url: string }
  | { kind: 'none' }

export interface CampaignFormInput {
  venueId: string
  headline: string
  subheadline?: string | null
  city: string
  linkType: AdCampaignLinkType
  linkPinId?: string | null
  linkExperienceId?: string | null
  startsAt: string
  endsAt: string
  image: CampaignImageInput
}

function validateForm(input: CampaignFormInput) {
  if (!input.venueId) throw new ValidationError('Selecciona un venue', 'venueId')
  if (!input.headline.trim() || input.headline.trim().length > 80) {
    throw new ValidationError('El título debe tener entre 1 y 80 caracteres', 'headline')
  }
  if (input.subheadline && input.subheadline.length > 140) {
    throw new ValidationError('El subtítulo no puede superar 140 caracteres', 'subheadline')
  }
  if (!input.city.trim()) throw new ValidationError('La ciudad es requerida', 'city')
  if (!input.startsAt || !input.endsAt) throw new ValidationError('Definí la ventana de fechas', 'startsAt')
  if (new Date(input.endsAt) <= new Date(input.startsAt)) {
    throw new ValidationError('La fecha de fin debe ser posterior a la de inicio', 'endsAt')
  }
  if (input.linkType === 'pin' && !input.linkPinId) {
    throw new ValidationError('Selecciona el pin al que apunta esta campaña', 'linkPinId')
  }
  if (input.linkType === 'experience' && !input.linkExperienceId) {
    throw new ValidationError('Selecciona la experience a la que apunta esta campaña', 'linkExperienceId')
  }
}

/**
 * Resuelve `image` a una URL final (subiendo el archivo si corresponde)
 * o `undefined` si no hay que tocar el campo (caso "none" en un update
 * — en un create, "none" resuelve a null explícito).
 */
async function resolveImageUrl(
  repo: IAdCampaignRepository,
  image: CampaignImageInput,
  fallback: 'null' | 'undefined'
): Promise<string | null | undefined> {
  if (image.kind === 'file') return repo.uploadImage(image.file, image.filename)
  if (image.kind === 'url') return image.url.trim() || (fallback === 'null' ? null : undefined)
  return fallback === 'null' ? null : undefined
}

/** Limpia los campos de enlace que no correspondan al `linkType` elegido — el constraint de la base exige esto. */
function linkFields(input: Pick<CampaignFormInput, 'linkType' | 'linkPinId' | 'linkExperienceId'>) {
  return {
    linkType: input.linkType,
    linkPinId: input.linkType === 'pin' ? (input.linkPinId ?? null) : null,
    linkExperienceId: input.linkType === 'experience' ? (input.linkExperienceId ?? null) : null,
  }
}

export class ListAdCampaigns {
  constructor(private readonly repo: IAdCampaignRepository) {}

  async execute(): Promise<AdCampaign[]> {
    return this.repo.findAll()
  }
}

export class CreateAdCampaign {
  constructor(private readonly repo: IAdCampaignRepository) {}

  async execute(input: CampaignFormInput): Promise<void> {
    validateForm(input)
    const imageUrl = await resolveImageUrl(this.repo, input.image, 'null')

    await this.repo.create({
      venueId: input.venueId,
      headline: input.headline.trim(),
      subheadline: input.subheadline?.trim() || null,
      imageUrl: imageUrl ?? null,
      city: input.city.trim(),
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      ...linkFields(input),
    })
  }
}

export class UpdateAdCampaign {
  constructor(private readonly repo: IAdCampaignRepository) {}

  async execute(id: string, input: CampaignFormInput): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some((c) => c.id === id)) throw new NotFoundError('AdCampaign', id)
    validateForm(input)
    const imageUrl = await resolveImageUrl(this.repo, input.image, 'undefined')

    await this.repo.update(id, {
      venueId: input.venueId,
      headline: input.headline.trim(),
      subheadline: input.subheadline?.trim() || null,
      ...(imageUrl !== undefined ? { imageUrl } : {}),
      city: input.city.trim(),
      startsAt: input.startsAt,
      endsAt: input.endsAt,
      ...linkFields(input),
    })
  }
}

export class ToggleAdCampaignActive {
  constructor(private readonly repo: IAdCampaignRepository) {}

  async execute(id: string, active: boolean): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some((c) => c.id === id)) throw new NotFoundError('AdCampaign', id)
    await this.repo.update(id, { active })
  }
}

export class DeleteAdCampaign {
  constructor(private readonly repo: IAdCampaignRepository) {}

  async execute(id: string): Promise<void> {
    const all = await this.repo.findAll()
    if (!all.some((c) => c.id === id)) throw new NotFoundError('AdCampaign', id)
    await this.repo.delete(id)
  }
}
