import { FONT_SIZES, useFontSize } from '../../components/AppShell/index.js';
import { ModeSwitch } from '../../components/ModeSwitch/index.js';
import { BlockHead, Section, withDefault } from './parts.js';

/**
 * 显示 (layout 121-176): the 字号, 13 (the designed size) down to 10. It is this browser's own preference (prefs.ts,
 * like the theme): nothing is sent to the Host, there is no 保存, and every page follows it at once — text, line
 * heights, spacing, buttons, the panels' widths and the maps shrink together.
 */
export function DisplaySection() {
  const [size, setSize] = useFontSize();
  return (
    <Section id="g-disp" title="显示" lead="只记在这个浏览器里，换页不变，不用保存。">
      <div className="blk">
        <BlockHead name="字号" scope="这个浏览器" />
        <ModeSwitch inline label="字号" value={String(size)}
          onChange={(next) => setSize(FONT_SIZES.find((option) => String(option) === next) ?? 13)}
          options={FONT_SIZES.map((option) => ({ value: String(option), label: withDefault(String(option) + 'px', option === 13) }))} />
        <p className="blk-desc">调小时字、行高、间距、按钮和栏宽一起按比例缩小，一屏放下更多；改了马上生效。</p>
      </div>
    </Section>
  );
}
