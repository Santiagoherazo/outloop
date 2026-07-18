import type {
  IPlanRepository,
  ISubscriptionRepository,
  Plan,
  Subscription,
  PlanAudience,
  BillingPeriod,
  SubscriptionStatus,
} from '@outloop/domain'
import { NotFoundError, ValidationError, ConflictError } from '@outloop/domain'

// ─── Planes ─────────────────────────────────────────────────────────

export class ListPlans {
  constructor(private readonly planRepo: IPlanRepository) {}

  async execute(audience?: PlanAudience): Promise<Plan[]> {
    const plans = await this.planRepo.findAll()
    return audience ? plans.filter(p => p.audience === audience) : plans
  }
}

export class CreatePlan {
  constructor(private readonly planRepo: IPlanRepository) {}

  async execute(input: {
    key: string
    audience: PlanAudience
    name: string
    description?: string | null
    priceCents: number
    currency?: string
    billingPeriod: BillingPeriod
    tier?: string | null
    commissionPct?: number | null
    features?: string[]
    active?: boolean
    sortOrder?: number
  }): Promise<void> {
    if (!input.key.trim()) throw new ValidationError('El identificador del plan es requerido', 'key')
    if (!/^[a-z0-9_]+$/.test(input.key)) {
      throw new ValidationError('El identificador solo puede tener minúsculas, números y guion bajo', 'key')
    }
    if (!input.name.trim()) throw new ValidationError('El nombre del plan es requerido', 'name')
    if (input.priceCents < 0) throw new ValidationError('El precio no puede ser negativo', 'priceCents')
    if (input.commissionPct != null && (input.commissionPct < 0 || input.commissionPct > 100)) {
      throw new ValidationError('La comisión debe estar entre 0 y 100', 'commissionPct')
    }

    const existing = await this.planRepo.findByKey(input.key)
    if (existing) throw new ConflictError(`Ya existe un plan con la clave "${input.key}"`)

    await this.planRepo.create(input)
  }
}

export class UpdatePlan {
  constructor(private readonly planRepo: IPlanRepository) {}

  async execute(key: string, updates: Partial<{
    name: string
    description: string | null
    priceCents: number
    currency: string
    billingPeriod: BillingPeriod
    tier: string | null
    commissionPct: number | null
    features: string[]
    active: boolean
    sortOrder: number
  }>): Promise<void> {
    const plan = await this.planRepo.findByKey(key)
    if (!plan) throw new NotFoundError('Plan', key)
    if (updates.priceCents !== undefined && updates.priceCents < 0) {
      throw new ValidationError('El precio no puede ser negativo', 'priceCents')
    }
    if (updates.commissionPct != null && (updates.commissionPct < 0 || updates.commissionPct > 100)) {
      throw new ValidationError('La comisión debe estar entre 0 y 100', 'commissionPct')
    }
    await this.planRepo.update(key, updates)
  }
}

export class TogglePlanActive {
  constructor(private readonly planRepo: IPlanRepository) {}

  async execute(key: string, active: boolean): Promise<void> {
    const plan = await this.planRepo.findByKey(key)
    if (!plan) throw new NotFoundError('Plan', key)
    await this.planRepo.update(key, { active })
  }
}

export class DeletePlan {
  constructor(private readonly planRepo: IPlanRepository) {}

  async execute(key: string): Promise<void> {
    const plan = await this.planRepo.findByKey(key)
    if (!plan) throw new NotFoundError('Plan', key)
    await this.planRepo.delete(key)
  }
}

// ─── Suscripciones ──────────────────────────────────────────────────

export class ListSubscriptions {
  constructor(private readonly subRepo: ISubscriptionRepository) {}

  async execute(filters?: { subscriberType?: PlanAudience; status?: SubscriptionStatus }): Promise<Subscription[]> {
    const subs = await this.subRepo.findAll()
    return subs.filter(s =>
      (!filters?.subscriberType || s.subscriberType === filters.subscriberType) &&
      (!filters?.status || s.status === filters.status)
    )
  }
}

/** Activa (o reemplaza) manualmente el plan de un usuario o venue — el "cobro" hoy es manual (transferencia, efectivo, etc.). */
export class AssignSubscription {
  constructor(
    private readonly subRepo: ISubscriptionRepository,
    private readonly planRepo: IPlanRepository
  ) {}

  async execute(input: {
    subscriberType: PlanAudience
    subscriberId: string
    planKey: string
    currentPeriodEnd?: string | null
    paymentMethod?: string
    externalReference?: string | null
    notes?: string | null
  }): Promise<void> {
    const plan = await this.planRepo.findByKey(input.planKey)
    if (!plan) throw new NotFoundError('Plan', input.planKey)
    if (plan.audience !== input.subscriberType) {
      throw new ValidationError(`El plan "${plan.name}" no aplica para ${input.subscriberType === 'user' ? 'usuarios' : 'venues'}`)
    }

    const existing = await this.subRepo.findBySubscriber(input.subscriberType, input.subscriberId)
    if (existing) {
      await this.subRepo.update(existing.id, {
        planKey: input.planKey,
        status: 'active',
        currentPeriodEnd: input.currentPeriodEnd ?? null,
        paymentMethod: input.paymentMethod ?? existing.paymentMethod,
        externalReference: input.externalReference ?? existing.externalReference,
        notes: input.notes ?? existing.notes,
      })
      return
    }

    await this.subRepo.create({
      subscriberType: input.subscriberType,
      subscriberId: input.subscriberId,
      planKey: input.planKey,
      status: 'active',
      currentPeriodEnd: input.currentPeriodEnd ?? null,
      paymentMethod: input.paymentMethod ?? 'manual',
      externalReference: input.externalReference ?? null,
      notes: input.notes ?? null,
    })
  }
}

export class UpdateSubscriptionStatus {
  constructor(private readonly subRepo: ISubscriptionRepository) {}

  async execute(id: string, status: SubscriptionStatus): Promise<void> {
    const sub = await this.subRepo.findById(id)
    if (!sub) throw new NotFoundError('Subscription', id)
    await this.subRepo.update(id, { status })
  }
}

export class CancelSubscription {
  constructor(private readonly subRepo: ISubscriptionRepository) {}

  async execute(id: string): Promise<void> {
    const sub = await this.subRepo.findById(id)
    if (!sub) throw new NotFoundError('Subscription', id)
    await this.subRepo.cancel(id)
  }
}
