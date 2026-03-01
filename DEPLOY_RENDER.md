# Deploy On Render

This project is already configured for Render with [render.yaml](/c:/Users/LocalAdmin/Desktop/Fantasy%20League/render.yaml).

## Steps

1. Push this project to a Git repository.
2. In Render, create a new Blueprint and point it at the repository.
3. Render will read `render.yaml` and create the web service automatically.
4. Confirm these environment variables:
   - `VITE_LEAGUE_ID=567521`
   - `VITE_LEAGUE_NAME=Fantasy Fondlers League II`
   - `VITE_SEASON_LABEL=Fantasy Premier League`
   - `VITE_HIGHLIGHT_MANAGER=Highest GW Score This Season`
5. Deploy.

## Runtime

- Build command: `npm install && npm run build`
- Start command: `npm run start`
- Health check path: `/api/health`

## Notes

- The app serves both the API and the built frontend from the same Node process.
- Cup matchups will appear automatically once FPL exposes the cup league and fixtures.
- Round intel updates when a gameweek is marked finished by FPL.
