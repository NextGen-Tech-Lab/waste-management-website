import { useState } from 'react';
import routeService from '../services/routeService';
import './FleetComparison.css';

const number = value => value.toLocaleString('en-IN');
const clock = second => Math.floor(second / 60) + ':' + String(Math.floor(second % 60)).padStart(2, '0');
const units = { writes: 'Document writes', bytes: 'Estimated JSON bytes', batches: 'Write batches' };

function download(report) {
  const lines = [['Scenario', 'Generated UTC', 'Road version', 'Run', 'Policy', 'Seconds', 'Ticks',
    'Writes', 'Estimated JSON bytes', 'Write batches', 'Pickups observed', 'Pickups in checkpoint',
    'Pickup IDs match', 'Bin seconds at or above 85%', 'Connected gap seconds', 'Overall gap seconds',
    'Reduction percent', 'Run passed', ...Array.from({ length: 10 }, (_, i) => 'Minute ' + (i + 1) + ' writes')]];
  report.runs.forEach((run, i) => {
    for (const policy of ['baseline', 'optimized']) {
      const data = run[policy];
      lines.push([report.scenario, report.generatedAt, report.geometryVersion, i + 1, policy,
        report.seconds, report.ticks, data.writes, data.bytes, data.batches, run.pickups,
        policy === 'optimized' ? run.recorded : '', policy === 'optimized' ? run.same : '',
        run.aboveThreshold, run.maxConnectedGap, run.maxGap, run.reduction.toFixed(2), run.passed, ...data.minutes]);
    }
  });
  const url = URL.createObjectURL(new Blob([lines.map(r => r.join(',')).join('\r\n')], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'chennai-' + report.scenario + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Results({ report }) {
  const [index, setIndex] = useState(0);
  const [metric, setMetric] = useState('writes');
  const run = report.runs[index];
  const max = Math.max(run.baseline[metric], run.optimized[metric], 1);
  return <>
    <header className="fc-heading">
      <div><h2>{report.passed ? 'All three runs passed' : 'Review the results'}</h2>
        <small>Local MongoDB · {new Date(report.generatedAt).toLocaleString()}</small></div>
      <button onClick={() => download(report)}>Download CSV</button>
    </header>
    <div className="fc-runs">
      {report.runs.map((item, i) => <button key={i} aria-pressed={i === index} onClick={() => setIndex(i)}>
        Run {i + 1} · {item.passed ? 'Pass' : 'Check'}
      </button>)}
    </div>
    <div className="fc-stats">
      <div><small>Fewer writes</small><strong>{run.reduction.toFixed(1)}%</strong>Target ≥ 80%</div>
      <div><small>Pickups saved</small><strong>{run.recorded} / {run.pickups}</strong>{run.same ? 'All event IDs match' : 'Check event IDs'}</div>
      <div><small>Connected update gap</small><strong>{run.maxConnectedGap} s</strong>Simulated maximum · target ≤ 15 s</div>
    </div>
    <div className="fc-grid">
      <article>
        <header className="fc-heading"><h3>Database activity</h3>
          <select aria-label="Comparison metric" value={metric} onChange={e => setMetric(e.target.value)}>
            {Object.entries(units).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
          </select>
        </header>
        {['baseline', 'optimized'].map(policy => <div className="fc-bar" key={policy}>
          <div>{policy === 'baseline' ? 'Every 2.5 seconds' : 'Checkpoints + events'}<b>{number(run[policy][metric])}</b></div>
          <div><i style={{ width: (run[policy][metric] / max * 100) + '%' }} /></div>
        </div>)}
        <p>Both policies use the same route observations. Counts come from acknowledged test writes. JSON size excludes network overhead.</p>
        <details><summary>Writes by simulated minute</summary>
          <table><thead><tr><th>Minute</th><th>Periodic</th><th>Optimized</th></tr></thead>
            <tbody>{run.optimized.minutes.map((value, i) => <tr key={i}><td>{i + 1}</td>
              <td>{run.baseline.minutes[i]}</td><td>{value}</td></tr>)}</tbody></table>
        </details>
      </article>
      <article><h3>Replay timeline</h3>
        {run.timeline.map(({ second, text }, i) => <div className="fc-event" key={i}><time>{clock(second)}</time>{text}</div>)}
        <p>Longest simulated update gap including outages · {run.maxGap} s. Across all bins, {run.aboveThreshold} combined seconds at or above 85%.</p>
      </article>
    </div>
  </>;
}

export default function FleetComparison() {
  const [scenario, setScenario] = useState('normal');
  const [reports, setReports] = useState({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  async function run() {
    setRunning(true);
    setError('');
    try {
      const report = await routeService.compare(scenario);
      setReports(previous => ({ ...previous, [scenario]: report }));
    } catch (e) {
      setError(e.response?.data?.message || 'The comparison could not finish. Check the local server and try again.');
    } finally { setRunning(false); }
  }
  return <section className="fleet-comparison">
    <article className="fc-start">
      <small>CHENNAI / LOCAL EXPERIMENT</small>
      <h1>Fleet write comparison</h1>
      <p>Replay ten simulated minutes three times with the same four trucks and ten bins. Test records stay separate from live operations.</p>
      <div className="fc-heading">
        <div className="fc-runs">
          {['normal','recovery'].map(key => <button key={key} disabled={running} aria-pressed={scenario === key}
            onClick={() => { setScenario(key); setError(''); }}>{key === 'normal' ? 'Normal service' : 'Interruption & recovery'}</button>)}
        </div>
        <button disabled={running} onClick={run}>{running ? 'Running three replays…' : 'Run comparison'}</button>
      </div>
      <p>{scenario === 'normal' ? 'Includes routine collections and repeated reports from two residents.' :
        'Adds a paused truck, a 20-second viewer outage and a restart from a saved checkpoint.'}</p>
    </article>
    {error && <p role="alert">{error}</p>}
    <div role="status">{running && 'Writing and verifying local test records…'}</div>
    {!running && reports[scenario] && <Results key={reports[scenario].generatedAt} report={reports[scenario]} />}
  </section>;
}
