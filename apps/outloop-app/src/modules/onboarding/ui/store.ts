
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { UserGoalValue } from '@outloop/domain'

export type OnboardingStep = 1 | 2 | 3 | 4

export interface OnboardingState {
  step: OnboardingStep
  displayName: string
  username: string
  isLocal: boolean | null
  homeCountry: string
  languages: string[]
  goals: UserGoalValue[]
  interests: string[]
  avatarUrl: string | null

  setStep: (step: OnboardingStep) => void
  setIdentity: (data: { displayName: string; username: string; isLocal: boolean; homeCountry: string }) => void
  setLanguagesAndGoals: (data: { languages: string[]; goals: UserGoalValue[] }) => void
  setInterests: (interests: string[]) => void
  setAvatarUrl: (url: string | null) => void
  reset: () => void
}

const INITIAL: Omit<OnboardingState, 'setStep' | 'setIdentity' | 'setLanguagesAndGoals' | 'setInterests' | 'setAvatarUrl' | 'reset'> = {
  step: 1,
  displayName: '',
  username: '',
  isLocal: null,
  homeCountry: '',
  languages: [],
  goals: [],
  interests: [],
  avatarUrl: null,
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      ...INITIAL,
      setStep: (step) => set({ step }),
      setIdentity: (data) => set({ ...data, step: 2 }),
      setLanguagesAndGoals: (data) => set({ ...data, step: 3 }),
      setInterests: (interests) => set({ interests, step: 4 }),
      setAvatarUrl: (avatarUrl) => set({ avatarUrl }),
      reset: () => set({ ...INITIAL }),
    }),
    { name: 'outloop-onboarding' }
  )
)
