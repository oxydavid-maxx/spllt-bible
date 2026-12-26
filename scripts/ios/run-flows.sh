#!/usr/bin/env bash
# scripts/ios/run-flows.sh — fixture backend + counting proxy + simulator + Maestro (one flow per call).
set -uo pipefail
OUT=${OUT:-ci-out}; mkdir -p "$OUT/maestro"; : > "$OUT/requests.log"
# One synthetic 週刊 for flow 44-bulletin (two A4 pages at 2481 × 3509, drawn for the run; no picture is kept in the repo),
# with its phone copies made now, while the runner is idle (bulletin-fixture.json: KB per page and per copy).
rm -rf "$OUT/bulletins"; npx tsx scripts/ios/make-bulletin-fixture.ts "$OUT/bulletins" "$OUT/bulletin-fixture.json" > "$OUT/bulletin-fixture.txt" 2>&1 || { echo 'fixture 週刊 could not be made'; cat "$OUT/bulletin-fixture.txt"; exit 1; }
# 答題 (flows 44-quiz, 44-reading-only): the Google Form is answered from saved pages, and the invitation code is this
# run's own, never the church's.
QINGMU_DEV_TOKEN=ci-fixture-token QINGMU_FIXTURE_ROSTER=two-member-week QINGMU_FIXTURE_DEFAULT_MEMBER=fixture:self QINGMU_ADMIN_MEMBER_IDS=fixture:self QINGMU_DB_PATH=:memory: QINGMU_SERVER_PORT=8787 QINGMU_BULLETIN_DIR="$OUT/bulletins" \
  QINGMU_FIXTURE_QUIZ=canned QINGMU_INVITE_CODE=ci-invite-code \
  npx tsx server/http.ts > "$OUT/server.log" 2>&1 &
# The app talks to the backend over HTTPS, as in production: the reader takes its Bible content host only
# from an https API base. A throwaway CA, trusted only inside this simulator, signs a loopback certificate.
bash scripts/ios/make-ci-tls.sh "$OUT/tls"
npx tsx scripts/ios/count-proxy.ts 8788 8787 "$OUT/requests.log" "$OUT/tls/leaf.pem" "$OUT/tls/leaf.key" &
for i in $(seq 1 30); do curl -sf --cacert "$OUT/tls/ca.pem" https://127.0.0.1:8788/api/health > /dev/null && break; sleep 1; done
# The proxy binds IPv4 only. Read the actual listener/SAN/HTTPS response before launching the simulator;
# localhost let CFNetwork choose a refused address and stall fixture profile requests (run 38538827467).
[ "${EXPO_PUBLIC_QINGMU_API_BASE_URL:-}" = 'https://127.0.0.1:8788' ] || { echo 'CI App origin does not match the fixture listener'; exit 1; }
lsof -nP -iTCP:8788 -sTCP:LISTEN > "$OUT/fixture-listener.txt"
grep -q '127.0.0.1:8788' "$OUT/fixture-listener.txt" || { echo 'IPv4 fixture listener not observed'; exit 1; }
openssl x509 -in "$OUT/tls/leaf.pem" -noout -ext subjectAltName > "$OUT/fixture-san.txt"
grep -q 'IP Address:127.0.0.1' "$OUT/fixture-san.txt" || { echo 'Fixture certificate does not cover the client IP'; exit 1; }
curl -fsS --cacert "$OUT/tls/ca.pem" https://127.0.0.1:8788/api/health > "$OUT/fixture-health.json" || exit 1
node - "$OUT" <<'JS'
const fs = require('node:fs'), crypto = require('node:crypto'), cp = require('node:child_process');
const out = process.argv[2];
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
const names = Object.keys(process.env).filter(k => k.startsWith('EXPO_PUBLIC_')).sort();
const vars = Object.fromEntries(names.map(k => [k, process.env[k]]));
const receipt = {
  sourceCommit: cp.execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  sourceTree: cp.execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim(),
  observedAt: new Date().toISOString(), nodeVersion: process.version,
  packageLockSha256: sha(fs.readFileSync('package-lock.json')),
  podsLockSha256: sha(fs.readFileSync('ios/Podfile.lock')),
  environmentNames: names, environmentInputDigest: sha(JSON.stringify(vars)),
  fixtureClientOrigin: process.env.EXPO_PUBLIC_QINGMU_API_BASE_URL,
  observedListenerSha256: sha(fs.readFileSync(out + '/fixture-listener.txt')),
  observedSanSha256: sha(fs.readFileSync(out + '/fixture-san.txt')),
  observedHealthSha256: sha(fs.readFileSync(out + '/fixture-health.json')),
};
fs.writeFileSync(out + '/fixture-transport.json', JSON.stringify(receipt, null, 2));
JS
UDID=$(xcrun simctl create qm-ci "iPhone 17" com.apple.CoreSimulator.SimRuntime.iOS-26-4)
xcrun simctl boot "$UDID"; xcrun simctl bootstatus "$UDID" -b
xcrun simctl keychain "$UDID" add-root-cert "$OUT/tls/ca.pem"
xcrun simctl install "$UDID" "$(cat "$OUT/app-path.txt")"
# The app asks for notifications at sign-in when reading reminders are on. Grant it here, once, before the
# Maestro driver starts; the flows then launch without clearState (a reinstall would drop the grant).
# Maestro ships a pinned applesimutils and unpacks it to ~/.maestro/deps on every start (maestro-cli App.kt,
# Dependencies.install), so no third-party Homebrew tap is needed. With Maestro granting per launch instead
# (clearState reinstalls the app), some runs still showed the system prompt and lost the driver.
maestro --version > /dev/null 2>&1
"$HOME/.maestro/deps/applesimutils" --byId "$UDID" --bundle org.qingmu.youth --setPermissions notifications=YES
# Start the Maestro driver once, with a long window, and keep it for every flow (--no-reinstall-driver; by
# default each call reinstalls it). On a slow runner the first boot took 6 min and the driver then missed
# two 180 s windows; later starts are quick.
MAESTRO_DRIVER_STARTUP_TIMEOUT=600000 maestro --device "$UDID" hierarchy --no-reinstall-driver > /dev/null 2>&1 || echo "maestro driver warm-up failed"
echo "$UDID" > "$OUT/udid.txt"
export MAESTRO_DRIVER_STARTUP_TIMEOUT=180000
echo '{}' > "$OUT/flows.json"
: > "$OUT/.flows-start"
record() { LAST_RESULT=$2; python3 -c "import json,sys;p='$OUT/flows.json';d=json.load(open(p));d[sys.argv[1]]=sys.argv[2];json.dump(d,open(p,'w'))" "$1" "$2"; }
run_flow() {
  local flow=$1 name; name=$(basename "$flow" .yaml)
  if [ -n "${REQUIRES_KEY_PATTERN:-}" ] && [[ "$name" =~ $REQUIRES_KEY_PATTERN ]] && [ -z "${EXPO_PUBLIC_YOUVERSION_APP_KEY:-}" ]; then record "$name" SKIP; return; fi
  for attempt in 1 2; do
    maestro --device "$UDID" test --no-reinstall-driver "$flow" --format junit --output "$OUT/maestro/$name.xml" > "$OUT/maestro/$name.log" 2>&1 && { record "$name" "$([ $attempt = 1 ] && echo PASS || echo RERUN-PASS)"; return; }
    # Retry only when the driver never started (no test case in the report); an assertion failure is final.
    grep -q '<testcase' "$OUT/maestro/$name.xml" 2>/dev/null && break
  done
  record "$name" FAIL
  bash scripts/ios/collect-failure.sh "$UDID" "$name"
}
# The fixture member is on the testers' list only while the 答題 flows run, so every other flow sees the app as
# members have it today (three tabs, 全教會一起讀經).
quiz_tester() { curl -s -m 20 -X POST -H 'content-type: application/json' -d "{\"tester\":$1,\"replay\":${3:-false}}" http://127.0.0.1:8787/api/fixture/quiz >> "$OUT/maestro/fixture-quiz.txt" 2>&1; echo " <- tester=$1 before/after $2" >> "$OUT/maestro/fixture-quiz.txt"; }
# 朗讀聽完就算讀完 on iPhone (workflow input listen_proof): the whole day plays with the app in the background, and the
# flow after it finds the day completed. The completion request must have been sent while the app was still away.
FLOWS=(.maestro/ios/*.yaml)
if [ "${LISTEN_PROOF:-}" = true ]; then
  # A fresh runner's first requests can time out (run 51922443440): the chapter first, then up to four tries to hear it.
  run_flow .maestro/ios/10-reader-open.yaml
  for try in 1 2 3 4; do run_flow .maestro/ios/20-audio-start.yaml; case "$LAST_RESULT" in *PASS) break ;; esac; sleep 20; done
  case "$LAST_RESULT" in *PASS) ;; *) echo 'narration never started: nothing was proved' > "$OUT/maestro/22-while-away.txt"; exit 0 ;; esac
  xcrun simctl launch "$UDID" com.apple.Preferences > /dev/null
  AWAY=$(wc -l < "$OUT/requests.log")
  for i in $(seq 1 75); do sleep 20; tail -n +$((AWAY + 1)) "$OUT/requests.log" | grep -E '(POST|PUT|PATCH) .*completions' > "$OUT/maestro/22-while-away.txt" && break; done
  echo "waited $((i * 20)) s in the background" >> "$OUT/maestro/22-while-away.txt"
  xcrun simctl io "$UDID" screenshot "$OUT/maestro/22-away.png" > /dev/null 2>&1
  grep -q completions "$OUT/maestro/22-while-away.txt" && record 22-completed-while-away PASS || record 22-completed-while-away FAIL
  xcrun simctl launch "$UDID" org.qingmu.youth > /dev/null; sleep 5
  xcrun simctl io "$UDID" screenshot "$OUT/maestro/22-back.png" > /dev/null 2>&1
  run_flow .maestro/ios-listen/22-listened-day.yaml
  FLOWS=()
fi
for flow in ${FLOWS[@]+"${FLOWS[@]}"}; do  # bash 3.2 on the runner: an empty list is "unset" to set -u
  # Where this flow's requests start in the log, for checks that read only what the flow caused.
  FROM=$(wc -l < "$OUT/requests.log")
  case "$(basename "$flow" .yaml)" in 44-quiz) quiz_tester true 44-quiz ;; 44-reading-only) quiz_tester true 44-reading-only true ;; esac
  run_flow "$flow"
  case "$(basename "$flow" .yaml)" in 44-quiz|44-reading-only) quiz_tester false "$(basename "$flow" .yaml)" ;; esac
  case "$(basename "$flow" .yaml)" in
    # The smoke flow ends on the 讀經 tab; its accessibility tree is what the reader flows are written against.
    00-smoke) bash scripts/ios/measure-idle.sh "$UDID" home > "$OUT/maestro/measure-home.txt" 2>&1; maestro --device "$UDID" hierarchy --no-reinstall-driver > "$OUT/hierarchy-home.json" 2>/dev/null || true ;;
    # Without a YouVersion key the flow is skipped and the reader holds no text, so there is nothing to measure for R2.
    10-reader-open) [ "$LAST_RESULT" = SKIP ] || bash scripts/ios/measure-idle.sh "$UDID" reader > "$OUT/maestro/measure-reader.txt" 2>&1 ;;
    # Narration must keep playing while the app is in the background: park it behind Settings for 20 s.
    20-audio-start) xcrun simctl launch "$UDID" com.apple.Preferences > /dev/null; sleep 20; xcrun simctl launch "$UDID" org.qingmu.youth > /dev/null ;;
    # The flow passes only if every 週刊 page was asked for with the member's token and answered 200 (a page without it
    # is how Android showed blank pages, 2026-10-19), the list took a phone copy smaller than the original, and the
    # full-screen page it ends on leaves the status bar uncovered (0.5.35 covered it, 2026-10-20).
    44-bulletin)
      xcrun simctl io "$UDID" screenshot "$OUT/maestro/44-bulletin-viewer.png" > /dev/null 2>&1
      CHECKS=0
      npx tsx scripts/ios/check-bulletin-requests.ts "$OUT/requests.log" "$FROM" "$OUT/bulletins" "$OUT/bulletin-requests.json" > "$OUT/maestro/44-bulletin-requests.txt" 2>&1 || CHECKS=1
      npx tsx scripts/ios/check-bulletin-viewer.ts "$OUT/maestro/44-bulletin-viewer.png" "$OUT/bulletin-viewer.json" > "$OUT/maestro/44-bulletin-viewer.txt" 2>&1 || CHECKS=1
      [ "$CHECKS" = 0 ] || [ "$LAST_RESULT" = FAIL ] || { record 44-bulletin FAIL; bash scripts/ios/collect-failure.sh "$UDID" 44-bulletin; } ;;
    45-account-deletion) maestro --device "$UDID" hierarchy --no-reinstall-driver > "$OUT/maestro/45-account-screen.txt" 2>/dev/null || true ;;
    46-apple-login) maestro --device "$UDID" hierarchy --no-reinstall-driver > "$OUT/maestro/46-apple-authorization-screen.txt" 2>/dev/null || true; xcrun simctl io "$UDID" screenshot "$OUT/maestro/46-apple-native.png" ;;
    30-friend-push-open) npx tsx scripts/ios/make-friend-apns.ts "$OUT/friend.apns" && xcrun simctl push "$UDID" org.qingmu.youth "$OUT/friend.apns" ;;
  esac
done
# Maestro writes takeScreenshot files under its own test output folder, not where the flow names them;
# collect every PNG the flows produced so the artifact carries them.
find . "$HOME/.maestro" -name '*.png' -newer "$OUT/.flows-start" -not -path './node_modules/*' -not -path "./$OUT/maestro/*" -exec cp {} "$OUT/maestro/" \; 2>/dev/null || true
