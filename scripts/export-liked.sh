#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ "${EUID}" -eq 0 ]]; then SUDO=(); else SUDO=(sudo); fi
cd "${REPO_ROOT}"
output_root="${1:-${HOME}/.local/share/reise-swipe/exports}"
mkdir -p "${output_root}"
output_dir="$(mktemp -d "${output_root}/liked-XXXXXXXX")"
container_id="$("${SUDO[@]}" docker compose ps -q app)"
[[ -n "${container_id}" ]] || { printf 'Der App-Container läuft nicht.\n' >&2; exit 1; }
# Stream the current script into even an older image; only /tmp is written.
remote_dir="$("${SUDO[@]}" docker exec -i "${container_id}" node --input-type=module - --output /tmp < "${REPO_ROOT}/scripts/export-liked.mjs")"
[[ "${remote_dir}" == /tmp/liked-* ]] || { printf 'Unerwarteter Exportpfad.\n' >&2; exit 1; }
"${SUDO[@]}" docker cp "${container_id}:${remote_dir}/." "${output_dir}/"
if [[ "${EUID}" -ne 0 ]]; then "${SUDO[@]}" chown -R "$(id -u):$(id -g)" "${output_dir}"; fi
printf 'PDF und JSON-Sicherung: %s\n' "${output_dir}"