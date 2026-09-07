#!/bin/sh
# Nightly PostgreSQL dumps, pruned by age.
#
# Runs in a plain postgres image beside the database rather than as a Django
# management command: it needs pg_dump and nothing else, and it has to keep
# working when the application does not.
#
# RETENTION_DAYS is stated publicly in the Privacy Policy, section 12 ("Backups:
# ... kept for 14 days"). Changing it here without changing the policy makes the
# policy untrue, so the two move together — see AGENTS.md.
set -eu

RETENTION_DAYS=14
INTERVAL_SECONDS=86400
BACKUP_DIR=/backups

log() {
    echo "$(date -u '+%Y-%m-%dT%H:%M:%SZ') pg-backup $*"
}

dump_once() {
    target="${BACKUP_DIR}/trippy-$(date -u '+%Y%m%dT%H%M%SZ').sql.gz"
    # Written under a temporary name and moved into place only on success, so a
    # dump killed halfway through never leaves a file that looks restorable.
    if PGPASSWORD="${POSTGRES_PASSWORD}" pg_dump \
        --host "${POSTGRES_HOST:-db}" \
        --port "${POSTGRES_PORT:-5432}" \
        --username "${POSTGRES_USER}" \
        --dbname "${POSTGRES_DB}" \
        --no-owner --no-privileges \
        | gzip -c > "${target}.partial"
    then
        mv "${target}.partial" "${target}"
        log "wrote $(basename "${target}") ($(wc -c < "${target}") bytes)"
        return 0
    fi

    rm -f "${target}.partial"
    log "ERROR dump failed; no backup was written this cycle"
    return 1
}

prune() {
    # By age, unconditionally — including when the dump above failed.
    #
    # The alternative, keeping the last backup alive until a new one succeeds,
    # would quietly hold personal data past the period the policy promises. A
    # retention promise that bends whenever something breaks is not a promise.
    # The cost is that dumps failing for RETENTION_DAYS leaves nothing to
    # restore from, which is why the failure above is logged at ERROR and why
    # docs/10-security-and-storage.md asks for a restore test.
    removed=$(find "${BACKUP_DIR}" -maxdepth 1 -name 'trippy-*.sql.gz' -mtime "+${RETENTION_DAYS}" -print -delete | wc -l)
    if [ "${removed}" -gt 0 ]; then
        log "pruned ${removed} backup(s) older than ${RETENTION_DAYS} days"
    fi
    # Interrupted dumps from an earlier run, which are not backups and are not
    # covered by the pattern above.
    find "${BACKUP_DIR}" -maxdepth 1 -name '*.partial' -mmin +120 -delete
}

mkdir -p "${BACKUP_DIR}"
log "starting: every ${INTERVAL_SECONDS}s, keeping ${RETENTION_DAYS} days"

while true; do
    dump_once || true
    prune
    sleep "${INTERVAL_SECONDS}"
done
