#!/usr/bin/env bash
# Takes one drawing through the running app: a new account, a sketch with words, the painting, the gallery.
# The image service is killed and restarted halfway through the painting, which has to finish anyway.
#
# Start the app first: docker compose --profile app up -d --build --wait
set -euo pipefail

API="${API:-http://localhost:5038}"

# call METHOD PATH [JSON]
call() {
  local answer
  if ! answer="$(curl --silent --show-error --fail-with-body --max-time 15 -X "$1" "$API/api/v1/$2" \
    ${token:+-H "Authorization: Bearer $token"} ${3:+--json "$3"})"; then
    echo "$1 $2 failed. $answer" >&2
    return 1
  fi
  echo "$answer"
}
# wait_for SECONDS WHAT COMMAND
wait_for() {
  local end=$((SECONDS + $1)) what="$2"
  shift 2
  until "$@"; do
    if [ "$SECONDS" -ge "$end" ]; then
      echo "Gave up waiting for $what"
      exit 1
    fi
    sleep 0.5
  done
}
expect() {
  if [ "$3" != "$2" ]; then
    echo "$1. Expected: $2 Actual: $3"
    exit 1
  fi
}

echo "Waiting for the API"
healthy() { curl --silent --fail --max-time 5 --output /dev/null "$API/health"; }
wait_for 120 "the API" healthy

echo "Making an account and signing in"
account="$(jq -n --arg email "ci-$(openssl rand -hex 4)@example.com" --arg password "$(openssl rand -hex 16)" \
  '{firstName: "CI", lastName: "User", $email, $password, installId: "check-app-install", platform: "web"}')"
call POST users "$(jq '{firstName, lastName, email, password}' <<< "$account")" > /dev/null
token="$(call POST auth/sessions "$(jq '{email, password, installId, platform}' <<< "$account")" | jq -r .accessToken)"

echo "Sending a sketch of a house"
strokes='[
  {"color": "#D64545", "size": 8, "path": ["M96 420L256 240L416 420"]},
  {"color": "#171A21", "size": 8, "path": ["M136 400L136 620L376 620L376 400"]},
  {"color": "#171A21", "size": 8, "path": ["M226 620L226 500L286 500L286 620"]}
]'
# Drawn in the image service's container, which has Pillow
sketch="$(docker compose --profile app exec -T inference /app/.venv/bin/python -c '
import base64, io, json, sys
from PIL import Image, ImageDraw

sheet = Image.new("RGB", (512, 768), "white")
for stroke in json.loads(sys.argv[1]):
    points = [tuple(map(int, point.split())) for point in stroke["path"][0][1:].split("L")]
    ImageDraw.Draw(sheet).line(points, stroke["color"], stroke["size"])
png = io.BytesIO()
sheet.save(png, "PNG")
print("data:image/png;base64," + base64.b64encode(png.getvalue()).decode())
' "$strokes")"
started="$(call POST generations "$(jq -n --arg sketch "$sketch" --argjson paths "$strokes" \
  '{$sketch, $paths, title: "House", description: "a small house with a red roof", style: "watercolor"}')")"
id="$(jq -r .id <<< "$started")"

painting() { call GET "generations/$id"; }
under_way() { painting | jq -e '.status == "running" and .step > 0' > /dev/null; }
ended() { painting | jq -e '.status != "queued" and .status != "running"' > /dev/null; }

wait_for 60 "the painting to start" under_way
echo "Killing the image service at step $(painting | jq -r '"\(.step) of \(.totalSteps)"')"
docker compose --profile app restart --timeout 0 inference
expect "The painting should be cut short" "running" "$(painting | jq -r .status)"

echo "Waiting for the painting"
wait_for 120 "the painting" ended
expect "The painting should finish" "succeeded" "$(painting | jq -r .status)"
artwork="$(painting | jq -r .artworkId)"
expect "It should be painted with the seed it started with" "$(jq .seed <<< "$started")" \
  "$(call GET "artworks/$artwork" | jq .howItWasMade.seed)"

echo "Looking in the gallery"
gallery="$(call GET artworks)"
expect "The gallery should hold the artwork" "$artwork House" "$(jq -r '.items[] | "\(.id) \(.title)"' <<< "$gallery")"
expect "Its image should download" "image/webp" \
  "$(curl --silent --show-error --fail --max-time 15 "$(jq -r '.items[0].imageUrl' <<< "$gallery")" | file --brief --mime-type -)"
echo "App OK"
