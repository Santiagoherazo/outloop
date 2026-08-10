import { ValidationError, NotFoundError, BusinessRuleError } from '@outloop/domain'
import type { IDashboardRepository } from './ports'
import type { MyVenue } from '../domain'

export class GetMyVenue {
  constructor(private readonly repo: IDashboardRepository) {}
  async execute(userId: string): Promise<MyVenue> {
    const venue = await this.repo.getMyVenue(userId)
    if (!venue) throw new NotFoundError('MyVenue', userId)
    return venue
  }
}

export class UpdateVenueProfile {
  constructor(private readonly repo: IDashboardRepository) {}
  async execute(venueId: string, updates: Parameters<IDashboardRepository['updateVenueProfile']>[1]): Promise<void> {
    if (updates.name !== undefined && updates.name.trim().length < 3) {
      throw new ValidationError('El nombre debe tener al menos 3 caracteres', 'name')
    }
    if (updates.discountPct !== undefined && (updates.discountPct < 0 || updates.discountPct > 100)) {
      throw new ValidationError('El descuento debe estar entre 0 y 100', 'discountPct')
    }
    await this.repo.updateVenueProfile(venueId, updates)
  }
}

export class ListMembers {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(venueId: string) { return this.repo.listMembers(venueId) }
}

export class InviteMember {
  constructor(private readonly repo: IDashboardRepository) {}
  async execute(venueId: string, email: string, role: 'owner' | 'staff', invitedBy: string): Promise<void> {
    const trimmed = email.trim().toLowerCase()
    if (!trimmed.includes('@')) throw new ValidationError('Correo inválido', 'email')
    await this.repo.inviteMember(venueId, trimmed, role, invitedBy)
  }
}

export class RemoveMember {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(memberId: string) { return this.repo.removeMember(memberId) }
}

export class ListPromotions {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(venueId: string) { return this.repo.listPromotions(venueId) }
}

export class CreatePromotion {
  constructor(private readonly repo: IDashboardRepository) {}
  async execute(venueId: string, input: Parameters<IDashboardRepository['createPromotion']>[1]): Promise<void> {
    if (!input.title || input.title.trim().length === 0) {
      throw new ValidationError('El título es obligatorio', 'title')
    }
    if (input.discountPct !== null && (input.discountPct < 0 || input.discountPct > 100)) {
      throw new ValidationError('El descuento debe estar entre 0 y 100', 'discountPct')
    }
    if (input.endsAt && new Date(input.endsAt) <= new Date(input.startsAt)) {
      throw new ValidationError('La fecha de fin debe ser después del inicio', 'endsAt')
    }
    await this.repo.createPromotion(venueId, input)
  }
}

export class UpdatePromotion {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(id: string, updates: Parameters<IDashboardRepository['updatePromotion']>[1]) {
    return this.repo.updatePromotion(id, updates)
  }
}

export class DeletePromotion {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(id: string) { return this.repo.deletePromotion(id) }
}

export class ListCampaigns {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(venueId: string) { return this.repo.listCampaigns(venueId) }
}

export class CreateCampaign {
  constructor(private readonly repo: IDashboardRepository) {}
  async execute(venue: MyVenue, input: Parameters<IDashboardRepository['createCampaign']>[1]): Promise<void> {
    // La publicidad es un beneficio de pago — la policy de RLS ya lo
    // exige del lado del servidor, pero repetimos el chequeo acá para
    // dar un mensaje de error claro en vez de un 403 genérico de Postgres.
    if (!venue.hasActiveSubscription) {
      throw new BusinessRuleError('Necesitas una suscripción activa para publicar anuncios. Escríbenos por soporte.')
    }
    if (!input.headline || input.headline.trim().length === 0) {
      throw new ValidationError('El titular es obligatorio', 'headline')
    }
    if (new Date(input.endsAt) <= new Date(input.startsAt)) {
      throw new ValidationError('La fecha de fin debe ser después del inicio', 'endsAt')
    }
    await this.repo.createCampaign(venue.id, input)
  }
}

export class UpdateCampaign {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(id: string, updates: Parameters<IDashboardRepository['updateCampaign']>[1]) {
    return this.repo.updateCampaign(id, updates)
  }
}

export class DeleteCampaign {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(id: string) { return this.repo.deleteCampaign(id) }
}

export class GetVenueStats {
  constructor(private readonly repo: IDashboardRepository) {}
  execute(venueId: string) { return this.repo.getStats(venueId) }
}
