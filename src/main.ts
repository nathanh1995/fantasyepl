import './style.css'

type LeagueStanding = {
  entry: number
  rank: number
  last_rank: number
  overall_rank: number | null
  total: number
  event_total: number
  player_name: string
  entry_name: string
  club_badge_src: string | null
}

type Prize = {
  label: string
  amount: string
  accent: 'gold' | 'silver' | 'bronze' | 'emerald' | 'violet' | 'rose'
}

type SpotlightStat = {
  points: number
  manager: string
  entryName: string
  rank: number
}

type SeasonHigh = SpotlightStat & {
  event: number
}

type CupMatch = {
  id: string
  event: number | null
  winnerEntryId: number | null
  home: {
    entryId: number | null
    team: string
    manager: string
    rank: number | null
    points: number | null
  }
  away: {
    entryId: number | null
    team: string
    manager: string
    rank: number | null
    points: number | null
  }
}

type DashboardPayload = {
  league: {
    id: string
    name: string
    seasonLabel: string
    updatedAt: string
    currentEventName: string
    currentEventId: number | null
    latestFinishedEventName: string | null
    latestFinishedEventId: number | null
  }
  prizes: Prize[]
  standings: LeagueStanding[]
  spotlight: {
    label: string
    seasonHigh: SeasonHigh | null
    currentLeader: SpotlightStat | null
  }
  roundSummary: {
    eventId: number
    eventName: string
    mostCaptained: {
      playerId: number
      playerName: string
      count: number
      percentage: number
    } | null
    mostViceCaptained: {
      playerId: number
      playerName: string
      count: number
      percentage: number
    } | null
    chipsUsed: Array<{
      chip: string
      count: number
    }>
    captainBoard: Array<{
      playerId: number
      playerName: string
      count: number
      percentage: number
    }>
    biggestBench: {
      points: number
      manager: string
      entryName: string
    } | null
    biggestHit: {
      pointsLost: number
      manager: string
      entryName: string
    } | null
    biggestScore: {
      points: number
      manager: string
      entryName: string
    } | null
    biggestGreenArrow: {
      change: number
      manager: string
      entryName: string
      currentOverallRank: number | null
    } | null
    worstCaptainCall: {
      playerId: number
      playerName: string
      points: number
      missedPoints: number
      bestAlternative: {
        playerId: number
        playerName: string
        points: number
      } | null
      manager: string
      entryName: string
    } | null
    benchHero: {
      playerId: number
      playerName: string
      points: number
      manager: string
      entryName: string
    } | null
    differentialStar: {
      playerId: number
      playerName: string
      count: number
      percentage: number
      points: number
    } | null
    topRoundScores: Array<{
      entryName: string
      manager: string
      points: number
    }>
  } | null
  cup: {
    state: 'disabled' | 'pending' | 'live'
    title: string
    message: string
    matches: CupMatch[]
  }
}

const app = document.querySelector<HTMLDivElement>('#app')

if (!app) {
  throw new Error('App root not found')
}

renderShell(app)
void loadDashboard()

function renderShell(appRoot: HTMLDivElement) {
  appRoot.innerHTML = `
    <div class="page-shell">
      <div class="ambient-orb ambient-orb-left" aria-hidden="true"></div>
      <div class="ambient-orb ambient-orb-right" aria-hidden="true"></div>
      <div class="background-grid" aria-hidden="true"></div>
      <div class="scanlines" aria-hidden="true"></div>
      <main class="dashboard">
        <section class="hero-panel panel tech-frame">
          <div class="hero-stripes" aria-hidden="true"></div>
          <div class="hero-copy">
            <p id="season-label" class="eyebrow">Fantasy Premier League</p>
            <h1 id="league-name">League Dashboard</h1>
            <p class="hero-text">
              Automated standings, prize tracking, and cup monitoring with a neon matchday control-room feel.
            </p>
            <div class="signal-row">
              <span class="signal-chip">Standings</span>
              <span class="signal-chip">Round Intel</span>
              <span class="signal-chip">Cup Tracker</span>
            </div>
          </div>
          <div class="hero-meta">
            <div class="meta-pill">
              <span>League ID</span>
              <strong id="league-id">Loading...</strong>
            </div>
            <div class="meta-stack">
              <div class="micro-pill">Live FPL Feed</div>
              <div class="micro-pill">Auto Cup Trigger</div>
            </div>
            <button id="refresh-button" class="refresh-button" type="button">Refresh</button>
          </div>
        </section>

        <section class="content-grid">
          <div class="standings-panel panel tech-frame">
            <div class="panel-heading">
              <div>
                <p class="eyebrow">Standings</p>
                <h2>League Table</h2>
              </div>
              <p id="league-status" class="status-text">Loading latest league data...</p>
            </div>
            <div id="table-region" class="table-region loading-state">Fetching EPL standings...</div>
          </div>

          <aside class="sidebar">
            <section class="highlight-panel panel tech-frame">
              <p class="eyebrow">Spotlight</p>
              <h2 id="spotlight-label">Highest GW Score This Season</h2>
              <div id="highlight-region" class="highlight-region loading-state">
                Crunching season-long gameweek scores...
              </div>
            </section>

            <section class="round-panel panel tech-frame">
              <p class="eyebrow">Round Intel</p>
              <h2 id="round-title">Latest Finished Round</h2>
              <div id="round-region" class="round-region loading-state">
                Aggregating captain calls and chip usage...
              </div>
            </section>

            <section class="cup-panel panel tech-frame">
              <p class="eyebrow">Knockout</p>
              <h2 id="cup-title">League Cup</h2>
              <div id="cup-region" class="cup-region loading-state">
                Waiting for cup telemetry...
              </div>
            </section>

            <section class="prizes-panel panel tech-frame">
              <p class="eyebrow">Payouts</p>
              <h2>Prizes</h2>
              <div id="prize-list" class="prize-list loading-prizes"></div>
            </section>
          </aside>
        </section>
      </main>
    </div>
  `

  document
    .querySelector<HTMLButtonElement>('#refresh-button')
    ?.addEventListener('click', () => {
      void loadDashboard(true)
    })
}

async function loadDashboard(isRefresh = false) {
  const statusEl = document.querySelector<HTMLParagraphElement>('#league-status')
  const tableRegion = document.querySelector<HTMLDivElement>('#table-region')
  const highlightRegion = document.querySelector<HTMLDivElement>('#highlight-region')
  const roundRegion = document.querySelector<HTMLDivElement>('#round-region')
  const cupRegion = document.querySelector<HTMLDivElement>('#cup-region')
  const cupTitle = document.querySelector<HTMLHeadingElement>('#cup-title')
  const roundTitle = document.querySelector<HTMLHeadingElement>('#round-title')
  const leagueNameEl = document.querySelector<HTMLHeadingElement>('#league-name')
  const seasonLabelEl = document.querySelector<HTMLParagraphElement>('#season-label')
  const leagueIdEl = document.querySelector<HTMLElement>('#league-id')
  const spotlightLabelEl = document.querySelector<HTMLHeadingElement>('#spotlight-label')
  const prizeListEl = document.querySelector<HTMLDivElement>('#prize-list')

  if (
    !statusEl ||
    !tableRegion ||
    !highlightRegion ||
    !roundRegion ||
    !cupRegion ||
    !cupTitle ||
    !roundTitle ||
    !leagueNameEl ||
    !seasonLabelEl ||
    !leagueIdEl ||
    !spotlightLabelEl ||
    !prizeListEl
  ) {
    return
  }

  statusEl.textContent = isRefresh ? 'Refreshing league data...' : 'Loading latest league data...'
  tableRegion.className = 'table-region loading-state'
  highlightRegion.className = 'highlight-region loading-state'
  roundRegion.className = 'round-region loading-state'
  cupRegion.className = 'cup-region loading-state'

  if (!prizeListEl.innerHTML) {
    prizeListEl.innerHTML = '<div class="loading-prize-copy">Loading prizes...</div>'
  }

  try {
    const query = isRefresh ? '?refresh=1' : ''
    const payload = await fetchJson<DashboardPayload>(`/api/dashboard${query}`)

    seasonLabelEl.textContent = payload.league.seasonLabel
    leagueNameEl.textContent = payload.league.name
    leagueIdEl.textContent = payload.league.id
    spotlightLabelEl.textContent = payload.spotlight.label
    cupTitle.textContent = payload.cup.title
    roundTitle.textContent = payload.roundSummary?.eventName ?? 'Latest Finished Round'
    prizeListEl.className = 'prize-list'
    prizeListEl.innerHTML = payload.prizes.map(renderPrizeCard).join('')

    statusEl.textContent = `Updated ${formatDateTime(payload.league.updatedAt)}`
    tableRegion.className = 'table-region'
    highlightRegion.className = 'highlight-region'
    roundRegion.className = 'round-region'
    cupRegion.className = `cup-region cup-${payload.cup.state}`
    tableRegion.innerHTML = renderStandingsTable(payload.standings)
    highlightRegion.innerHTML = payload.spotlight.seasonHigh
      ? renderHighlight(
          payload.spotlight.seasonHigh,
          payload.spotlight.currentLeader,
          payload.league.currentEventName,
        )
      : `
        <div class="error-copy">
          <h3>No scores available</h3>
          <p>The API returned no historical gameweek data for this league.</p>
        </div>
      `
    roundRegion.innerHTML = payload.roundSummary
      ? renderRoundSummary(payload.roundSummary)
      : `
        <div class="error-copy">
          <h3>No round summary yet</h3>
          <p>The league does not have a finished gameweek available to summarize.</p>
        </div>
      `
    cupRegion.innerHTML = renderCupPanel(payload.cup)
  } catch (error) {
    console.error(error)
    statusEl.textContent = 'Unable to load league data'
    tableRegion.className = 'table-region error-state'
    highlightRegion.className = 'highlight-region error-state'
    roundRegion.className = 'round-region error-state'
    cupRegion.className = 'cup-region error-state'
    tableRegion.innerHTML = `
      <div class="error-copy">
        <h3>Data fetch failed</h3>
        <p>Check the backend server and league configuration, then try again.</p>
      </div>
    `
    highlightRegion.innerHTML = `
      <div class="error-copy">
        <h3>No highlight available</h3>
        <p>The backend could not calculate the season-high gameweek score.</p>
      </div>
    `
    roundRegion.innerHTML = `
      <div class="error-copy">
        <h3>No round intel available</h3>
        <p>The backend could not aggregate the latest finished round.</p>
      </div>
    `
    cupRegion.innerHTML = `
      <div class="error-copy">
        <h3>No cup data available</h3>
        <p>The backend could not resolve cup status from the FPL feed.</p>
      </div>
    `
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status}`)
  }

  return (await response.json()) as T
}

function renderStandingsTable(rows: LeagueStanding[]) {
  return `
    <div class="table-scroll">
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Team</th>
            <th>Manager</th>
            <th>GW</th>
            <th>Total</th>
            <th>Overall Rank</th>
            <th>League Move</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map((row) => {
              const movement = row.last_rank - row.rank
              const movementLabel = formatLeagueMovement(movement)
              const rowClass = leaderboardRowClass(row.rank)

              return `
                <tr class="${rowClass}">
                  <td class="rank-cell">
                    <span class="rank-badge ${rankBadgeClass(row.rank)}">${row.rank}</span>
                  </td>
                  <td>
                    <div class="team-cell">
                      ${
                        row.club_badge_src
                          ? `<img src="${row.club_badge_src}" alt="" class="team-badge" />`
                          : '<span class="team-badge fallback-badge"></span>'
                      }
                      <span>${escapeHtml(row.entry_name)}</span>
                    </div>
                  </td>
                  <td>${escapeHtml(row.player_name)}</td>
                  <td>${row.event_total}</td>
                  <td>${row.total}</td>
                  <td>${row.overall_rank ? formatCompactNumber(row.overall_rank) : '-'}</td>
                  <td class="${movementClassName(movement)} movement-cell">${movementLabel}</td>
                </tr>
              `
            })
            .join('')}
        </tbody>
      </table>
    </div>
  `
}

function renderHighlight(
  seasonHigh: SeasonHigh,
  currentLeader: SpotlightStat | null,
  currentEventName: string,
) {
  return `
    <div class="highlight-score">${seasonHigh.points}</div>
    <p class="highlight-subtitle">Gameweek ${seasonHigh.event}</p>
    <div class="highlight-card">
      <p>${escapeHtml(seasonHigh.entryName)}</p>
      <span>${escapeHtml(seasonHigh.manager)} | Rank ${seasonHigh.rank}</span>
    </div>
    ${
      currentLeader
        ? `
          <div class="spotlight-secondary">
            <p>${escapeHtml(currentEventName)}</p>
            <strong>${currentLeader.points}</strong>
            <span>${escapeHtml(currentLeader.entryName)} | ${escapeHtml(currentLeader.manager)}</span>
          </div>
        `
        : ''
    }
  `
}

function renderRoundSummary(summary: NonNullable<DashboardPayload['roundSummary']>) {
  return `
    <div class="round-grid">
      ${renderRoundStat(
        'Most Captained',
        summary.mostCaptained
          ? `${escapeHtml(summary.mostCaptained.playerName)} (${summary.mostCaptained.count}, ${summary.mostCaptained.percentage}%)`
          : 'No captain data',
      )}
      ${renderRoundStat(
        'Most Vice-Captained',
        summary.mostViceCaptained
          ? `${escapeHtml(summary.mostViceCaptained.playerName)} (${summary.mostViceCaptained.count}, ${summary.mostViceCaptained.percentage}%)`
          : 'No vice-captain data',
      )}
      ${renderRoundStat(
        'Best Score',
        summary.biggestScore
          ? `${summary.biggestScore.points} by ${escapeHtml(summary.biggestScore.entryName)}`
          : 'No score data',
      )}
      ${renderRoundStat(
        'Bench Pain',
        summary.biggestBench
          ? `${summary.biggestBench.points} left by ${escapeHtml(summary.biggestBench.entryName)}`
          : 'No bench data',
      )}
      ${renderRoundStat(
        'Transfer Hits',
        summary.biggestHit
          ? `${summary.biggestHit.pointsLost} lost by ${escapeHtml(summary.biggestHit.entryName)}`
          : 'No hit data',
      )}
      ${renderRoundStat(
        'Overall Surge',
        summary.biggestGreenArrow
          ? `${formatRankDelta(summary.biggestGreenArrow.change)} by ${escapeHtml(summary.biggestGreenArrow.entryName)}${summary.biggestGreenArrow.currentOverallRank ? ` to OR ${formatCompactNumber(summary.biggestGreenArrow.currentOverallRank)}` : ''}`
          : 'No movement data',
      )}
      ${renderRoundStat(
        'Captain Regret',
        summary.worstCaptainCall
          ? `${escapeHtml(summary.worstCaptainCall.entryName)} lost ${summary.worstCaptainCall.missedPoints} to ${escapeHtml(summary.worstCaptainCall.bestAlternative?.playerName ?? 'best option')}`
          : 'No captain fail data',
      )}
      ${renderRoundStat(
        'Bench Hero',
        summary.benchHero
          ? `${escapeHtml(summary.benchHero.playerName)} left ${summary.benchHero.points} on ${escapeHtml(summary.benchHero.entryName)}'s bench`
          : 'No bench hero data',
      )}
      ${renderRoundStat(
        'Differential Haul',
        summary.differentialStar
          ? `${escapeHtml(summary.differentialStar.playerName)} scored ${summary.differentialStar.points} at ${summary.differentialStar.percentage}%`
          : 'No differential haul data',
      )}
    </div>
    <div class="chip-strip">
      ${
        summary.chipsUsed.length
          ? summary.chipsUsed
              .map(
                (item) => `
                  <div class="chip-usage-card">
                    <span>${formatChipName(item.chip)}</span>
                    <strong>${item.count}</strong>
                  </div>
                `,
              )
              .join('')
          : '<div class="chip-usage-empty">No chips were used in this round.</div>'
      }
    </div>
    <div class="telemetry-grid">
      <section class="telemetry-card">
        <p>Captain Board</p>
        <div class="telemetry-list">
          ${summary.captainBoard.length ? summary.captainBoard.map((item) => renderMeterRow(item.playerName, item.percentage, `${item.count} picks`)).join('') : '<div class="chip-usage-empty">No captain trend data.</div>'}
        </div>
      </section>
      <section class="telemetry-card">
        <p>Top Round Scores</p>
        <div class="telemetry-list">
          ${summary.topRoundScores.length ? summary.topRoundScores.map((item) => renderMeterRow(item.entryName, item.points, `${item.points} pts`, summary.topRoundScores[0]?.points ?? 1)).join('') : '<div class="chip-usage-empty">No score trend data.</div>'}
        </div>
      </section>
    </div>
  `
}

function renderRoundStat(label: string, value: string) {
  return `
    <article class="round-stat-card">
      <p>${label}</p>
      <strong>${value}</strong>
    </article>
  `
}

function renderMeterRow(
  label: string,
  value: number,
  detail: string,
  maxValue = 100,
) {
  const width = Math.max(8, Math.round((value / Math.max(1, maxValue)) * 100))

  return `
    <div class="meter-row">
      <div class="meter-copy">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(detail)}</strong>
      </div>
      <div class="meter-track">
        <div class="meter-fill" style="width: ${width}%"></div>
      </div>
    </div>
  `
}

function renderCupPanel(cup: DashboardPayload['cup']) {
  if (cup.state !== 'live') {
    return `
      <div class="cup-placeholder">
        <div class="cup-chip">${escapeHtml(cup.state.toUpperCase())}</div>
        <p>${escapeHtml(cup.message)}</p>
      </div>
    `
  }

  return `
    <p class="cup-message">${escapeHtml(cup.message)}</p>
    <div class="cup-match-list">
      ${cup.matches.map(renderCupMatch).join('')}
    </div>
  `
}

function renderCupMatch(match: CupMatch) {
  return `
    <article class="cup-match-card">
      <div class="cup-match-header">
        <span>GW ${match.event ?? 'TBD'}</span>
        <span>Knockout</span>
      </div>
      <div class="cup-side ${match.winnerEntryId === match.home.entryId ? 'winner' : ''}">
        <div>
          <strong>${escapeHtml(match.home.team)}</strong>
          <p>${escapeHtml(match.home.manager)}</p>
        </div>
        <span>${formatNullablePoints(match.home.points)}</span>
      </div>
      <div class="cup-vs">VS</div>
      <div class="cup-side ${match.winnerEntryId === match.away.entryId ? 'winner' : ''}">
        <div>
          <strong>${escapeHtml(match.away.team)}</strong>
          <p>${escapeHtml(match.away.manager)}</p>
        </div>
        <span>${formatNullablePoints(match.away.points)}</span>
      </div>
    </article>
  `
}

function renderPrizeCard(prize: Prize) {
  return `
    <article class="prize-card ${prize.accent}">
      <div class="prize-icon-wrap">
        ${renderPrizeIcon(prize)}
      </div>
      <p>${escapeHtml(prize.label)}</p>
      <strong>${escapeHtml(prize.amount)}</strong>
    </article>
  `
}

function movementClassName(movement: number) {
  if (movement > 0) {
    return 'movement-up'
  }

  if (movement < 0) {
    return 'movement-down'
  }

  return 'movement-flat'
}

function formatLeagueMovement(movement: number) {
  if (movement > 0) {
    return `▲ ${movement}`
  }

  if (movement < 0) {
    return `▼ ${Math.abs(movement)}`
  }

  return '• 0'
}

function leaderboardRowClass(rank: number) {
  if (rank === 1) {
    return 'leaderboard-first'
  }

  if (rank >= 2 && rank <= 4) {
    return 'leaderboard-paid'
  }

  return ''
}

function rankBadgeClass(rank: number) {
  if (rank === 1) {
    return 'rank-first'
  }

  if (rank === 2) {
    return 'rank-second'
  }

  if (rank === 3) {
    return 'rank-third'
  }

  if (rank === 4) {
    return 'rank-fourth'
  }

  return 'rank-standard'
}

function renderPrizeIcon(prize: Prize) {
  const icons: Record<Prize['accent'], string> = {
    gold: `
      <svg viewBox="0 0 80 80" class="prize-icon medal-icon" aria-hidden="true">
        <path class="ribbon" d="M18 10h16l8 16H26zM46 10h16L54 26H38z" />
        <rect class="clasp" x="30" y="25" width="20" height="8" rx="2" />
        <circle class="ring" cx="40" cy="52" r="18" />
        <circle class="ring inner" cx="40" cy="52" r="10" />
        <path class="star" d="M40 41l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" />
      </svg>
    `,
    silver: `
      <svg viewBox="0 0 80 80" class="prize-icon medal-icon" aria-hidden="true">
        <path class="ribbon" d="M18 10h16l8 16H26zM46 10h16L54 26H38z" />
        <rect class="clasp" x="30" y="25" width="20" height="8" rx="2" />
        <circle class="ring" cx="40" cy="52" r="18" />
        <circle class="ring inner" cx="40" cy="52" r="10" />
        <path class="star" d="M40 41l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" />
      </svg>
    `,
    bronze: `
      <svg viewBox="0 0 80 80" class="prize-icon medal-icon" aria-hidden="true">
        <path class="ribbon" d="M18 10h16l8 16H26zM46 10h16L54 26H38z" />
        <rect class="clasp" x="30" y="25" width="20" height="8" rx="2" />
        <circle class="ring" cx="40" cy="52" r="18" />
        <circle class="ring inner" cx="40" cy="52" r="10" />
        <path class="star" d="M40 41l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" />
      </svg>
    `,
    emerald: `
      <svg viewBox="0 0 96 80" class="prize-icon cup-icon" aria-hidden="true">
        <path class="laurel" d="M18 54c-8-6-12-14-12-24M26 58c-10-6-16-16-16-28M78 54c8-6 12-14 12-24M70 58c10-6 16-16 16-28" />
        <path class="laurel" d="M20 58c-8-1-14-4-18-10M76 58c8-1 14-4 18-10" />
        <path class="cup" d="M33 16h30v8c0 10-7 18-15 20-8-2-15-10-15-20z" />
        <path class="cup" d="M33 24H22c0 8 5 14 13 14M63 24h11c0 8-5 14-13 14" />
        <path class="cup" d="M43 44h10v9H43zM36 53h24v8H36z" />
        <path class="star" d="M48 60l3 6 7 1-5 4 1 7-6-4-6 4 1-7-5-4 7-1z" />
      </svg>
    `,
    violet: `
      <svg viewBox="0 0 80 80" class="prize-icon ribbon-icon" aria-hidden="true">
        <circle class="ring" cx="40" cy="24" r="18" />
        <path class="star" d="M40 13l3 7 7 1-5 5 1 7-6-4-6 4 1-7-5-5 7-1z" />
        <path class="tail" d="M29 40h10v22l-10-7zM41 40h10v15l-10 7z" />
      </svg>
    `,
    rose: `
      <svg viewBox="0 0 80 80" class="prize-icon target-icon" aria-hidden="true">
        <circle class="outer" cx="40" cy="40" r="22" />
        <circle class="mid" cx="40" cy="40" r="12" />
        <circle class="inner" cx="40" cy="40" r="4" />
        <path class="crosshair" d="M40 6v12M40 62v12M6 40h12M62 40h12" />
      </svg>
    `,
  }

  return icons[prize.accent]
}

function formatNullablePoints(value: number | null) {
  return value === null ? '-' : String(value)
}

function formatChipName(value: string) {
  const map: Record<string, string> = {
    bboost: 'Bench Boost',
    freehit: 'Free Hit',
    wildcard: 'Wildcard',
    '3xc': 'Triple Captain',
  }

  return map[value] ?? value
}

function formatRankDelta(value: number) {
  return `${value >= 0 ? '+' : ''}${formatCompactNumber(value)}`
}

function formatCompactNumber(value: number) {
  return new Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

function formatDateTime(value: string) {
  if (!value) {
    return 'just now'
  }

  return new Intl.DateTimeFormat('en-AU', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value))
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
