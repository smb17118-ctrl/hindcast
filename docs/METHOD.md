# How to read a Hindcast receipt

When a calculator gives a plan nine chances in ten, where did that number come from? Does it describe what usually happened to plans with similar forecasts? Hindcast separates three questions that are easy to confuse.

|What you see|Question it answers|What it leaves out|
|---|---|---|
|Estimate|How frequently did this rule work in simulated histories?|Future returns, taxes and household choices.|
|Track record|When this forecasting rule gave a probability in that band for the same kind of plan and term, how often did those plans work?|The mix of countries, costs and targets can differ from yours.|
|History wall|How often did these exact settings work on recorded paths?|Windows can overlap and countries can share shocks.|

The wall includes all complete windows, even before a method had enough history to train. The track record includes only forecasts made with enough earlier information. Neither gives the true probability for an individual household.

## Follow one forecast

Imagine it is the end of 1891. A 30-year plan will spend a fixed fraction of its initial savings each year. Here is the order of operations.

1. **Close the file at 1891.** Only use information through that year. Require 20 usable annual observations each for the target country and the US and 200 in the pooled record. No future return or outcome is needed to issue the forecast.
2. **Make the forecast.** Estimate the return model or base rate. A learned method can use only older plans whose entire terms are over. Keep the input values, model predictions and scale used at each original date.
3. **Start in 1892.** Withdraw at the start of each year, rebalance, then apply that year's real return and one 0.2% fee. Funding the last withdrawal exactly counts. The saving rule contributes at each year's start instead and checks the final balance against its goal.
4. **Wait until 1921.** Even if the account emptied earlier, no learner sees this outcome before then. The main score also requires every return along the path. A missing year removes the window, including early failures.
5. **Compare the quote with reality.** Record 1 if the rule worked and 0 otherwise. Square the difference between this value and the probability. This is Brier loss. A confident miss costs much more than a slight one. Every comparison uses the same questions for both methods.

The next forecast would start only a year later. It would share **29 of 30** return years with this one. It cannot learn from this unfinished plan. The [time machine](https://smb17118-ctrl.github.io/hindcast/#/method) lets you choose a real country and forecast date before revealing what followed.

## Where the histories come from

The [Jordà–Schularick–Taylor panel](../data/LICENSE-DATA.md) covers 18 economies in 1870–2020. Only 16 supply usable returns. Canada and Ireland have no paired series. We use domestic stocks and government bonds in local currency. Each year's nominal growth factor is divided by the change in the price index. This preserves extreme losses. We retain 7 flagged equity values in the primary test and remove flagged estimates in a separate run.

|Term|Eligible forecast dates|Country and year pairs|Plan settings|Questions|
|---|---|---:|---:|---:|
|10 years|1891–2010|1,696|9|15,264|
|20 years|1891–2000|1,488|21|31,248|
|30 years|1891–1990|1,302|21|27,342|

The 73,854 questions cover 51 settings. Spending uses 3%, 4%, 5% or 6% of the initial amount for 20 or 30 years. Saving uses a target built by compounding fixed contributions at a benchmark of 0%, 2% or 4% for 10, 20 or 30 years. Both use 30%, 60% or 90% domestic stocks. We omit taxes and trading frictions. The target grows only for the years each deposit is present. It has no second fee.

## How the methods differ

- **CLIM** counts successes for the same rule across all earlier resolved histories. It starts with one hypothetical success and one failure.
- **TMC** fits a bell curve to each country's paired stock and bond log returns. Each year is independent of the last. **USMC** uses the US fit everywhere, including as the calculator's textbook comparison. **POOL** fits one bell curve to all countries.
- **WB** draws a country and year uniformly from usable rows. It continues to the next year of that same country four times in five when possible. Otherwise it jumps to another usable row. It cannot jump forward across a missing year in a continuing block. Blocks can preserve some bad sequences, but a restart can also interrupt one.
- **HMM** learns two hidden market regimes. It estimates the current state using earlier observations, resets after a gap, then transitions to the first simulated year.
- **RECAL** lets the data change the level and spread of WB log odds. **TILT** adds four starting conditions to those odds. **GBM** learns nonlinear relationships with boosted trees. These methods wait for resolved outcomes. [All inputs and settings](../PREREGISTRATION.md) were fixed before historical scoring.

The historical simulators draw 4,000 paths per method and country-date. The interactive calculator draws 10,000 paths per simulation with a fixed seed. The exact same link repeats the estimate. A difference between simulations can reflect numerical sampling as well as a different method.

## The learned adjustment has to earn its place

TILT uses dividend yield, the long yield after recent inflation, recent inflation itself and past real stock returns. We standardize each input with data then available. Extreme scores stop at three standard deviations from the mean. Missing features contribute zero. A zero vector leaves the world estimate unchanged.

Fit separately for saving and spending after 300 resolved questions with both outcomes. The **gate** compares WB with earlier TILT forecasts that were actually fitted when issued. It needs at least 300 such resolved forecasts and strictly less average Brier loss for TILT. Each country–year pair has equal total weight within that sample. A tie keeps the adjustment off. A past advantage can disappear after the gate opens.

|At the end of 2020|Resolved fitted predictions|TILT loss minus WB|Gate|
|---|---:|---:|---|
|Saving|37,530|+0.01815|Closed|
|Spending|28,788|+0.00221|Closed|

The receipt follows this changing historical policy. The deployed version uses WB for both rules. The gate closed after training through 2020. The inputs are scenarios. We do not know today's market conditions from this release.

## What the comparisons can establish

C1 compares domestic simulation with world blocks. C2 compares US simulation with world blocks outside the US. C3 compares WB with the gated rule after TILT became available. C4 substitutes the base rate for WB. We publish [all 12 comparisons](../README.md#evaluation-against-the-baselines). C1 at 20 years was the main question because it includes both types of plan and has more groups than the longest term.

Each country–year pair gets one vote, split equally among its eligible plans. We recalculate those shares after every filter. For example, if only two plans remain for a pair, each gets half a vote. Descriptive scores pool the votes. For the registered comparisons we average within groups of forecast years, then average those groups equally.

Groups run backward from the last start in horizon-length chunks. A first fragment shorter than one third of the term joins its neighbor. The main 20-year test has 6 groups. The longest term has only 4 in C1 and 3 in C3.

We report a 95% t interval as a description of variation across groups. We also repeat the calculation using only starts spaced one whole horizon apart, once for each possible starting offset. **Supported** means a positive interval and a positive difference at every offset. **Contradicted** reverses both signs. Otherwise the result is **Inconclusive**, with fewer than three groups marked **Not testable**. These judgments describe this sample. Shared shocks, training histories, overlapping outcomes and multiple comparisons prevent a general superiority claim.

For the focal test the mean loss difference was +0.01651, with descriptive limits +0.00548 and +0.02755. Positive favors WB. World bootstrap had lower error than domestic Monte Carlo. The interval and all spaced starts agreed on the direction. C1 also changes the return distribution and serial dependence, so it cannot isolate the effect of pooling. The pooled Gaussian is a separate check.

## A warning about high odds

In 7,013 domestic Monte Carlo forecasts of at least 90% at 30 years, the average quote was 95.6%. The observed rate was 76.2%. It varied from 39.3% to 95.2% across 4 groups.

Hindcast's own high forecasts had a mean of 97.5% with observed success of 49.6% across 2,740 questions. Only 2 groups qualified, spanning 1891–1930 starts. Their rates ranged from 42.4% to 52.9%. The methods selected different histories for this band. Ranking them by those frequencies alone would be misleading.

For a receipt, the plan type and exact term must match. A ten-point band includes its lower edge. At least 100 usable forecasts and two groups must remain. In the highest band each group needs 30 forecasts. We recompute weights within the band. These records combine many targets and stock mixes even when the exact plan is outside the grid. An unsupported horizon gets no historical adjustment or borrowed evidence.

## Why the saving range widens

The raw range uses the middle 80% of simulated log final balances relative to contributions. For earlier resolved paths of the same length, measure how far the outcome lies beyond either end. Use a negative miss inside the range. Sort these misses, take the value at rank 0.8 times one more than the sample size, rounded up, and replace negative values with zero. Expand both endpoints by that amount on the log scale. We require 100 earlier paths and count each stock mix once regardless of goal.

|Years|Common paths|Inside raw|Inside adjusted|Adjusted across groups|
|---|---:|---:|---:|---:|
|10|4,728|71.1%|82.7%|18.0%–99.8%|
|20|3,894|74.3%|89.1%|75.1%–96.9%|
|30|2,988|69.8%|90.3%|81.0%–100.0%|

A wider range can catch more outcomes and still give less useful information. Neighboring returns and earlier forecast errors are related. Future coverage is unknown.

## What was checked before and after scoring

We simulated separate worlds with independent returns, shared shocks, disasters and a predictive state. Under shared shocks, the naive 30-year calibration interval covered its target in 68.0% of 300 histories. The group interval covered 90.0%. This oracle experiment does not validate intervals for learned methods. In the predictive world, the 20-year gated comparison met the directional rule in 3 of 20 histories. A weak test can miss real signal.

After the [design study](../results/design_study/summary.json), independent dummy answers exercised the historical pipeline. The [annotated tag](https://github.com/smb17118-ctrl/hindcast/tree/prereg-v1) fixes the procedure before historical scoring. The [first-run record](../results/run_manifest.json) and [deviations](../DEVIATIONS.md) preserve the sequence. The blind is procedural. The supplied design was AI-assisted, and OpenAI Codex substantially assisted implementation, tests and writing. AI systems already have general knowledge of financial history. Reconstructed data can contain later revisions.

Different fees, block lengths, simulation sizes and gap treatments are [sensitivity checks](../results/confirmatory/robustness.json). They did not select a new model. The [registry](../registry/) preserves 32 forecasts reconstructed for 2020 after those windows had begun. No live track record is implied.

## Risks and further reading

A high number could encourage overspending, a low one could discourage saving, and a seller could omit the context. We place the history and its limits next to the estimate, expose individual paths and include a notice in the receipt. No interface can remove these risks. The sample comprises economies rich today. It omits some catastrophic periods, other assets, international diversification, variable costs and real responses to changing circumstances.

[Research paper](../paper/hindcast.pdf) · [Checked sources](../paper/references_checked.md) · [Detailed results](https://smb17118-ctrl.github.io/hindcast/#/evidence) · [Limits](https://smb17118-ctrl.github.io/hindcast/#/limits)

Educational tool. Not advice, not a recommendation, not a promise. Data and derivatives under CC BY-NC-SA 4.0 for non-commercial use.

<!-- results 94c5fc3e123e852b7a2d2432305a3874994db997aaac4ef1610b1eecf61917d3 -->
