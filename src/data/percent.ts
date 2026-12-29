/** A category's share of spending, rounded by itself (as the Dashboard always did, so shares can add to 101). */
export const percentOf = (part: number, total: number): number => (total > 0 ? Math.round((part / total) * 100) : 0);
