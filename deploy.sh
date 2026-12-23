#!/usr/bin/env bash
# Deploy or update Ministry of Mines Forms on the server. Run it in the project folder:
#
#   ./deploy.sh             get the latest code from GitHub, back up, build, restart, check
#   ./deploy.sh --no-pull   the same with the code already in this folder
#
# The first run makes .env with new random secrets. Only this project's containers are touched.
# The site keeps running while the new version is built; the restart takes a few seconds.
set -euo pipefail

say() { printf '\n==> %s\n' "$*"; }
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }
setting() { sed -n "s/^$1=//p" .env | tail -1; }

make_env() {
  local port=3002 domain=forms.mom.gov.et
  [ -z "$(ss -tlnH "sport = :$port")" ] || die "Port $port is already in use on this server."
  (
    umask 077
    sed -e "s|^DB_PASSWORD=.*|DB_PASSWORD=$(openssl rand -hex 24)|" \
        -e "s|^JWT_SECRET=.*|JWT_SECRET=$(openssl rand -hex 48)|" \
        -e "s|^NEXTAUTH_SECRET=.*|NEXTAUTH_SECRET=$(openssl rand -hex 48)|" \
        -e "s|^ADMIN_EMAIL=.*|ADMIN_EMAIL=admin@$domain|" \
        -e "s|^ADMIN_PASSWORD=.*|ADMIN_PASSWORD=Mf-$(openssl rand -hex 8)|" \
        -e "s|^FRONTEND_URL=.*|FRONTEND_URL=https://$domain|" \
        -e "s|^FRONTEND_PORT=.*|FRONTEND_PORT=$port|" .env.example > .env
  )
  say "Made .env (first admin: ADMIN_EMAIL and ADMIN_PASSWORD in that file)"
}

# In a function, so that a pull that changes this file does not disturb the run
main() {
  cd "$(dirname "$0")"
  local before port
  before=$(git rev-parse --short HEAD)

  if [ "${1:-}" != "--no-pull" ]; then
    say "Getting the latest code"
    git pull --ff-only || die "Could not update the code. Nothing was changed on the site."
  fi

  [ -f .env ] || make_env
  port=$(setting FRONTEND_PORT)
  docker compose config -q || die "docker-compose.yml or .env has a problem. Nothing was changed on the site."

  if [ -n "$(docker compose ps -q --status running postgres)" ]; then
    say "Backing up before the update"
    ./backup.sh || die "The backup failed, so the update was stopped. The site is unchanged."
  fi

  say "Building (the site keeps running)"
  docker compose build || die "The build failed. The site is unchanged."

  say "Starting the new version"
  docker compose up -d

  say "Checking"
  for _ in $(seq 60); do
    if curl -fsS -m 5 -o /dev/null "http://127.0.0.1:$port/api/health" 2>/dev/null &&
       curl -fsS -m 10 -o /dev/null "http://127.0.0.1:$port/en/login" 2>/dev/null; then
      docker compose ps --format 'table {{.Service}}\t{{.Status}}'
      say "Done: version $(git rev-parse --short HEAD) is running (before: $before)"
      return 0
    fi
    sleep 3
  done
  docker compose ps
  docker compose logs --tail 40 backend frontend
  die "The new version does not answer. To go back: git checkout $before && ./deploy.sh --no-pull (later: git checkout main)"
}

main "$@"
exit
