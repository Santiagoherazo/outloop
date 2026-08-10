import type { MyVenue, VenueMember, VenuePromotion, VenueCampaign, VenueStats } from '../domain'

export interface IDashboardRepository {
  getMyVenue(userId: string): Promise<MyVenue | null>
  updateVenueProfile(venueId: string, updates: Partial<{
    name: string; category: string; address: string; neighborhood: string
    email: string; phone: string; discountPct: number; hours: string
    description: string; photoUrls: string[]
  }>): Promise<void>

  // Paso final del auto-registro: la persona ya creó su cuenta y su
  // venue (pendiente de aprobación) — esto la deja como 'owner' desde
  // el día uno, sin esperar a que un admin la invite.
  claimAsOwner(venueId: string, userId: string, email: string): Promise<void>

  listMembers(venueId: string): Promise<VenueMember[]>
  inviteMember(venueId: string, email: string, role: 'owner' | 'staff', invitedBy: string): Promise<void>
  removeMember(memberId: string): Promise<void>

  listPromotions(venueId: string): Promise<VenuePromotion[]>
  createPromotion(venueId: string, input: {
    title: string; description: string | null; discountPct: number | null
    startsAt: string; endsAt: string | null; createdBy: string
  }): Promise<void>
  updatePromotion(id: string, updates: Partial<{ title: string; description: string | null; discountPct: number | null; active: boolean; endsAt: string | null }>): Promise<void>
  deletePromotion(id: string): Promise<void>

  listCampaigns(venueId: string): Promise<VenueCampaign[]>
  createCampaign(venueId: string, input: {
    headline: string; subheadline: string | null; imageUrl: string | null
    city: string; startsAt: string; endsAt: string
  }): Promise<void>
  updateCampaign(id: string, updates: Partial<{ active: boolean; headline: string; subheadline: string | null; endsAt: string }>): Promise<void>
  deleteCampaign(id: string): Promise<void>

  getStats(venueId: string): Promise<VenueStats>
}
