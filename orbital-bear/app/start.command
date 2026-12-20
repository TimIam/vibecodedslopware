#!/bin/bash
# Run from the extracted folder even if Finder started Terminal elsewhere.
set -e
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"

# Finder does not necessarily inherit an interactive shell's Homebrew PATH.
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1 ||
   ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)' >/dev/null 2>&1; then
  printf '\nOrbital Bear needs Node.js 22 or newer. Install the current LTS from:\n  https://nodejs.org/en/download\nThen run start.command again.\n\n'
  if [[ -t 0 ]]; then read -r -p 'Press Return to close. ' _ || true; fi
  exit 1
fi

# Keep the server in this Terminal; closing it or pressing Control-C stops it.
if [[ "${ORBITAL_BEAR_NO_BROWSER:-0}" == 1 ]]; then
  exec node server.cjs
fi
exec node server.cjs --open-chrome
