export type DecisionOption = {
  id: string;
  title: string;
  /** What choosing it does; shown under the chosen one. */
  how: string;
  /** Decide marks the recommended option (推荐). */
  recommended?: boolean | undefined;
};

export type DecisionOptionsProps = {
  items: ReadonlyArray<DecisionOption>;
  picked: string | null;
  onPick(id: string): void;
};

/** The card's choices (kit.css `.opts.no-key`, Main:944-957, Decide:330-344): radio rows, the chosen one opens its how. */
export function DecisionOptions({ items, picked, onPick }: DecisionOptionsProps) {
  return (
    <div className="opts no-key" role="radiogroup" aria-label="怎么处理冲突">
      {items.map((item) => (
        <div className={'opt' + (item.id === picked ? ' is-on' : '')} key={item.id}>
          <button className="opt-top" type="button" role="radio" aria-checked={item.id === picked} onClick={() => onPick(item.id)}>
            <span className="radio" aria-hidden="true"></span>
            <span className="opt-title">{item.title}</span>
            {item.recommended ? <span className="opt-rec">推荐</span> : null}
          </button>
          {item.id === picked ? <div className="opt-body"><p className="opt-how">{item.how}</p></div> : null}
        </div>
      ))}
    </div>
  );
}
