"""Resolves a dashboard date-range preset (or custom start/end) into a concrete
UTC window plus the equivalent "previous period" window used for comparison.

Pure and framework-free (no DB, no FastAPI) so it's independently unit-testable.
All bounds are UTC, half-open: `start` inclusive, `end` exclusive.
"""

from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from enum import StrEnum

from app.core.exceptions import ValidationAppError


class DateRangePreset(StrEnum):
    TODAY = "today"
    LAST_7_DAYS = "last_7_days"
    LAST_30_DAYS = "last_30_days"
    THIS_MONTH = "this_month"
    LAST_MONTH = "last_month"
    THIS_QUARTER = "this_quarter"
    THIS_YEAR = "this_year"
    CUSTOM = "custom"


@dataclass(frozen=True)
class DateRange:
    start: datetime
    end: datetime
    previous_start: datetime
    previous_end: datetime


def _midnight_utc(d: date) -> datetime:
    return datetime(d.year, d.month, d.day, tzinfo=timezone.utc)


def _first_of_month(d: date) -> date:
    return d.replace(day=1)


def _add_months(d: date, months: int) -> date:
    month_index = d.month - 1 + months
    year = d.year + month_index // 12
    month = month_index % 12 + 1
    return date(year, month, 1)


def resolve_date_range(
    preset: DateRangePreset,
    start_date: date | None = None,
    end_date: date | None = None,
) -> DateRange:
    now = datetime.now(timezone.utc)
    today = now.date()

    if preset == DateRangePreset.CUSTOM:
        if start_date is None or end_date is None:
            raise ValidationAppError("Custom date range requires both start_date and end_date")
        if start_date > end_date:
            raise ValidationAppError("start_date must not be after end_date")
        start = _midnight_utc(start_date)
        end = _midnight_utc(end_date) + timedelta(days=1)
        duration = end - start
        return DateRange(start=start, end=end, previous_start=start - duration, previous_end=start)

    if preset == DateRangePreset.TODAY:
        start = _midnight_utc(today)
        end = start + timedelta(days=1)
        duration = end - start
        return DateRange(start=start, end=end, previous_start=start - duration, previous_end=start)

    if preset == DateRangePreset.LAST_7_DAYS:
        start = _midnight_utc(today - timedelta(days=6))
        end = _midnight_utc(today) + timedelta(days=1)
        duration = end - start
        return DateRange(start=start, end=end, previous_start=start - duration, previous_end=start)

    if preset == DateRangePreset.LAST_30_DAYS:
        start = _midnight_utc(today - timedelta(days=29))
        end = _midnight_utc(today) + timedelta(days=1)
        duration = end - start
        return DateRange(start=start, end=end, previous_start=start - duration, previous_end=start)

    if preset == DateRangePreset.THIS_MONTH:
        month_start = _first_of_month(today)
        start = _midnight_utc(month_start)
        end = _midnight_utc(today) + timedelta(days=1)
        elapsed_days = (today - month_start).days + 1

        prev_month_start = _add_months(month_start, -1)
        prev_month_end_exclusive = month_start
        prev_month_length = (prev_month_end_exclusive - prev_month_start).days
        clamped_days = min(elapsed_days, prev_month_length)
        previous_start = _midnight_utc(prev_month_start)
        previous_end = previous_start + timedelta(days=clamped_days)
        return DateRange(start=start, end=end, previous_start=previous_start, previous_end=previous_end)

    if preset == DateRangePreset.LAST_MONTH:
        this_month_start = _first_of_month(today)
        last_month_start = _add_months(this_month_start, -1)
        start = _midnight_utc(last_month_start)
        end = _midnight_utc(this_month_start)

        two_months_ago_start = _add_months(this_month_start, -2)
        previous_start = _midnight_utc(two_months_ago_start)
        previous_end = start
        return DateRange(start=start, end=end, previous_start=previous_start, previous_end=previous_end)

    if preset == DateRangePreset.THIS_QUARTER:
        quarter_month = ((today.month - 1) // 3) * 3 + 1
        quarter_start = date(today.year, quarter_month, 1)
        start = _midnight_utc(quarter_start)
        end = _midnight_utc(today) + timedelta(days=1)
        duration = end - start
        return DateRange(start=start, end=end, previous_start=start - duration, previous_end=start)

    if preset == DateRangePreset.THIS_YEAR:
        year_start = date(today.year, 1, 1)
        start = _midnight_utc(year_start)
        end = _midnight_utc(today) + timedelta(days=1)
        duration = end - start
        return DateRange(start=start, end=end, previous_start=start - duration, previous_end=start)

    raise ValidationAppError(f"Unsupported date range preset: {preset}")
