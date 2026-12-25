"""Sending a stored file, whole or the part that was asked for.

A video player asks for the start of a file, then its index, then wherever the
person jumps to. Without `Range` it gets all of it every time, and a phone
video, whose index is at the end, shows nothing until the last byte is in.

Nothing here reads more than it sends. For object storage that matters twice:
django-storages fetches the whole object before it hands over the first byte.
"""

import re

from django.http import HttpResponse, HttpResponseNotModified, StreamingHttpResponse
from django.utils.http import content_disposition_header, parse_etags


CHUNK_BYTES = 256 * 1024
RANGE = re.compile(r"bytes=(\d*)-(\d*)", re.ASCII)


class RangeNotSatisfiable(ValueError):
    pass


def parse_range(header: str | None, size: int) -> tuple[int, int] | None:
    """First and last byte asked for, or None to send the whole file.

    Several ranges at once, and anything malformed, count as not asking: the
    standard lets a server answer those with the whole file.
    """
    match = RANGE.fullmatch((header or "").strip())
    if match is None:
        return None
    first, last = match.groups()
    if not first and not last:
        return None
    if not first:
        # "bytes=-500": the last 500 bytes.
        length = int(last)
        if length == 0 or size == 0:
            raise RangeNotSatisfiable
        return max(0, size - length), size - 1
    start = int(first)
    if start >= size:
        raise RangeNotSatisfiable
    if last and int(last) < start:
        return None
    return start, min(int(last), size - 1) if last else size - 1


class StoredPart:
    """The bytes from `start` to `end`, read as they are sent.

    A class rather than a generator because a response that is dropped before
    it starts still has to close the file.
    """

    def __init__(self, field_file):
        self._stored = field_file.storage.open(field_file.name, "rb")
        # django-storages keeps the boto3 object here. Everything else is a
        # file that can seek.
        self._remote = getattr(self._stored, "obj", None)
        self._body = None
        self.size = (
            self._remote.content_length if self._remote is not None else field_file.size
        )
        self.start, self.end = 0, self.size - 1

    def __iter__(self):
        if self.end < self.start:
            return
        if self._remote is not None:
            self._body = self._remote.get(Range=f"bytes={self.start}-{self.end}")["Body"]
            yield from self._body.iter_chunks(CHUNK_BYTES)
            return
        self._stored.seek(self.start)
        left = self.end - self.start + 1
        while left > 0:
            chunk = self._stored.read(min(CHUNK_BYTES, left))
            if not chunk:
                return
            left -= len(chunk)
            yield chunk

    def close(self):
        if self._body is not None:
            self._body.close()
        self._stored.close()


def stored_file_response(
    request, field_file, *, etag: str, content_type: str, filename: str, as_attachment: bool
):
    """The file behind `field_file`, after the caller has checked access.

    `etag` names the bytes. A browser only keeps parts of a file it can name.
    """
    etag = f'"{etag}"'
    if etag in parse_etags(request.headers.get("If-None-Match", "")):
        response = HttpResponseNotModified()
        response["ETag"] = etag
        return response

    part = StoredPart(field_file)
    status = 200
    try:
        asked = parse_range(request.headers.get("Range"), part.size)
    except RangeNotSatisfiable:
        part.close()
        response = HttpResponse(status=416)
        response["Content-Range"] = f"bytes */{part.size}"
        return response
    # A part of something else than what the browser holds is no use to it.
    if asked and request.headers.get("If-Range", etag) == etag:
        part.start, part.end = asked
        status = 206

    response = StreamingHttpResponse(part, status=status, content_type=content_type)
    response["Content-Length"] = part.end - part.start + 1
    response["Accept-Ranges"] = "bytes"
    response["ETag"] = etag
    if status == 206:
        response["Content-Range"] = f"bytes {part.start}-{part.end}/{part.size}"
    response["Content-Disposition"] = content_disposition_header(as_attachment, filename)
    return response
