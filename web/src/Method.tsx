import {Head,Notice} from './common'
import {count,study} from './model'
export default function Method(){
 return <article className="reading">
 <Head eyebrow="Method" title="Move forward a year at a time.">We replayed {count(study.n)} questions about fixed plans in {study.covered} countries with usable returns.</Head>
 <h2>Start with only the past</h2>
 <p>At each forecast date we use rows through that year in a later revision of the database. Plans start the next year. Earlier questions can enter training only after their full terms end, even if the money ran out early.</p>
 <h2>Simulate several ways</h2>
 <p>Domestic and US-history Monte Carlo fit a bell curve to log returns. The world bootstrap draws short sequences of real returns, restarting at missing years or country boundaries. A regime model estimates changes between market states.</p>
 <h2>Make the adjustment earn its place</h2>
 <p>The starting-conditions model adjusts world probabilities using the dividend yield, real yield proxy, inflation and recent stock returns. The gate compares its earlier resolved forecasts against the unadjusted version. It only opens if the adjustment lowered error. At {study.origin} it stayed closed for both plan types.</p>
 <h2>Group by starting year</h2>
 <p>Two neighboring 30-year plans share 29 outcome years. We show group means and compare every way of spacing starts a full horizon apart. Training data still overlap. No group count establishes independence.</p>
 <h2>Freeze before scoring</h2>
 <p>We tested simulated worlds, ran the same code with independent dummy targets, froze the protocol in a public tag, then scored historical outcomes once. The blind is procedural. AI assistance included general financial knowledge.</p>
 <a href={study.repo+'/blob/'+study.run.tag+'/PREREGISTRATION.md'}>Read the frozen protocol</a>
 <Notice/></article>
}
