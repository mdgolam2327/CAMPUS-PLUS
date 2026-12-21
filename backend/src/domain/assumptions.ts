// Pilot assumptions only. Change before starting the API. Totals on paid orders are immutable.
export const assumptions = { sharedTripPaise: 9000, soloTripPaise: 3000, commissionBps: 1800 }
export const feeBandsPaise = [
  [20, 500],
  [15, 800],
  [10, 1200],
  [5, 2000],
  [1, 3000],
]
