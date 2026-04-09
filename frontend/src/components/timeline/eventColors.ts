/** Colori dot evento (tema dark / verde brøk) */
export function eventDotClass(eventType: string): string {
  const t = eventType;
  if (
    ['member_accepted', 'project_paid', 'milestone_completed', 'payment_received'].includes(t) ||
    t.includes('completed')
  ) {
    return 'bg-[#4CAF7D]';
  }
  if (['member_declined', 'payment_failed', 'project_cancelled'].includes(t)) {
    return 'bg-[#f87171]';
  }
  if (
    ['member_invited', 'member_countered', 'project_updated', 'milestone_edited', 'milestone_added'].includes(
      t
    )
  ) {
    return 'bg-[#FBBF24]';
  }
  if (t.startsWith('document_')) {
    return 'bg-[#60a5fa]';
  }
  return 'bg-white/40';
}
