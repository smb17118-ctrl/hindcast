import {Grid,Head,Notice} from './common'
import {study,pct,sign,count} from './model'
export default function Evidence(){
 const high=study.high
 return <div className="evidence">
 <Head eyebrow="Evidence" title="Look past the headline odds.">{study.language.evidence}</Head>
 <div className="findings">
  <p><b>{pct(high.forecast)} quoted, {pct(high.observed)} observed.</b> Domestic Monte Carlo, {count(high.n)} forecasts at or above 90% for {high.h}-year plans. A gap of {sign(high.gap_pp)} points.</p>
  <p><b>The focal comparison</b> {study.grid['C1-20'].sentence} This compares complete methods.</p>
  <p><b>The learned correction</b> {study.grid['C3-30'].sentence} Neither final gate opened.</p>
 </div>
 <h2>Which comparisons held up?</h2>
 <p>Read the first method’s Brier error minus the second’s. Lower error is better, so positive numbers favor the second method. C1 at 20 years was the primary question.</p>
 <Grid/>
 <section className="surface panel"><h2>The same high odds met different eras.</h2>
 <p>When domestic Monte Carlo quoted at least 90% over {high.h} years, observed success ranged from {pct(high.range[0])} to {pct(high.range[1])}. These are overlapping windows grouped by forecast year.</p>
 <div className="scroll"><table><thead><tr><th>Origins</th><th>Questions</th><th>Forecast</th><th>Observed</th><th>Gap</th></tr></thead>
 <tbody>{[...high.periods].reverse().map(r=><tr key={r.first}><th>{r.first}–{r.last}</th><td>{count(r.n)}</td><td>{pct(r.forecast)}</td><td>{pct(r.observed)}</td><td>{sign(r.gap_pp)} pp</td></tr>)}</tbody></table></div></section>
 <h2>Check the record</h2>
 <p><a href={study.repo+'/tree/main/results/confirmatory'}>Results, sensitivity runs and calibration tables</a> · <a href={study.repo+'/blob/main/results/run_manifest.json'}>First-run manifest</a></p>
 <pre><code>{'git clone '+study.repo+'.git && cd hindcast\nuv sync\nuv run hindcast reproduce --quick'}</code></pre>
 <Notice/></div>
}
