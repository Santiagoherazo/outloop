import type {
  IExperienceRepository, IExperienceBookingRepository, Experience, ExperienceBooking,
  ExperienceFormat, BookingType, BookingStatus,
} from '@outloop/domain'
import { NotFoundError, ValidationError } from '@outloop/domain'

export class ListExperiences {
  constructor(private readonly repo: IExperienceRepository) {}
  async execute(): Promise<Experience[]> {
    return this.repo.findAll()
  }
}

export class CreateExperience {
  constructor(private readonly repo: IExperienceRepository) {}

  async execute(input: {
    title: string
    description?: string | null
    venueId?: string | null
    format: ExperienceFormat
    priceIndividualCents: number
    priceGroupCents?: number | null
    groupMinSize?: number
    capacity: number
    startsAt: string
    endsAt?: string | null
    active?: boolean
  }): Promise<void> {
    if (!input.title.trim()) throw new ValidationError('El título es requerido', 'title')
    if (input.capacity <= 0) throw new ValidationError('El cupo debe ser mayor a 0', 'capacity')
    if (input.priceIndividualCents < 0) throw new ValidationError('El precio no puede ser negativo', 'priceIndividualCents')
    if (input.format !== 'individual' && (input.priceGroupCents == null || input.priceGroupCents < 0)) {
      throw new ValidationError('Define un precio grupal válido para este formato', 'priceGroupCents')
    }
    if (!input.startsAt) throw new ValidationError('La fecha de inicio es requerida', 'startsAt')

    await this.repo.create(input)
  }
}

export class UpdateExperience {
  constructor(private readonly repo: IExperienceRepository) {}

  async execute(id: string, updates: Partial<{
    title: string
    description: string | null
    venueId: string | null
    format: ExperienceFormat
    priceIndividualCents: number
    priceGroupCents: number | null
    groupMinSize: number
    capacity: number
    startsAt: string
    endsAt: string | null
    active: boolean
  }>): Promise<void> {
    const existing = await this.repo.findById(id)
    if (!existing) throw new NotFoundError('Experience', id)
    if (updates.capacity !== undefined && updates.capacity <= 0) {
      throw new ValidationError('El cupo debe ser mayor a 0', 'capacity')
    }
    await this.repo.update(id, updates)
  }
}

export class ToggleExperienceActive {
  constructor(private readonly repo: IExperienceRepository) {}
  async execute(id: string, active: boolean): Promise<void> {
    const existing = await this.repo.findById(id)
    if (!existing) throw new NotFoundError('Experience', id)
    await this.repo.update(id, { active })
  }
}

export class DeleteExperience {
  constructor(private readonly repo: IExperienceRepository) {}
  async execute(id: string): Promise<void> {
    const existing = await this.repo.findById(id)
    if (!existing) throw new NotFoundError('Experience', id)
    await this.repo.delete(id)
  }
}

export class ListExperienceBookings {
  constructor(private readonly bookingRepo: IExperienceBookingRepository) {}
  async execute(experienceId?: string): Promise<ExperienceBooking[]> {
    return experienceId ? this.bookingRepo.findByExperience(experienceId) : this.bookingRepo.findAll()
  }
}

/** Registra manualmente una reserva (venta de cupo) — el cobro hoy es manual, igual que el resto del billing. */
export class CreateExperienceBooking {
  constructor(
    private readonly bookingRepo: IExperienceBookingRepository,
    private readonly experienceRepo: IExperienceRepository
  ) {}

  async execute(input: {
    experienceId: string
    bookingType: BookingType
    userId: string
    partySize?: number
    amountCents: number
    paymentMethod?: string
    notes?: string | null
  }): Promise<void> {
    const experience = await this.experienceRepo.findById(input.experienceId)
    if (!experience) throw new NotFoundError('Experience', input.experienceId)
    if (!experience.active) throw new ValidationError('Esta Experience ya no está activa')

    const partySize = input.bookingType === 'group' ? Math.max(input.partySize ?? experience.groupMinSize, experience.groupMinSize) : 1
    if (experience.bookedCount + partySize > experience.capacity) {
      throw new ValidationError('No hay cupo suficiente para esta reserva')
    }
    if (input.amountCents < 0) throw new ValidationError('El monto no puede ser negativo', 'amountCents')

    await this.bookingRepo.create({
      experienceId: input.experienceId,
      bookingType: input.bookingType,
      userId: input.userId,
      partySize,
      amountCents: input.amountCents,
      status: 'confirmed',
      paymentMethod: input.paymentMethod ?? 'manual',
      notes: input.notes ?? null,
    })
  }
}

export class UpdateBookingStatus {
  constructor(private readonly bookingRepo: IExperienceBookingRepository) {}
  async execute(id: string, status: BookingStatus): Promise<void> {
    await this.bookingRepo.updateStatus(id, status)
  }
}
