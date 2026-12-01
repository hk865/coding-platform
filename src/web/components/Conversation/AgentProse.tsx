export type AgentProseProps = {
  text: string;
  /** Who answered (`.msg-from`), when the conversation names it. */
  from?: string | undefined;
};

/** An agent's answer (kit.css `.msg-agent > .prose`): plain prose, never folded. */
export function AgentProse({ text, from }: AgentProseProps) {
  return (
    <div className="msg-agent">
      {from ? <span className="msg-from">{from}</span> : null}
      <p className="prose">{text}</p>
    </div>
  );
}
