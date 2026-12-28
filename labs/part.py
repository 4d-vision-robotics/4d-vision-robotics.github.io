"""Follow one part through five decisions. Synthetic measurements only.

Run as supplied with Python 3.9+. No files or network access required.

    python3 part.py
    python3 part.py --delay-50 1 --delay-52 1
    python3 part.py --delay-50 3 --delay-52 0
    python3 part.py --delay-50 3 --delay-52 0 --shift-52 20
    python3 part.py --test

Units are mm, pixels and 100 ms frame periods. The first four examples use
the fixed inputs of the web questions. The last trial compares two delivery
rules on a longer trace. Try to predict where they disagree before running.
"""
from argparse import ArgumentParser
from typing import NamedTuple


def first_four():
    scale = 2000 / 500
    camera_x = (355 - 320) * scale
    x20 = 80 + camera_x
    static_flow = -40 / scale
    observed_flow = 360 - 355
    residual = observed_flow - static_flow
    x30 = x20 + residual * scale

    # This is a subset of the readings. The last successful report is frame 30.
    candidates = [304, 400]
    rate = (x30 - x20) / ((30 - 20) / 10)
    forecast = x30 + rate * ((50 - 30) / 10)
    hold_pick = min(candidates, key=lambda x: abs(x - x30))
    extrapolated_pick = min(candidates, key=lambda x: abs(x - forecast))

    # The tag now determines identity independently. Use a separate marker.
    offset40 = 6 * 40 + (380 - 320) * scale - 400
    raw50 = 6 * 50 + (370 - 320) * scale
    return [(camera_x, x20), (static_flow, residual, x30),
            (rate, hold_pick, extrapolated_pick), (offset40, raw50, raw50 - offset40)]


class Update(NamedTuple):
    capture: int
    arrival: int
    correction: int


def consume(updates, frame, newest=True):
    """One decision at the start of frame. Tied arrivals use later capture."""
    available = [u for u in updates if u.arrival <= frame]
    if not available:
        return None
    if newest:
        return max(available, key=lambda u: u.capture)
    return max(available, key=lambda u: (u.arrival, u.capture))


def trial(delay50, delay52, newest=True, shift52=0):
    if type(shift52) is not int or abs(shift52) > 24:
        raise ValueError("Choose an integer shift between -24 and 24 mm.")
    if any(type(v) is not int or not 0 <= v <= 5 for v in (delay50, delay52)):
        raise ValueError("Choose integer delays from zero to five frames.")
    updates = [Update(40, 40, 80), Update(50, 50 + delay50, 100),
               Update(52, 52 + delay52, 104 + shift52)]
    result = []
    for k in range(50, 58):
        u = consume(updates, k, newest)
        # Keep the evaluation signal out of the selection rule.
        raw_error = 2 * k
        result.append((k, u.capture, u.arrival, u.correction, raw_error - u.correction))
    return result


def peaks(rows):
    """Peak absolute error over the worksheet, later and complete periods."""
    return tuple(max(abs(e) for k, _, _, _, e in rows if first <= k <= last)
                 for first, last in [(50, 52), (53, 57), (50, 57)])


def check():
    assert first_four() == [(140, 220), (-10, 15, 280), (60, 304, 400), (80, 500, 420)]
    assert consume([Update(3, 4, 2)], 3) is None
    assert [r[-1] for r in trial(0, 0)[:3]] == [0, 2, 0]
    assert [r[-1] for r in trial(1, 1)[:3]] == [20, 2, 4]
    assert trial(2, 0) == trial(2, 0, False)
    assert trial(3, 0)[3][1:] == (52, 52, 104, 2)
    assert trial(3, 0, False)[3][1:] == (50, 53, 100, 6)
    assert peaks(trial(3, 0)) == (22, 10, 22)
    assert peaks(trial(3, 0, False)) == (22, 14, 22)
    assert peaks(trial(3, 0, True, 20)) == (22, 18, 22)
    assert peaks(trial(3, 0, False, 20)) == (22, 14, 22)
    for a in range(6):
        for b in range(6):
            samples = trial(a, b)
            assert all(u <= t <= k for k, u, t, _, _ in samples)
            assert all(x[1] <= y[1] for x, y in zip(samples, samples[1:]))
    print("PASS five decisions, tied arrivals and out-of-order updates")


if __name__ == "__main__":
    p = ArgumentParser(description=__doc__)
    p.add_argument("--delay-50", type=int, default=0, choices=range(6))
    p.add_argument("--delay-52", type=int, default=0, choices=range(6))
    p.add_argument("--shift-52", type=int, default=0,
                   help="Add a measurement error in mm to the correction captured at 52.")
    p.add_argument("--test", action="store_true")
    a = p.parse_args()
    if abs(a.shift_52) > 24:
        p.error("Set --shift-52 between -24 and 24 mm.")
    if a.test:
        check()
    else:
        labels = ["Camera X and base X (mm)", "Static shift, residual (px), base X (mm)",
                  "Rate (mm/s), hold and forecast selections (mm)",
                  "Offset, raw X and reported X (mm)"]
        for i, (name, row) in enumerate(zip(labels, first_four()), 1):
            print(i, name, *row)
        for policy in (True, False):
            data = trial(a.delay_50, a.delay_52, policy, a.shift_52)
            print("5", "Newest capture" if policy else "Last arrival")
            print("decision | capture | arrival | correction mm | signed error mm")
            for row in data:
                print(*row, sep=" | ")
            for interval, peak in zip(("50 to 52", "53 to 57", "50 to 57"), peaks(data)):
                print("Peak over frames", interval, "(mm)", peak)
