"""Five tiny, intentionally incorrect programs for code review.

Run python3 review.py camera first. Choose camera, motion, tracks, drift
or audit. Run with --check to test a repair of that one function.
The examples are synthetic. Keep this exercise separate from the core lab.
"""
import argparse
from math import isclose


# Edit only the function you are studying.
def resized_x(u, c, f, z, r):
    u2 = (u + .5) / r - .5
    c2 = c / r
    f2 = f / r
    return (u2 - c2) * z / f2


def moving(flow, dt, speed, z):
    travel = speed * 0.1
    pred = -500 * travel / z
    error = abs(flow - pred)
    return error > 4 + 1e-9


def choose(target, positions):
    def distance(x):
        return abs(x - target)
    return min(positions,
               key=distance)


def scores(n, w, block):
    total = 0
    for i in range(n):
        left = i - i % block
        low = max(i-w+1, left)
        total += i - low + 1
    return total


def online(raw, k, fixes):
    (a, x), (b, y) = fixes
    s = (k - a) / (b - a)
    offset = x + s * (y - x)
    return raw - offset


# Freeze these controls before editing the functions above.
NAMES = ("camera", "motion", "tracks", "drift", "audit")
LABELS = {
    "camera": "u px, c px, f px, Z m, factor -> X m",
    "motion": "flow px, seconds, speed m/s, Z m -> moving?",
    "tracks": "target mm, unordered candidates mm -> chosen mm or None",
    "drift": "tokens, window, block size -> score count",
    "audit": "raw mm, frame, two (frame, error mm) fixes -> position mm",
}


def trials(key):
    if key == "camera":
        return [(370, 320, 500, 2, r) for r in (1, 2, 4)]
    if key == "motion":
        return [(-2*j, j/10, .08, 2) for j in (1, 3, 4)]
    if key == "tracks":
        return [(0, v) for v in [(-4, 10), (-6, 6), (6, -6), (7, -8)]]
    if key == "drift":
        return [(n, 3, 4) for n in (4, 5, 9)]
    return [(500, k, ((10, 20), (20, v))) for k, v in [(10, 40), (15, 40), (15, 0), (20, 40)]]


def challenges(key):
    # Extra input-output pairs for regression after a repair. Keep this section
    # folded during the first review. Add a test that exercises a different case.
    return {
        "camera": [
            ((400, 320, 400, 3, 1), .6, "Unchanged resolution"),
            ((400, 320, 400, 3, 2), .6, "Same ray after resizing"),
            ((282, 322, 800, 2, 4), -.1, "Point on the left"),
            ((160, 160, 250, 1, 5), 0., "Optical axis"),
        ],
        "motion": [
            ((-4, .1, .16, 2), False, "One camera interval"),
            ((-12, .3, .16, 2), False, "Use the actual timestamps"),
            ((-16, .3, .16, 2), False, "Tie at the threshold"),
            ((-17, .3, .16, 2), True, "Negative residual"),
            ((1, .2, .16, 4), True, "Positive residual"),
        ],
        "tracks": [
            ((5, (8, 15)), 8, "Clear winner"),
            ((5, (2, 8)), None, "Equal distances"),
            ((5, (10, 2)), None, "Margin exactly two"),
            ((5, (1, 8)), None, "Margin less than two"),
            ((5, (16, 0)), 0, "A zero position is valid"),
        ],
        "drift": [
            ((3, 3, 4), 6, "One block"),
            ((6, 2, 3), 11, "Reuse across blocks"),
            ((4, 8, 1), 10, "Saturated window"),
            ((9, 1, 4), 9, "Self only"),
            ((10, 5, 2), 40, "Several block boundaries"),
        ],
        "audit": [
            ((90, 2, ((2, 7), (7, -1))), 83, "First correction applies now"),
            ((90, 5, ((2, 7), (7, -1))), 83, "Do not consult a later update"),
            ((90, 5, ((2, 7), (7, 33))), 83, "An identical observed prefix"),
            ((90, 7, ((2, 7), (7, -1))), 91, "Use a reading at its own timestamp"),
        ],
    }[key]


def run(key, check=False):
    func = dict(zip(NAMES, [resized_x, moving, choose, scores, online]))[key]
    print(key, LABELS[key])
    if not check:
        for i, args in enumerate(trials(key), 1):
            value = func(*args)
            print(f"{key[0].upper()}{i}  {args}  ->  {value}")
        return True
    failed = 0
    for args, expected, hint in challenges(key):
        actual = func(*args)
        if isinstance(expected, float):
            good = type(actual) in (float, int) and isclose(actual, expected, abs_tol=1e-10)
        elif key == "motion" or expected is None:
            good = actual is expected
        else:
            good = type(actual) is int and actual == expected
        if not good:
            print("Revisit", hint, args, "gave", repr(actual))
            failed += 1
    if not failed:
        print("PASS", key, "supplied checks. Now test an original input.")
    return not failed


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("lesson", choices=NAMES, nargs="?")
    parser.add_argument("--check", action="store_true", help="check one repair")
    args = parser.parse_args()
    if args.check and args.lesson is None:
        parser.error("Name one lesson for --check.")
    results = [run(name, args.check) for name in ([args.lesson] if args.lesson else NAMES)]
    raise SystemExit(0 if all(results) else 1)
