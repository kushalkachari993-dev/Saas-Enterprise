import re


PHONE_PATTERN = re.compile(r"^[6-9][0-9]{9}$")


def validate_phone_10(value: str | None) -> str | None:
    if value is None or value == "":
        return None
    if not PHONE_PATTERN.fullmatch(value):
        raise ValueError("Phone number must be a valid 10 digit number")
    return value
