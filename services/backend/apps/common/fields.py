from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from rest_framework import serializers


COORDINATE_QUANTUM = Decimal("0.0000001")


class CoordinateDecimalField(serializers.DecimalField):
    def __init__(self, *, coordinate_type: str, **kwargs):
        if coordinate_type not in {"latitude", "longitude"}:
            raise ValueError("coordinate_type must be latitude or longitude.")

        self.coordinate_type = coordinate_type
        kwargs.setdefault("max_digits", 9 if coordinate_type == "latitude" else 10)
        kwargs.setdefault("decimal_places", 7)
        kwargs.setdefault("min_value", Decimal("-90") if coordinate_type == "latitude" else Decimal("-180"))
        kwargs.setdefault("max_value", Decimal("90") if coordinate_type == "latitude" else Decimal("180"))
        super().__init__(**kwargs)

    def to_internal_value(self, data):
        if data is None or data == "":
            return super().to_internal_value(data)

        try:
            value = Decimal(str(data).strip())
        except (InvalidOperation, TypeError, ValueError):
            self.fail("invalid")

        if not value.is_finite():
            self.fail("invalid")

        value = value.quantize(COORDINATE_QUANTUM, rounding=ROUND_HALF_UP)
        return super().to_internal_value(str(value))
