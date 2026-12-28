"""Long sequences and map drift
Find the largest integer correction interval keeping peak error strictly below 3 cm. Report final error too. Explain how a bad reference could change your conclusion.
"""
def route(period):
    error = peak = 0
    for k in range(1,101):
        error += 0.002
        peak = max(peak, abs(error))
        if period and k % period == 0:
            error = 0
    return round(peak, 5), round(error, 5)

print(route(None), route(20))
assert route(20) == (0.04, 0)
