
import type { IUserRepository, PaginatedResult, User } from '@outloop/domain'
import { NotFoundError, ValidationError } from '@outloop/domain'

export interface ListUsersParams {
  page?: number
  limit?: number
  search?: string
  verified?: boolean
  isLocal?: boolean
}

export class ListUsers {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(params: ListUsersParams = {}): Promise<PaginatedResult<User>> {
    return this.userRepo.list({
      page: params.page ?? 1,
      limit: params.limit ?? 25,
      search: params.search,
      verified: params.verified,
      isLocal: params.isLocal,
    })
  }
}

export class BanUser {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, reason: string, actorId?: string | null): Promise<void> {
    if (!reason || reason.trim().length < 5) {
      throw new ValidationError('Ban reason must be at least 5 characters', 'reason')
    }

    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }

    await this.userRepo.ban(userId, reason.trim(), actorId)
  }
}

export class GrantPro {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, durationDays: number, actorId?: string | null): Promise<void> {
    if (durationDays <= 0 || durationDays > 365) {
      throw new ValidationError('durationDays must be between 1 and 365', 'durationDays')
    }

    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }

    const until = new Date()
    until.setDate(until.getDate() + durationDays)
    await this.userRepo.grantPro(userId, until, actorId)
  }
}

export class RevokePro {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, actorId?: string | null): Promise<void> {
    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }
    if (!user.isPro()) {
      throw new ValidationError('Este usuario no tiene Pro activo', 'userId')
    }
    await this.userRepo.revokePro(userId, actorId)
  }
}

export class VerifyUser {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, actorId?: string | null): Promise<User> {
    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }
    await this.userRepo.verify(userId, actorId)
    const updated = await this.userRepo.findById(userId)
    if (!updated) {
      throw new NotFoundError('User', userId)
    }
    return updated
  }
}

/** Habilita/deshabilita a alguien como agente inmobiliario — único
 * requisito (junto con ser admin) para publicar en el módulo
 * "Promoción de Inmuebles". */
export class SetRealEstateAgent {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, value: boolean, actorId?: string | null): Promise<User> {
    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }
    await this.userRepo.setRealEstateAgent(userId, value, actorId)
    const updated = await this.userRepo.findById(userId)
    if (!updated) {
      throw new NotFoundError('User', userId)
    }
    return updated
  }
}

/** Desactiva la cuenta sin borrar ningún dato: el perfil, sus pins, mensajes,
 * etc. quedan intactos, solo se marca `deactivated` y se oculta de la app.
 * Queda registrado en `user_status_history`, distinto de un ban (sanción). */
export class DeactivateUser {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, reason: string | null, actorId?: string | null): Promise<void> {
    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }
    if (user.deactivated) {
      throw new ValidationError('Este usuario ya está desactivado', 'userId')
    }
    await this.userRepo.deactivate(userId, reason?.trim() || null, actorId)
  }
}

export class ReactivateUser {
  constructor(private readonly userRepo: IUserRepository) {}

  async execute(userId: string, actorId?: string | null): Promise<void> {
    const user = await this.userRepo.findById(userId)
    if (!user) {
      throw new NotFoundError('User', userId)
    }
    if (!user.deactivated) {
      throw new ValidationError('Este usuario no está desactivado', 'userId')
    }
    await this.userRepo.reactivate(userId, actorId)
  }
}
