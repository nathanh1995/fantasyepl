# Fantasy League Dashboard

A lightweight Vite app with a small Node backend that pulls standings from the official Fantasy Premier League API and renders a styled leaderboard with prize panels.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy `.env.example` to `.env` and set your league details if you want to override the defaults.

3. Start the app:

```bash
npm run dev
```

4. Build for production:

```bash
npm run build
```

5. Run the production server:

```bash
npm run start
```

## League settings

Environment variables:

- `VITE_LEAGUE_ID`: your classic league ID
- `VITE_LEAGUE_NAME`: the title shown in the hero panel
- `VITE_SEASON_LABEL`: smaller subtitle above the title
- `VITE_HIGHLIGHT_MANAGER`: label for the featured stats panel

Current defaults are already set for league `567521`.

## Notes

- `npm run dev` starts both the backend proxy and the Vite frontend.
- `npm run start` serves the built frontend and the backend API from one Node process.
- The backend reads from `https://fantasy.premierleague.com/api/...`, fetches every standings page, and caches the aggregated result for 10 minutes.
- The spotlight card shows the highest single gameweek score recorded by any manager in the league this season, plus the current gameweek leader.
- The round intel panel now includes captain trends, chips used, bench pain, transfer hits, differential haul, captain fail, and top round scores.
- The cup panel stays in a pending state until FPL publishes a `cup_league` and knockout match feed, then it activates automatically.
- Prize defaults are:
  - 1st place: `$800`
  - 2nd place: `$350`
  - 3rd place: `$200`
  - 4th place: `$100`
  - Cup winner: `$250`
  - Highest GW: `$50`

## Deployment

### Render

- [render.yaml](/c:/Users/LocalAdmin/Desktop/Fantasy%20League/render.yaml) is included for a simple Node web service deployment.
- Default environment variables are already set for league `567521`.
- A step-by-step Render guide is in [DEPLOY_RENDER.md](/c:/Users/LocalAdmin/Desktop/Fantasy%20League/DEPLOY_RENDER.md).

### Docker

Build the image:

```bash
docker build -t fantasy-league-dashboard .
```

Run it:

```bash
docker run -p 8787:8787 fantasy-league-dashboard
```
