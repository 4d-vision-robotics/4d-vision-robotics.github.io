"""Paired experiments for the five core labs. Python 3.9+.

python3 relations.py tracks              # intentionally flawed demonstration
python3 relations.py tracks --mine       # runs your own adjacent tracks.py
python3 relations.py --test              # check demonstration controls
Use --mine only with your own trusted copy of a course lab.
"""
# Each factory returns two argument tuples, a required output change,
# and the component shown in the lecture. Metric coordinates use mm in
# this report, even where the function under test uses m.


def pair_camera(mode, j):
    d = j - 4
    shifts = (3*d, -d) if mode == 0 else (d, 3*d)
    a = [(.1, 370), (.3, 470)]
    b = [(s, u + du) for (s, u), du in zip(a, shifts)]
    return (a,), (b,), (0 if mode == 0 else 10*d,), 0


def demo_camera(mode, samples):
    # Defect: one vote per implied focal length regardless of leverage.
    values = [(u-320)/s for s, u in samples if s]
    return sum(values)/len(values)


def pair_motion(mode, j):
    # One affected moving site and three fixed controls (tie, miss, gap).
    tail = [(False, 4, 0), (True, 1, 0), (False, None, 3)]
    if mode == 0:
        a, b = (j, 0), (-j, 0)
    else:
        a, b = (3, -3), (3+j, -3+j)
    return ([(True, *a)]+tail, 4), ([(True, *b)]+tail, 4), (0,)*5, 0


def demo_motion(mode, rows, threshold):
    counts = [0]*5
    for moving, x, y in rows:
        if x is None or y is None:
            counts[4] += 1
            continue
        # Two defects: signed residual or distance between magnitudes.
        error = x-y if mode == 0 else abs(abs(x)-abs(y))
        alarm = error > threshold
        counts[(0 if moving else 1) if alarm else (3 if moving else 2)] += 1
    return tuple(counts)


def pair_tracks(mode, j):
    history = [(0., -.8), (.25, -.6), (.6, -.32)]
    if mode == 0:
        v = (j-4)/10
        changed = [(t, x + v*(t-.6)) for t, x in history]
        return (history, 1.4), (changed, 1.4), (800*v,), 0
    scale = j+1
    return (history, 1.4), ([(t*scale, x) for t, x in history], 1.4*scale), (0,), 0


def demo_tracks(mode, history, t):
    (a, x), (b, y) = history[-2:]
    # Defects: one displacement per query, or a hard-coded sampling interval.
    return y+(y-x)*(1 if mode == 0 else (t-b)/.35)


def pair_drift(mode, j):
    if mode == 0:
        w = j+1
        return (6, w), (6, w+1), (max(6-w, 0),), 0
    n = j+1
    return (n, 4), (n+1, 4), (min(n+1, 4),), 0


def demo_drift(mode, n, w):
    # Defect: budget a full rectangular window even at start-up.
    return n*w


def pair_audit(mode, j):
    from collections import namedtuple
    Reading = namedtuple("Reading", "k center table_u block_u z")
    d = j-4
    a = [Reading(k, 0., 420 if k in (0, 2, 5) else None,
                 None if k == 2 else 345+5*k, 2.) for k in range(6)]
    if mode == 0:
        b = [row._replace(center=row.k*d/1000) for row in a]
        return (a, .4), (b, .4), (0, d, None, d, 2*d, 0), 3
    return (a, .4), (a.copy(), .4+d/1000), (d, d, None, d, d, d), 3


def demo_audit(mode, observations, survey):
    output = []
    for row in observations:
        # Defects: update only when the block is visible, or assume a fixed survey.
        if row.table_u is not None and (mode or row.block_u is not None):
            reference = .4 if mode else survey
            offset = reference - row.center - (row.table_u-320)*row.z/500
        if row.block_u is None:
            output.append(None)
        else:
            output.append(row.center + (row.block_u-320)*row.z/500 + offset)
    return output


def compare_pair(factory, candidate, mode, j, factor):
    """Compare B minus A. Preserve missingness and test every component."""
    from math import isfinite, isclose
    if mode not in (0, 1) or not isinstance(j, int) or not 0 <= j <= 8:
        raise ValueError("Expected mode 0 or 1 and index 0 through 8")
    a, b, want, focus = factory(mode, j)

    def read(args):
        value = candidate(*args)
        data = value if isinstance(value, (tuple, list)) else (value,)
        if len(data) != len(want):
            raise ValueError("Keep all components of the output")
        out = []
        for observed, target in zip(data, want):
            if observed is None and target is None:
                out.append(None)
            elif (observed is None or target is None or type(observed) not in (float, int)
                  or not isfinite(observed)):
                raise ValueError("Preserve missing positions and finite numeric reports")
            else:
                out.append(factor*observed)
        return tuple(out)

    left = read(a)
    right = read(b)
    seen = tuple(None if x is None else y-x for x, y in zip(left, right))
    ok = all(y is None or isclose(x, y, abs_tol=1e-7, rel_tol=0)
             for x, y in zip(seen, want))
    return dict(left=left, right=right, want=want, seen=seen, focus=focus, ok=ok)


def paired_report(factory, demo, factor, candidate=None, verbose=True):
    """Run both interventions on 9 inputs each. Return the failures for inspection."""
    failures = []
    def show(values):
        return " ".join("gap" if v is None else f"{v:.6f}".rstrip("0").rstrip(".")
                        if abs(v) > 1e-8 else "0" for v in values)
    for mode in range(2):
        fn = candidate if candidate is not None else lambda *args: demo(mode, *args)
        for j in range(9):
            row = compare_pair(factory, fn, mode, j, factor)
            code = "AB"[mode]+str(j)
            if verbose:
                print(code, "holds" if row["ok"] else "differs",
                      "| left", show(row["left"]), "| right", show(row["right"]),
                      "| change", show(row["seen"]), "| required", show(row["want"]))
            if not row["ok"]:
                failures.append(code)
    if verbose:
        print("Disagreements", len(failures), "of 18", " ".join(failures))
    return failures


TASKS = {
    "camera": ("estimate_focal", pair_camera, demo_camera, 1, "px"),
    "motion": ("score", pair_motion, demo_motion, 1, "TP FP TN FN ignored"),
    "tracks": ("predict", pair_tracks, demo_tracks, 1000, "mm"),
    "drift": ("comparisons", pair_drift, demo_drift, 1, "scores"),
    "audit": ("corrected", pair_audit, demo_audit, 1000, "mm at frames 0 to 5"),
}


def main():
    from argparse import ArgumentParser
    from pathlib import Path
    from runpy import run_path
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("lab", nargs="?", choices=TASKS)
    opts = parser.add_mutually_exclusive_group()
    opts.add_argument("--mine", action="store_true", help="run your adjacent course file")
    opts.add_argument("--test", action="store_true", help="verify demonstration controls")
    args = parser.parse_args()
    if args.mine and not args.lab:
        parser.error("Choose one core lab when using --mine.")
    passed = True
    controls = {"camera": 8, "motion": 10, "tracks": 16, "drift": 11, "audit": 16}
    for key in ([args.lab] if args.lab else TASKS):
        name, factory, demo, factor, unit = TASKS[key]
        print(key, name, unit, "your function" if args.mine else "deliberately flawed demonstration")
        candidate = None
        if args.mine:
            path = Path(__file__).with_name(key+".py")
            if not path.is_file():
                parser.error("Place relations.py beside your own "+key+".py.")
            candidate = run_path(str(path)).get(name)
            if not callable(candidate):
                parser.error("Missing function "+name)
        try:
            failures = paired_report(factory, demo, factor, candidate, verbose=not args.test)
        except NotImplementedError:
            parser.error("Finish "+name+" in "+key+".py before --mine.")
        except (TypeError, ValueError, ArithmeticError) as error:
            parser.error(str(error))
        if args.test and len(failures) != controls[key]:
            raise AssertionError((key, failures))
        if args.mine and failures:
            passed = False
    if args.test:
        print("PASS paired controls")
    if not passed:
        raise SystemExit(1)
    if args.mine:
        print("Relations hold. Check an absolute example separately.")


if __name__ == "__main__":
    main()
