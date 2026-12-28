# 05 · Workbench decision · Prediction sheet

Synthetic inputs. The tables use the fixed controls specified below.
Make predictions before running. Use a separate file for your observations.
The two versions use the same row IDs. Report undefined values explicitly.

Core function · `corrected`

Run the core checks, then use the script or the notebook.

    python3 audit.py --grade
    python3 audit.py --log audit-run.md
    # Notebook equivalent
    save_log('audit-run.md')

Use a new filename each time. Save your code or notebook beside this record.
Values are rounded for display. Use full-precision arrays for decisions.

## Before the run

Predict the signs of camera, pose and corrected position errors. Which stress should affect position without changing endpoint velocity?

My predicted sign, ranking or bound and reason …

## Estimator and stress controls

101 frames at 10 Hz. Missing block frames start at 40. Period P controls marker availability. Report velocity between the first and last valid timestamps. First peak index allows 1e−10 m tie tolerance.

| ID | P | gap | survey m | slip m/s | method | marker reads | reports | coverage | MAE mm | peak mm | first peak k | velocity mm/s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| camera | 20 | 10 | 0.400000 | 0.000000 | camera |  |  |  |  |  |  |  |
| pose | 20 | 10 | 0.400000 | 0.000000 | pose |  |  |  |  |  |  |  |
| anchor | 20 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| dense | 1 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| biased | 1 | 10 | 0.450000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| moving | 1 | 10 | 0.400000 | 0.010000 | anchor |  |  |  |  |  |  |  |
| sparse bias | 20 | 10 | 0.450000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| sparse slip | 20 | 10 | 0.400000 | 0.010000 | anchor |  |  |  |  |  |  |  |
| no gap | 20 | 0 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |

## Update period search

Anchor estimator, stationary marker and exact survey. Use full precision before rounding. Evaluate velocity relative to +60 mm/s and state which criteria are strict. Determine the feasible set yourself.

| ID | P | gap | survey m | slip m/s | method | marker reads | reports | coverage | MAE mm | peak mm | first peak k | velocity mm/s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| P1 | 1 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P2 | 2 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P3 | 3 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P4 | 4 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P5 | 5 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P6 | 6 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P7 | 7 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P8 | 8 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P9 | 9 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P10 | 10 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P11 | 11 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P12 | 12 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P13 | 13 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P14 | 14 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P15 | 15 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P16 | 16 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P17 | 17 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P18 | 18 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P19 | 19 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P20 | 20 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P21 | 21 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P22 | 22 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P23 | 23 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P24 | 24 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P25 | 25 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P26 | 26 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P27 | 27 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P28 | 28 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P29 | 29 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P30 | 30 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P31 | 31 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P32 | 32 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P33 | 33 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P34 | 34 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P35 | 35 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P36 | 36 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P37 | 37 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P38 | 38 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P39 | 39 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P40 | 40 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P41 | 41 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P42 | 42 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P43 | 43 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P44 | 44 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P45 | 45 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P46 | 46 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P47 | 47 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P48 | 48 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P49 | 49 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |
| P50 | 50 | 10 | 0.400000 | 0.000000 | anchor |  |  |  |  |  |  |  |

## Time audit

Period 20, accurate survey, no slip. Marker error is reported world position minus survey. Block truth is for evaluation only. A marker can be present when the part is hidden.

| ID | k | center mm | marker u px | block u px | marker error mm | anchor mm | truth mm |
|---|---:|---:|---:|---:|---:|---:|---:|
| F0 | 0 |  |  |  |  |  |  |
| F20 | 20 |  |  |  |  |  |  |
| F39 | 39 |  |  |  |  |  |  |
| F40 | 40 |  |  |  |  |  |  |
| F49 | 49 |  |  |  |  |  |  |
| F50 | 50 |  |  |  |  |  |  |
| F59 | 59 |  |  |  |  |  |  |
| F60 | 60 |  |  |  |  |  |  |
| F100 | 100 |  |  |  |  |  |  |

## Interpret the evidence

1. Name the three criteria and the first failing period after your recommendation. Verify the boundary using unrounded errors.

2. Use the time audit to compute observed and predicted marker flow between two updates and the two signed position errors.

3. Change one of survey, motion or visibility at a time. Check the no-gap result at the recommended period as well.

4. Attach a plot with separate visible segments, state what cannot be inferred in the gap and cite two primary readings.

## Your independent check

Settings and units …

Prediction recorded before running …

Observed value and discrepancy …

New regression assertion, tolerance and failure it catches …

Reading, exact locator and one difference from this simulator …

Follow the lesson assessment for required files and length. The log is optional supporting evidence.
