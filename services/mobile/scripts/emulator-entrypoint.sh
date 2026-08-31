#!/usr/bin/env bash
# Boots the AVD and waits until Android is actually ready to take commands.
set -euo pipefail

# swiftshader_indirect renders in software and needs no display; host uses the
# machine's GPU and needs /dev/dri plus an X11 socket.
GPU_MODE="${EMULATOR_GPU:-swiftshader_indirect}"

# Shown on a real display when EMULATOR_WINDOW=true and an X socket plus
# credentials are passed in; headless otherwise.
WINDOW_ARGS=(-no-window)
if [ "${EMULATOR_WINDOW:-false}" = "true" ]; then
  WINDOW_ARGS=()
  echo "display check: DISPLAY=${DISPLAY:-unset}"
  xdpyinfo >/dev/null 2>&1 && echo "X connection ok" || echo "WARNING: cannot reach X server"
fi

echo "starting emulator (gpu=${GPU_MODE}, window=${EMULATOR_WINDOW:-false})"
emulator -avd trippy \
  "${WINDOW_ARGS[@]}" \
  -no-audio \
  -no-boot-anim \
  -no-snapshot \
  -gpu "${GPU_MODE}" \
  -accel on \
  -camera-back none \
  -camera-front none &

adb start-server
echo "waiting for device"
adb wait-for-device

# wait-for-device returns as soon as adb can talk to it, which is long before
# Android has finished booting.
until [ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" = "1" ]; do
  sleep 2
done

adb shell input keyevent 82 || true
echo "emulator ready"

tail -f /dev/null
