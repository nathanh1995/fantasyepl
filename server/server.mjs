import express from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const rootDir = path.resolve(__dirname, '..')
const distDir = path.join(rootDir, 'dist')

const PORT = Number(process.env.PORT ?? 8787)
const CACHE_TTL_MS = 10 * 60 * 1000

const leagueConfig = {
  leagueId: process.env.VITE_LEAGUE_ID ?? '567521',
  leagueName: process.env.VITE_LEAGUE_NAME ?? 'Fantasy Fondlers League II',
  seasonLabel: process.env.VITE_SEASON_LABEL ?? 'Fantasy Premier League',
  highlightLabel:
    process.env.VITE_HIGHLIGHT_MANAGER ?? 'Highest GW Score This Season',
}

const prizes = [
  { label: '1st Place', amount: '$800', accent: 'gold' },
  { label: '2nd Place', amount: '$350', accent: 'silver' },
  { label: '3rd Place', amount: '$200', accent: 'bronze' },
  { label: '4th Place', amount: '$100', accent: 'violet' },
  { label: 'Cup Winner', amount: '$250', accent: 'emerald' },
  { label: 'Highest GW', amount: '$50', accent: 'rose' },
]

let dashboardCache = {
  expiresAt: 0,
  payload: null,
}

const app = express()

app.get('/api/health', (_request, response) => {
  response.json({ ok: true })
})

app.get('/api/dashboard', async (request, response) => {
  try {
    const forceRefresh = request.query.refresh === '1'
    const payload = await getDashboard(forceRefresh)
    response.json(payload)
  } catch (error) {
    console.error(error)
    response.status(500).json({
      error: 'dashboard_fetch_failed',
      message: 'Unable to fetch FPL dashboard data.',
    })
  }
})

app.use(express.static(distDir, { extensions: ['html'] }))

app.get(/.*/, (_request, response) => {
  response.sendFile(path.join(distDir, 'index.html'))
})

app.listen(PORT, () => {
  console.log(`Fantasy League server running on http://localhost:${PORT}`)
})

async function getDashboard(forceRefresh) {
  const now = Date.now()

  if (!forceRefresh && dashboardCache.payload && dashboardCache.expiresAt > now) {
    return dashboardCache.payload
  }

  const standings = await fetchAllStandings(leagueConfig.leagueId)
  const bootstrap = await fetchJson('https://fantasy.premierleague.com/api/bootstrap-static/')
  const currentEvent = bootstrap.events.find((event) => event.is_current) ?? bootstrap.events.at(-1)
  const latestFinishedEvent = [...bootstrap.events].reverse().find((event) => event.finished) ?? null
  const seasonHigh = await getSeasonHighGameweek(standings.results)
  const currentLeader = getCurrentGameweekLeader(standings.results)
  const cup = await getCupData(standings, currentEvent?.id ?? null)
  const roundSummary = latestFinishedEvent
    ? await getRoundSummary(standings.results, latestFinishedEvent, bootstrap)
    : null

  const payload = {
    league: {
      id: leagueConfig.leagueId,
      name: leagueConfig.leagueName,
      seasonLabel: leagueConfig.seasonLabel,
      updatedAt: standings.updatedAt,
      currentEventName: currentEvent?.name ?? 'Current GW',
      currentEventId: currentEvent?.id ?? null,
      latestFinishedEventName: latestFinishedEvent?.name ?? null,
      latestFinishedEventId: latestFinishedEvent?.id ?? null,
    },
    prizes,
    standings: standings.results,
    spotlight: {
      label: leagueConfig.highlightLabel,
      seasonHigh,
      currentLeader,
    },
    roundSummary,
    cup,
    generatedAt: new Date().toISOString(),
    cacheTtlMs: CACHE_TTL_MS,
  }

  dashboardCache = {
    expiresAt: now + CACHE_TTL_MS,
    payload,
  }

  return payload
}

async function fetchAllStandings(leagueId) {
  let page = 1
  let hasNext = true
  let updatedAt = ''
  let league = null
  const results = []

  while (hasNext) {
    const data = await fetchJson(
      `https://fantasy.premierleague.com/api/leagues-classic/${leagueId}/standings/?page_standings=${page}`,
    )

    updatedAt = data.last_updated_data
    results.push(...data.standings.results)
    hasNext = data.standings.has_next
    if (page === 1) {
      league = data.league
    }
    page += 1
  }

  const enrichedResults = await mapInBatches(results, 6, async (standing) => {
    const history = await fetchJson(
      `https://fantasy.premierleague.com/api/entry/${standing.entry}/history/`,
    )
    const latestWeek = history.current.at(-1) ?? null

    return {
      ...standing,
      overall_rank: latestWeek?.overall_rank ?? null,
    }
  })

  return { updatedAt, results: enrichedResults, league }
}

async function getCupData(standings, currentEventId) {
  const hasCup = standings.league?.has_cup ?? false
  const cupLeagueId = standings.league?.cup_league ?? null

  if (!hasCup) {
    return {
      state: 'disabled',
      title: 'League Cup',
      message: 'This league does not have an FPL cup enabled.',
      matches: [],
    }
  }

  if (!cupLeagueId) {
    return {
      state: 'pending',
      title: 'League Cup',
      message:
        currentEventId && currentEventId < 33
          ? `Cup matchups are expected from Gameweek 33. This panel will activate automatically once FPL publishes the cup bracket.`
          : 'Cup bracket not published yet. This panel will activate automatically once FPL exposes the cup league.',
      matches: [],
    }
  }

  const rawMatches = await fetchAllCupMatches(cupLeagueId)

  if (!rawMatches.length) {
    return {
      state: 'pending',
      title: 'League Cup',
      message: 'Cup league detected, but FPL has not published any matchups yet.',
      matches: [],
    }
  }

  const entryIndex = new Map(standings.results.map((standing) => [standing.entry, standing]))
  const normalizedMatches = rawMatches
    .map((match) => normalizeCupMatch(match, entryIndex))
    .filter(Boolean)

  return {
    state: normalizedMatches.length ? 'live' : 'pending',
    title: 'League Cup',
    message: normalizedMatches.length
      ? 'Latest published knockout matchups.'
      : 'Cup matchups were returned, but could not be mapped cleanly yet.',
    matches: normalizedMatches.slice(0, 8),
  }
}

async function fetchAllCupMatches(cupLeagueId) {
  let page = 1
  let hasNext = true
  const results = []

  while (hasNext) {
    const data = await fetchJson(
      `https://fantasy.premierleague.com/api/leagues-h2h-matches/league/${cupLeagueId}/?page=${page}`,
    )
    results.push(...(data.results ?? []))
    hasNext = Boolean(data.has_next)
    page += 1
  }

  return results
}

function normalizeCupMatch(match, entryIndex) {
  const homeEntryId = firstNumber(match, [
    'entry_1_entry',
    'entry_1',
    'league_entry_1',
    'entry_1_id',
  ])
  const awayEntryId = firstNumber(match, [
    'entry_2_entry',
    'entry_2',
    'league_entry_2',
    'entry_2_id',
  ])
  const event = firstNumber(match, ['event', 'knockout_event', 'gameweek'])
  const winnerEntryId = firstNumber(match, ['winner_entry', 'winner', 'winner_id'])
  const homePoints = firstNumber(match, ['entry_1_points', 'points_1', 'league_entry_1_points'])
  const awayPoints = firstNumber(match, ['entry_2_points', 'points_2', 'league_entry_2_points'])

  if (!homeEntryId && !awayEntryId) {
    return null
  }

  const home = homeEntryId ? entryIndex.get(homeEntryId) : null
  const away = awayEntryId ? entryIndex.get(awayEntryId) : null

  return {
    id: String(match.id ?? `${homeEntryId ?? 'bye'}-${awayEntryId ?? 'bye'}-${event ?? 'na'}`),
    event,
    winnerEntryId,
    home: {
      entryId: homeEntryId,
      team: home?.entry_name ?? 'TBD',
      manager: home?.player_name ?? 'Pending',
      rank: home?.rank ?? null,
      points: homePoints,
    },
    away: {
      entryId: awayEntryId,
      team: away?.entry_name ?? 'Bye',
      manager: away?.player_name ?? 'Awaiting opponent',
      rank: away?.rank ?? null,
      points: awayPoints,
    },
  }
}

function firstNumber(source, keys) {
  for (const key of keys) {
    const value = source?.[key]
    if (typeof value === 'number') {
      return value
    }
  }

  return null
}

async function getSeasonHighGameweek(standings) {
  const histories = await mapInBatches(
    standings,
    6,
    async (standing) => {
      const history = await fetchJson(
        `https://fantasy.premierleague.com/api/entry/${standing.entry}/history/`,
      )

      const bestWeek = history.current.reduce((best, week) => {
        if (!best || week.points > best.points) {
          return week
        }
        return best
      }, null)

      return {
        standing,
        bestWeek,
      }
    },
  )

  const bestHistory = histories.reduce((best, item) => {
    if (!item.bestWeek) {
      return best
    }

    if (!best || item.bestWeek.points > best.bestWeek.points) {
      return item
    }

    return best
  }, null)

  if (!bestHistory) {
    return null
  }

  return {
    event: bestHistory.bestWeek.event,
    points: bestHistory.bestWeek.points,
    manager: bestHistory.standing.player_name,
    entryName: bestHistory.standing.entry_name,
    rank: bestHistory.standing.rank,
  }
}

function getCurrentGameweekLeader(standings) {
  const leader = standings.reduce((best, standing) => {
    if (!best || standing.event_total > best.event_total) {
      return standing
    }
    return best
  }, null)

  if (!leader) {
    return null
  }

  return {
    points: leader.event_total,
    manager: leader.player_name,
    entryName: leader.entry_name,
    rank: leader.rank,
  }
}

async function getRoundSummary(standings, event, bootstrap) {
  const elementIndex = new Map(
    (bootstrap.elements ?? []).map((element) => [element.id, element.web_name]),
  )
  const eventLive = await fetchJson(`https://fantasy.premierleague.com/api/event/${event.id}/live/`)
  const pointsIndex = new Map(
    (eventLive.elements ?? []).map((element) => [element.id, element.stats?.total_points ?? 0]),
  )

  const picksByManager = await mapInBatches(standings, 6, async (standing) => {
    const picks = await fetchJson(
      `https://fantasy.premierleague.com/api/entry/${standing.entry}/event/${event.id}/picks/`,
    )
    const history = await fetchJson(
      `https://fantasy.premierleague.com/api/entry/${standing.entry}/history/`,
    )

    return {
      standing,
      picks,
      history,
    }
  })

  const captainCounts = new Map()
  const viceCaptainCounts = new Map()
  const starterCounts = new Map()
  const chipCounts = new Map()
  let biggestBench = null
  let biggestHit = null
  let biggestScore = null
  let biggestGreenArrow = null
  let worstCaptainCall = null
  let benchHero = null

  for (const item of picksByManager) {
    const captain = item.picks.picks.find((pick) => pick.is_captain)
    const viceCaptain = item.picks.picks.find((pick) => pick.is_vice_captain)
    const chip = item.picks.active_chip
    const benchPoints = item.picks.entry_history?.points_on_bench ?? 0
    const hit = item.picks.entry_history?.event_transfers_cost ?? 0
    const score = item.picks.entry_history?.points ?? 0
    const currentHistory = item.history.current.find((week) => week.event === event.id) ?? null
    const previousHistory = item.history.current.find((week) => week.event === event.id - 1) ?? null
    const overallMovement =
      previousHistory?.overall_rank && currentHistory?.overall_rank
        ? previousHistory.overall_rank - currentHistory.overall_rank
        : 0

    if (captain?.element) {
      captainCounts.set(captain.element, (captainCounts.get(captain.element) ?? 0) + 1)
    }

    if (viceCaptain?.element) {
      viceCaptainCounts.set(viceCaptain.element, (viceCaptainCounts.get(viceCaptain.element) ?? 0) + 1)
    }

    for (const pick of item.picks.picks) {
      if (pick.multiplier > 0) {
        starterCounts.set(pick.element, (starterCounts.get(pick.element) ?? 0) + 1)
      }

      if (pick.multiplier === 0) {
        const benchPlayerPoints = pointsIndex.get(pick.element) ?? 0
        if (!benchHero || benchPlayerPoints > benchHero.points) {
          benchHero = {
            playerId: pick.element,
            playerName: elementIndex.get(pick.element) ?? 'Unknown',
            points: benchPlayerPoints,
            manager: item.standing.player_name,
            entryName: item.standing.entry_name,
          }
        }
      }
    }

    if (chip) {
      chipCounts.set(chip, (chipCounts.get(chip) ?? 0) + 1)
    }

    if (!biggestBench || benchPoints > biggestBench.points) {
      biggestBench = {
        points: benchPoints,
        manager: item.standing.player_name,
        entryName: item.standing.entry_name,
      }
    }

    if (!biggestHit || hit > biggestHit.pointsLost) {
      biggestHit = {
        pointsLost: hit,
        manager: item.standing.player_name,
        entryName: item.standing.entry_name,
      }
    }

    if (!biggestScore || score > biggestScore.points) {
      biggestScore = {
        points: score,
        manager: item.standing.player_name,
        entryName: item.standing.entry_name,
      }
    }

    if (!biggestGreenArrow || overallMovement > biggestGreenArrow.change) {
      biggestGreenArrow = {
        change: overallMovement,
        manager: item.standing.player_name,
        entryName: item.standing.entry_name,
        currentOverallRank: currentHistory?.overall_rank ?? null,
      }
    }

    if (captain?.element) {
      const captainPoints = pointsIndex.get(captain.element) ?? 0
      const starters = item.picks.picks.filter((pick) => pick.multiplier > 0)
      const bestStarter = starters.reduce((best, pick) => {
        const pickPoints = pointsIndex.get(pick.element) ?? 0
        if (!best || pickPoints > best.points) {
          return {
            playerId: pick.element,
            playerName: elementIndex.get(pick.element) ?? 'Unknown',
            points: pickPoints,
          }
        }
        return best
      }, null)
      const missedPoints = bestStarter ? Math.max(0, bestStarter.points - captainPoints) : 0

      if (!worstCaptainCall || missedPoints > worstCaptainCall.missedPoints) {
        worstCaptainCall = {
          playerId: captain.element,
          playerName: elementIndex.get(captain.element) ?? 'Unknown',
          points: captainPoints,
          missedPoints,
          bestAlternative: bestStarter,
          manager: item.standing.player_name,
          entryName: item.standing.entry_name,
        }
      }
    }
  }

  return {
    eventId: event.id,
    eventName: event.name,
    mostCaptained: resolvePopularPick(captainCounts, elementIndex, picksByManager.length),
    mostViceCaptained: resolvePopularPick(viceCaptainCounts, elementIndex, picksByManager.length),
    captainBoard: resolvePopularPicks(captainCounts, elementIndex, picksByManager.length, 4),
    chipsUsed: [...chipCounts.entries()]
      .sort((left, right) => right[1] - left[1])
      .map(([chip, count]) => ({
        chip,
        count,
      })),
    biggestBench,
    biggestHit,
    biggestScore,
    biggestGreenArrow,
    worstCaptainCall,
    benchHero,
    differentialStar: resolveDifferentialStar(
      starterCounts,
      pointsIndex,
      elementIndex,
      picksByManager.length,
    ),
    topRoundScores: standings
      .map((standing) => ({
        entryName: standing.entry_name,
        manager: standing.player_name,
        points:
          picksByManager.find((item) => item.standing.entry === standing.entry)?.picks.entry_history?.points ?? 0,
      }))
      .sort((left, right) => right.points - left.points)
      .slice(0, 5),
  }
}

function resolvePopularPick(counts, elementIndex, totalManagers) {
  const sorted = [...counts.entries()].sort((left, right) => right[1] - left[1])
  const [elementId, count] = sorted[0] ?? [null, 0]

  if (!elementId) {
    return null
  }

  return {
    playerId: elementId,
    playerName: elementIndex.get(elementId) ?? 'Unknown',
    count,
    percentage: totalManagers ? Math.round((count / totalManagers) * 100) : 0,
  }
}

function resolvePopularPicks(counts, elementIndex, totalManagers, limit) {
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .slice(0, limit)
    .map(([elementId, count]) => ({
      playerId: elementId,
      playerName: elementIndex.get(elementId) ?? 'Unknown',
      count,
      percentage: totalManagers ? Math.round((count / totalManagers) * 100) : 0,
    }))
}

function resolveDifferentialStar(selectionCounts, pointsIndex, elementIndex, totalManagers) {
  const candidates = [...selectionCounts.entries()]
    .map(([elementId, count]) => ({
      playerId: elementId,
      playerName: elementIndex.get(elementId) ?? 'Unknown',
      count,
      percentage: totalManagers ? Math.round((count / totalManagers) * 100) : 0,
      points: pointsIndex.get(elementId) ?? 0,
    }))
    .filter((item) => item.percentage <= 20 && item.points >= 8)
    .sort((left, right) => right.points - left.points || left.percentage - right.percentage)

  return candidates[0] ?? null
}

async function mapInBatches(items, batchSize, mapper) {
  const output = []

  for (let index = 0; index < items.length; index += batchSize) {
    const batch = items.slice(index, index + batchSize)
    const batchResults = await Promise.all(batch.map(mapper))
    output.push(...batchResults)
  }

  return output
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: {
      'user-agent': 'fantasy-league-dashboard',
    },
  })

  if (!response.ok) {
    throw new Error(`Request failed with status ${response.status} for ${url}`)
  }

  return response.json()
}
