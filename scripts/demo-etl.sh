#!/bin/bash
# Demo job for Local Ops. Prints a believable ETL run so the dashboard can be
# exercised end to end. Replace it with your own script in server/actions.mjs.
set -uo pipefail

ENV=dev
DATE=""
ROWS=500
DRY_RUN=0

while [ $# -gt 0 ]; do
  case "$1" in
    --env) ENV="$2"; shift 2 ;;
    --date) DATE="$2"; shift 2 ;;
    --rows) ROWS="$2"; shift 2 ;;
    --dry-run) DRY_RUN=1; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done

if [ -z "$DATE" ]; then
  echo "missing --date" >&2
  exit 2
fi

echo "ETL run · env=$ENV · date=$DATE · rows=$ROWS · dry-run=$DRY_RUN"
sleep 0.4
echo "Connecting to source (${ENV})…"

for step in 1 2 3 4 5 6; do
  sleep 0.5
  echo "  [${step}/6] select batch ${step} … $((ROWS / 6)) rows"
done

echo "Transforming…"
for step in 1 2 3 4; do
  sleep 0.5
  printf '  rule %d/4 applied\n' "$step"
done

if [ "$DRY_RUN" -eq 1 ]; then
  echo "Dry run: nothing written."
  echo "Done."
  exit 0
fi

echo "Writing ${ROWS} rows to ${ENV}…"
for step in 1 2 3; do
  sleep 0.6
  echo "  batch ${step}/3 committed"
done

echo "Done."
