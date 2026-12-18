<img src="brand/hindcast-mark.svg" width="64" alt="Hindcast">

# Hindcast

Money forecasts that show their track record.

This study is under construction. It asks how often simulated probabilities of reaching a savings goal or funding withdrawals would have matched subsequent history. No historical plans have been scored yet. The design will be frozen before scoring.

With Python 3.12 and uv, run `uv sync --locked`, then `uv run hindcast demo` for a seeded synthetic example. Run `uv run pytest` for model checks and `uv run hindcast design-study --quick` for the smaller, disposable simulation study. The full synthetic study is in [results](results/design_study/summary.json).

Every year the models have access only to the past. A savings plan enters training only when its full term is over. So does a spending plan, even if money ran out early. Neighboring windows overlap. The calendar summaries describe a range of experience, without assuming that each plan is a fresh experiment.

Educational tool. Not advice, not a recommendation, not a promise.

Code under MIT. Data and derived data under CC BY-NC-SA 4.0. Original text and figures under CC BY 4.0 subject to data rights. Logo reserved. AI assistance includes research design, code, tests and writing.
