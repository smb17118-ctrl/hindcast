import { Head, Notice } from './common'
import { base, study } from './model'
export default function Pages({ limits }: { limits: boolean }) {
  return limits ? (
    <article className="reading">
      <Head eyebrow="Limits" title="A long record can still be thin.">
        There are {study.grid['C1-30'].q} groups of starting years for the longest comparison. Even
        those groups share years of returns.
      </Head>
      <h2>What the numbers leave out</h2>
      <p>
        We model annual domestic stocks and government bonds only. There is no global
        diversification, housing, cash reserve or other asset. The audit uses one fixed annual fee,
        0.2%, annual rebalancing and no taxes, trading costs or slippage. People change their plans.
        These rules stay fixed.
      </p>
      <h2>Whose history survived?</h2>
      <p>
        The database selects {study.size} economies that are rich today. Only {study.covered} have
        usable joint return series. That survivor sample leaves out many paths. Missing years in
        wars and market closures can make the record look better. We use complete windows and retain
        the source’s own flagged interpolations for the main test.
      </p>
      <p>
        The series end in {study.origin}. We reconstruct earlier views from a revised dataset. We
        cannot know when each number was originally available. We froze the procedure before scoring
        historical outcomes. Blindness has limits. AI assistance was substantial and AI systems
        already know financial history in general terms.
      </p>
      <h2>A forecast is conditional</h2>
      <p>
        Calibration varies across eras. Long windows overlap. Several interval methods missed their
        nominal coverage in synthetic worlds. We use past errors to widen the savings range. Future
        errors could follow a different pattern, even with many simulations.
      </p>
      <h2>Who could be harmed?</h2>
      <ul>
        <li>
          <strong>Someone spending down savings</strong> could over-trust precise odds and
          overspend. The receipt shows variation across periods and suppresses thin bands.
        </li>
        <li>
          <strong>A discouraged saver</strong> could give up after one low estimate. The wall shows
          a range of paths, including what happened in better years.
        </li>
        <li>
          <strong>Someone hearing a sales pitch</strong> could mistake an illustrative frequency for
          a recommendation. The receipt shows assumptions, exclusions and the record of simpler
          methods.
        </li>
      </ul>
      <h2>Check independently</h2>
      <p>
        Actual fees, tax treatment, other income, spending flexibility, your holdings and your time
        horizon can all change the answer. This tool has no connection to personal accounts. The
        data license permits non-commercial use only.
      </p>
      <Notice />
    </article>
  ) : (
    <article className="reading">
      <Head eyebrow="About Hindcast" title="A track record beside the answer.">
        The idea comes from weather forecasts. To understand a quoted chance of rain, look back at
        days with a similar forecast and count how often it rained.
      </Head>
      <h2>Why build this?</h2>
      <p>
        Planning simulations also quote probabilities. Hindcast reconstructs past estimates for
        fixed money rules, follows their outcomes and puts the record next to a new simulation. It
        does not audit a named commercial calculator.
      </p>
      <h2>Research trail</h2>
      <ul>
        <li>
          <a href={study.repo}>Source code and instructions</a>
        </li>
        <li>
          <a href={base + 'hindcast.pdf'}>Research paper (PDF)</a>
        </li>
        <li>
          <a href={study.repo + '/blob/main/docs/METHOD.md'}>Plain-language method note</a>
        </li>
        <li>
          <a href={study.repo + '/tree/' + study.run.tag}>Frozen method and annotated release</a>
        </li>
        <li>
          <a href={study.repo + '/tree/main/registry'}>Forward registry</a>
        </li>
        <li>
          <a href={study.repo + '/blob/main/paper/references_checked.md'}>
            Checked references and uses
          </a>
        </li>
        <li>
          <a href={base + 'third-party.txt'}>Browser libraries and font licenses</a>
        </li>
      </ul>
      <h2>Data and credit</h2>
      <p>
        <a href="https://www.macrohistory.net/database/">
          Jordà–Schularick–Taylor Macrohistory Database, release 6
        </a>
        . We converted local nominal returns into real returns and generated forecasts and
        evaluations. Data and adaptations use{' '}
        <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>. Commercial
        use requires different rights. Code MIT. Original writing and figures CC BY 4.0 subject to
        data rights. Logo reserved.
      </p>
      <p>
        Jordà, Schularick and Taylor (2017),{' '}
        <em>Macrofinancial History and the New Business Cycle Facts</em>. Jordà, Knoll, Kuvshinov,
        Schularick and Taylor (2019), <em>The Rate of Return on Everything, 1870–2015</em>.{' '}
        <a href={study.repo + '/blob/main/data/LICENSE-DATA.md'}>Publication details and terms</a>.
      </p>
      <p>
        Earlier work includes Bengen and the Trinity study on withdrawals, Pfau and Anarkulova and
        colleagues on international evidence, and Tharp and Fitzpatrick on scoring retirement
        forecasts.
      </p>
      <h2>AI assistance</h2>
      <p>
        The supplied design materials were AI-assisted. OpenAI Codex implemented the research,
        tests, interface and drafts with substantial AI assistance. Numerical code computes the
        probabilities. No language model generates an estimate. The blind procedure cannot remove an
        AI system’s general knowledge of economic history.
      </p>
      <h2>What stays on this device?</h2>
      <p>
        The calculator runs in your browser. The page makes no third-party requests and sets no
        cookies. A link can disclose the ratio between your inputs. Anyone who knows one amount can
        infer the other. The link includes both amounts only if you select that option. Browser
        history can retain links.
      </p>
      <Notice />
    </article>
  )
}
