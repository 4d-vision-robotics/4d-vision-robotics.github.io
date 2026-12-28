"""From anonymous sensor records to a scored trajectory.

Keep camera, motion, tracks, drift and audit .py files beside this script.
No dependencies. Run with Python 3.9 or newer. Try --help and --test first.
"""
import argparse
from math import isclose
from pathlib import Path
import sys


def load_labs():
    # Resolve our five adjacent scripts even during an isolated (-I) run.
    folder = Path(__file__).resolve().parent
    names = ("camera", "motion", "tracks", "drift", "audit")
    missing = [n+".py" for n in names if not (folder/(n+".py")).is_file()]
    if missing:
        raise SystemExit("Extract the complete lab folder first. Missing " + ", ".join(missing))
    sys.path.insert(0, str(folder))
    try:
        import camera, motion, tracks, drift, audit
        modules = camera, motion, tracks, drift, audit
        for name, module in zip(names, modules):
            if Path(module.__file__).resolve() != folder/(name+".py"):
                raise ImportError("Load pipeline.py in a fresh Python process.")
        return modules
    finally:
        sys.path.pop(0)


camera, motion, tracks, drift, audit = load_labs()


def records(period, gap):
    """Return (marker frame, sorted anonymous pixels). The evaluator runs later."""
    if not (1 <= period <= 50 and 0 <= gap <= 20):
        raise ValueError("Use period 1..50 and gap 0..20.")
    stream = []
    for k in range(101):
        frame = audit.Frame(k, .006*k, 420-k if k % period == 0 else None, None, 2.)
        pixels = () if 40 <= k < 40+gap else tuple(sorted((345+.5*k, 496.5-2.5*k)))
        stream.append((frame, pixels))
    return stream


def estimate(stream, space, predictor, joined):
    """Only sensor data and calibration enter this function. Positions in m."""
    if not joined and (predictor == "velocity" or space == "anchor"):
        raise ValueError("Use --joined after completing the five core functions.")
    if space not in ("camera", "pose", "anchor") or predictor not in ("hold", "velocity"):
        raise ValueError("Check the matching space and predictor.")
    focal = 500.
    if joined:
        # Separate clean calibration. All five labs assume the same optics.
        board = [(-.4,120.), (-.2,220.), (0.,320.), (.1,370.), (.3,470.)]
        focal = camera.estimate_focal(board)
        if not isclose(focal, 500., abs_tol=1e-9, rel_tol=0):
            raise ValueError("Check camera.estimate_focal on the noise-free board.")
    columns = []
    for rank in (0, 1):
        frames = [f._replace(block_u=u[rank] if u else None) for f, u in stream]
        if space == "anchor":
            columns.append(audit.corrected(frames, .4))
            continue
        positions = []
        for f in frames:
            x = None
            if f.block_u is not None:
                ray = camera.lift((f.block_u, 240.), f.z, focal)
                origin = (f.center if space == "pose" else 0., 0., 0.)
                x = camera.world(ray, origin, 0.)[0]
            positions.append(x)
        columns.append(positions)

    candidates = []
    for i, (f, u) in enumerate(stream):
        xs = [col[i] for col in columns]
        if u:
            if None in xs or not xs[0] < xs[1]:
                raise ValueError(f"Check coordinate conversion at frame {f.k}.")
        elif xs != [None, None]:
            raise ValueError("Preserve gaps in both columns.")
        candidates.append((f.k/10, xs if u else []))
    picked = (tracks.track(candidates, tracks.predict) if predictor == "velocity"
              else tracks.track(candidates))
    ranks, selected = [], []
    for (f, u), (_, xs), x in zip(stream, candidates, picked):
        rank = xs.index(x) if xs else None
        ranks.append(rank)
        selected.append(f._replace(block_u=u[rank] if u else None))
    methods = dict(camera=audit.baseline(selected, False), pose=audit.baseline(selected, True))
    if joined:
        methods["anchor"] = audit.corrected(selected, .4)
    # Changing the matching space cannot change how a selected pixel lifts.
    for a, b in zip(methods[space], picked):
        if (a is None) != (b is None) or a is not None and not isclose(a,b,abs_tol=1e-10):
            raise ValueError("The matcher and the final lift disagree.")
    return selected, ranks, methods


def motion_windows(selected, truth, wrong, threshold):
    """Intervals between successive marker reads, in px per frame.

    The classification target is NET displacement of the intended object.
    Bad target matches are counted and flagged, so this scores the whole pipeline.
    """
    fixes = [f for f in selected if f.table_u is not None]
    windows = []
    for a,b in zip(fixes, fixes[1:]):
        i,j = a.k,b.k
        for source in ("table", "query"):
            is_query = source == "query"
            u,v = (a.block_u,b.block_u) if is_query else (a.table_u,b.table_u)
            obs = pred = None
            if u is not None and v is not None:
                x = audit.lift(u, a.z)
                obs = (v-u)/(j-i)
                value = motion.shift(x, a.z, 0., b.center-a.center)
                pred = None if value is None else value/(j-i)
            dynamic = is_query and truth[i] != truth[j]
            guess = motion.classify(obs, pred, threshold)
            suspect = is_query and guess is not None and (wrong[i] or wrong[j])
            windows.append((i,j,source,dynamic,obs,pred,guess,suspect))
    return windows


def run(period=20, gap=10, space="pose", predictor="hold", world="pass",
        threshold=1., joined=False):
    if world not in ("pass","bounce") or not 0 <= threshold <= 2.5:
        raise ValueError("Use pass or bounce and a threshold in [0,2.5].")
    stream = records(period, gap)
    selected, ranks, methods = estimate(stream, space, predictor, joined)

    # Start evaluation only after decisions are frozen.
    truth, wrong, components = [], [], []
    post = [0.] + [after for k,before,after in drift.route(period=period)]
    for k, rank in enumerate(ranks):
        pair = sorted((100+6*k, 706-6*k))   # integer mm
        label = int(world == "pass" and k > 50)
        truth.append(pair[label]/1000)
        wrong.append(rank is not None and rank != label)
        if rank is None:
            components.append(None)
            continue
        identity = pair[rank] - pair[label]
        offset = dict(camera=-4*k, pose=2*k, anchor=post[k])[space]
        error = 1000*(methods[space][k]-truth[k])
        if not isclose(identity+offset, error, abs_tol=1e-7):
            raise ValueError(f"Signed error identity failed at {k}. Check your marker update.")
        components.append((identity, int(offset), int(round(error))))
    windows = motion_windows(selected, truth, wrong, threshold)
    summary = audit.evaluate(methods[space], truth)
    mae, coverage = tracks.metrics(methods[space], truth)
    if not (isclose(summary[0],mae) and coverage == summary[2]):
        raise ValueError("The two trajectory metrics disagree.")
    counts = costs = None
    if joined:
        counts = motion.score([w[3:6] for w in windows], threshold)
        n = len(components)-components.count(None)
        costs = drift.comparisons(n,2), drift.comparisons(n,n)
    return dict(selected=selected, ranks=ranks, methods=methods, truth=truth,
                components=components, wrong=wrong, windows=windows,
                summary=summary, counts=counts, costs=costs)


def return_scan(gap, predictor):
    """Association decisions at the first return, evaluated in the pass world."""
    if not 11 <= gap <= 20:
        raise ValueError("Use --gap 11..20 so return comes after the crossing.")
    b = 40 + gap
    trials = []
    for p in range(1, 51):
        r = run(p, gap, "anchor", predictor, "pass", 1., True)
        positions = r["methods"]["anchor"]
        history = [(k/10,positions[k]) for k in (38,39)]
        # Evaluation-only intervention. Replace the two stored identities after
        # running the entire causal estimator, preserving the post-update offsets.
        forced = [(k/10, positions[k] - r["components"][k][0]/1000) for k in (38,39)]
        pivot = (.403 + r["components"][b][1]/1000)
        def margin(h):
            target = tracks.predict(h,b/10) if predictor == "velocity" else h[-1][1]
            return round(1000*(target-pivot))
        factual = margin(history)
        if (factual > 0) != (r["ranks"][b] == 1):
            raise ValueError("Does the predictor use only the last two valid samples?")
        trials.append((p, *(round(1000*x) for t,x in history),
                       any(r["wrong"][:40]), factual, margin(forced)))
    return trials


def show_scan(gap, predictor):
    trials = return_scan(gap, predictor)
    print(f"Anchor matching in Pass. First return {40+gap}. Positive margin selects right.")
    print("P   x38   x39   prior ID error   actual mm   forced-history mm")
    for p,x,y,bad,a,c in trials:
        print(f"{p:2}  {x:3}   {y:3}   {str(bad):5}             {a:+5}       {c:+5}")
    print("Right at return",sum(t[-2]>0 for t in trials),"of 50")
    print("Prior errors at periods",*(t[0] for t in trials if t[3]))
    print("Changed branch at periods",*(t[0] for t in trials if (t[-2]>0)!=(t[-1]>0)))


def check(joined):
    a = run(joined=joined)
    b = run(world="bounce",joined=joined)
    c = run(space="camera",joined=joined)
    assert all(a[name] == b[name] for name in ("selected","methods","ranks"))
    assert a["truth"] != b["truth"] and sum(a["wrong"]) == 50 and not any(b["wrong"])
    assert a["components"][51] == (-6,102,96)
    assert a["components"][100] == (-594,200,-394)
    assert a["components"][40] is None and a["selected"][40].table_u == 380
    assert not any(c["wrong"]) and c["components"][100] == (0,-400,-400)
    assert len(a["windows"]) == 10
    if joined:
        d = run(space="anchor",predictor="velocity",period=1,joined=True)
        assert d["summary"][1] < 1e-9 and not any(d["wrong"])
        assert a["costs"] == (181,4186)
        assert a["counts"] == (1,0,5,2,2)
    print("PASS pipeline", "joined" if joined else "baseline")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--space", choices=["camera","pose","anchor"], default="pose")
    p.add_argument("--model", choices=["hold","velocity"], default="hold")
    p.add_argument("--world", choices=["pass","bounce"], default="pass")
    p.add_argument("--gap", type=int, default=10)
    p.add_argument("--period", type=int, default=20)
    p.add_argument("--threshold", type=float, default=1.)
    p.add_argument("--frame", type=int, default=51)
    p.add_argument("--joined", action="store_true", help="use your five completed lab files")
    p.add_argument("--scan", action="store_true",
                   help="scan all marker periods in Pass. Use --joined --space anchor --gap 11")
    p.add_argument("--test", action="store_true")
    p.add_argument("--export", metavar="NEW.csv")
    args = p.parse_args()
    try:
        if args.scan:
            if not args.joined or args.space!="anchor" or args.world!="pass" or args.export or args.test:
                p.error("For a scan use --joined --space anchor --world pass without --test or --export.")
            show_scan(args.gap, args.model)
            return
        if args.test:
            check(args.joined)
            return
        k = args.frame
        if not 0 <= k <= 100:
            p.error("Use frame 0..100.")
        r = run(args.period,args.gap,args.space,args.model,args.world,args.threshold,args.joined)
        print(args.space,args.model,args.world,"period",args.period,"gap",args.gap,
              "threshold",args.threshold)
        print("frame", k, "rank", r["ranks"][k], "(identity, frame, total) mm",r["components"][k])
        print("wrong IDs", sum(r["wrong"]), "of",101-args.gap,"visible")
        for name, x in r["methods"].items():
            mae,peak,cov,speed = audit.evaluate(x,r["truth"])
            print(f"{name:6} MAE {1000*mae:.3f} mm  peak {1000*peak:.3f} mm  "
                  f"coverage {cov:.4f}  endpoint speed {speed*1000:.1f} mm/s")
        print("interval   site    net motion   residual (px/frame)   call   wrong endpoint")
        for i,j,source,dyn,obs,pred,guess,bad in r["windows"]:
            residual = "missing" if guess is None else f"{obs-pred:+.3f}"
            print(f"{i:3}-{j:3}    {source:6}  {str(dyn):5}        {residual:8}       "
                  f"{str(guess):5}  {'yes' if bad else '–'}")
        if args.joined:
            print("TP FP TN FN ignored", *r["counts"])
            print("hypothetical scores, local and full", *r["costs"])
        if args.export:
            audit.export_run(args.export,r["selected"],r["truth"],r["methods"])
            print("Saved",args.export)
    except NotImplementedError as e:
        p.error(f"Complete the corresponding core lab first. {e}")
    except (ValueError,OSError) as e:
        p.error(str(e))


if __name__ == "__main__":
    main()
