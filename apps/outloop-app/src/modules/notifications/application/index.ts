import type { IUserNotificationRepository, UserNotification } from '@outloop/domain'

export class ListMyNotifications {
  constructor(private readonly repo: IUserNotificationRepository) {}
  async execute(userId: string): Promise<UserNotification[]> {
    return this.repo.findForUser(userId)
  }
}

export class GetUnreadNotificationCount {
  constructor(private readonly repo: IUserNotificationRepository) {}
  async execute(userId: string): Promise<number> {
    return this.repo.unreadCount(userId)
  }
}

export class MarkNotificationRead {
  constructor(private readonly repo: IUserNotificationRepository) {}
  async execute(notificationId: string, userId: string): Promise<void> {
    await this.repo.markRead(notificationId, userId)
  }
}

export class MarkAllNotificationsRead {
  constructor(private readonly repo: IUserNotificationRepository) {}
  async execute(userId: string): Promise<void> {
    await this.repo.markAllRead(userId)
  }
}

export class MarkNotificationsReadByData {
  constructor(private readonly repo: IUserNotificationRepository) {}
  async execute(userId: string, matchKey: string, matchValue: string): Promise<void> {
    await this.repo.markReadByData(userId, matchKey, matchValue)
  }
}
