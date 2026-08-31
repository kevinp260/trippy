#!/usr/bin/env bash
# Builds the mobile static bundle into services/mobile/www.
#
# Usage: services/mobile/scripts/build-bundle.sh [env-file]
#
# Every NEXT_PUBLIC_* value in the env file is forwarded as a build arg, since
# Next inlines them at build time. NEXT_PUBLIC_API_BASE_URL matters most: on a
# device "localhost" is the phone, so it must name a host the phone can reach.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
env_file="${1:-${repo_root}/.env.dev}"

if [[ ! -f "${env_file}" ]]; then
  echo "env file not found: ${env_file}" >&2
  exit 1
fi

build_args=()
while IFS='=' read -r key value; do
  [[ "${key}" == NEXT_PUBLIC_* ]] || continue
  build_args+=(--build-arg "${key}=${value}")
done < <(grep -E '^NEXT_PUBLIC_[A-Z_]+=' "${env_file}")

rm -rf "${repo_root}/services/mobile/www"
docker build \
  -f "${repo_root}/services/mobile/Dockerfile" \
  --target bundle \
  "${build_args[@]}" \
  --output "type=local,dest=${repo_root}/services/mobile/www" \
  "${repo_root}/services"

echo "bundle: services/mobile/www ($(du -sh "${repo_root}/services/mobile/www" | cut -f1))"
