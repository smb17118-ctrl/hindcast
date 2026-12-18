<img src="brand/lockup.svg" width="280" alt="Hindcast">

**Money forecasts that show their track record.** Hindcast replays long-term plans and puts the history of similar forecasts beside an estimate.

[![Verify](https://github.com/smb17118-ctrl/hindcast/actions/workflows/ci.yml/badge.svg)](https://github.com/smb17118-ctrl/hindcast/actions/workflows/ci.yml) [![Code MIT](https://img.shields.io/badge/code-MIT-0E1B2A)](LICENSE) [![Data CC BY-NC-SA](https://img.shields.io/badge/data-CC_BY--NC--SA_4.0-1D4ED8)](data/LICENSE-DATA.md) [![Live calculator](https://img.shields.io/badge/Open-calculator-1D4ED8)](https://smb17118-ctrl.github.io/hindcast/)

> **For reviewers · five minutes**  
> 1. [Open the calculator](https://smb17118-ctrl.github.io/hindcast/) and compare the estimate with the receipt and the history wall.
> 2. After [setup](#quickstart), run `uv run hindcast demo` and `uv run hindcast reproduce --quick`. The replay can take longer than this tour.
> 3. Read the [verdict grid](#evaluation-against-the-baselines) and [evidence](https://smb17118-ctrl.github.io/hindcast/#/evidence).  
> 4. Check [the limits](#limitations-and-risks) before interpreting the numbers.

**Short check after `uv sync`.** Run `uv run python -m pytest -q tests/test_published_results.py` to [check the arithmetic](tests/test_published_results.py) against the workbook and published tables without fitting models. The [timing records](docs/ACCEPTANCE_REPORT.md#reading-the-records) cover the separate replay from raw data.

[Paper (PDF)](paper/hindcast.pdf) · [Visual abstract](paper/figures/visual-abstract.png) · [Plain-language method](docs/METHOD.md) · [Frozen protocol](PREREGISTRATION.md) · [Verification](docs/ACCEPTANCE_REPORT.md)

## Does 90% really mean 90%?

Among **7,013** domestic Monte Carlo forecasts of at least 90% for 30-year plans, the weighted mean forecast was **95.6%**. The observed frequency was **76.2%**. The gap was -19.4 percentage points. The frequency ranged from 39.3% to 95.2% across 4 groups of starting years. Plans share histories. The count overstates how much independent evidence we have.

![Mean forecasts and observed frequencies by group of starting years](paper/figures/track-record.svg)

<details>
<summary>Read the plotted values</summary>

We subtract the mean forecast from the observed rate before rounding. Subtracting the displayed rates can give a slightly different gap.

|Starts|Questions|Mean forecast|Observed|Gap in points|
|---|---:|---:|---:|---:|
|1891–1900|1133|98.1%|39.3%|-58.8|
|1901–1930|2572|96.9%|61.3%|-35.7|
|1931–1960|1799|94.5%|83.2%|-11.3|
|1961–1990|1509|94.5%|95.2%|+0.7|

</details>

**Did Hindcast escape the problem?** Its own 30-year forecasts of 90% or more averaged **97.5%**. Plans worked **49.6%** of the time across 2,740 questions. Only 2 groups qualified, spanning 1891–1930 starts. The observed rates ranged from 42.4% to 52.9%. The two methods put different questions in the top band. We compare methods on identical questions in the [grid](#evaluation-against-the-baselines).

**What happened to the learned correction?** The gated rule had higher estimated error than the world bootstrap at every tested horizon. We could not establish a consistent advantage between world bootstrap and Hindcast. At the 2020 endpoint, both gates were closed. The deployed rule therefore uses the world bootstrap. All forecasts come from reconstructed methods. We did not collect historical quotations from commercial products.

**Educational tool. Not advice, not a recommendation, not a promise.**

[![The calculator shows a spending plan, simulated frequency, historical rate and variation by era](docs/calculator.png)](https://smb17118-ctrl.github.io/hindcast/)

## Quickstart

Use [uv](https://docs.astral.sh/uv/) and Git. The lock targets Python 3.12. No account, API key or fresh market data is required. The full source workbook is included. Allow time for initial compilation and simulation.

```sh
git clone https://github.com/smb17118-ctrl/hindcast.git && cd hindcast
uv sync
uv run hindcast demo
uv run hindcast reproduce --quick
```

The demo uses a synthetic world with a known signal and a smaller simulation budget. Quick reproduction reruns the historical study, all sensitivities and a two-seed simulation check in temporary directories. `uv run hindcast reproduce` includes the full synthetic study. Comparisons require identical verdicts and absolute numeric tolerances of 10⁻⁶ on the original platform and 10⁻⁴ elsewhere.

For the optional local website, use Node 22.14 or later in the 22 series. Run the following from the project root and open the printed address ending in `/hindcast/`. See [the clean checkout log](docs/checks/quickstart.txt) for an example including both plan modes and the paper.

```sh
cd web && npm ci && npm run dev
```

## What it is for

A saver can ask how much of a quoted probability is backed by history. A teacher can compare different years of retirement. A planning-tool builder can benchmark a model against simple alternatives. The exercise covers two fixed rules, drawing on savings or contributing toward a target in today’s purchasing power.

The [venture brief](docs/VENTURE.md) and [two-page print edition](docs/VENTURE.pdf) separate public signs of demand from a proposed comprehension test. The current dataset permits non-commercial use only.

The calculator runs locally in the browser. Its links use a ratio by default. A receipt compares the same method, plan type, horizon and ten-point probability band across many plan settings. It withholds a rate when fewer than 100 usable forecasts or fewer than two origin groups remain. The top band additionally requires 30 forecasts per retained group. There is no transfer to untested horizons. The historical wall separately replays the precise rule on every complete window, including years too early for model fitting.

## Data and samples

The [JST Macrohistory Database, release 6](https://www.macrohistory.net/database/) spans **18 economies, 1870–2020**. Only **16** have both required return series. Canada and Ireland are absent from scoring. [Coverage](results/data_audit/) includes missing years, flagged interpolations, unit checks and exclusions.

|Horizon|Origin years|Countries|Country-year pairs|Questions|
|---|---|---:|---:|---:|
|10 years|1891–2010|16|1696|15,264|
|20 years|1891–2000|16|1488|31,248|
|30 years|1891–1990|16|1302|27,342|

The [four generated worlds](src/hindcast/worlds.py) cover independent returns, shared shocks, disasters and a weak predictive feature. They are runnable examples and tests with no personal financial inputs.

## Method

At the end of a year, fit each algorithm with the data through that year. Draw paths or estimate a rate, issue a probability and wait for the full plan to end before including its outcome in any training or model selection. Test every method on the same eligible windows.

Give each country–year pair one vote, split equally across its eligible plans in the subset being studied. Descriptive rates pool those votes. For the registered comparisons, average within groups of forecast years, then give each group equal weight.

The domestic simulator fits a bell curve to local log returns. The US version exports US parameters. The world bootstrap replays short sequences across markets. A hidden Markov model learns regimes, a small ridge fit adjusts probabilities using yields, inflation and past returns, and a gate checks that adjustment against earlier results. Gradient boosting, pooled Gaussian draws and recalibration provide additional comparisons. See the [exact protocol](PREREGISTRATION.md).

## Evaluation against the baselines

Brier loss is the squared difference between a probability and a zero-or-one outcome. Lower is better. Each cell gives the historical direction and the mean difference in Brier loss, first minus second. Positive favors the second. **C1 at 20 years** is the focal comparison.

|Test|Scope|10 years|20 years|30 years|
|---|---|---:|---:|---:|
|C1 · Domestic Monte Carlo − world bootstrap|All|Supported (+0.0180)|Supported (+0.0165)|Inconclusive (+0.0224)|
|C2 · US Monte Carlo − world bootstrap|Outside US|Inconclusive (+0.0069)|Inconclusive (+0.0139)|Inconclusive (+0.0318)|
|C3 · World bootstrap − Hindcast|After warm-up|Inconclusive (-0.0230)|Inconclusive (-0.0148)|Inconclusive (-0.0034)|
|C4 · Base rate − Hindcast|After warm-up|Inconclusive (-0.0167)|Inconclusive (-0.0202)|Inconclusive (+0.0267)|

For the focal comparison the difference was +0.01651 across 6 groups, with a 95% reference interval [+0.00548, +0.02755]. In a shared-shock simulation, this interval recipe covered the oracle calibration target in 90.0% of 300 worlds. The simulation does not certify coverage for C1. The focal difference spanned +0.01546 to +0.01943 in 9 sensitivity runs.

Supported requires both a positive interval and positive differences at every offset of non-overlapping starts. Contradicted reverses both signs. Otherwise the comparison is inconclusive, or not testable with fewer than three groups. These are historical direction checks. Shared shocks, overlapping years and multiple comparisons preclude a simple significance claim. [All groups and offsets](results/confirmatory/comparisons.json) · [Alternatives](results/confirmatory/robustness.json).

> **Backtest disclosure**  
> Origins 1891–2010, outcomes 1892–2020. Compare base rates, domestic and US Monte Carlo, pooled history and learned methods. Domestic stocks and government bonds, opening cash flows, annual rebalancing, 0.2% annual asset fee, no taxes, trading costs or slippage. No filling of primary return gaps. [Prefix tests](tests/test_causality.py) remove and perturb future rows and labels. They cannot undo later revisions to the source.

## Limitations and risks

- The sample selects economies that are rich today. Gaps around wars and closures can flatter history. There is no global portfolio, other asset class, monthly spending, tax model, changing fee or flexible plan.
- Outcomes overlap even across calendar groups. The longest horizon leaves 4 groups in C1 and 3 after warm-up in C3. Calibration varies across eras. Some simulated intervals undercovered. No past frequency establishes a future one.
- Excess confidence can prompt overspending. The receipt shows variation and warns about thin evidence. Low estimates could discourage saving. Historical paths show where the rule broke. A seller might misuse the number as advice. The interface names costs, omissions and limits and makes no allocation recommendation.
- Verify fees, taxes, spending flexibility, other income, holdings and time horizon independently. The revised dataset ends in 2020 and permits non-commercial use only.

**Educational tool. Not advice, not a recommendation, not a promise.**

## How the analysis was blinded

We used synthetic outcomes, then [independent dummy labels](results/blinded/README.md) for a full dry run with actual input patterns. The [annotated registration](https://github.com/smb17118-ctrl/hindcast/tree/prereg-v1) preceded historical scoring. The [first-run manifest](results/run_manifest.json) fixes the data, lockfile and original outputs. [Changes since registration](DEVIATIONS.md) are public. The blind is procedural. AI systems have general knowledge of market history.

|Review question|Evidence|
|---|---|
|Technical depth · How does it work?|[Simulation](src/hindcast/forecasters.py), [learning](src/hindcast/learn.py), [inference](src/hindcast/inference.py)|
|Rigor and reproducibility · Can I verify it?|[Synthetic results](results/design_study/summary.json), [tests](tests/), [claims](results/claims.json), [full replay](docs/checks/ci-full.txt)|
|Financial relevance and honesty · What could go wrong?|[Stress tests](results/confirmatory/robustness.json), [historical limits](#limitations-and-risks), [responsible use](https://smb17118-ctrl.github.io/hindcast/#/limits)|
|Project quality · Can I use it?|[Quickstart](#quickstart), [automated checks](https://github.com/smb17118-ctrl/hindcast/actions), [browser tests](web/checks/), [visual identity](brand/)|

<details>
<summary>Read the visual abstract</summary>

![Question, methods, differences in observed frequencies, primary finding, adverse results and scope](paper/figures/visual-abstract.png)

</details>

## Repository map

- `src/hindcast/` and `tests/` contain the experiment and checks.
- `data/`, `results/` and `registry/` contain inputs, outputs and [future resolution dates](registry/).
- `templates/`, `paper/` and `brand/` contain the source text, checked references, figures and visual identity.
- `web/` contains the calculator, seed-controlled simulation worker, static assets and browser checks. `docs/` holds rerun evidence.

### Check or rebuild the published material

Run `uv run hindcast report --check` from the project root to compare the study, source text, tables, graphics and publication hashes. For full verification, use a clone with all tags and history. In `web/`, run `npm ci` and `npx playwright install chromium`. Return to the root and run `uv sync --locked --group publish` followed by `uv run hindcast verify`.

Verification runs a fresh quick replay and browser tests, checks the saved setup record and regenerates the [verification report](docs/ACCEPTANCE_REPORT.md). It needs network access to check the live site, links, remote registration and latest main workflow. Wait for that workflow to finish after a push. A local browser and research check can run independently with `uv run hindcast verify --milestone 8`. Reproduction works offline with installed packages.

For a container replay, build with `docker build -t hindcast .` and run `docker run --network none --rm hindcast`. The [archived build](docs/checks/release.json) includes the recorded checks inside the isolated container.

To regenerate, install the dependencies above, then run these commands from the root. The first command renders the text and chart sources. The next compiles the article and venture brief. The browser renders the images last.

```sh
uv run hindcast report
uv run --group publish python tools/publish.py
cd web && npm run build && node checks/preview.mjs graphics
```

## Attribution, licenses and citation

Jordà, Schularick and Taylor (2017), *Macrofinancial History and the New Business Cycle Facts*. Jordà, Knoll, Kuvshinov, Schularick and Taylor (2019), *The Rate of Return on Everything, 1870–2015*. See [full attribution](data/LICENSE-DATA.md) and [sources checked](paper/references_checked.md). Credit earlier withdrawal research and Tharp and Fitzpatrick’s Brier-score study of planning probabilities.

Original code [MIT](LICENSE). Data and derivatives CC BY-NC-SA 4.0. Original writing and figures CC BY 4.0 subject to data rights. Logo reserved. See [third-party notices](THIRD_PARTY_NOTICES.md).

### How to cite

Use [CITATION.cff](CITATION.cff), including the [registration commit](https://github.com/smb17118-ctrl/hindcast/commit/9839bf39a915c2a82b996b595034791fadb97b41) and dataset release. The publication record identifies the input and output of the [PDF build](paper/build.json).

**AI assistance.** Supplied design materials were AI-assisted. OpenAI Codex implemented the study, tests, product and drafts with substantial AI assistance. No language model generates the estimates. The project does not claim independent human replication.

Results fingerprint · `94c5fc3e123e852b7a2d2432305a3874994db997aaac4ef1610b1eecf61917d3`
