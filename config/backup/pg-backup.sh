#!/bin/sh
# Nightly PostgreSQL dumps: written locally, copied to object storage, and both
# copies pruned by age.
#
# RETENTION_DAYS is stated publicly in the Privacy Policy, section 12 ("Backups:
# ... each backup is deleted 14 days after it is made"). Changing it here without
# changing the policy makes the policy untrue, so the two move together — see
# docs/legal/README.md.
set -eu

RETENTION_DAYS=14
INTERVAL_SECONDS=86400
BACKUP_DIR=/backups

# The bucket holding media, unless a separate one is configured. Backups sharing
# the media bucket is a deliberate choice by the operator; see
# docs/operations/security-and-storage.md for what it costs and how to fence it off.
S3_BUCKET="${BACKUP_S3_BUCKET:-${AWS_STORAGE_BUCKET_NAME:-}}"
S3_PREFIX="${BACKUP_S3_PREFIX:-backups}"
# Encryption at rest, because a dump holds every account's data and sits beside
# files the application can already read. Set empty for a provider that does not
# support SSE.
S3_SSE="${BACKUP_S3_SSE-AES256}"

log() {
    echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') pg-backup $*"
}

# Its own credentials when given. The application never needs to read a backup,
# so the ideal is a write-only identity scoped to this prefix — but falling back
# to the media credentials keeps this working with no extra setup.
export AWS_ACCESS_KEY_ID="${BACKUP_AWS_ACCESS_KEY_ID:-${AWS_ACCESS_KEY_ID:-}}"
export AWS_SECRET_ACCESS_KEY="${BACKUP_AWS_SECRET_ACCESS_KEY:-${AWS_SECRET_ACCESS_KEY:-}}"
if [ -n "${AWS_S3_REGION_NAME:-}" ]; then
    export AWS_DEFAULT_REGION="${AWS_S3_REGION_NAME}"
fi

aws_s3() {
    if [ -n "${AWS_S3_ENDPOINT_URL:-}" ]; then
        aws --endpoint-url "${AWS_S3_ENDPOINT_URL}" "$@"
    else
        aws "$@"
    fi
}

# The cutoff as one of our own filenames would spell it. Comparing that against
# the stamp inside each name is a plain string comparison, because the format is
# fixed width and sorts chronologically. Deliberately not S3's LastModified: a
# re-upload would refresh it and quietly extend the retention period.
cutoff_stamp() {
    date -u -d "@$(( $(date -u +%s) - RETENTION_DAYS * 86400 ))" '+%Y%m%dT%H%M%SZ'
}

stamp_of() {
    # trippy-20260907T222205Z.sql.gz -> 20260907T222205Z
    basename "$1" | sed -n 's/^trippy-\(.*\)\.sql\.gz$/\1/p'
}

# A dump is only a backup once it has been read back and found to be one.
# pg_dump can exit 0 having written a truncated file if the connection drops
# late, and a compressed empty file is a perfectly valid gzip.
looks_like_a_dump() {
    gzip -t "$1" 2>/dev/null || return 1
    gunzip -c "$1" 2>/dev/null | head -c 4096 | grep -q 'PostgreSQL database dump'
}

dump_once() {
    target="${BACKUP_DIR}/trippy-$(date -u '+%Y%m%dT%H%M%SZ').sql.gz"
    LAST_DUMP=""

    # pg_dump compresses the file itself rather than being piped into gzip.
    # Through a pipe the shell reports gzip's exit status, not pg_dump's, so a
    # database that refused the connection still "succeeded" and left a
    # twenty-byte file that promoted straight to a backup.
    if ! PGPASSWORD="${POSTGRES_PASSWORD}" pg_dump \
        --host "${POSTGRES_HOST:-db}" \
        --port "${POSTGRES_PORT:-5432}" \
        --username "${POSTGRES_USER}" \
        --dbname "${POSTGRES_DB}" \
        --no-owner --no-privileges \
        --compress=gzip:6 \
        --file "${target}.partial"
    then
        rm -f "${target}.partial"
        log "ERROR dump failed; no backup was written this cycle"
        return 1
    fi

    if ! looks_like_a_dump "${target}.partial"; then
        rm -f "${target}.partial"
        log "ERROR dump exited cleanly but the file is not a readable dump; discarded"
        return 1
    fi

    # Named as a backup only now, so a half-written file never looks restorable.
    mv "${target}.partial" "${target}"
    log "wrote $(basename "${target}") ($(wc -c < "${target}") bytes)"
    LAST_DUMP="${target}"
    return 0
}

upload() {
    [ -n "${S3_BUCKET}" ] || return 0
    [ -n "${LAST_DUMP}" ] || return 0

    key="${S3_PREFIX}/$(basename "${LAST_DUMP}")"
    set -- s3 cp "${LAST_DUMP}" "s3://${S3_BUCKET}/${key}" --only-show-errors
    [ -n "${S3_SSE}" ] && set -- "$@" --sse "${S3_SSE}"

    if aws_s3 "$@"; then
        log "uploaded ${key}"
    else
        # The local copy still exists, so this cycle is not lost — but the copy
        # that survives losing the host is. Loud, because nothing else notices.
        log "ERROR upload of ${key} failed; the local copy is the only one"
    fi
}

prune_local() {
    # By age, unconditionally — including when the dump above failed.
    #
    # The alternative, keeping the last backup alive until a new one succeeds,
    # would quietly hold personal data past the period the policy promises. A
    # retention promise that bends whenever something breaks is not a promise.
    # The cost is that dumps failing for RETENTION_DAYS leaves nothing to
    # restore from, which is why the failures above are logged at ERROR and why
    # docs/operations/security-and-storage.md asks for a restore test.
    removed=$(find "${BACKUP_DIR}" -maxdepth 1 -name 'trippy-*.sql.gz' -mtime "+${RETENTION_DAYS}" -print -delete | wc -l)
    if [ "${removed}" -gt 0 ]; then
        log "pruned ${removed} local backup(s) older than ${RETENTION_DAYS} days"
    fi
    # Interrupted dumps from an earlier run, which are not backups and are not
    # covered by the pattern above.
    find "${BACKUP_DIR}" -maxdepth 1 -name '*.partial' -mmin +120 -delete
}

prune_remote() {
    [ -n "${S3_BUCKET}" ] || return 0

    cutoff="$(cutoff_stamp)"
    listing=/tmp/backup-versions

    # Every version and delete marker, not just what is currently visible.
    #
    # If the bucket has versioning switched on — which it may well, to protect
    # media from a leaked key — then a plain delete only writes a delete marker
    # and the dump stays there, whole, until some lifecycle rule gets round to
    # it. The backup would have vanished from listings while still holding every
    # account's data past the fourteen days the Privacy Policy states. Deleting
    # by version id is what actually removes it, and it works the same on a
    # bucket without versioning, where the id is the literal "null".
    : > "${listing}"
    for query in 'Versions[].[Key,VersionId]' 'DeleteMarkers[].[Key,VersionId]'; do
        aws_s3 s3api list-object-versions \
            --bucket "${S3_BUCKET}" \
            --prefix "${S3_PREFIX}/trippy-" \
            --query "${query}" --output text 2>/dev/null >> "${listing}" || true
    done

    removed=0
    tab="$(printf '\t')"
    while IFS="${tab}" read -r key version; do
        # An empty result prints "None" rather than nothing.
        [ -n "${key}" ] && [ "${key}" != "None" ] || continue
        stamp="$(stamp_of "${key}")"
        # A name this script did not write is left alone rather than guessed at.
        [ -n "${stamp}" ] || continue
        [ "${stamp}" \< "${cutoff}" ] || continue

        if aws_s3 s3api delete-object \
            --bucket "${S3_BUCKET}" --key "${key}" --version-id "${version}" >/dev/null 2>&1
        then
            removed=$((removed + 1))
        else
            log "ERROR could not delete ${key} (version ${version}); it is past its retention period"
        fi
    done < "${listing}"
    rm -f "${listing}"

    if [ "${removed}" -gt 0 ]; then
        log "pruned ${removed} stored backup version(s) older than ${RETENTION_DAYS} days"
    fi
}

mkdir -p "${BACKUP_DIR}"
LAST_DUMP=""
if [ -n "${S3_BUCKET}" ]; then
    log "starting: every ${INTERVAL_SECONDS}s, keeping ${RETENTION_DAYS} days, copying to s3://${S3_BUCKET}/${S3_PREFIX}/"
else
    log "starting: every ${INTERVAL_SECONDS}s, keeping ${RETENTION_DAYS} days, local only"
fi

while true; do
    dump_once || true
    upload
    prune_local
    prune_remote
    sleep "${INTERVAL_SECONDS}"
done
