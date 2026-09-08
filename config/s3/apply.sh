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

# This is an operator's tool, so it says how to run itself rather than failing
# with "not found". Nothing needs the AWS CLI installed on the host: the backup
# image already carries one, and so does Amazon's official image.
if ! command -v aws >/dev/null 2>&1; then
    cat >&2 <<'HELP'
The AWS CLI is not on this machine, and it does not need to be. Run this script
inside a container that has one, with the bucket's credentials from your env file:

  docker run --rm -v "$PWD/config/s3:/s3:ro" --env-file ./.env.prod \
    --entrypoint sh amazon/aws-cli:latest /s3/apply.sh

The bucket name comes from AWS_STORAGE_BUCKET_NAME in that file, or pass it as an
argument. The credentials in .env.prod are the application's, so this works only
if they may set bucket versioning and lifecycle rules; if they may not, supply an
administrative key instead of --env-file.
HELP
    exit 127
fi

# The application spells this AWS_S3_REGION_NAME; the CLI wants AWS_DEFAULT_REGION.
# Without the translation, running this straight from .env.prod fails with "you
# must specify a region" even though the region is right there in the file.
if [ -n "${AWS_S3_REGION_NAME:-}" ] && [ -z "${AWS_DEFAULT_REGION:-}" ]; then
    export AWS_DEFAULT_REGION="${AWS_S3_REGION_NAME}"
fi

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
