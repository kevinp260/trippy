# The backup job: pg_dump plus an S3 client, and nothing else.
#
# Built rather than using postgres:17-alpine directly because the dump has to be
# copied off the host, and the stock image has no way to do that. Kept separate
# from the backend image on purpose — this has to keep working when the
# application does not, so it shares none of its dependencies.
FROM postgres:17-alpine

RUN apk add --no-cache aws-cli

COPY pg-backup.sh /usr/local/bin/pg-backup.sh
RUN chmod +x /usr/local/bin/pg-backup.sh

ENTRYPOINT ["/bin/sh", "/usr/local/bin/pg-backup.sh"]
