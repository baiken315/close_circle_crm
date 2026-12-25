import { create } from 'zustand';

export type SortBy = 'name' | 'group' | 'date_added' | 'most_active';

interface ContactsState {
  // Note: which contact is open is the /contacts/:contactId route param,
  // not store state — so the back gesture / browser back works.
  searchQuery: string;
  activeGroups: Set<string>;
  sortBy: SortBy;
  // Bulk selection
  selectedIds: Set<string>;
  setSearchQuery: (q: string) => void;
  toggleGroup: (group: string) => void;
  clearGroups: () => void;
  setSortBy: (sort: SortBy) => void;
  toggleSelected: (id: string) => void;
  selectAll: (ids: string[]) => void;
  clearSelection: () => void;
}

export const useContactsStore = create<ContactsState>()((set) => ({
  searchQuery: '',
  activeGroups: new Set(),
  sortBy: 'name',
  selectedIds: new Set(),
  setSearchQuery: (q) => set({ searchQuery: q }),
  toggleGroup: (group) =>
    set((state) => {
      const next = new Set(state.activeGroups);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return { activeGroups: next };
    }),
  clearGroups: () => set({ activeGroups: new Set() }),
  setSortBy: (sort) => set({ sortBy: sort }),
  toggleSelected: (id) =>
    set((state) => {
      const next = new Set(state.selectedIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { selectedIds: next };
    }),
  selectAll: (ids) => set({ selectedIds: new Set(ids) }),
  clearSelection: () => set({ selectedIds: new Set() }),
}));
