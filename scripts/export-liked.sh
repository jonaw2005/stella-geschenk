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
# docker cp cannot reliably access tmpfs. Read inside the running container
# and stream binary bytes without a TTY. Publish each file only after success.
for filename in selection-state.json liked-locations.pdf; do
  "${SUDO[@]}" docker exec "${container_id}" node --input-type=module -e '
import { readFile } from "node:fs/promises";
process.stdout.write(await readFile(process.argv[1]));
' "${remote_dir}/${filename}" > "${output_dir}/${filename}.partial"
  mv "${output_dir}/${filename}.partial" "${output_dir}/${filename}"
done
printf 'PDF und JSON-Sicherung: %s\n' "${output_dir}"