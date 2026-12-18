#let ink = rgb("#0E1B2A")
#let toned = rgb("#4A5868")
#let blue = rgb("#1D4ED8")
#let tint = rgb("#EBF1FE")
#let warm = rgb("#F7F5F0")
#let orange = rgb("#B93C0A")
#let rule = rgb("#D9D4C7")
#let mono = "JetBrains Mono"
#let serif = "Fraunces"
#let mark = image("../brand/lockup.svg", width: 81pt, alt: "Hindcast")
#let repo = "https://github.com/smb17118-ctrl/hindcast"
#let site = "https://smb17118-ctrl.github.io/hindcast/"
#let src = "https://github.com/smb17118-ctrl/hindcast/blob/main/"
#let tag = repo + "/tree/prereg-v1"
#let out(url, body) = text(fill: blue, weight: 600, link(url, body))
#let num(body, size: 9pt) = text(font: mono, size: size, body)
#let small(body) = text(size: 9.3pt, fill: toned, body)
#let eyebrow(s) = text(font: mono, size: 8.8pt, weight: 600, fill: blue, tracking: .08em, s)
#let title(s) = heading(level:1, s)
#let sub(s) = heading(level:2, s)
#show heading.where(level:1): it => block(above: 11pt, below: 15pt)[#text(font: serif, weight: 600, size: 24pt, it.body)]
#show heading.where(level:2): it => block(above: 17pt, below: 8pt)[#text(font: serif, weight: 600, size: 15pt, it.body)]
#let strip(body) = block(width: 100%, fill: warm, inset: (x: 12pt, y: 10pt), radius: 5pt, above: 10pt, below: 10pt, body)
#let ref(id) = link("https://github.com/smb17118-ctrl/hindcast/blob/main/paper/references_checked.md#" + lower(id), text(size: 8.6pt, fill: blue, weight: 600, id))
#let tab(col, headers, rows, pad: 5pt, size: 9pt, emphasis: -1, names: 1) = {
  set text(size: size, font: mono)
  set par(leading: 2pt)
  table(
    columns: col,
    align: (x, y) => (if x < names { left } else { right }) + horizon,
    inset: (x: 4pt, y: pad),
    stroke: none,
    fill: (x, y) => if y == 0 { ink } else if y == emphasis { tint } else if calc.odd(y) { warm },
    table.header(..headers.map(v => text(font: "Inter", size: size, weight: 600, fill: white, v))),
    ..rows,
  )
}
#set document(title: "Hindcast — How much can 150 years tell us about a 30-year money plan?", author: "smb17118-ctrl", date: none)
#set page(paper: "a4", margin: (x: 48pt, top: 58pt, bottom: 55pt), header: [
  #grid(columns: (1fr, auto), align: (left + horizon, right + horizon), mark, eyebrow[RESEARCH NOTE  /  2026-12-18])
  #v(2pt)
  #line(length: 100%, stroke: .65pt + rule)
], footer: [
  #line(length: 100%, stroke: .65pt + rule)
  #v(2pt)
  #text(size: 8.2pt, fill: toned)[Educational use. No advice, recommendation or promise.]
  #h(1fr) #num[94c5fc3e123e  /  #context counter(page).display("1 / 1", both: true)]
])
#set text(font: "Inter", size: 11.2pt, fill: ink, lang: "en", hyphenate: false)
#set par(leading: 6pt, spacing: 10pt, justify: false)
#show strong: set text(weight: 600)
#show link: set text(fill: blue)

#eyebrow[PLANNING PROBABILITIES  /  INTERNATIONAL EVIDENCE]
#[
  #show heading.where(level:1): it => block(above: 11pt, below: 9pt)[
    #set par(leading: 8pt)
    #text(font: serif, size: 33pt, weight: 600, it.body)
  ]
  #title[How much can 150 years tell us \ about a 30-year money plan?]
]
#text(size: 13pt, fill: toned)[A blind, walk-forward audit across 18 economies, with usable returns in 16.]
#sub[Abstract]
A calculator reports a high chance of success. Would plans with similar forecasts have worked that often? We reconstruct forecasts using each year's prior history, withhold unfinished outcomes from learning, then score 73,854 overlapping questions. In the 30-year domestic Monte Carlo band of 90% and above, plans worked about *76 times in 100*. The mean forecast was 95.6%. Across 4 groups of start dates the observed rate ranged from 39.3% to 95.2%.

#image("figures/track-record.svg", width: 100%, alt: "Observed success by group for 7,013 high domestic forecasts over 30 years. 1891–1900, 39.3%. 1901–1930, 61.3%. 1931–1960, 83.2%. 1961–1990, 95.2%. ")
#small[Figure 1. The 7,013 questions span 806 country–origin pairs. Each pair gets equal weight within a sample. Mixes of countries and plans change across rows. Neighboring groups share outcome years.]

#sub[What earned a place in the calculator?]
In the focal 20-year test, the world bootstrap had lower error than domestic Monte Carlo. The interval and all spaced starts agreed on the direction. The mean difference in squared probability error (Brier loss) was #num[+0.0165], with descriptive limits #num[+0.0055] to #num[+0.0275]. The gated correction increased estimated error at every horizon. All three comparisons were inconclusive. Both gates closed at the 2020 cutoff. The calculator uses the world bootstrap for both plans.
#v(1fr)
#strip[*Scope.* These are historical comparisons of methods. They cannot pin down the chance of success for one person today. The full test table is on page 5.]
#out(site)[Open the calculator] #h(15pt) #out(tag)[Read the frozen protocol] #h(15pt) #out(repo)[Inspect the code and data]
#pagebreak()

#eyebrow[01  /  QUESTION, PRIOR WORK AND DATA]
#title[Which histories get a vote?]
Two questions can sound alike. In what fraction of recorded windows did a spending rule work? And when a forecasting method assigned a given probability, what happened next? The first question fixes the plan and replays history. The second fixes the information available to the method before each window. A replay fraction cannot answer both.

#sub[What prior work established]
Historical spending studies tested fixed withdrawal rules on past return sequences (#ref("Bengen"), #ref("Trinity")). International evidence challenges reliance on the US experience alone (#ref("Pfau"), #ref("ACO"), #ref("ACOS")). Tharp and Fitzpatrick already used Brier scores to compare US retirement simulations (#ref("TF")). We extend the question across countries, include saving and spending, and put a predeclared test of a learned correction beside a calculator's answer. We evaluate algorithms reconstructed here. We have no archive of commercial forecasts.

#sub[The information set]
We use the Jordà–Schularick–Taylor Macrohistory Database, release R6 (#ref("JST17"), #ref("JST19"), #ref("R6")). Its 2,718 country-years cover 1870–2020. Annual domestic stock and government bond total returns are in local currency. Multiply each nominal gross return by last year's price index divided by this year's. Require both assets and consecutive positive price levels. This leaves 2,212 investable rows. CAN and IRL lack paired returns. We keep extreme losses and the provider's 7 flagged equity return estimates in the main test.

#tab((auto,auto,1fr,1fr,auto,auto), ([Years],[Countries],[Forecast dates],[Outcome years],[Pairs],[Questions]), (
  [10],[16],[1891–2010],[1892–2020],[1,696],[15,264],
  [20],[16],[1891–2000],[1892–2020],[1,488],[31,248],
  [30],[16],[1891–1990],[1892–2020],[1,302],[27,342],
))
#small[Table 1. A pair is one country at one forecast date within a horizon. A question also specifies a plan. Different horizons can use the same pair. The underlying history ends in 2020.]

#sub[One decision date at a time]
At the close of year #emph[t], require at least 20 investable years each for the country and the US, and 200 pooled country-years. We issue a forecast before checking the future. We score it only after every year in its full term is observed, even for a plan that ran out earlier. A missing year can remove many windows around wars or other disruptions.

#strip[*Information boundary.* At the end of 1891, a 30-year forecast covers 1892–1921. Its label first becomes available at the close of 1921. The 1892 forecast shares 29 outcome years with it. The forecast for 1892 cannot learn from that unfinished plan.]
#v(5pt)
#let yearsRow(first, second) = grid(columns:(78pt,1fr,91pt), align:(left+horizon,left+horizon,right+horizon),
  num[Start #first], grid(columns: (1fr,) * 31, gutter:1pt, ..range(31).map(i =>
    rect(width:100%,height:9pt,fill: if i==second { white } else if i == 0 or i==30 { toned } else { blue }))),
  num[Ends #(first + 30)])
#yearsRow(1891, 30)
#v(3pt)
#yearsRow(1892, 0)
#small[One square per year. The central 29 blue years enter both tests. Only one year changes at each end.]

#v(1fr)
#small[Source files were cross-checked in spreadsheet and Stata formats for support. These are revised series. Their earlier values can reflect information assembled later. We cannot reconstruct historical publication delays.]
#pagebreak()

#eyebrow[02  /  METHOD]
#title[Fit today. Wait for the outcome.]
#sub[Plans and cash flows]
We test 51 rules. A spend-down plan starts with one unit and withdraws 3, 4, 5 or 6 percent of that initial amount at the start of each year for 20 or 30 years. Success means funding every withdrawal, allowing exact final depletion. A saver pays in one unit at each year's start for 10, 20 or 30 years. The goal equals the sum of those deposits compounded at a benchmark real rate of 0, 2 or 4 percent for their remaining terms. We charge no second fee on that goal.

Each year we rebalance after the cash flow to 30, 60 or 90 percent in stocks, with the rest in domestic bonds. Multiply the balance by the weighted gross real return and by 0.998. That is one annual fee of 0.2 percent. We omit taxes and trading frictions.

#sub[Comparators]
#tab((68pt,1fr), ([Key],[Rule at the forecast date]), (
  [CLIM], [#text(font:"Inter")[For the same rule, add one to prior successes and two to the resolved count. Divide.]],
  [TMC], [#text(font:"Inter")[Draw independent pairs of log returns from a fitted domestic Gaussian law.]],
  [USMC], [#text(font:"Inter")[Fit that Gaussian on US returns and apply it to every country.]],
  [POOL], [#text(font:"Inter")[Fit the same Gaussian on pooled returns to help separate the changes in C1.]],
  [WB], [#text(font:"Inter")[Start at a uniform investable country-year. Continue in-country with probability 0.8 when possible. Otherwise restart. Gaps and sample ends shorten blocks.]],
  [HMM], [#text(font:"Inter")[Fit two pooled Gaussian regimes every fifth year. Filter the country's state to the origin, reset at gaps and transition before forecasting.]],
), names: 2, size: 9.4pt, pad: 5.5pt)
#small[Table 2. Each historical simulator shares 4,000 paired asset paths across plans at an origin. Divide hits plus 0.5 by paths plus one. WB adapts block resampling (#ref("PR")). HMM allows changing regimes (#ref("Hamilton")).]

#sub[Learning with a label embargo]
Only earlier questions that have fully resolved enter training. Reweight within every sample so each country–origin pair counts once. Fit by plan type after 300 questions with both outcomes. Keep the original WB forecasts and feature values. Until then use WB.

*RECAL* refits an intercept and slope on WB log odds. *TILT* keeps those log odds as an offset and adds four slopes. Features are log dividend yield, log gross long yield less trailing log inflation, that inflation and trailing real stock log returns. We average over five years for inflation and ten for stocks. Standardize through each date, clip at three standard deviations and replace missing scores with zero. Ridge strength is 0.2 times the fitted count for TILT.

*HINDCAST* admits TILT only if it beat WB on at least 300 resolved forecasts made with a fitted TILT. Ties close the gate. *GBM* fits boosted trees every fifth year using the same features plus plan terms and WB log odds, with no early stopping. The #out(tag)[registration] fixes all tuning choices.

#strip[*What a slope changes.* If WB gives probability p and z is the vector of standardized features, TILT sets log odds to #num[log(p / (1 − p)) + z′γ]. There is no free intercept. Setting each feature to zero leaves the WB probability unchanged, even with an open gate.]
#pagebreak()

#eyebrow[03  /  DESIGN STUDY]
#title[How hard is the test to pass?]
We tested the design on artificial histories before scoring real plans. Each world has 18 countries and the same calendar length as the release. IID draws independent years and countries. GLOBAL shares half the innovation variance across countries. REGIME adds persistent local and global disasters. In PRED a persistent state predicts returns. The other worlds supply a noise predictor.

#sub[S1. Coverage with a simulated oracle]
In 300 histories each for IID and GLOBAL we checked a calibration gap and a Brier difference between probabilities shifted by ±0.5 on the log-odds scale. The oracle used 200,000 paths. An independent two-million-path reference approximated each true probability. The gap target is truth less the oracle. The shifted target is the difference of squared distances from truth. Neither target has to vanish.

#tab((1.45fr,.75fr,1fr,1fr,1.12fr,1.12fr), ([Outcome],[Years],[IID group],[IID naive],[Global group],[Global naive]), (
  [Calibration],[10],[92.7%],[99.7%],[93.0%],[90.7%],
  [Calibration],[20],[88.7%],[99.0%],[90.0%],[78.0%],
  [Calibration],[30],[89.7%],[98.0%],[90.0%],[68.0%],
  [Shifted Brier],[10],[92.0%],[99.7%],[93.7%],[90.3%],
  [Shifted Brier],[20],[89.0%],[99.3%],[90.3%],[78.0%],
  [Shifted Brier],[30],[91.3%],[98.3%],[89.7%],[69.3%],
),emphasis: 3)
#small[Table 3. Share of intervals containing the target at a nominal 95%. For the highlighted shared-shock gap the Monte Carlo standard errors were 1.7 and 2.7 percentage points. Reference probabilities also have simulation error. The lowest GLOBAL group result was 89.7%. The rule to use 99% limits below 88% coverage did not fire.]

#sub[S2 and S3. Does the correction learn a real signal?]
#tab((1.3fr,1fr,1fr,1fr,1fr,1fr), ([World],[WB loss],[RECAL Δ],[TILT Δ],[Gated Δ],[SD of Δ]), (
  [IID],[0.1767],[+0.0024],[+0.0001],[-0.00003],[0.00033],
  [GLOBAL],[0.1891],[+0.0233],[+0.0003],[+0.00005],[0.00028],
  [REGIME],[0.2275],[+0.0166],[+0.0004],[+0.00012],[0.00046],
  [PRED],[0.1810],[+0.0029],[−0.0032],[-0.00252],[0.00198],
),emphasis: 4)
#small[Table 4. Each row averages 20 independently generated worlds with the whole fitting and gating procedure. Here Δ is pooled loss minus WB. Negative favors the adjustment. SD describes the gated difference across worlds.]

Using only synthetic results, we kept the registered penalty of 0.2 under a harm threshold of 0.001 in IID or REGIME. Under PRED, the average gated change was #num[−0.0025]. Even in this favorable setting C3 at 20 years met the full directional rule in only 3 of 20 worlds.

#strip[*Why a simple bootstrap can mislead.* The naive 30-year calibration interval captured the target in 98.0% of IID worlds and 68.0% of GLOBAL worlds. A common shock leaves less information than a count of countries suggests.]
#v(1fr)
#small[The #out(src+"results/design_study/summary.json")[simulation tables] also report sign stability, dispersion and inclusion of a leave-one-world-out mean. These are noisy diagnostics. Oracle coverage cannot validate the learned contrasts.]
#pagebreak()

#eyebrow[04  /  PRE-REGISTRATION AND RESULTS]
#title[All planned comparisons]
An independent dummy target let the pipeline run without revealing real outcomes. We locked code, inputs, tests, seeds and decision language under #out(tag)[prereg-v1] before the first historical scoring run. This protects the sequence of decisions. Familiarity with economic history and revised records prevents absolute blindness.

#sub[How to read the verdict grid]
Brier loss is the squared difference between probability and outcome (#ref("Brier"), #ref("GR")). We subtract the second loss from the first on identical questions. *Positive favors the second method.* C1 compares domestic simulation with world blocks. C2 tests the US fit abroad. C3 and C4 start only once TILT was fitted at issuance and include periods with a closed gate.

#tab((auto,1.4fr,auto,auto,1fr,1.9fr,auto), ([Test],[First − second],[N],[q],[Mean],[Group limits],[Verdict]), (
  [C1-10],[TMC − WB],[15,264],[12],[+0.0180],[+0.0029 / +0.0330],[#text(font:"Inter", weight: 700)[Supported]],
  [C1-20],[TMC − WB],[31,248],[6],[+0.0165],[+0.0055 / +0.0275],[#text(font:"Inter", weight: 700)[Supported]],
  [C1-30],[TMC − WB],[27,342],[4],[+0.0224],[−0.0074 / +0.0521],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C2-10],[USMC − WB],[14,184],[12],[+0.0069],[−0.0222 / +0.0361],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C2-20],[USMC − WB],[28,938],[6],[+0.0139],[−0.0229 / +0.0507],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C2-30],[USMC − WB],[25,242],[4],[+0.0318],[−0.0591 / +0.1227],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C3-10],[WB − HINDCAST],[14,184],[11],[−0.0230],[−0.0601 / +0.0141],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C3-20],[WB − HINDCAST],[27,951],[5],[−0.0148],[−0.0402 / +0.0107],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C3-30],[WB − HINDCAST],[24,183],[3],[−0.0034],[−0.0148 / +0.0080],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C4-10],[CLIM − HINDCAST],[14,184],[11],[−0.0167],[−0.0517 / +0.0183],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C4-20],[CLIM − HINDCAST],[27,951],[5],[−0.0202],[−0.0880 / +0.0476],[#text(font:"Inter", weight: 400)[Inconclusive]],
  [C4-30],[CLIM − HINDCAST],[24,183],[3],[+0.0267],[−0.0279 / +0.0813],[#text(font:"Inter", weight: 400)[Inconclusive]],
),pad: 5pt, size: 8.8pt, names: 2, emphasis: 2)
#small[Table 5. N counts questions, q counts calendar groups. The suffix gives years. The shaded 20-year C1 was focal. The other 11 comparisons were secondary. We make no adjustment for multiple comparisons and no claim of general superiority.]

#sub[Why so few groups?]
Group forecast dates backward in horizon-length blocks. Merge a first fragment shorter than one third of a horizon. Give each group mean equal weight. We show a 95% t reference interval using q − 1 degrees of freedom. Overlap at boundaries, shared shocks and common training histories can violate independence (#ref("IM")). We use this interval descriptively.

A supported direction requires at least three groups, a strictly positive interval and positive means at every offset when starts are spaced one horizon apart. A strictly negative mirror result is contradicted. Otherwise the result is inconclusive, or untestable with too few groups. Even spaced starts share fitted histories.

#strip[*Focal check.* The 6 group means ranged from #num[+0.0014] to #num[+0.0320]. The 20 spaced-start means ranged from #num[+0.0080] to #num[+0.0319]. A naive resampling of countries and ten-year blocks returned #num[+0.0017 / +0.0363]. It ignores boundary dependence and need not always be narrower.]
#pagebreak()

#eyebrow[05  /  DESCRIPTIVE RESULTS]
#title[Where forecasts miss]
For a calibrated forecast, plans assigned the same probability work at about that frequency. At 30 years, variation between groups of start dates makes a pooled average easy to overread.

#image("figures/reliability.svg", width:100%, alt:"Calibration diagrams for 30-year plans with group ranges. Mean forecasts run horizontally and observed successes vertically. Points below the diagonal indicate overprediction.")
#small[Figure 2. Each dot compares a band's mean forecast (horizontal) with observed success (vertical). Whiskers span group frequencies. The diagonal marks agreement. We require 100 questions and two groups per band. For 90% and above each retained group needs 30 forecasts. Both plan types enter here. The receipt separates them.]

*Hindcast's own high band.* For 2,740 questions the mean quote was 97.5% and the observed rate was 49.6%. The 2 qualifying groups span 1891–1930 starts (42.4% to 52.9%). This is a different sample from Figure 1 and cannot be used to rank the methods.

#sub[The ranking depends on what is averaged]
#tab((1.45fr,1fr,1fr,1fr,1fr,1fr,1fr),([Method],[Brier],[Skill %],[Log loss],[US],[Non-US],[Fitted]), (
[CLIM],[0.22303],[+0.000],[0.6542],[0.2240],[0.2230],[0.2221],
[TMC],[0.23983],[-7.533],[0.7771],[0.1459],[0.2470],[0.2238],
[USMC],[0.23066],[-3.420],[0.7759],[0.1460],[0.2371],[0.2125],
[POOL],[0.22486],[-0.820],[0.7092],[0.1563],[0.2301],[0.2089],
[WB],[0.22302],[+0.004],[0.7003],[0.1654],[0.2274],[0.2071],
[HMM],[0.22709],[-1.821],[0.7302],[0.1594],[0.2322],[0.2096],
[RECAL],[0.27394],[-22.826],[0.8255],[0.2524],[0.2756],[0.2600],
[TILT],[0.23436],[-5.080],[0.7381],[0.1705],[0.2392],[0.2187],
[HINDCAST],[0.23350],[-4.692],[0.7366],[0.1717],[0.2382],[0.2184],
[GBM],[0.27740],[-24.377],[0.8410],[0.2627],[0.2785],[0.2659],
),size:8.6pt,pad:3.8pt,emphasis:5)
#small[Table 6. Pooled pair weights, all horizons. Skill is one minus loss relative to CLIM. Log loss clips probabilities to 0.005–0.995. Last columns give Brier loss at home in the US (5,490 questions), abroad (68,364) and after TILT becomes available (66,318). Table 5 instead averages calendar groups within horizons.]

At 30 years, WB's pooled loss was 0.2350 for saving and 0.2738 for spending. CLIM scored 0.2606 and 0.2381 respectively. Across all questions, WB and base rates nearly tied. Pooling, the distribution and persistence all change in C1. POOL helps isolate one change, but the test cannot identify which change mattered.

#strip[*Brier components.* With ten bands, WB has reliability loss 0.0172 minus resolution 0.0087 plus uncertainty 0.2129 (#ref("Murphy")). This gives 0.2215 after binning. The continuous score adds a residual of +0.0015 because forecasts vary within bands.]
#pagebreak()

#eyebrow[06  /  DIAGNOSTICS]
#title[Countries, timing and the gate]
#grid(columns:(1fr,1fr), gutter:10pt,
  image("figures/geography.svg", width:100%, alt:"Domestic 30-year Brier loss by country and group. Dashes denote missing histories. A full text table is available in the Evidence page."),
  image("figures/coefficients.svg",width:100%,alt:"Four coefficient paths per plan type, with activation bars. spend, 32 open years. save, 11 open years. "),
)
#small[Figure 3. Left, 30-year TMC. Darker cells mean larger error. Coverage and case mix vary. Right, fitted slopes run left to right over 1891–2020 with zero centered. Blue strips mark years admitted by the gate. See #out(site+"#/evidence")[Evidence] for counts and the #out(src+"results/confirmatory/detail.json")[annual series] for exact paths.]

By 2020, the gate had 37,530 earlier resolved fitted savings predictions and 28,788 for spending. TILT minus WB loss was #num[+0.0181] and #num[+0.0022] respectively. Both were positive, so neither correction entered the current release. A gate can admit a correction just as its advantage fades.

#sub[Savings ranges cost width]
We start with WB's 10th and 90th percentiles of log final wealth relative to deposits. After 100 earlier resolutions per horizon, expand both ends by a nonnegative order statistic of prior misses. Count each asset mix once per country, date and horizon, irrespective of goal. The idea draws on quantile calibration (#ref("RPC"), #ref("BCRT")). Dependence precludes a coverage guarantee.

#tab((auto,1fr,1fr,1fr,1.8fr,1.6fr),([Years],[Paths],[Raw],[Adjusted],[Group span],[Log widths]),(
  [10],[4,728],[71.1%],[82.7%],[18.0%–99.8%],[0.76 to 1.05],
  [20],[3,894],[74.3%],[89.1%],[75.1%–96.9%],[1.16 to 2.04],
  [30],[2,988],[69.8%],[90.3%],[81.0%–100.0%],[1.52 to 2.88],
),size:8.8pt,pad:4pt)
#small[Table 7. Empirical coverage of an 80% range on identical windows. The span uses adjusted rates. Log widths are means. The adjusted 10-year average masks a group as low as 18.0%.]

#strip[*How a range widens.* Record the larger of lower minus actual and actual minus upper, on a log scale. Among n earlier observations take the value at rank #num[ceil(0.8 × (n + 1))]. If that value is negative, use zero. For an untested horizon the calculator shows a raw range without transferring this adjustment.]
#pagebreak()

#eyebrow[07  /  SENSITIVITY AND RESPONSIBLE USE]
#title[What could change the answer?]
#sub[Robustness]
We changed one assumption at a time and reran the relevant procedures. The table compares 20-year Brier differences on the same terms as the main grid. Each run forms its own eligible sample. None changed the registered procedure.

#tab((1.95fr,1.1fr,1fr,1fr,1fr,1fr),([Change],[All N],[C1],[C2],[C3],[C4]),(
[Primary],[73,854],[+0.0165],[+0.0139],[−0.0148],[−0.0202],
[No fee],[73,854],[+0.0161],[+0.0129],[−0.0152],[−0.0211],
[1% fee],[73,854],[+0.0194],[+0.0172],[−0.0139],[−0.0161],
[3-year blocks],[73,854],[+0.0170],[+0.0145],[−0.0144],[−0.0198],
[10-year blocks],[73,854],[+0.0155],[+0.0128],[−0.0152],[−0.0215],
[2,000 paths],[73,854],[+0.0165],[+0.0139],[−0.0148],[−0.0202],
[8,000 paths],[73,854],[+0.0166],[+0.0139],[−0.0148],[−0.0202],
[Remove flags],[72,612],[+0.0168],[+0.0125],[−0.0141],[−0.0183],
[Zero fill],[79,680],[+0.0171],[+0.0145],[−0.0135],[−0.0198],
[Tail fill],[79,680],[+0.0176],[+0.0153],[−0.0131],[−0.0206],
),size:8.8pt,pad:4pt,emphasis:1)
#small[Table 8. All N counts questions across horizons before comparison restrictions. Blocks have nominal mean lengths. Flag removal masks flagged equity returns and yields. Fills apply only to interior gaps. Tail fill uses a pooled, asset-specific fifth percentile from earlier years. See #out(src+"results/confirmatory/robustness.json")[all horizons].]

C1 ranged from #num[+0.0155] to #num[+0.0194] in these 9 variants. In a separate check, a three-state regime model scored 0.2323 over 73,854 questions. The two-state model scored 0.2271 and domestic Monte Carlo scored 0.2398. These are descriptive comparisons on related histories.

#sub[Limitations]
The 18 economies are rich today, a survivor sample. Missing histories can coincide with catastrophes. Filling gaps cannot restore vanished markets. We use annual domestic stocks and bonds, with no international diversification, other assets or taxes. One fee and fixed rules replace costs and responses that vary across households. The data end in 2020 and permit non-commercial use only.

The longest C1 has 4 overlapping origin groups. Calibration changes across eras. Some synthetic intervals covered less often than their nominal level. A household cannot infer a precise future probability from this record. Custom plans can fall outside the tested grid.

#sub[Who could be harmed?]
A person might overspend after seeing high odds. The receipt shows the range across eras and withholds thin estimates. A low number might discourage saving. The wall shows contrasting histories and lets users inspect assumptions. A seller might present a result as advice. Notices and costs travel with the receipt. These measures cannot prevent selective quotation.

#v(1fr)
#small[See #out(site+"#/limits")[Limits] for examples. A browser scenario holds the recorded market information fixed at 2020. Changing the inputs cannot turn that date into a reading of current conditions.]
#pagebreak()

#eyebrow[08  /  REPRODUCIBILITY AND SOURCES]
#title[How to check this work]
#sub[Reproducibility statement]
Clone the #out(repo)[repository], run #num[uv sync], then #num("uv run hindcast reproduce --quick"). Omit the flag to rerun the entire design study. Each replay uses the bundled input and compares against the preserved results. The #out(src+"results/run_manifest.json")[manifest] records 1 initial scoring run. The #out(src+"registry/README.md")[registry] holds 32 unscored scenarios reconstructed at 2020 and published in 2026. Their first years had already elapsed at publication. Later revisions to history can affect future evaluation.

#strip[
  #set par(leading: 4pt, spacing: 5pt)
  #num[Python 3.12.16  /  seed 20261217  /  prereg-v1  /  9839bf39a915] \
  #num(size: 8.4pt)[Input    c1bb91fe56ea50d4f27af5c0fc897d481e89ae38ce41eaecab62134c9354981d] \
  #num(size: 8.4pt)[Results  94c5fc3e123e852b7a2d2432305a3874994db997aaac4ef1610b1eecf61917d3]
]
#sub[AI assistance]
The supplied design materials were AI-assisted. OpenAI Codex implemented and tested the study and site, and drafted the text with substantial AI assistance. No language model supplies probability estimates. This process gives no independent certification of the analysis.

#sub[References]
#small[Select a title for its source. The #out("https://github.com/smb17118-ctrl/hindcast/blob/main/paper/references_checked.md")[verification log] lists publication details, uses and access dates. Data and adaptations are CC BY-NC-SA 4.0. Original text and figures are CC BY 4.0 subject to those data rights.]
#v(6pt)
#block[
  #set text(size: 9.05pt)
  #set par(leading: 3.25pt, spacing: 5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[JST17], [Ò. Jordà, M. Schularick & A. M. Taylor (2017). #link("https://www.macrohistory.net/database/")[Macrofinancial History and the New Business Cycle Facts].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[JST19], [Ò. Jordà, K. Knoll, D. Kuvshinov, M. Schularick & A. M. Taylor (2019). #link("https://ideas.repec.org/a/oup/qjecon/v134y2019i3p1225-1298..html")[The Rate of Return on Everything, 1870–2015].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[R6], [MacroFinance & MacroHistory Lab (2022). #link("https://www.macrohistory.net/app/download/9918957869/JST_RORE_Documentation_R6.pdf?t=1658254098")[JST Macrohistory Database, sixth release documentation].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[Bengen], [W. P. Bengen (1994). #link("https://www.financialplanningassociation.org/sites/default/files/2021-04/MAR04%20Determining%20Withdrawal%20Rates%20Using%20Historical%20Data.pdf")[Determining Withdrawal Rates Using Historical Data].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[Trinity], [P. L. Cooley, C. M. Hubbard & D. T. Walz (1998). #link("https://www.researchgate.net/profile/Carl-Hubbard/publication/265279441_Retirement_Savings_Choosing_a_Withdrawal_Rate_That_Is_Sustainable/links/5493660c0cf22d7925da3016/Retirement-Savings-Choosing-a-Withdrawal-Rate-That-Is-Sustainable.pdf")[Retirement Savings: Choosing a Withdrawal Rate That Is Sustainable].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[Pfau], [W. D. Pfau (2010). #link("https://www.financialplanningassociation.org/sites/default/files/2021-10/DEC10%20JFP%20Pfau%20PDF.pdf")[An International Perspective on “Safe Withdrawal Rates”: The Demise of the 4 Percent Rule?]])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[ACO], [A. Anarkulova, S. Cederburg & M. S. O’Doherty (2022). #link("https://ideas.repec.org/a/eee/jfinec/v143y2022i1p409-433.html")[Stocks for the long run? Evidence from a broad sample of developed markets].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[ACOS], [A. Anarkulova, S. Cederburg, M. S. O’Doherty & R. Sias (2025). #link("https://www.cambridge.org/core/journals/journal-of-pension-economics-and-finance/article/safe-withdrawal-rate-evidence-from-a-broad-sample-of-developed-markets/5D6C1EBBAFE135FC27D236C9F46E677F")[The “safe withdrawal rate”: Evidence from a broad sample of developed markets].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[TF], [D. Tharp & J. Fitzpatrick (2023). #link("https://www.kitces.com/blog/monte-carlo-models-simulation-forecast-error-brier-score-retirement-planning/")[How Different Monte Carlo Models Perform In The Real World: Assessing Quality Of Predictiveness In Retirement Income Forecasting Models].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[Brier], [G. W. Brier (1950). #link("https://viterbi-web.usc.edu/~shaddin/teaching/cs699fa17/docs/Brier50.pdf")[Verification of Forecasts Expressed in Terms of Probability].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[Murphy], [A. H. Murphy (1973). #link("https://www.researchgate.net/publication/234395762_A_New_Vector_Partition_of_the_Probability_Score")[A New Vector Partition of the Probability Score].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[GR], [T. Gneiting & A. E. Raftery (2007). #link("https://sites.stat.washington.edu/raftery/Research/PDF/Gneiting2007jasa.pdf")[Strictly Proper Scoring Rules, Prediction, and Estimation].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[PR], [D. N. Politis & J. P. Romano (1994). #link("https://users.ssc.wisc.edu/~bhansen/718/Politis%20Romano.pdf")[The Stationary Bootstrap].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[Hamilton], [J. D. Hamilton (1989). #link("https://ideas.repec.org/a/ecm/emetrp/v57y1989i2p357-84.html")[A New Approach to the Economic Analysis of Nonstationary Time Series and the Business Cycle].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[IM], [R. Ibragimov & U. K. Müller (2010). #link("https://www.princeton.edu/~umueller/tstat.pdf")[t-Statistic Based Correlation and Heterogeneity Robust Inference].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[RPC], [Y. Romano, E. Patterson & E. Candès (2019). #link("https://proceedings.neurips.cc/paper_files/paper/2019/hash/5103c3584b063c431bd1268e9b5e76fb-Abstract.html")[Conformalized Quantile Regression].])
  #v(4.5pt)
  #grid(columns: (49pt,1fr), align:left, num(size:8pt)[BCRT], [R. F. Barber, E. J. Candès, A. Ramdas & R. J. Tibshirani (2023). #link("https://projecteuclid.org/journals/annals-of-statistics/volume-51/issue-2/Conformal-prediction-beyond-exchangeability/10.1214/23-AOS2276.pdf")[Conformal Prediction Beyond Exchangeability].])
  #v(4.5pt)
]
// results 94c5fc3e123e852b7a2d2432305a3874994db997aaac4ef1610b1eecf61917d3
