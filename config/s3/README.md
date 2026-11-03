# Bucket configuration

Two settings on the media bucket, kept here because they are part of what the
Privacy Policy promises rather than console trivia somebody set once.

**Versioning**, so a leaked key or a mistaken mass delete can be undone. Without
it a delete is instant and final, which is right for a user deleting their own
photo and wrong for everything else.

**`lifecycle.json`**, so versioning does not turn the bucket into an archive of
things people asked us to erase. It carries two rules:

- `media/` — a version that stops being the current one is deleted **14 days**
  later. Since `file_overwrite` is off in `config/storage.py`, uploads never
  reuse a key, so the only way a version goes noncurrent here is a deletion.
  The rule therefore reads: deleted files are recoverable for 14 days, then
  really gone. Live files are never touched by it.
- `backups/` — dumps expire at 14 days, and anything left noncurrent goes a day
  later. This is a backstop. `config/backup/pg-backup.sh` already deletes its own
  objects by version id at exactly 14 days; the rule is what keeps the promise
  if that job has stopped, which is itself an error worth noticing.

The `media/` prefix must match `AWS_LOCATION`. If that is set to something else,
change it in both places or the rule silently governs nothing.

Fourteen days is stated in Privacy Policy section 12. It moves only when the
policy does — see `docs/legal/README.md`.

## Applying it

Needs `s3:PutBucketVersioning` and `s3:PutLifecycleConfiguration` — permissions
the application's own key may well not have.

The AWS CLI does not need to be installed on the server. Run the script inside a
container that already has one, with the bucket's details from the env file:

```sh
docker run --rm -v "$PWD/config/s3:/s3:ro" --env-file ./.env.prod \
  --entrypoint sh amazon/aws-cli:latest /s3/apply.sh
```

The bucket name comes from `AWS_STORAGE_BUCKET_NAME`, or pass it as an argument.
If the application's key may not change bucket settings, supply an
administrative one instead of `--env-file`. With the CLI on the host,
`./config/s3/apply.sh <bucket-name>` does the same thing; the script prints the
container form if it cannot find one.

Both operations are idempotent; running it again changes nothing. It prints what
is set afterwards so the result is visible rather than assumed.

## Two things to know before enabling versioning

- It cannot be turned off afterwards, only suspended, and suspending leaves
  every version already created.
- From that moment `storage.delete()` writes a delete marker instead of removing
  the object. The sweeper in `apps/accounts/storage_cleanup.py` still reports
  success and needs no change, but the bytes go when the rule above fires.
