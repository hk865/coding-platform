import { Fragment } from 'react';
import type { DecideFact } from '../../view-model/decide.js';
import { Button } from '../Button/index.js';
import { Code, Markdown, TextParts } from '../Text/index.js';

export type DecisionFactsProps = {
  rows: ReadonlyArray<DecideFact>;
  open: boolean;
  onToggle(): void;
  /** X9: a notice row's 恢复 button writes the recovery item back. */
  onRecover?: ((recover: NonNullable<DecideFact['recover']>) => void) | undefined;
  /** Decide names the list (`aria-label="详情"`). */
  named?: boolean | undefined;
};

/** One fact's value (the card's 详情 and the plan page's option facts): its words, its items as a list (each drawn as
 * Markdown, polish.md R8), its command in `Code` (R6), its file names with the whole path in the hover, a recovery
 * item's 恢复. */
export function FactValue({ row, onRecover }: { row: DecideFact; onRecover?: DecisionFactsProps['onRecover'] }) {
  return (
    <>
      {row.parts !== undefined ? <TextParts parts={row.parts} /> : row.v}
      {row.items !== undefined ? (
        <ul className="fact-items">{row.items.map((item, at) => <li key={at}><Markdown text={item} className="" /></li>)}</ul>
      ) : null}
      {row.code !== undefined ? <Code text={row.code} /> : null}
      {(row.files ?? []).map((file) => (
        <span className="d-file" title={file.path} key={file.path}>
          {file.parts.map((part, at) => <span key={at}>{part}</span>)}
        </span>
      ))}
      {row.recover && onRecover ? (
        <button className="link" type="button" onClick={() => onRecover(row.recover!)}>{row.recover.label}</button>
      ) : null}
    </>
  );
}

/** The card's 详情: a quiet toggle and the key-value list, with Decide's file names and recovery items (Decide:369-377). */
export function DecisionFacts({ rows, open, onToggle, onRecover, named = false }: DecisionFactsProps) {
  return (
    <>
      <Button kind="text" className="dc-more" aria-expanded={open} onClick={onToggle}>{open ? '收起详情' : '详情'}</Button>
      {open ? (
        <dl className="dc-facts" aria-label={named ? '详情' : undefined}>
          {rows.map((row, index) => (
            <Fragment key={String(index) + row.k}>
              <dt>{row.k}</dt>
              <dd><FactValue row={row} onRecover={onRecover} /></dd>
            </Fragment>
          ))}
        </dl>
      ) : null}
    </>
  );
}
