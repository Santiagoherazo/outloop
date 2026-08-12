export interface VenueMember {
  id: string
  venueId: string
  userId: string | null
  email: string
  role: 'owner' | 'staff'
  invitedAt: string
  acceptedAt: string | null
}

export interface VenuePromotion {
  id: string
  venueId: string
  title: string
  description: string | null
  discountPct: number | null
  active: boolean
  startsAt: string
  endsAt: string | null
  createdAt: string
}

export interface VenueCampaign {
  id: string
  venueId: string
  headline: string
  subheadline: string | null
  imageUrl: string | null
  city: string
  startsAt: string
  endsAt: string
  active: boolean
  impressions: number
  createdAt: string
}

export interface VenueStats {
  views7d: number
  views30d: number
  directionsClicks30d: number
  callClicks30d: number
  adImpressions30d: number
  viewsByDay: { date: string; count: number }[]
}

export interface MyVenue {
  id: string
  name: string
  category: string
  address: string | null
  neighborhood: string | null
  email: string | null
  phone: string | null
  discountPct: number
  active: boolean
  photoUrls: string[]
  hours: string | null
  description: string | null
  myRole: 'owner' | 'staff'
  hasActiveSubscription: boolean
}
