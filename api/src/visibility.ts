// Household sharing: every contact is visible to every user unless marked private,
// in which case only its creator sees it. Child records (dates, interactions, methods)
// follow their contact's visibility, not who created the child row.
//
// SQL fragment with one `?` placeholder (the current user's id). Pass the contacts
// table alias when the query joins, e.g. visibleContactSql('c') in "... JOIN contacts c".
export function visibleContactSql(alias?: string): string {
  const p = alias ? `${alias}.` : '';
  return `(${p}is_private = false OR ${p}user_id = ?)`;
}
