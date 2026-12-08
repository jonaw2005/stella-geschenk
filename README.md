# Reise-Swipe-Geschenk

Mobile React-Anwendung für einen persönlichen Reise-Gutschein. Die Anwendung enthält die Begrüßung, 50 datengetriebene Reiseziele, sechs geordnete Bildreferenzen je Ziel, Swipe/Buttons, Aktivitäten und Unterkunft direkt in der scrollbaren Karte, Details, Fortschritt, Rückgängig, Favoriten sowie lokale und serverseitige Speicherung.

## Entwicklung

```bash
npm install
npm run dev
```

Die Anwendung wird lokal und im Deployment direkt unter `/` bereitgestellt.

## Docker-Deployment auf Arch Linux

Das Deployment verwendet Docker Compose mit zwei Containern:

- `app`: getesteter Node.js-Produktionsbuild als unprivilegierter Benutzer,
- `caddy`: Reverse Proxy mit automatischem HTTPS und Zertifikatserneuerung.

Die feste Standarddomain ist `stellas-reiseplanung.de`. Sie muss vorab per A/AAAA-DNS-Eintrag auf den Server zeigen. TCP 80 und TCP/UDP 443 müssen von außen erreichbar sein.

```bash
git clone <DEINE-REPOSITORY-URL> stella-geschenk
cd stella-geschenk
bash scripts/install-server.sh \
  --email admin@example.de
```

Der Arch-Installer übernimmt automatisch:

- Installation von `docker`, `docker-compose` und `docker-buildx` über `yay` oder `pacman`,
- Aktivierung von `docker.service` beim Systemstart,
- Erzeugung einer geschützten `.env` mit zufälligem Session-Secret,
- Inhaltsprüfung, Typecheck, Tests und Build innerhalb des Docker-Builds,
- Start von App und Caddy mit automatischem HTTPS,
- persistente Speicherung der Favoriten in einem benannten Docker-Volume,
- Healthcheck und automatische Container-Neustarts.

Das Zugangsdatum ist standardmäßig `03.11.2008`. Ein anderes Datum kann im ISO-Format gesetzt werden:

```bash
bash scripts/install-server.sh \
  --email admin@example.de \
  --access-date 2008-11-03
```

Die öffentliche URL lautet anschließend:

```text
https://stellas-reiseplanung.de/
```

`--domain` bleibt als optionale Überschreibung verfügbar, falls die Domain später geändert werden soll.

Spätere Aktualisierung: **vor** `git pull` sichern, danach aktualisieren:

```bash
bash scripts/backup-selection.sh
git pull --ff-only
bash scripts/update-server.sh
```

Das Update-Skript sichert den Auswahlstand zusätzlich vor dem Containerwechsel und bricht bei einem Sicherungsfehler ab. Sicherungen liegen außerhalb des Repositorys unter `$HOME/.local/share/reise-swipe/backups` (überschreibbar mit `BACKUP_DIR`). Ein laufender App-Container und ein vorhandener Auswahlstand sind erforderlich. Das bestehende Volume und der Compose-Projektname bleiben unverändert.

### Favoriten als PDF exportieren

Auf dem Docker-Server (auch mit einem älteren laufenden App-Image):

```bash
bash scripts/export-liked.sh
```

Optional kann als erstes Argument ein Ausgabeordner angegeben werden. Standard: `$HOME/.local/share/reise-swipe/exports`. Jeder Aufruf erzeugt einen neuen Unterordner mit `liked-locations.pdf` und einer bytegenauen `selection-state.json` als wiederherstellbare Sicherung aller Entscheidungen. Der Export liest den Stand nur; weder Favoriten noch bestehende Exporte werden überschrieben. Das PDF enthält die gelikten Ziele, Reiseinformationen, Aktivitäten, Unterkünfte und Quellen als Text, keine externen Fotos. Deutsche Umlaute bleiben erhalten; andere nicht unterstützte Zeichen werden transliteriert oder durch `?` ersetzt. Fehlende Ziele im Katalog werden mit ihrer gespeicherten ID aufgeführt.

Lokal mit Node.js:

```bash
npm run export:liked
npm run export:liked -- --state /absoluter/pfad/selection-state.json --output /absoluter/pfad/exports
```

Ohne Optionen wird `DATA_DIR/selection-state.json` bzw. `data/selection-state.json` gelesen und in `exports/` exportiert. Nur im Browser gespeicherte, noch nicht synchronisierte Likes sind darin nicht enthalten. Fehlende oder beschädigte Zustandsdateien führen zum Abbruch, nicht zu einem leeren Ersatzstand.

### Wichtig beim ersten Update bestehender lokaler Checkouts

`data/selection-state.json` war früher trotz `.gitignore` versioniert. Diese Version entfernt die Datei nur aus der Versionsverwaltung. **In anderen bestehenden Checkouts muss die lokale Datei vor dem ersten Pull außerhalb des Repositorys gesichert werden**, da der Pull die bisher versionierte Datei entfernen kann. Lokalen Server während der Migration stoppen, Datei extern kopieren, aktualisieren und die Sicherung danach nach `data/selection-state.json` zurückkopieren. Nicht mit `git reset --hard` lokale Entscheidungen verwerfen. Docker-Nutzdaten liegen stattdessen im separaten Volume; trotzdem vor dem Pull sichern. Falls das neue Backup-Skript dort noch fehlt: `sudo docker compose cp app:/app/data/selection-state.json /absoluter/externer/sicherungspfad.json` mit einem neuen Dateinamen verwenden.

Zur Wiederherstellung im Docker-Betrieb: App stoppen, zunächst den aktuellen Stand separat sichern und die gewählte JSON-Sicherung gezielt in das bestehende Selection-Volume kopieren (Eigentümer `node:node` beibehalten), dann App starten und geöffnete Browser neu laden. Eine Wiederherstellung ersetzt absichtlich den aktuellen Stand und wird deshalb niemals automatisch ausgeführt. PDF-Dateien allein sind keine wiederherstellbaren Sicherungen. Sicherungen zusätzlich auf ein anderes Gerät kopieren.

Favoriten und alle bisherigen Entscheidungen zurücksetzen:

```bash
bash scripts/reset-favourites.sh
```

Das Reset-Skript überschreibt ausschließlich den gemeinsamen Auswahlstand im Volume `selection-data`. Zertifikate, Deployment-Konfiguration und andere Volumes bleiben erhalten. Danach muss die App auf bereits geöffneten Geräten neu geladen werden, damit auch dort der leere Stand übernommen wird.

Nützliche Befehle:

```bash
sudo docker compose ps
sudo docker compose logs -f
sudo docker compose restart
sudo docker compose down
sudo docker compose up -d
```

`docker compose down` löscht die Favoriten und Zertifikate nicht. Nur `docker compose down --volumes` würde die persistenten Volumes entfernen und sollte daher nicht verwendet werden.

Die Skripte fügen den Benutzer absichtlich nicht automatisch zur Gruppe `docker` hinzu: Mitglieder dieser Gruppe besitzen praktisch Root-Rechte. Stattdessen führen die Skripte Docker-Kommandos kontrolliert über `sudo` aus.

## Prüfungen

```bash
npm run typecheck
npm test
npm run test:server
npm run test:export
npm run validate:content
npm run build
npm run serve
```

## Wichtiger Stand

- Alle Reisekosten sind absichtlich als offen gekennzeichnet. Es gibt keine erfundenen Preise oder Verfügbarkeiten.
- `50-reiseziele-fuer-zwei.md` ist die redaktionelle Quelle. `npm run generate:content` erzeugt daraus `src/content/destinations.generated.json`.
- Die sechs externen Bildlinks je Ziel werden in der Reihenfolge der Markdown-Datei dargestellt. Die Links sind keine geklärten Bildlizenzen; vor öffentlicher Veröffentlichung müssen Rechte geprüft und freigegebene Bilder lokal gehostet werden.
- Nicht erreichbare oder vom Anbieter blockierte Bilder werden durch ein neutrales lokales Fallback ersetzt.
- Vergleich, Wunschbestätigung, redaktionelle JSON-Schemas, echte lizenzierte Reisefotos sowie QR-Artefakte folgen in weiteren Iterationen. Der PDF-Export steht als Administrationsskript bereit.
- Der lokale Speicherschlüssel lautet `reise-swipe:18-geburtstag:state`.
- Lokal speichert der Server den gemeinsamen Stand in `data/selection-state.json`; im Docker-Deployment liegt er im Volume `reise-swipe_selection-data`.
- Der Standardzugang wird serverseitig mit dem Datum `03.11.2008` geprüft. Für ein Deployment können `ACCESS_DATE` (`YYYY-MM-DD`) und `SESSION_SECRET` als Umgebungsvariablen gesetzt werden.
- Unter HTTPS sollte der Server mit `NODE_ENV=production` gestartet werden, damit das Sitzungscookie zusätzlich das Attribut `Secure` erhält.