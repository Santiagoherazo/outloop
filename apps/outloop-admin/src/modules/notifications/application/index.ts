import type { INotificationRepository, Notification, NotificationTargetType } from '@outloop/domain'
import { ValidationError } from '@outloop/domain'

export class ListNotifications {
  constructor(private readonly repo: INotificationRepository) {}
  async execute(): Promise<Notification[]> {
    return this.repo.findAll()
  }
}

export class DeleteNotification {
  constructor(private readonly repo: INotificationRepository) {}
  async execute(id: string): Promise<void> {
    await this.repo.delete(id)
  }
}

/**
 * Crea la notificación — queda visible in-app de inmediato vía
 * Realtime para quien corresponda (todos o el usuario puntual). Es
 * puramente in-app: el proyecto no usa Firebase, así que no hay forma
 * real de entregar un push nativo en Android sin FCM — si el usuario
 * no tiene la app abierta, se enterará la próxima vez que la abra.
 */
export class SendNotification {
  constructor(private readonly repo: INotificationRepository) {}

  async execute(input: {
    title: string
    body: string
    imageUrl?: string | null
    targetType: NotificationTargetType
    targetUserId?: string | null
  }): Promise<Notification> {
    const title = input.title.trim()
    const body = input.body.trim()
    if (!title) throw new ValidationError('El título es requerido', 'title')
    if (title.length > 120) throw new ValidationError('El título no puede pasar de 120 caracteres', 'title')
    if (!body) throw new ValidationError('El mensaje es requerido', 'body')
    if (body.length > 500) throw new ValidationError('El mensaje no puede pasar de 500 caracteres', 'body')
    if (input.targetType === 'user' && !input.targetUserId) {
      throw new ValidationError('Selecciona un usuario destino', 'targetUserId')
    }

    return this.repo.create({
      title,
      body,
      imageUrl: input.imageUrl ?? null,
      targetType: input.targetType,
      targetUserId: input.targetUserId ?? null,
    })
  }
}
