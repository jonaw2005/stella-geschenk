#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
if [[ "${EUID}" -eq 0 ]]; then SUDO=(); else SUDO=(sudo); fi
cd "${REPO_ROOT}"
backup_root="${BACKUP_DIR:-${HOME}/.local/share/reise-swipe/backups}"
mkdir -p "${backup_root}"
backup_dir="$(mktemp -d "${backup_root}/selection-XXXXXXXX")"
# Fail closed: no running app, missing file or invalid JSON must stop the update.
"${SUDO[@]}" docker compose exec -T app node --input-type=module -e '
import { readFile } from "node:fs/promises";
const raw = await readFile(`${process.env.DATA_DIR || "/app/data"}/selection-state.json`);
const state = JSON.parse(raw);
if (!state.decisions || typeof state.decisions !== "object" || Array.isArray(state.decisions) || typeof state.updatedAt !== "string") throw new Error("Ungültiger Auswahlstand");
process.stdout.write(raw);
' > "${backup_dir}/selection-state.json.partial"
mv "${backup_dir}/selection-state.json.partial" "${backup_dir}/selection-state.json"
printf 'Auswahlstand gesichert: %s\n' "${backup_dir}/selection-state.json"