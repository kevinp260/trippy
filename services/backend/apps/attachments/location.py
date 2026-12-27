"""Removing the location a camera wrote into a photo or video.

Trippy never reads where a photo was taken. But a file stored as "Original" is
the file the person picked, and a phone writes its GPS position into it; anyone
who can open the trip can download it and read that position back. So every
upload has its location blanked here, before it is stored
(docs/decisions/0026-memories-dates-places-no-location.md).

Blanked, not removed: the bytes are overwritten in place and nothing moves, so
the file stays exactly as long as it was (the storage quota counts the size the
browser reported), the picture is not re-encoded, and the orientation and
capture date stay where they were.

What is covered:

- EXIF (JPEG APP1, PNG eXIf, WebP EXIF): the GPS directory is emptied and the
  values it pointed at are zeroed.
- XMP (JPEG APP1, PNG iTXt, WebP "XMP "): the value of every `GPS…` property is
  replaced with spaces.
- MP4 and QuickTime: `©xyz` (Android and most cameras) and `loci` (3GPP)
  become `free` boxes of the same length, which every reader skips. (Zeroed
  in place they would read as latitude 0, longitude 0.) Every metadata item
  whose key mentions a location (iPhone's `com.apple.quicktime.location.*`,
  and the plain `location` other writers use) has its value zeroed.

- Motion photos: the video an Android phone sticks to the end of a JPEG is
  treated like any other MP4. Trippy's own app leaves that video out before
  sending (`lib/still-photo.ts`), so this is for whatever else calls the API.

WebM is not covered: phones do not write location into it.
"""

import re
import struct
import zlib

EXIF_GPS_IFD = 0x8825
# Bytes per value for each TIFF field type (1 BYTE … 13 IFD).
TIFF_TYPE_SIZES = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 13: 4}
XMP_HEADER = b"http://ns.adobe.com/xap/1.0/\x00"
# An attribute (exif:GPSLatitude="41,54.0N") or an element
# (<exif:GPSLatitude>41,54.0N</exif:GPSLatitude>), in any namespace prefix.
XMP_GPS_ATTRIBUTE = re.compile(rb'[A-Za-z]+:GPS[A-Za-z]*="([^"]*)"')
XMP_GPS_ELEMENT = re.compile(rb"<([A-Za-z]+:GPS[A-Za-z]*)>([^<]*)</\1>")
LOCATION_KEY_WORD = b"location"
# Boxes whose children are boxes. `meta` is handled separately: in MP4 it has a
# four-byte version and flags before its children, in QuickTime it does not.
MP4_CONTAINERS = {b"moov", b"trak", b"mdia", b"minf", b"udta", b"ilst", b"edts", b"dinf", b"stbl"}


# --- TIFF / EXIF -------------------------------------------------------------

def _blank_tiff_gps(buf: bytearray, start: int, end: int) -> bool:
    """Empty the GPS directory of the TIFF block in buf[start:end]."""
    if end - start < 8:
        return False
    order = bytes(buf[start:start + 2])
    if order == b"II":
        prefix = "<"
    elif order == b"MM":
        prefix = ">"
    else:
        return False

    def u16(offset):
        return struct.unpack_from(prefix + "H", buf, offset)[0]

    def u32(offset):
        return struct.unpack_from(prefix + "I", buf, offset)[0]

    def directory(offset):
        """(entry count, first entry position) of an IFD, or None if out of range."""
        position = start + offset
        if offset < 8 or position + 2 > end:
            return None
        count = u16(position)
        if position + 2 + count * 12 + 4 > end:
            return None
        return count, position + 2

    ifd0 = directory(u32(start + 4))
    if ifd0 is None:
        return False
    gps_offset = None
    for index in range(ifd0[0]):
        entry = ifd0[1] + index * 12
        if u16(entry) == EXIF_GPS_IFD:
            gps_offset = u32(entry + 8)
            break
    if gps_offset is None:
        return False

    gps = directory(gps_offset)
    if gps is None:
        return False
    count, first = gps
    for index in range(count):
        entry = first + index * 12
        field_type, values = u16(entry + 2), u32(entry + 4)
        size = TIFF_TYPE_SIZES.get(field_type, 1) * values
        if size > 4:
            data = start + u32(entry + 8)
            if data + size <= end:
                buf[data:data + size] = bytes(size)
    # An empty directory: no entries, no next directory. The pointer to it in
    # IFD0 stays, which every reader accepts.
    buf[first - 2:first + count * 12 + 4] = bytes(2 + count * 12 + 4)
    return count > 0


def _blank_xmp_gps(buf: bytearray, start: int, end: int) -> bool:
    changed = False
    segment = bytes(buf[start:end])
    for match in XMP_GPS_ATTRIBUTE.finditer(segment):
        value_start, value_end = match.span(1)
        if value_end > value_start:
            buf[start + value_start:start + value_end] = b" " * (value_end - value_start)
            changed = True
    for match in XMP_GPS_ELEMENT.finditer(segment):
        value_start, value_end = match.span(2)
        if value_end > value_start:
            buf[start + value_start:start + value_end] = b" " * (value_end - value_start)
            changed = True
    return changed


# --- Image containers --------------------------------------------------------

def _strip_jpeg(buf: bytearray) -> bool:
    changed = False
    position = 2
    while position + 4 <= len(buf):
        if buf[position] != 0xFF:
            break
        marker = buf[position + 1]
        if marker == 0xFF:  # fill byte
            position += 1
            continue
        if marker in (0xD8, 0x01) or 0xD0 <= marker <= 0xD7:
            position += 2
            continue
        if marker in (0xDA, 0xD9):  # start of scan, end of image: no metadata after
            break
        length = struct.unpack_from(">H", buf, position + 2)[0]
        data, end = position + 4, position + 2 + length
        if end > len(buf):
            break
        if marker == 0xE1:
            if buf[data:data + 6] == b"Exif\x00\x00":
                changed |= _blank_tiff_gps(buf, data + 6, end)
            elif buf[data:data + len(XMP_HEADER)] == XMP_HEADER:
                changed |= _blank_xmp_gps(buf, data, end)
        position = end
    return changed


def _strip_png(buf: bytearray) -> bool:
    changed = False
    position = 8
    while position + 12 <= len(buf):
        length = struct.unpack_from(">I", buf, position)[0]
        kind = bytes(buf[position + 4:position + 8])
        data, end = position + 8, position + 8 + length
        if end + 4 > len(buf):
            break
        touched = False
        if kind == b"eXIf":
            touched = _blank_tiff_gps(buf, data, end)
        elif kind == b"iTXt" and buf[data:data + 18] == b"XML:com.adobe.xmp\x00":
            # Keyword, then compression flag; a compressed packet is left alone.
            if buf[data + 18] == 0:
                touched = _blank_xmp_gps(buf, data, end)
        if touched:
            struct.pack_into(">I", buf, end, zlib.crc32(bytes(buf[position + 4:end])) & 0xFFFFFFFF)
            changed = True
        if kind == b"IEND":
            break
        position = end + 4
    return changed


def _strip_webp(buf: bytearray) -> bool:
    changed = False
    position = 12
    while position + 8 <= len(buf):
        kind = bytes(buf[position:position + 4])
        length = struct.unpack_from("<I", buf, position + 4)[0]
        data, end = position + 8, position + 8 + length
        if end > len(buf):
            break
        if kind == b"EXIF":
            # Some writers keep the JPEG "Exif\0\0" prefix inside the chunk.
            tiff = data + 6 if buf[data:data + 6] == b"Exif\x00\x00" else data
            changed |= _blank_tiff_gps(buf, tiff, end)
        elif kind == b"XMP ":
            changed |= _blank_xmp_gps(buf, data, end)
        position = end + (length & 1)
    return changed


# --- MP4 / QuickTime ---------------------------------------------------------

def _boxes(buf: bytearray, start: int, end: int):
    """(type, payload start, box end) for each box in buf[start:end]."""
    position = start
    while position + 8 <= end:
        size, kind = struct.unpack_from(">I4s", buf, position)
        header = 8
        if size == 1:
            if position + 16 > end:
                return
            size = struct.unpack_from(">Q", buf, position + 8)[0]
            header = 16
        elif size == 0:
            size = end - position
        if size < header or position + size > end:
            return
        yield kind, position + header, position + size
        position += size


def _strip_quicktime_meta(buf: bytearray, start: int, end: int) -> bool:
    """`keys` + `ilst` inside a `meta` box: zero the location items' values."""
    location_indexes = set()
    ilst = None
    for kind, data, box_end in _boxes(buf, start, end):
        if kind == b"keys" and data + 8 <= box_end:
            count = struct.unpack_from(">I", buf, data + 4)[0]
            position = data + 8
            for index in range(1, count + 1):
                if position + 8 > box_end:
                    break
                size = struct.unpack_from(">I", buf, position)[0]
                if size < 8:
                    break
                if LOCATION_KEY_WORD in bytes(buf[position + 8:position + size]).lower():
                    location_indexes.add(index)
                position += size
        elif kind == b"ilst":
            ilst = (data, box_end)

    changed = False
    if ilst and location_indexes:
        for kind, data, box_end in _boxes(buf, *ilst):
            if struct.unpack(">I", kind)[0] in location_indexes:
                for child, child_data, child_end in _boxes(buf, data, box_end):
                    # `data` box: 4 bytes type indicator, 4 bytes locale, value.
                    if child == b"data" and child_data + 8 < child_end:
                        buf[child_data + 8:child_end] = bytes(child_end - child_data - 8)
                        changed = True
    return changed


def _strip_mp4_boxes(buf: bytearray, start: int, end: int) -> bool:
    changed = False
    for kind, data, box_end in _boxes(buf, start, end):
        if kind in (b"\xa9xyz", b"loci"):
            buf[data:box_end] = bytes(box_end - data)
            # The type sits just before the payload (after a 64-bit size, if any).
            type_at = data - 4 if bytes(buf[data - 4:data]) == kind else data - 12
            buf[type_at:type_at + 4] = b"free"
            changed = True
        elif kind == b"meta":
            # MP4's `meta` is a full box: skip version and flags when the next
            # thing is not already a child box header.
            children = data + 4 if bytes(buf[data + 4:data + 8]) not in (b"hdlr", b"keys", b"ilst") else data
            changed |= _strip_quicktime_meta(buf, children, box_end)
            changed |= _strip_mp4_boxes(buf, children, box_end)
        elif kind in MP4_CONTAINERS:
            changed |= _strip_mp4_boxes(buf, data, box_end)
    return changed


def _strip_motion_video(buf: bytearray) -> bool:
    """The video after a motion photo's picture, found by its opening `ftyp` box."""
    found = buf.find(b"ftyp")
    while found != -1:
        start = found - 4
        if start > 0 and 16 <= struct.unpack_from(">I", buf, start)[0] <= 512:
            return _strip_mp4_boxes(buf, start, len(buf))
        found = buf.find(b"ftyp", found + 1)
    return False


def _strip_photo(buf: bytearray) -> bool:
    picture = _strip_jpeg(buf)
    return _strip_motion_video(buf) or picture


def _strip_mp4_file(fileobj) -> bool:
    """Walk the top level by seeking; only `moov` is read into memory."""
    fileobj.seek(0, 2)
    total = fileobj.tell()
    position = 0
    changed = False
    while position + 8 <= total:
        fileobj.seek(position)
        header = fileobj.read(16)
        size, kind = struct.unpack_from(">I4s", header)
        if size == 1:
            size = struct.unpack_from(">Q", header, 8)[0]
        elif size == 0:
            size = total - position
        if size < 8 or position + size > total:
            break
        if kind == b"moov":
            fileobj.seek(position)
            moov = bytearray(fileobj.read(size))
            if _strip_mp4_boxes(moov, 0, len(moov)):
                fileobj.seek(position)
                fileobj.write(bytes(moov))
                changed = True
        position += size
    fileobj.seek(0)
    return changed


# --- Entry point -------------------------------------------------------------

def strip_location(fileobj) -> bool:
    """Blank any location in a readable, writable, seekable file, in place.

    Returns whether anything was changed. The file's length never changes. A
    file whose structure is not recognised is left exactly as it was.
    """
    fileobj.seek(0)
    head = fileobj.read(16)
    fileobj.seek(0)
    if len(head) >= 8 and head[4:8] in (b"ftyp", b"moov", b"mdat", b"wide", b"free", b"skip"):
        return _strip_mp4_file(fileobj)

    if head.startswith(b"\xff\xd8"):
        strip = _strip_photo
    elif head.startswith(b"\x89PNG\r\n\x1a\n"):
        strip = _strip_png
    elif head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        strip = _strip_webp
    else:
        return False

    buf = bytearray(fileobj.read())
    length = len(buf)
    changed = strip(buf)
    if changed:
        assert len(buf) == length
        fileobj.seek(0)
        fileobj.write(bytes(buf))
    fileobj.seek(0)
    return changed
