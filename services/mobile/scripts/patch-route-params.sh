#!/usr/bin/env sh
# Repoints the ten pages that read route params at the URL instead of the
# router. See lib/mobile/route-params.ts for why the router cannot be trusted
# in a static export.
#
# These are substitutions rather than replacement files on purpose: a copied
# page would go stale silently as the web app evolves, whereas a substitution
# that no longer matches stops the build with the file and pattern that moved.
set -eu

APP="${1:-/app}"

# swap <file> <search> <replace>
swap() {
  file="${APP}/$1"
  search="$2"
  replace="$3"

  if [ ! -f "${file}" ]; then
    echo "patch-route-params: missing ${file}" >&2
    exit 1
  fi

  if ! grep -qF "${search}" "${file}"; then
    echo "patch-route-params: pattern not found in ${file}:" >&2
    echo "  ${search}" >&2
    exit 1
  fi

  # Node rather than sed: these are literal string replacements, several of
  # them multi-line, and sed would need every one escaped differently.
  node -e '
    const fs = require("fs");
    const [file, search, replace] = process.argv.slice(1);
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(search, replace));
  ' "${file}" "${search}" "${replace}"
}

# Each page imports the hook at its own depth, so the import line differs.
import_at() {
  swap "$1" \
    'import { useParams } from "next/navigation";' \
    "import { useRouteParams } from \"$2/lib/mobile/route-params\";"
}

# --- /trips/[tripId] and its children ---------------------------------------
import_at "app/trips/[tripId]/page.tsx" "../../.."
swap "app/trips/[tripId]/page.tsx" \
  'const { tripId } = useParams<{ tripId: string }>();' \
  'const { tripId = "" } = useRouteParams<{ tripId: string }>("/trips/:tripId");'

import_at "app/trips/[tripId]/edit/page.tsx" "../../../.."
swap "app/trips/[tripId]/edit/page.tsx" \
  'const { tripId } = useParams<{ tripId: string }>();' \
  'const { tripId = "" } = useRouteParams<{ tripId: string }>("/trips/:tripId/edit");'

import_at "app/trips/[tripId]/memories/page.tsx" "../../../.."
swap "app/trips/[tripId]/memories/page.tsx" \
  'const { tripId } = useParams<{ tripId: string }>();' \
  'const { tripId = "" } = useRouteParams<{ tripId: string }>("/trips/:tripId/memories");'

import_at "app/trips/[tripId]/print/page.tsx" "../../../.."
swap "app/trips/[tripId]/print/page.tsx" \
  'const { tripId } = useParams<{ tripId: string }>();' \
  'const { tripId = "" } = useRouteParams<{ tripId: string }>("/trips/:tripId/print");'

import_at "app/trips/[tripId]/sharing/page.tsx" "../../../.."
swap "app/trips/[tripId]/sharing/page.tsx" \
  'const { tripId } = useParams<{ tripId: string }>();' \
  'const { tripId = "" } = useRouteParams<{ tripId: string }>("/trips/:tripId/sharing");'

import_at "app/trips/[tripId]/timeline/new/page.tsx" "../../../../.."
swap "app/trips/[tripId]/timeline/new/page.tsx" \
  'const { tripId } = useParams<{ tripId: string }>();' \
  'const { tripId = "" } = useRouteParams<{ tripId: string }>("/trips/:tripId/timeline/new");'

import_at "app/trips/[tripId]/timeline/[itemId]/page.tsx" "../../../../.."
swap "app/trips/[tripId]/timeline/[itemId]/page.tsx" \
  'const { itemId, tripId } = useParams<{ itemId: string; tripId: string }>();' \
  'const { itemId = "", tripId = "" } = useRouteParams<{ itemId: string; tripId: string }>("/trips/:tripId/timeline/:itemId");'

# --- public routes reached from emailed links -------------------------------
swap "app/auth/verify-email/[key]/page.tsx" \
  'import { useParams } from "next/navigation";' \
  'import { useRouteParams } from "../../../../lib/mobile/route-params";'
swap "app/auth/verify-email/[key]/page.tsx" \
  'const params = useParams<{ key: string }>();' \
  'const params = useRouteParams<{ key: string }>("/auth/verify-email/:key");'

swap "app/share/[token]/page.tsx" \
  'import { useParams, useRouter } from "next/navigation";' \
  'import { useRouter } from "next/navigation";
import { useRouteParams } from "../../../lib/mobile/route-params";'
swap "app/share/[token]/page.tsx" \
  'const params = useParams<{ token: string }>();' \
  'const params = useRouteParams<{ token: string }>("/share/:token");'

# This one takes params as a prop rather than calling useParams, so the promise
# it awaits is what has to change.
swap "app/auth/reset-password/[key]/page.tsx" \
  'import { use, useState } from "react";' \
  'import { useState } from "react";

import { useRouteParams } from "../../../../lib/mobile/route-params";'
swap "app/auth/reset-password/[key]/page.tsx" \
  '  const { key } = use(params);' \
  '  const { key = "" } = useRouteParams<{ key: string }>("/auth/reset-password/:key");'

echo "patch-route-params: 10 pages repointed at the URL"
