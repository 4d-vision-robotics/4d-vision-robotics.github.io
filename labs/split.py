"""What moved? An independent reconstruction of the introductory image experiment.

Python 3.9+. No packages or downloads. Time is in seconds and lengths are mm.
    python3 split.py
    python3 split.py --time 1
    python3 split.py --test
    python3 split.py --exercise --test

Study the printed paths. Before editing, predict whether both horizontal block
terms agree at 1 s. Then implement interaction() and run the last command.
Use both components. The exercise expects a PAIR of signed pixel changes.
Explain which physical term you counted at the wrong pose when adding the
two first moves. Test your explanation at a second time of your choosing.
"""

from argparse import ArgumentParser
from math import dist, hypot, isfinite


def subtract(a, b):
    return tuple(x-y for x, y in zip(a, b))


def dot(a, b):
    return sum(x*y for x, y in zip(a, b))


def cross(a, b):
    x, y, z = a
    X, Y, Z = b
    return (y*Z-z*Y, z*X-x*Z, x*Y-y*X)


def unit(a):
    norm = hypot(*a)
    return tuple(x/norm for x in a)


def center(t):
    # Right-handed world, up is +z. Uniform motion lasts two seconds.
    return (94.0, -125.0 + 62.5*t, 27.0 + 34*t)


def observer(t):
    return (260.0 - 345*t, -666.0, 308.0)


AIM = (-18.0, -16.0, 126.0)


def project(point, camera_time):
    """Look at the same surveyed location with each translated pinhole."""
    origin = observer(camera_time)
    forward = unit(subtract(AIM, origin))
    right = unit(cross(forward, (0, 0, 1)))
    down = cross(forward, right)
    ray = subtract(point, origin)
    depth = dot(ray, forward)
    if depth <= 0:
        raise ValueError("Point is outside the positive-depth half-space")
    # Width 640, height 430. Use the principal point below, not (320,215).
    return (320 + 679*dot(ray, right)/depth, 221 + 679*dot(ray, down)/depth)


def corners(t):
    if not 0 <= t <= 2:
        raise ValueError("Use a time between 0 and 2 s.")
    old, new = center(0), center(t)
    # A=start. B=only the camera changes. C=only the block changes. D=end.
    return project(old, 0), project(old, t), project(new, 0), project(new, t)


def segments(t):
    a, b, c, d = corners(t)
    return (subtract(b, a), subtract(d, b), subtract(c, a),
            subtract(d, c), subtract(d, a))


def interaction(a, b, c, d):
    """TODO Return net displacement minus the sum of both first moves.
    Work with the four projected coordinates above. Avoid rounding inputs.
    """
    raise NotImplementedError("Complete interaction() before grading.")


def check(exercise=False, candidate=interaction):
    for frame in range(101):
        t = frame / 50
        assert dist(project(AIM, t), (320, 221)) < 1e-9
        ab, bd, ac, cd, net = segments(t)
        for first, second in ((ab, bd), (ac, cd)):
            assert dist(subtract(net, first), second) < 1e-9
        if exercise:
            a, b, c, d = corners(t)
            result = candidate(a, b, c, d)
            if len(result) != 2 or not all(isfinite(x) for x in result):
                raise ValueError("Return two finite, signed components.")
            if dist(result, subtract(bd, ac)) > 1e-8:
                raise ValueError(f"At {t:.2f} s, check which block term uses the final view.")
    assert dist(segments(2)[-1], (0.815877, -135.210347)) < 1e-5
    assert dist(center(0), center(2)) > 142
    assert segments(1)[1][0] < 0 < segments(1)[2][0]
    print("PASS 101 frames, fixed aim, both paths and endpoint" +
          (", interaction exercise" if exercise else ""))


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--time", type=float, default=2.0)
    parser.add_argument("--test", action="store_true")
    parser.add_argument("--exercise", action="store_true")
    opts = parser.parse_args()
    if not 0 <= opts.time <= 2:
        parser.error("Choose seconds from 0 to 2.")
    if opts.test:
        check(opts.exercise)
        return
    t = opts.time
    print(f"Time {t:.2f} s, center travel {dist(center(0), center(t)):.2f} mm")
    print("Move              du (px)    dv (px)")
    labels = ("Camera first", "Then block", "Block first", "Then camera", "Net shift")
    for name, (u, v) in zip(labels, segments(t)):
        print(f"{name:16} {u:+9.2f}  {v:+9.2f}")
    if opts.exercise:
        print("Interaction (px)", interaction(*corners(t)))


if __name__ == "__main__":
    try:
        main()
    except (NotImplementedError, ValueError) as exc:
        raise SystemExit(str(exc)) from None
