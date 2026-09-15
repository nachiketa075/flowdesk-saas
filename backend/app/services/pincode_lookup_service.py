"""India-wide PIN code -> locality/city/state lookup.

Wraps the free, public India Post-compatible lookup at api.postalpincode.in
(no API key). Isolated behind this module so the upstream can be swapped
later without touching the router or any caller.

Reliability note: api.postalpincode.in is a free community-run service with
no uptime guarantee. Failures are treated as "temporarily unavailable", never
as a hard error -- callers must be able to fall back to manual entry.
"""

from dataclasses import dataclass

import httpx

PINCODE_LOOKUP_URL = "https://api.postalpincode.in/pincode/{code}"
REQUEST_TIMEOUT_SECONDS = 4.0


@dataclass(frozen=True)
class PincodeMatch:
    post_office: str
    city: str
    state: str
    country: str
    postal_code: str


@dataclass(frozen=True)
class PincodeLookupResult:
    available: bool
    matches: list[PincodeMatch]


def lookup_pincode(code: str) -> PincodeLookupResult:
    try:
        response = httpx.get(PINCODE_LOOKUP_URL.format(code=code), timeout=REQUEST_TIMEOUT_SECONDS)
        response.raise_for_status()
        payload = response.json()
    except (httpx.HTTPError, ValueError):
        return PincodeLookupResult(available=False, matches=[])

    if not isinstance(payload, list) or not payload:
        return PincodeLookupResult(available=False, matches=[])

    envelope = payload[0]
    if envelope.get("Status") != "Success" or not envelope.get("PostOffice"):
        # A well-formed "no matching PIN code" response from a reachable service.
        return PincodeLookupResult(available=True, matches=[])

    matches = [
        PincodeMatch(
            post_office=office.get("Name") or "",
            city=office.get("District") or "",
            state=office.get("State") or "",
            country="India",
            postal_code=code,
        )
        for office in envelope["PostOffice"]
    ]
    return PincodeLookupResult(available=True, matches=matches)
