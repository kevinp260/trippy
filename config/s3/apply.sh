#!/bin/sh
# Turns on versioning and installs lifecycle.json on the media bucket.
#
# Separate from the application and from the backup job on purpose: it needs
# permissions neither of them should hold, so it is run by hand with an
# administrative key. See README.md in this directory.
set -eu

BUCKET="${1:-${BACKUP_S3_BUCKET:-${AWS_STORAGE_BUCKET_NAME:-}}}"
if [ -z "${BUCKET}" ]; then
    echo "usage: $0 <bucket-name>" >&2
    echo "  or set AWS_STORAGE_BUCKET_NAME in the environment" >&2
    exit 2
fi

HERE="$(dirname "$0")"
LIFECYCLE="${HERE}/lifecycle.json"
[ -f "${LIFECYCLE}" ] || { echo "missing ${LIFECYCLE}" >&2; exit 1; }

aws_s3() {
    if [ -n "${AWS_S3_ENDPOINT_URL:-}" ]; then
        aws --endpoint-url "${AWS_S3_ENDPOINT_URL}" "$@"
    else
        aws "$@"
    fi
}

echo "Bucket: ${BUCKET}"
echo

# Versioning first. A lifecycle rule about noncurrent versions on a bucket that
# does not keep them would apply to nothing, and would look like it worked.
echo "Enabling versioning..."
aws_s3 s3api put-bucket-versioning \
    --bucket "${BUCKET}" \
    --versioning-configuration Status=Enabled

echo "Installing lifecycle rules..."
aws_s3 s3api put-bucket-lifecycle-configuration \
    --bucket "${BUCKET}" \
    --lifecycle-configuration "file://${LIFECYCLE}"

# Read back rather than trust the exit codes. This is the bit that decides how
# long deleted files survive, so it is worth seeing.
echo
echo "Versioning is now: $(aws_s3 s3api get-bucket-versioning --bucket "${BUCKET}" --query 'Status' --output text)"
echo "Lifecycle rules now in force:"
aws_s3 s3api get-bucket-lifecycle-configuration --bucket "${BUCKET}" \
    --query 'Rules[].[ID,Status,Filter.Prefix,NoncurrentVersionExpiration.NoncurrentDays,Expiration.Days]' \
    --output text
echo
echo "Columns: rule, status, prefix, noncurrent-days, current-expiry-days."
