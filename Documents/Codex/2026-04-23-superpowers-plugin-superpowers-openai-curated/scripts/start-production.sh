#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd -- "${SCRIPT_DIR}/.." && pwd)"

export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:${PATH}"

if [[ ! -s "${HOME}/.nvm/nvm.sh" ]]; then
  echo "nvm not found at ${HOME}/.nvm/nvm.sh" >&2
  exit 1
fi

# shellcheck disable=SC1090
source "${HOME}/.nvm/nvm.sh"

cd "${REPO_DIR}"
mkdir -p "${REPO_DIR}/data/logs"
nvm use >/dev/null

exec "${REPO_DIR}/node_modules/.bin/tsx" src/server/index.ts
