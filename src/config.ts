export type Prize = {
  label: string
  amount: string
  accent: 'gold' | 'silver' | 'bronze' | 'emerald' | 'violet' | 'rose'
}

export const leagueConfig = {
  leagueId: import.meta.env.VITE_LEAGUE_ID ?? '314',
  leagueName: import.meta.env.VITE_LEAGUE_NAME ?? 'Fondlers League II',
  seasonLabel: import.meta.env.VITE_SEASON_LABEL ?? 'Fantasy Premier League',
  highlightLabel:
    import.meta.env.VITE_HIGHLIGHT_MANAGER ?? 'Highest Current GW Score',
}

export const prizes: Prize[] = [
  { label: 'League Winner', amount: '$800', accent: 'gold' },
  { label: 'Second Place', amount: '$350', accent: 'silver' },
  { label: 'Third Place', amount: '$200', accent: 'bronze' },
  { label: 'Best Cup Run', amount: '$250', accent: 'emerald' },
  { label: 'Manager of the Month', amount: '$100', accent: 'violet' },
  { label: 'Highest GW Score', amount: '$50', accent: 'rose' },
]
