"""From pixels to robot coordinates
Change the focal length to 250 in both directions. Report world x at both depths. Explain why a perfect round trip cannot validate calibration.
"""
def lift(u, v, z, f=500):
    assert z > 0
    return ((u-320)*z/f, (v-240)*z/f, z)

for z in (2, 4):
    x, y, depth = lift(370, 215, z)
    world_x = x + 0.3
    u = 320 + 500*(world_x-0.3)/depth
    print(z, world_x, u)
    assert abs(u-370) < 1e-8
