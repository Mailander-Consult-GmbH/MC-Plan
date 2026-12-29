#!/usr/bin/env bash
# Entwicklungsserver für die Agenten – einer für alle, auf Port 5173.
#
#   agenten/werkzeug/server.sh start    startet ihn (tut nichts, wenn er läuft)
#   agenten/werkzeug/server.sh stop     beendet ihn – über seine Prozessnummer
#   agenten/werkzeug/server.sh status   meldet, ob er antwortet
#
# Gestartet und beendet wird er nur vom Chef-Agenten. Die übrigen Agenten
# benutzen ihn, beenden ihn aber nicht (und nie mit pkill: Das Muster träfe auch
# die eigene Shell).
set -u
WURZEL="$(cd "$(dirname "$0")/../.." && pwd)"
ARBEIT="$WURZEL/agenten/.arbeit"
PIDDATEI="$ARBEIT/server.pid"
PROTOKOLL="$ARBEIT/server.log"
ADRESSE="http://localhost:5173/"

antwortet() { curl -s -o /dev/null --max-time 3 "$ADRESSE"; }

case "${1:-status}" in
  start)
    mkdir -p "$ARBEIT"
    if antwortet; then echo "Server läuft bereits: $ADRESSE"; exit 0; fi
    cd "$WURZEL" || exit 1
    [ -d node_modules ] || npm ci --no-audit --no-fund >/dev/null 2>&1 || { echo "npm ci ist gescheitert"; exit 1; }
    # node unmittelbar, damit die Prozessnummer die des Servers ist (npm legte einen Kindprozess an)
    nohup node node_modules/vite/bin/vite.js --port 5173 --strictPort >"$PROTOKOLL" 2>&1 &
    echo $! >"$PIDDATEI"
    for _ in $(seq 1 30); do
      if antwortet; then
        # Einmal aufrufen, damit Vite die Abhängigkeiten aufbereitet, bevor ein Agent testet
        curl -s -o /dev/null "${ADRESSE}src/main.tsx" || true
        echo "Server gestartet: $ADRESSE (Prozess $(cat "$PIDDATEI"))"
        exit 0
      fi
      sleep 1
    done
    echo "Server antwortet nicht – siehe $PROTOKOLL"; exit 1
    ;;
  stop)
    if [ -f "$PIDDATEI" ]; then
      kill "$(cat "$PIDDATEI")" 2>/dev/null && echo "Server beendet." || echo "Server lief nicht mehr."
      rm -f "$PIDDATEI"
    else
      echo "Keine Prozessnummer vermerkt – nichts beendet."
    fi
    ;;
  status)
    if antwortet; then echo "Server läuft: $ADRESSE"; else echo "Server läuft nicht."; exit 1; fi
    ;;
  *)
    echo "Aufruf: $0 start|stop|status"; exit 2
    ;;
esac
