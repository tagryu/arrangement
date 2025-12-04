import { create } from 'zustand';
import { Member, Couple, MustTogether, Team } from '@/types';

interface AppState {
  members: Member[];
  couples: Couple[];
  mustTogether: MustTogether[];
  teams: Team[];
  currentStep: number;

  setMembers: (members: Member[]) => void;
  updateMember: (id: string, updates: Partial<Member>) => void;
  addCouple: (couple: Couple) => void;
  removeCouple: (id: string) => void;
  addMustTogether: (mt: MustTogether) => void;
  removeMustTogether: (id: string) => void;
  setTeams: (teams: Team[]) => void;
  setCurrentStep: (step: number) => void;
  reset: () => void;
}

export const useStore = create<AppState>((set) => ({
  members: [],
  couples: [],
  mustTogether: [],
  teams: [],
  currentStep: 1,

  setMembers: (members) => set({ members }),

  updateMember: (id, updates) =>
    set((state) => ({
      members: state.members.map((m) =>
        m.id === id ? { ...m, ...updates } : m
      ),
    })),

  addCouple: (couple) =>
    set((state) => ({ couples: [...state.couples, couple] })),

  removeCouple: (id) =>
    set((state) => ({ couples: state.couples.filter((c) => c.id !== id) })),

  addMustTogether: (mt) =>
    set((state) => ({ mustTogether: [...state.mustTogether, mt] })),

  removeMustTogether: (id) =>
    set((state) => ({
      mustTogether: state.mustTogether.filter((mt) => mt.id !== id),
    })),

  setTeams: (teams) => set({ teams }),

  setCurrentStep: (step) => set({ currentStep: step }),

  reset: () =>
    set({
      members: [],
      couples: [],
      mustTogether: [],
      teams: [],
      currentStep: 1,
    }),
}));
