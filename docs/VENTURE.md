# Hindcast · Venture brief

## 1 / 2 · The decision behind the number

A person looking at a retirement plan sees nine chances in ten. A calculator builder faces a harder question. When this procedure gave those odds before, how often did a comparable plan work? An independent benchmark could help the builder explain the evidence and notice when it runs out.

### Evidence of need

**Households.** In its May 2026 report, the [US Federal Reserve](https://www.federalreserve.gov/publications/2026-economic-well-being-of-us-households-in-2025-executive-summary.htm) found that 35% of non-retirees thought their retirement saving was on track in 2025. This measures perceived progress. It cannot tell us how many people want a calculator.

**Planning conversations.** A [2024 eMoney case study, page 4](https://emoneyadvisor.com/wp-content/uploads/2024/07/eMoney-CaseStudy_Beratung-Advisors.pdf) describes one firm using probabilities with clients. [Tharp and Fitzpatrick (2023)](https://www.kitces.com/blog/monte-carlo-models-simulation-forecast-error-brier-score-retirement-planning/) evaluated retirement models by scoring earlier predictions. A single vendor example cannot establish how widely a practice is used.

**Public feature requests.** One [2024 suggestion on ProjectionLab’s public board](https://changemap.co/projectifi/projectifi/task/9244-change-default-historical-mc-sim/) raised the risk of treating overlapping simulations as separate evidence. A [2025 suggestion](https://changemap.co/projectifi/projectifi/task/10620-filter-historical-chance-of-success/) asked to examine different starting conditions. These public posts identify concrete questions to test. Neither post evaluates Hindcast.

### What is already available?

[FIRECalc](https://firecalc.com/intro.php) replays spending across historical starts. [Pfau](https://www.financialplanningassociation.org/sites/default/files/2021-10/DEC10%20JFP%20Pfau%20PDF.pdf) and [Anarkulova and colleagues](https://www.cambridge.org/core/journals/journal-of-pension-economics-and-finance/article/safe-withdrawal-rate-evidence-from-a-broad-sample-of-developed-markets/5D6C1EBBAFE135FC27D236C9F46E677F) examined international withdrawal outcomes. Our proposed contribution is a reusable record of prior probability forecasts, with the matching rule, misses, calendar variation and a visible refusal to report thin evidence.

### The initial customer hypothesis

An independent planning-tool developer or financial educator could test the receipt without changing a client's portfolio or collecting a household profile. The immediate value to measure is whether readers can distinguish simulated odds from observed frequency. Interest in a problem is weaker evidence than a request to integrate or pay. We have no direct evidence of either for Hindcast.

> **What a reader would see.** For 2,740 historical 30-year Hindcast forecasts above or equal to 90%, the average quote was 97.5%. Plans worked 49.6% of the time. Only 2 groups qualified, spanning 1891–1930 starts. A builder can show that age and scarcity beside the estimate. [See the full record](https://smb17118-ctrl.github.io/hindcast/#/evidence).

All external links were checked 2026-12-18 UTC. [Source notes](../paper/references_checked.md) record authors, publication details and scope.

<!-- pagebreak -->

## 2 / 2 · A path to adoption

### Start with a free benchmark

The [calculator](https://smb17118-ctrl.github.io/hindcast/) and [reproducible tests](https://github.com/smb17118-ctrl/hindcast) are available now. A builder can inspect how a fixed model scored before considering integration. The current learned layer illustrates why this matters. It failed the activation rule for both plan types at the 2020 cutoff. A useful audit must be able to deliver an unfavorable answer.

### Test the receipt before building a service

**Comprehension test.** In a proposed opt-in study, randomly show a simulated plan alone or with the receipt. Ask readers to identify the simulation, the observed rate and a reason the future may differ. Predefine the main outcome as answering all three correctly. Track mistaken certainty separately. Use fictional plans. Redesign if comprehension stalls or misplaced confidence rises.

**Embedding pilot.** Offer an offline component and a versioned API contract to willing non-commercial testers. A request would contain a method identifier, assumptions, term, rule and probability band. Return the sample definition, frequencies, period counts, history limits, data vintage and a hash. An unknown method gets no borrowed record. Measure successful independent reproductions and repeat use before hosting anything.

**Vendor audit.** Only with suitable data rights, ask vendors to freeze model versions and supply dated, de-identified forecasts. Score at maturity using a published test plan. Keep improvements separate from prior evaluations. A [resolution registry](../registry/) can make later changes visible. Its current 32 scenarios were reconstructed after 2020 and are unscored. A future prospective record would require publication before outcomes begin.

### Conditions for stopping

**Rights and regulation.** [JST terms](../data/LICENSE-DATA.md) restrict data and adaptations to non-commercial use. Obtain separately licensed histories and rerun the benchmark before commercial work. [FINRA Rule 2214](https://www.finra.org/rules-guidance/rulebooks/finra-rules/2214) addresses member tools and disclosures. An [October 2026 SEC order](https://www.sec.gov/files/rules/sro/finra/2026/34-106675.pdf) approved a conditional amendment concerning projections under Rule 2210. Neither establishes permission or compliance here. Obtain independent review before offering a service.

**Evidence.** Many overlapping windows can represent only a few eras. Withhold unsupported bands. Decline any integration that removes limitations or presents simulations as individual recommendations.

> **First decision.** Keep the tool free while testing whether readers understand it. Before investing in a hosted service, seek independent reproduction by a builder, repeat use of the prototype and written clearance for the data. Publish negative results as well.

Sources checked 2026-12-18 UTC. Educational tool. Not advice, not a recommendation, not a promise.

<!-- results 94c5fc3e123e852b7a2d2432305a3874994db997aaac4ef1610b1eecf61917d3 -->
