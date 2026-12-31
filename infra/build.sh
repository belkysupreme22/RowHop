#!/bin/sh
set -eu
for target in services web; do
  docker build -f infra/Dockerfile --target "$target" -t "rowhop-$target:${RELEASE:-local}" .
done
