# 02 · Static-motion test · Prediction sheet

Synthetic inputs. The tables use the fixed controls specified below.
Make predictions before running. Use a separate file for your observations.
The two versions use the same row IDs. Report undefined values explicitly.

Core function · `score`

Run the core checks, then use the script or the notebook.

    python3 motion.py --grade
    python3 motion.py --log motion-run.md
    # Notebook equivalent
    save_log('motion-run.md')

Use a new filename each time. Save your code or notebook beside this record.
Values are rounded for display. Use full-precision arrays for decisions.

## Before the run

Predict the residual signs at the central table and block sites. Which settings should make the table insensitive to estimated depth?

My predicted sign, ranking or bound and reason …

## Threshold sweep

18 sites at true depth 2 m. The block moves +0.06 m. Classify absolute residuals. The translation runs add the offset 2 × ((k mod 3) − 1) px for k = −4 through 4 to observed flow. The rotation controls turn that offset off. Missing projections are outside the confusion matrix.

| ID | Z est m | travel m | yaw deg | noise px | h px | TP | FP | TN | FN | ignored | precision | recall |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Z2-0 | 2.000000 | 0.100000 | 0.000000 | 2.000000 | 0 |  |  |  |  |  |  |  |
| Z2-2 | 2.000000 | 0.100000 | 0.000000 | 2.000000 | 2 |  |  |  |  |  |  |  |
| Z2-4 | 2.000000 | 0.100000 | 0.000000 | 2.000000 | 4 |  |  |  |  |  |  |  |
| Z2-8 | 2.000000 | 0.100000 | 0.000000 | 2.000000 | 8 |  |  |  |  |  |  |  |
| Z2-12 | 2.000000 | 0.100000 | 0.000000 | 2.000000 | 12 |  |  |  |  |  |  |  |
| Z25-0 | 2.500000 | 0.100000 | 0.000000 | 2.000000 | 0 |  |  |  |  |  |  |  |
| Z25-2 | 2.500000 | 0.100000 | 0.000000 | 2.000000 | 2 |  |  |  |  |  |  |  |
| Z25-4 | 2.500000 | 0.100000 | 0.000000 | 2.000000 | 4 |  |  |  |  |  |  |  |
| Z25-8 | 2.500000 | 0.100000 | 0.000000 | 2.000000 | 8 |  |  |  |  |  |  |  |
| Z25-12 | 2.500000 | 0.100000 | 0.000000 | 2.000000 | 12 |  |  |  |  |  |  |  |
| R2-4 | 2.000000 | 0.000000 | 8.000000 | 0.000000 | 4 |  |  |  |  |  |  |  |
| R25-4 | 2.500000 | 0.000000 | 8.000000 | 0.000000 | 4 |  |  |  |  |  |  |  |

## Trace one decision

Use the same settings and h = 4 px. Indices start at zero. The first nine rows are table sites. Undefined flow on one side leaves the other side unchanged.

| ID | Setting | Index | Site | observed px | static px | residual px | call |
|---|---:|---:|---:|---:|---:|---:|---:|
| Z2-i4 | Z2 | 4 | table |  |  |  |  |
| Z2-i13 | Z2 | 13 | block |  |  |  |  |
| Z2-i1 | Z2 | 1 | table |  |  |  |  |
| Z25-i4 | Z25 | 4 | table |  |  |  |  |
| Z25-i13 | Z25 | 13 | block |  |  |  |  |
| Z25-i1 | Z25 | 1 | table |  |  |  |  |
| R2-i4 | R2 | 4 | table |  |  |  |  |
| R2-i13 | R2 | 13 | block |  |  |  |  |
| R2-i1 | R2 | 1 | table |  |  |  |  |
| R25-i4 | R25 | 4 | table |  |  |  |  |
| R25-i13 | R25 | 13 | block |  |  |  |  |
| R25-i1 | R25 | 1 | table |  |  |  |  |

## Interpret the evidence

1. Check one residual against the raw pixels and account for all 18 sites.

2. Justify a threshold using the 2 m estimate. Keep it fixed while evaluating the 2.5 m estimate.

3. Compare the clean rotation controls only with one another. Why would comparing them directly with noisy translation confound two changes?

4. Give a case with no positive predictions and state what happens to precision. Add a threshold-tie test.

## Your independent check

Settings and units …

Prediction recorded before running …

Observed value and discrepancy …

New regression assertion, tolerance and failure it catches …

Reading, exact locator and one difference from this simulator …

Follow the lesson assessment for required files and length. The log is optional supporting evidence.
