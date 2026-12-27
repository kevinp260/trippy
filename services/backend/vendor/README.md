# Vendored packages

`django-appville` isn't on PyPI. It is built from `connectors/django` in the
owner's `appville` repository with `uv build --wheel`.

To update it: put the new wheel here, delete the old one, change the file name
in `requirements.txt`, rebuild the images, and commit all of it
(`docs/decisions/0043-counts-for-the-owners-town.md`).
