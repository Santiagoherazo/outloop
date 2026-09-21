import { ValidationError, NotFoundError } from '@outloop/domain'
import type { IUserRepository } from '@outloop/domain'
import type { IIdentityVerificationRepository } from '../domain'
import { VerifyUser } from '../../users/application'

export class ListPendingVerifications {
  constructor(private readonly repo: IIdentityVerificationRepository) {}
  execute() { return this.repo.listPending() }
}

export class GetVerificationSelfieUrl {
  constructor(private readonly repo: IIdentityVerificationRepository) {}
  execute(path: string) { return this.repo.getSelfieSignedUrl(path) }
}

export class ApproveVerification {
  constructor(
    private readonly verificationRepo: IIdentityVerificationRepository,
    private readonly userRepo: IUserRepository
  ) {}

  async execute(id: string, actorId: string): Promise<void> {
    const req = await this.verificationRepo.findById(id)
    if (!req) throw new NotFoundError('VerificationRequest', id)
    if (req.status !== 'pending') {
      throw new ValidationError('Esta solicitud ya fue resuelta', 'status')
    }
    await this.verificationRepo.approve(id, actorId)
    // Aprobar una verificación de identidad ES lo que hace que el
    // check azul aparezca — reutilizamos el mismo flag que ya usa el
    // resto de la app (profiles.verified), en vez de mantener un
    // concepto de "verificado" paralelo y potencialmente inconsistente.
    await new VerifyUser(this.userRepo).execute(req.userId, actorId)
  }
}

export class RejectVerification {
  constructor(private readonly repo: IIdentityVerificationRepository) {}

  async execute(id: string, actorId: string, reason: string): Promise<void> {
    if (!reason || reason.trim().length < 5) {
      throw new ValidationError('La razón debe tener al menos 5 caracteres', 'reason')
    }
    const req = await this.repo.findById(id)
    if (!req) throw new NotFoundError('VerificationRequest', id)
    if (req.status !== 'pending') {
      throw new ValidationError('Esta solicitud ya fue resuelta', 'status')
    }
    await this.repo.reject(id, actorId, reason.trim())
  }
}
