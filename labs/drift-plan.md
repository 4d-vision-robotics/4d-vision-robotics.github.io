# 04 · Long sequences · Prediction sheet

Synthetic inputs. The tables use the fixed controls specified below.
Make predictions before running. Use a separate file for your observations.
The two versions use the same row IDs. Report undefined values explicitly.

Core function · `comparisons`

Run the core checks, then use the script or the notebook.

    python3 drift.py --grade
    python3 drift.py --log drift-run.md
    # Notebook equivalent
    save_log('drift-run.md')

Use a new filename each time. Save your code or notebook beside this record.
Values are rounded for display. Use full-precision arrays for decisions.

## Before the run

Predict whether doubling sequence length doubles each score count. Predict endpoint RMS with and without a nonzero bias.

My predicted sign, ranking or bound and reason …

## Count valid attention pairs

One token per step. A causal window includes self. Full causal and bidirectional are separate controls. The last column divides the window count by the full causal count.

| ID | n | w | local | causal | bidirectional | fraction |
|---|---:|---:|---:|---:|---:|---:|
| N5-W2 | 5 | 2 |  |  |  |  |
| N5-W8 | 5 | 8 |  |  |  |  |
| N32-W16 | 32 | 16 |  |  |  |  |
| N128-W16 | 128 | 16 |  |  |  |  |
| N512-W16 | 512 | 16 |  |  |  |  |

## Before and after a fix

100 steps, +2 mm per step, zero correction offset and zero noise. Period zero disables corrections. The first peak index is one-based.

| ID | period | pre peak mm | post peak mm | signed end mm | first pre peak |
|---|---:|---:|---:|---:|---:|
| P0 | 0 |  |  |  |  |
| P14 | 14 |  |  |  |  |
| P15 | 15 |  |  |  |  |
| P20 | 20 |  |  |  |  |

## Route ensembles

No corrections, independent Gaussian step noise with standard deviation 1 mm. Use seeds 0 through 499 at every length. This pairs the bias conditions and reuses prefixes across lengths. Centered RMS removes the empirical mean and uses denominator 500. The initial state is zero.

| ID | steps | bias mm/step | mean end mm | RMS mm | centered RMS mm | seed 0 end mm |
|---|---:|---:|---:|---:|---:|---:|
| B0-N25 | 25 | 0 |  |  |  |  |
| B0-N100 | 100 | 0 |  |  |  |  |
| B0-N400 | 400 | 0 |  |  |  |  |
| B2-N25 | 25 | 2 |  |  |  |  |
| B2-N100 | 100 | 2 |  |  |  |  |
| B2-N400 | 400 | 2 |  |  |  |  |

## Interpret the evidence

1. Draw the 5 by 5 masks. Explain how saturation changes the count when the window exceeds n.

2. Check the peak just before a correction and the final result. Would a zero endpoint certify the entire route?

3. Derive the uncentered RMS prediction. Compare predicted and measured values and explain the effect of centering.

4. Pair two runs by seed and test how adding a constant bias changes the endpoint. Discuss dependence across lengths.

## Your independent check

Settings and units …

Prediction recorded before running …

Observed value and discrepancy …

New regression assertion, tolerance and failure it catches …

Reading, exact locator and one difference from this simulator …

Follow the lesson assessment for required files and length. The log is optional supporting evidence.
