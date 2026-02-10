// Map frontend view to backend data_type
export const getDataType = (view: string): string => {
  if (view === 'live') return 'live'
  if (view === 'last_month') return 'last_month'
  if (view === 'last_3_months') return 'last_3_months'
  return 'live'
}
