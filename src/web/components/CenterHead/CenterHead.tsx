import type { ReactNode } from 'react';

export type CenterHeadProps = {
  title: string;
  /** The quiet words after the title (秘书（主对话）, the line's name, the Goal and stage…). */
  subs?: ReadonlyArray<{ text: string; title?: string | undefined }> | undefined;
  /** The page's own controls in order (an autonomy menu, `<span className="sp" />`, tabs, density, panel button). */
  children?: ReactNode;
};

/** The centre column's head (kit.css `.head`): title, quiet words, then the page's controls. */
export function CenterHead({ title, subs = [], children }: CenterHeadProps) {
  return (
    <header className="head">
      <span className="head-title">{title}</span>
      {subs.map((sub, index) => <span className="head-sub" key={index} title={sub.title}>{sub.text}</span>)}
      {children}
    </header>
  );
}
