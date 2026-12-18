# Hindcast · analysis registration

**Question.** When planning algorithms assign a probability to a fixed savings or withdrawal rule, how well does that probability describe what follows? We reconstruct forecasts. We have no archive of estimates made by a particular firm. The focal contrast is **C1 at 20 years**. It includes both plan types and retains more calendar groups than the longest horizon.

**Status at registration.** No historical plan outcomes have been scored. The available information comprises a revised panel, its missingness, synthetic experiments and a dry run with independent artificial labels. AI systems helped develop the design, software and text. Those systems know financial history in general terms. The blindness is procedural. Hyperparameters must never be selected on historical plan performance.

## Record and eligibility

[JST Macrohistory Database R6](https://www.macrohistory.net/database/), consulted 2026-12-18 UTC. [Terms, citations and transformations](data/LICENSE-DATA.md). Data and adaptations are CC BY-NC-SA 4.0. The source contains 18 economies from 1870 through 2020. After requiring consecutive positive CPI levels and both nominal total returns, 2212 of 2718 country-years remain. CAN and IRL have no joint return history. The count of eligible questions is 73,854, not a count of independent trials.

|Years|Countries|Outside US|Forecast origins|Outcome years|Country-origin pairs|Questions|
|---:|---:|---:|---|---|---:|---:|
|10|16|15|1891–2010|1892–2020|1696|15264|
|20|16|15|1891–2000|1892–2020|1488|31248|
|30|16|15|1891–1990|1892–2020|1302|27342|

1. For year s, gross real return is (1 + nominal total return) times CPI at s−1 divided by CPI at s. Use domestic stocks and government bonds denominated in local currency. Returns, bill returns and dividend ratios are fractions. Divide long and short rates by 100. Retain extreme observations including hyperinflation. Do not fill missing returns. Retain the provider’s interpolations in the primary study. The equity-return flag identifies 7 observations. [Coverage](results/data_audit/coverage.json) and [losses](results/data_audit/losses.json) distinguish gaps from insufficient history.
2. At the close of t, from 1890 onward, require at least 20 investable years in the target country and US and 200 pooled country-years through t. Issue forecasts on backward eligibility alone. Score only when t+1 through t+H are all observed and t+H is within the release. Require a full term even when a plan fails early. Censoring can favor tranquil histories. Vintage revisions, publication lags and possible source interpolation remain even when every row after t is hidden.
3. Evaluate the same questions across models. Each (country, origin) has total weight one within the selected analysis set. Recompute reciprocals of the within-set family counts after all filters, including for training and gating. Descriptive averages pool these weights. The planned contrasts give equal weight to calendar-group averages.

## Contracts and estimands

Rebalance annually. Each year, adjust the balance for the opening cash flow, multiply by one plus the share-weighted simple real return and multiply by (1 − 0.002). Ignore taxes and trading frictions. Test stock weights of 30%, 60% and 90%.

- Spending starts with one unit. Withdraw 3%, 4%, 5% or 6% of the original balance each year for 20 or 30 years. Success means all withdrawals were funded, including an exact final depletion. Allow numerical rounding at 10⁻¹².
- Savings starts at zero. Pay in one unit at each year’s start for 10, 20 or 30 years. Success means final wealth divided by total contributions matches or exceeds the average of (1+g) raised to powers 1 through H, with g equal to 0%, 2% or 4%. The benchmark is a target, without a second fee deduction.

This gives 51 families. Neither histories with several plans nor rolling windows create extra independent calendars.

## Algorithms fixed before scoring

Every method operates at the origin, including when a country's most recent observation is missing. Each simulator uses 4,000 paired 30-year paths per country-origin. All families share those paths within method. Return (hits + 0.5) / (paths + 1). Master seed **20261217**. NumPy default_rng entropy is [seed, stream, zero-based ISO index, origin] with ISO codes in ascending order. Streams TMC/USMC/WB/HMM/POOL are 1 to 5. Libraries run numerical kernels single-threaded per worker.

|Key|Information and computation|
|---|---|
|CLIM|For each family, across countries, (resolved successes + 1) / (resolved count + 2).|
|TMC|Gaussian draws on log gross returns with domestic empirical means and sample covariance. Independent over time.|
|USMC|Same model using only US history, applied everywhere.|
|POOL|Matched pooled Gaussian diagnostic. This helps separate pooling from the other changes in C1.|
|WB|Sample a uniform investable country-year. Advance one year in that country with probability 0.8 if the next observation exists and is within the origin. Otherwise restart uniformly. Gaps and boundaries shorten the nominal five-year block. No wraparound.|
|HMM|Two-state Gaussian hidden Markov model with full covariance on pooled bivariate log returns. Reset at every gap and country boundary. Fit at calendar multiples of five, using eight restarts from [seed, 15, states, vintage, restart]. Order by equity mean. Filter each country to t under the latest fit and transition once before simulating. After missing t, start from the initial mixture.|
|RECAL, TILT, HINDCAST, GBM|Resolved-label methods below.|

For the HMM, draw starting means from observed rows without replacement, diagonal stickiness uniform from 0.55 to 0.95 mixed with a uniform transition matrix, initial law uniform, empirical covariance with diagonal 10⁻⁶ jitter scaled per state by a uniform factor from 0.6 to 1.4. Keep the largest log likelihood after scaled forward–backward EM. Stop after 80 evaluations, log likelihood change below 10⁻⁵ or state mass below three. Use 10⁻⁶ smoothing on transition and start counts and diagonal 10⁻⁶ jitter on covariance updates. Gaussian simulation uses Cholesky factors with 10⁻¹² jitter only for a nearly singular ordinary sample covariance.

## Information discipline

At any origin t use only prior forecasts whose entire windows have closed by t. Reuse the original features and WB probabilities from each forecast date. Refit each year separately for saving and spending, after 300 usable questions and both classes. Otherwise use WB. This threshold controls numerical support, without implying 300 independent outcomes.

Four predictors are the log of a positive dividend-price ratio, log gross long yield minus trailing mean log inflation, the same mean log inflation, and trailing mean log real stock return. Inflation uses five consecutive years and equity ten. Log changes temper the influence of hyperinflation without deleting it. Standardize each feature using its pooled finite values through its original date, population standard deviation, clip to ±3 and replace missing or degenerate values by zero.

- Fit by minimizing weighted negative log likelihood plus half the quadratic penalty, with weights normalized to mean one. Use Newton iteration capped at 100 steps and 10⁻⁹ convergence tolerance. Damp large steps by the maximum proposed logit change.
- TILT uses the exact offset logit(WB), no intercept, and a ridge penalty coefficient k times the number of usable questions on each feature slope. RECAL uses an unpenalized intercept and a slope on logit(WB) shrunk toward one with penalty 0.001 times that count.
- The HINDCAST gate opens only if at least 300 resolved forecasts originally used fitted TILT and its pair-weighted Brier loss on them is strictly below WB. Otherwise deploy WB. A tie closes the gate. Zero features leave WB unchanged. Fit the final scenario model through the last release year using all labels then resolved.
- GBM refits every fifth calendar year on both types jointly using logit(WB), the predictors, horizon, stock weight, withdrawal or goal rate and plan type. HistGradientBoostingClassifier uses depth 3, learning rate 0.05, 150 iterations, leaf minimum 40, L2 penalty 1, master seed, normalized weights, no early stopping and the same minimum and class conditions.

## Scoring and planned contrasts

Primary loss is squared difference between probability and binary outcome. Compute loss of the first method minus loss of the second on identical questions, separately for each horizon. Positive differences favor the second method.

|ID|First|Second|Scope|
|---|---|---|---|
|C1|TMC|WB|All eligible. Compare the two complete procedures. Pooling, distribution and serial sampling all change.|
|C2|USMC|WB|Eligible non-US countries only.|
|C3|WB|HINDCAST|Only questions where TILT was fitted at issuance, including closed gates.|
|C4|CLIM|HINDCAST|Same post-burn-in set as C3.|

**Calendar groups.** Count H-origin groups backward from the last origin in the contrast. Merge the earliest partial group with its neighbor when it covers less than H/3 origin years. Exclude empty groups. Report the mean of group means, their values, their range and a two-sided t reference interval with q−1 degrees of freedom using the standard deviation of those means divided by √q. This is a descriptive sensitivity calculation. Adjacent origin groups share realized years. Countries share shocks and training histories grow. The independence conditions for a textbook t interval are not established.

Also report every phase that samples starts H years apart, anchored at the latest origin minus each offset 0 through H−1. Within a phase the outcome windows do not overlap, although fitted histories still do. Report a naive alternative from 1,999 independent resamples of countries and aligned ten-origin blocks with replacement, crossing draws, centering the pooled weighted fluctuations on the observed group estimate and taking equal-tail percentiles. This benchmark ignores dependence across boundaries.

**Decision vocabulary.** With fewer than three groups, mark Not testable. Mark Supported only if the reference interval lies entirely above zero and all H phases exist and have positive means. Mark Contradicted for the symmetric negative event. Otherwise mark Inconclusive. These names describe consistency of direction in the historical sample. No p-values, familywise guarantees or general superiority claims. All twelve contrasts are displayed together, with the eleven non-focal comparisons designated secondary.

**Descriptive diagnostics.** Report skill relative to CLIM, log loss clipped to [0.005, 0.995], pooled Brier and its ten-bin Murphy partition (with the residual between binned and continuous scores), and country-group error maps. Compare USMC at home and abroad, HMM with TMC and fitted layers with WB. Publish gate history and coefficient paths. Calibration bins are ten percentage points wide, left inclusive and capped at the last bin. Recompute the mean quoted probability and observed frequency on the same rows with the same weights. Report observed minus quoted in percentage points. Suppress band rates below 100 questions or two origin groups. For 90% and up, first exclude group cells with fewer than 30 such forecasts. Preserve raw counts. Calculator lookups further require matching plan type and exact tested horizon. No calibrated evidence is transferred to a different horizon.

**Savings ranges.** WB supplies 10th and 90th percentiles of simulated log multiples. Deduplicate by country, origin, horizon and stock share. For each horizon, after at least 100 earlier resolved outcomes, widen by the nonnegative part of the ⌈0.8(n+1)⌉-th ordered value of max(lower − actual, actual − upper). Compare empirical coverage and mean log width on common origins, with group ranges and a separate full raw check. Same-horizon scores are dependent. There is no exchangeability guarantee.

**Sensitivity runs.** Separately refit the C1–C4 procedures with annual fees 0% and 1%, block lengths 3 and 10, simulations of 2,000 and 8,000 paths, and removal of flagged interpolated equity returns and yields. Also fill interior missing real returns with either zero or an asset-specific pooled fifth percentile using only earlier observations. Never create histories for entirely absent series. Compare three-state HMM and TMC separately. These diagnostics cannot change the primary method, penalty, level or gate. Archive two illustrative forecasts at the release endpoint per eligible country. Do not score them.

## Controlled experiments completed before the freeze

The [design tables](results/design_study/summary.json) and [seed-level outputs](results/design_study/seeds) are synthetic. Each world has 18 countries and annual observations from 1870 to 2020. Innovations have correlation 0.2 across assets. Entropy is [seed, 100 + world index in the following order, replicate]. Forecast simulator streams remain fixed across worlds. World comparisons use replicates 0–19 and the coverage check uses 1000–1299 per world.

1. IID. Independent bivariate normal log returns, means (0.045, 0.015), standard deviations (0.19, 0.09).
2. GLOBAL. Same marginals, equal variance shares of a common annual shock and idiosyncratic shocks.
3. REGIME. Calm means (0.065, 0.022), disaster means (−0.16, −0.12) with volatility multiplied by 1.8. Initially calm. A global state enters with probability 0.03 and persists with 0.80, hitting each country with probability 0.7. Independent local chains enter with 0.02 and persist with 0.75. Either hit activates disaster.
4. PRED. IID means plus (0.035, 0.012) times last year’s state, standard deviations (0.17, 0.08). State is 0.7 times the sum of global and local AR(1) processes with coefficient 0.9, innovation standard deviation 0.3 and stationary start. This is the only synthetic predictor. Other worlds supply a local AR(1) noise predictor with the same persistence.

### S1 · What do intervals actually cover?

The simulated oracle uses 200,000 independent paths per family under the IID law (stream 50). An independent 2,000,000-path estimate (stream 51) approximates the true probabilities and has [recorded Monte Carlo uncertainty](results/design_study/oracle.json). Target the mean true probability minus the simulated oracle prediction. For logits shifted by ±0.5, the expected Brier difference is (p₊ − p)² − (p₋ − p)², with p the true probability. It need not vanish. Use the same group weighting. Use 999 bootstrap replicates per synthetic world. Report nominal 95% coverage below, with standard errors in the machine-readable table.

|World|Statistic and years|Group t|Naive|SD across histories|
|---|---|---:|---:|---:|
|GLOBAL|gap-10|93.0%|90.7%|0.0610|
|GLOBAL|gap-20|90.0%|78.0%|0.0608|
|GLOBAL|gap-30|90.0%|68.0%|0.0884|
|GLOBAL|shift-10|93.7%|90.3%|0.0263|
|GLOBAL|shift-20|90.3%|78.0%|0.0224|
|GLOBAL|shift-30|89.7%|69.3%|0.0342|
|IID|gap-10|92.7%|99.7%|0.0206|
|IID|gap-20|88.7%|99.0%|0.0207|
|IID|gap-30|89.7%|98.0%|0.0289|
|IID|shift-10|92.0%|99.7%|0.0089|
|IID|shift-20|89.0%|99.3%|0.0075|
|IID|shift-30|91.3%|98.3%|0.0110|

The rule changes all directional intervals to the 99% level if any GLOBAL t coverage falls below 0.88. The selected level is **95%**. Neither level addresses dependence by itself. The oracle exercise does not measure coverage for C1–C4. For those comparisons the design files give effect dispersion, signs, exclusions and whether each interval contains the other simulated worlds’ mean. This leave-one-world-out proxy is noisy and has no known-truth interpretation.

### S2 and S3 · Model errors and learned changes

Each row averages 20 independent histories of a given type. TMC and WB columns give Brier loss. Remaining columns show loss minus WB, so a negative change helps. The gated column tests k = 0.2.

|World|TMC|WB|RECAL|k = 0.05|k = 0.2|k = 1|Gated|
|---|---:|---:|---:|---:|---:|---:|---:|
|GLOBAL|0.19643|0.18906|+0.02326|+0.00082|+0.00026|+0.00002|+0.00005|
|IID|0.19580|0.17670|+0.00236|+0.00036|+0.00007|-0.00003|-0.00003|
|PRED|0.19962|0.18098|+0.00290|-0.00400|-0.00322|-0.00132|-0.00252|
|REGIME|0.25588|0.22748|+0.01663|+0.00100|+0.00044|+0.00008|+0.00012|

Use k = 0.2 unless mean gated harm exceeds 0.001 Brier in IID or REGIME. If it does, use 1.0. The selected value is **0.2**. Both gates are retained in the seed records. No historical performance informed this decision.

## Release sequence

Synthetic tests include full prefix truncation, changes to later gaps and later labels, and deterministic repeated forecasts. The [dry run](results/blinded/README.md) uses independent dummy targets keyed by country, origin and family position (streams 91 and 92). It never calls the historical outcome routine. Permuting real labels would preserve their aggregate frequencies.

The first run requires a clean tree, identical source and input fingerprints, the annotated prereg-v1 tag pointing at HEAD, identical remote tag object and main commit, and no previous initial run. The operator runs:

```sh
uv sync --locked
uv run hindcast freeze-check
uv run hindcast unblind --workers 5
```

A later commit must contain the output hashes, timestamps and freeze commit. Subsequent replays go to separate temporary directories. Any post-registration correction must preserve the original outputs and list the reason and every affected contrast before and after in [DEVIATIONS.md](DEVIATIONS.md). No retuning. Additional analyses must be labelled exploratory.

- Python 3.12.16
- numba 0.63.1
- numpy 2.3.5
- openpyxl 3.1.5
- pandas 2.3.3
- scikit-learn 1.7.2
- scipy 1.17.0
- Source SHA-256 `c1bb91fe56ea50d4f27af5c0fc897d481e89ae38ce41eaecab62134c9354981d`
- Dependency lock SHA-256 `099eda1a3e050408d5686db1c540a2d60c0319f433dd7b5aa28d68fc75e8ac79`
- [Prewritten outcome language](templates/language.json) SHA-256 `3a31b79331b7453a350ee2a0ba5040a0bdf1b5788a983940a38ae6276b391c42`
- Preparatory claims SHA-256 `e6a8857d3de011b3cc6fb82f7ef4b569abbc4ad8060aedbe0bfb7e31fd962a97`

Educational tool. Not advice, not a recommendation, not a promise.
