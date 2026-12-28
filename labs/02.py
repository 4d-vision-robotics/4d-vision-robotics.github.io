"""Reconstructing a moving scene
Use estimated depth 2.5 m for both observations. Flag residual magnitudes above 4 px. Which classification fails and why?
"""
def residual(flow, depth):
    static = -500*0.1/depth
    return flow-static

for flow in (-25, -10):
    print(flow, residual(flow, 2))
assert residual(-25, 2) == 0
assert residual(-10, 2) == 15
