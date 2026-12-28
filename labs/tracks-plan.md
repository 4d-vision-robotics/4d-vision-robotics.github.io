# 03 · Track identity · Prediction sheet

Synthetic inputs. The tables use the fixed controls specified below.
Make predictions before running. Use a separate file for your observations.
The two versions use the same row IDs. Report undefined values explicitly.

Core function · `predict`

Run the core checks, then use the script or the notebook.

    python3 tracks.py --grade
    python3 tracks.py --log tracks-run.md
    # Notebook equivalent
    save_log('tracks-run.md')

Use a new filename each time. Save your code or notebook beside this record.
Values are rounded for display. Use full-precision arrays for decisions.

## Before the run

Predict the first disagreement for gap 2. Which branch does the model prefer if a part turns around while hidden?

My predicted sign, ranking or bound and reason …

## Crossing and outage

Eleven samples spaced 0.2 s apart, camera speed +0.3 m/s. A gap starts at index 4. Pass and bounce use the same sorted detections. Drift changes only the reported pose, in the pass world. The first disagreement compares chosen coordinates to a 1e−9 m tolerance.

| ID | Gap | World or change | Drift m/s | reported | coverage | hold MAE m | velocity MAE m | first index | first t s |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| pass-0 | 0 | pass | 0.000000 |  |  |  |  |  |  |
| bounce-0 | 0 | bounce | 0.000000 |  |  |  |  |  |  |
| drift-0 | 0 | drift | 0.030000 |  |  |  |  |  |  |
| pass-2 | 2 | pass | 0.000000 |  |  |  |  |  |  |
| bounce-2 | 2 | bounce | 0.000000 |  |  |  |  |  |  |
| drift-2 | 2 | drift | 0.030000 |  |  |  |  |  |  |
| pass-4 | 4 | pass | 0.000000 |  |  |  |  |  |  |
| bounce-4 | 4 | bounce | 0.000000 |  |  |  |  |  |  |
| drift-4 | 4 | drift | 0.030000 |  |  |  |  |  |  |

## Shared measurements, two scoring conventions

Gap 2 with zero pose drift. Every position is in world meters. Empty candidate sets give undefined estimates. The pass and bounce columns are evaluation labels. Both histories must be frozen before scoring.

| ID | Index | t s | left | right | hold | velocity | pass truth | bounce truth |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| F0 | 0 | 0.000000 |  |  |  |  |  |  |
| F1 | 1 | 0.200000 |  |  |  |  |  |  |
| F2 | 2 | 0.400000 |  |  |  |  |  |  |
| F3 | 3 | 0.600000 |  |  |  |  |  |  |
| F4 | 4 | 0.800000 |  |  |  |  |  |  |
| F5 | 5 | 1.000000 |  |  |  |  |  |  |
| F6 | 6 | 1.200000 |  |  |  |  |  |  |
| F7 | 7 | 1.400000 |  |  |  |  |  |  |
| F8 | 8 | 1.600000 |  |  |  |  |  |  |
| F9 | 9 | 1.800000 |  |  |  |  |  |  |
| F10 | 10 | 2.000000 |  |  |  |  |  |  |

## Interpret the evidence

1. Recover the last two successful timestamps by hand. Check the first prediction after the gap.

2. Compare the same frozen choices against both sets of labels. Report MAE together with coverage.

3. Separate an error in the chosen candidate from the position offset in the drifting run.

4. Design a new case with an irregular time interval and explain what a one-frame predictor would do.

## Your independent check

Settings and units …

Prediction recorded before running …

Observed value and discrepancy …

New regression assertion, tolerance and failure it catches …

Reading, exact locator and one difference from this simulator …

Follow the lesson assessment for required files and length. The log is optional supporting evidence.
