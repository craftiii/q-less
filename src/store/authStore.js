import { create } from 'zustand'

export const useAuthStore = create((set) => ({
  user: null,
  role: null,           // 'admin' (owner of the salon) | 'staff' | 'platform' | 'customer' | null
  staffProfile: null,   // also set for owners who serve customers themselves
  isPlatformAdmin: false,
  support: null,        // { provider_id, expires_at } while a platform admin is in a salon
  needsCode: false,     // signed in, but the second factor is still missing
  recovery: false,      // came with a link for a new password
  loading: true,
  setUser: (user) => set({ user }),
  setRole: (role) => set({ role }),
  setStaffProfile: (staffProfile) => set({ staffProfile }),
  setAccess: ({ platform_admin, support }) => set({ isPlatformAdmin: platform_admin, support }),
  setNeedsCode: (needsCode) => set({ needsCode }),
  setRecovery: (recovery) => set({ recovery }),
  setLoading: (loading) => set({ loading }),
}))
