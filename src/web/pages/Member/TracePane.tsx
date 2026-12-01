/**
 * 轨迹 (Member.dc.html:565-585): the line's raw records in time order — time, type, id, summary; clicking an id shows
 * that record's raw text under the list and reads nothing (R35c). Read only while this tab is open (R35a).
 */
import type { MemberTraceRow } from '../../view-model/member.js';

export function TracePane({ rows, error, picked, onPick }: {
  rows: readonly MemberTraceRow[]; error: string | null; picked: number | null; onPick(row: number | null): void;
}) {
  const raw = picked === null ? null : rows[picked]?.raw ?? null;
  return (
    <div className="thread">
      <div className="col narrow">
        <p className="pnote">这条工作线的原始记录，按时间排列。编号和枚举只出现在这里；点编号看原始内容。</p>
        {error !== null ? <p className="empty" role="alert">{error}</p> : null}
        <div className="lg" aria-label="原始记录列表">
          <div className="lg-row lg-th" aria-hidden="true"><span className="lg-c">时间</span><span className="lg-c">类型</span><span className="lg-c">编号</span><span className="lg-c">摘要</span></div>
          {rows.map((row, index) => (
            <div className={'lg-row' + (index === picked ? ' is-on' : '')} key={row.recordId}>
              <span className="lg-c num">{row.at}</span>
              <span className="lg-c">{row.kind}</span>
              <span className="lg-c mono">
                <button className="btn-text mono" type="button" aria-pressed={index === picked} onClick={() => onPick(index === picked ? null : index)}>{row.recordId}</button>
              </span>
              <span className="lg-c lg-w">{row.body}</span>
            </div>
          ))}
        </div>
        {raw !== null ? <div className="step-detail raw">{raw}</div> : null}
      </div>
    </div>
  );
}
