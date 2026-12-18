import { Grid, Head, Loading, Notice, useResource } from './common'
import { study, pct, sign, count, jump } from './model'
import { Countries, High, Intervals, Reliability } from './Charts'
import { Scores, Experiments, Sensitivity } from './Tables'
import type { Audit } from './audit'
import './research.css'

function Check() {
  const run = study.run
  return (
    <section id="run" tabIndex={-1} className="manifest">
      <h2>Check the record</h2>
      <p>
        The <a href={study.repo + '/blob/main/results/run_manifest.json'}>first-run manifest</a>{' '}
        records {run.unblindings} historical reveal. The{' '}
        <a href={study.repo + '/tree/main/results/confirmatory'}>archived tables</a> include the
        full forecast comparisons, sensitivity runs and calibration data.
      </p>
      <details>
        <summary>Run identifiers and checksums</summary>
        <dl>
          {Object.entries({
            'Frozen tag': run.tag,
            'Tag object': run.tag_object,
            'Frozen commit': run.freeze_commit,
            Seed: run.seed,
            'Started (UTC)': run.started,
            'Finished (UTC)': run.finished,
            'Data SHA-256': run.data_sha256,
            'Dependency lock SHA-256': run.lock_sha256,
            'Ledger SHA-256': study.hash,
            ...run.outputs,
          }).map(([key, v]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>
                <code>{v}</code>
              </dd>
            </div>
          ))}
        </dl>
      </details>
      <h3>Reproduce from the original data</h3>
      <p>
        Start with Git and uv. The workbook, dependency locks, design seeds and reference outputs
        are included.
      </p>
      <pre>
        <code>
          {'git clone ' +
            study.repo +
            '.git && cd hindcast\nuv sync\nuv run hindcast reproduce --quick'}
        </code>
      </pre>
      <p>
        The quick run checks the historical study, all sensitivity runs and two synthetic seeds. For
        every design world, run <code>uv run hindcast reproduce</code>. Run{' '}
        <code>uv run hindcast report --check</code> to check that the pages and tables match the
        ledger.
      </p>
      <a href={study.repo + '/tree/' + run.tag}>Registration</a>
      <a href={study.repo + '/tree/main/results/design_study'}>Synthetic results</a>
      <a href={study.repo + '/actions/workflows/ci.yml'}>Automated reruns</a>
      <a href={study.repo + '/blob/main/results/claims.json'}>Claims ledger</a>
    </section>
  )
}
const sections = [
  ['odds', 'High odds'],
  ['grid', 'Verdicts'],
  ['uncertainty', 'Intervals'],
  ['reliability', 'Reliability'],
  ['countries', 'Country errors'],
  ['scores', 'Scores and ranges'],
  ['design', 'Simulations'],
  ['robustness', 'Robustness'],
  ['run', 'Reproduce'],
]
export default function Evidence() {
  const { data, error } = useResource<Audit>('evidence')
  const high = study.high
  const closed = Object.values(study.gate).every((r) => !r.gate)
  const learns = Object.entries(study.grid)
    .filter(([key]) => key.startsWith('C3-'))
    .map(([, r]) => r)
  const worse = learns.every((r) => r.mean < 0)
  return (
    <article className="evidence">
      <Head eyebrow="Evidence" title="How did the forecasts hold up?">
        {study.language.evidence} From {study.first} onward, {count(study.n)} overlapping questions
        were resolved across {study.covered} countries.
      </Head>
      <div className="findings">
        <p>
          <b>
            {pct(high.forecast)} quoted, {pct(high.observed)} observed.
          </b>{' '}
          Among {count(high.n)} domestic forecasts of at least 90% for {high.h}-year plans, the gap
          was {sign(high.gap_pp)} percentage points.
        </p>
        <p>
          <b>The primary test at 20 years</b>{' '}
          {study.grid['C1-20'].sentence.replace(/^./, (s) => s.toUpperCase())} The comparison
          changes several modeling choices together.
        </p>
        <p>
          <b>The learned correction</b>{' '}
          {worse
            ? 'The gated rule had higher estimated error than the world bootstrap at all tested horizons. '
            : ''}
          {learns.every((r) => r.verdict === 'Inconclusive')
            ? 'All those comparisons were inconclusive. '
            : study.grid['C3-30'].sentence + ' '}
          {closed && 'Both final gates stayed closed.'}
        </p>
      </div>
      <div className="evidence-jump" aria-label="Jump to evidence" role="group">
        {sections.map(([id, text]) => (
          <button
            key={id}
            disabled={!data && !['odds', 'grid', 'run'].includes(id)}
            onClick={() => jump(id)}
          >
            {text}
          </button>
        ))}
      </div>
      <High
        other={data?.detail.bands.find(
          (row) => row.h === high.h && row.band === high.band && row.method === 'HINDCAST',
        )}
      />
      <section id="grid" tabIndex={-1}>
        <div className="eyebrow">Registered comparisons</div>
        <h2>Which differences held up?</h2>
        <p>
          Brier loss is the squared difference between the quoted probability and a zero or one
          outcome. Lower is better. The grid shows the first method’s loss minus the second’s,
          averaged over groups of forecast years. Positive values favor the second method.
        </p>
        <p>
          C1 compares domestic Monte Carlo with world history. C2 excludes the US. C3 and C4 start
          only after the adjustment could be fitted. C1 at 20 years was primary. The other{' '}
          {Object.keys(study.grid).length - 1} were secondary.
        </p>
        <Grid />
        <p className="fine">
          Supported requires a positive reference interval and positive means at every offset of
          horizon-spaced forecasts. Contradicted reverses both conditions. Fewer than three groups
          leaves a comparison untestable. The rule does not establish general superiority or control
          the error rate across comparisons.
        </p>
      </section>
      {data ? (
        <>
          <Intervals grid={data.grid} />
          <Reliability audit={data} />
          <Countries rows={data.detail.errors} grid={data.grid} />
          <Scores data={data} />
          <Experiments design={data.design} />
          <Sensitivity data={data} />
        </>
      ) : (
        <Loading error={error} />
      )}
      <Check />
      <Notice />
    </article>
  )
}
