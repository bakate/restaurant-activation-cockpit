// The call list opens on the restaurants overdue for a follow-up; every at-risk one is a click away.
export const callListFilters = ["overdue", "all"] as const;

export type CallListFilter = (typeof callListFilters)[number];

type FilterableEntry = { readonly isFollowUpOverdue: boolean };

const isShownBy = {
  overdue: (entry: FilterableEntry) => entry.isFollowUpOverdue,
  all: () => true,
} as const satisfies Record<
  CallListFilter,
  (entry: FilterableEntry) => boolean
>;

export const filterCallList = <TEntry extends FilterableEntry>(
  entries: ReadonlyArray<TEntry>,
  filter: CallListFilter,
): Array<TEntry> => entries.filter(isShownBy[filter]);

export const countByFilter = (
  entries: ReadonlyArray<FilterableEntry>,
): Record<CallListFilter, number> => ({
  overdue: filterCallList(entries, "overdue").length,
  all: entries.length,
});
