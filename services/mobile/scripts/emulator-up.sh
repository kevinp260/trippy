#!/usr/bin/env bash
# Boots the Android emulator in a window on the current X display.
#
# The container needs an X cookie to talk to the display. Rather than loosening
# access control with `xhost`, this copies the existing cookie and rewrites its
# family to FamilyWild, so it is accepted from inside the container where the
# hostname differs. Nothing about the host's X security changes.
set -euo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
# swiftshader_indirect, not host. The container does have working accelerated
# Mesa (glxinfo reports direct rendering on the Iris Xe), but the emulator's own
# GPU probe rejects it and falls back anyway, printing an alarming error on the
# way. Everything except the globe is perfectly usable in software; the globe's
# real performance question needs a physical phone regardless.
# Override with EMULATOR_GPU=host to retry hardware rendering.
gpu_mode="${EMULATOR_GPU:-swiftshader_indirect}"
window="${EMULATOR_WINDOW:-true}"

docker build -f "${repo_root}/services/mobile/Dockerfile.emulator" \
  -t trippy-mobile-emulator "${repo_root}/services/mobile"

run_args=(
  -d --name trippy_emulator --network trippy_dev
  --device /dev/kvm --device /dev/dri
  -e "EMULATOR_GPU=${gpu_mode}"
  -e "EMULATOR_WINDOW=${window}"
)

if [ "${window}" = "true" ]; then
  if [ -z "${DISPLAY:-}" ]; then
    echo "DISPLAY is not set; re-run with EMULATOR_WINDOW=false for headless." >&2
    exit 1
  fi
  xauth_file="$(mktemp)"
  xauth nlist "${DISPLAY}" | sed -e 's/^..../ffff/' | xauth -f "${xauth_file}" nmerge -
  chmod 644 "${xauth_file}"
  run_args+=(
    -e "DISPLAY=${DISPLAY}"
    -e XAUTHORITY=/root/.Xauthority
    -v /tmp/.X11-unix:/tmp/.X11-unix
    -v "${xauth_file}:/root/.Xauthority:ro"
  )
fi

docker rm -f trippy_emulator >/dev/null 2>&1 || true
docker run "${run_args[@]}" trippy-mobile-emulator >/dev/null

echo "emulator starting; a window titled 'Android Emulator - trippy:5554' should appear."
echo "follow with: make mobile-emulator-logs"
