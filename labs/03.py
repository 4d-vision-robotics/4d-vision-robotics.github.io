"""Tracking the same point over time
Compare a full nearest track, an idealized report of the correct endpoints,
and a nearest tracker with the middle detection absent. Use None for a gap.
"""
truth = [-1, 0.2, 1]
nearest = [-1]
for a in truth[1:]:
    nearest.append(min([a, -a], key=lambda x: abs(x-nearest[-1])))

def metrics(xs):
    if len(xs) != len(truth):
        raise ValueError("Keep every timestamp")
    errors = [abs(x-y) for x,y in zip(xs,truth) if x is not None]
    mae = sum(errors)/len(errors) if errors else None
    return mae, len(errors)/len(truth)

print("nearest", nearest, metrics(nearest))
assert nearest[-1] == -1
assert metrics([None]*3) == (None, 0)
