#!/bin/bash

set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
LABEL="com.codex.xhs-matrix-publishing-center"
PLIST_TEMPLATE="${REPO_DIR}/deployment/launchd/${LABEL}.plist.template"
PLIST_TARGET="${HOME}/Library/LaunchAgents/${LABEL}.plist"
LOG_DIR="${REPO_DIR}/data/logs"
PORT="${PORT:-4318}"
HOST="${HOST:-0.0.0.0}"
FRONTEND_DIST_DIR="${FRONTEND_DIST_DIR:-${REPO_DIR}/dist}"

if [[ ! -f "${PLIST_TEMPLATE}" ]]; then
  echo "Missing plist template: ${PLIST_TEMPLATE}" >&2
  exit 1
fi

if [[ ! -s "${HOME}/.nvm/nvm.sh" ]]; then
  echo "nvm not found at ${HOME}/.nvm/nvm.sh" >&2
  exit 1
fi

mkdir -p "${HOME}/Library/LaunchAgents" "${LOG_DIR}"

# shellcheck disable=SC1090
source "${HOME}/.nvm/nvm.sh"

cd "${REPO_DIR}"
nvm use >/dev/null
VITE_API_BASE_URL="" npm run build

python3 - "${PLIST_TEMPLATE}" "${PLIST_TARGET}" "${REPO_DIR}" "${LABEL}" "${PORT}" "${HOST}" "${FRONTEND_DIST_DIR}" "${LOG_DIR}" <<'PY'
from pathlib import Path
import sys

template_path = Path(sys.argv[1])
target_path = Path(sys.argv[2])
repo_dir = Path(sys.argv[3])
label = sys.argv[4]
port = sys.argv[5]
host = sys.argv[6]
frontend_dist_dir = Path(sys.argv[7])
log_dir = Path(sys.argv[8])

text = template_path.read_text()
replacements = {
    "__LABEL__": label,
    "__REPO_DIR__": str(repo_dir),
    "__PORT__": port,
    "__HOST__": host,
    "__FRONTEND_DIST_DIR__": str(frontend_dist_dir),
    "__STDOUT_LOG__": str(log_dir / "launchd.stdout.log"),
    "__STDERR_LOG__": str(log_dir / "launchd.stderr.log"),
}

for key, value in replacements.items():
    text = text.replace(key, value)

target_path.write_text(text)
PY

launchctl bootout "gui/$(id -u)" "${PLIST_TARGET}" >/dev/null 2>&1 || true
launchctl bootstrap "gui/$(id -u)" "${PLIST_TARGET}"
launchctl kickstart -k "gui/$(id -u)/${LABEL}"

echo "Installed ${LABEL}"
echo "Plist: ${PLIST_TARGET}"
echo "Frontend/API: http://${HOST}:${PORT}"
