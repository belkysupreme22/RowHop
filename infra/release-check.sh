#!/usr/bin/env bash
# Against the running loopback sandbox. Exit on the first failed assertion.
set -euo pipefail
candidate=${1:?candidate tag}
previous=${2:?previous tag}
source infra/local.sh
for suite in staging sign-in seat-flow football group-flow checkout-flow admission payments staff; do
  echo "Running $suite"
  node --import tsx "tests/$suite.ts"
done
node --import tsx tests/cinema.ts --burst
node --import tsx tests/cinema.ts --burst --stadium
node --import tsx tests/posters.ts
node --import tsx tests/first-paint.ts
node tests/viewer-bench.mjs --cinema
node tests/viewer-bench.mjs --stadium
bash infra/rehearse.sh "$candidate" "$previous"
