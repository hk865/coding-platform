import { useState } from 'react';
import { Icon } from '../Icon/index.js';
import { Menu, MenuItem } from '../Menu/index.js';
import './density-menu.css';

export type Density = '简洁' | '标准' | '详细' | '完全展开';

const LEVELS: readonly Density[] = ['简洁', '标准', '详细', '完全展开'];

export type DensityMenuProps = {
  value: Density;
  onChange(value: Density): void;
  /** Chain says what each level shows (每次尝试一行 …); then every row keeps its tick's place. */
  hints?: Readonly<Record<Density, string>> | undefined;
};

/** 显示档位: how much of the process the conversation shows. Choosing a level closes the menu; Esc closes it too. */
export function DensityMenu({ value, onChange, hints }: DensityMenuProps) {
  const [open, setOpen] = useState(false);
  return (
    <Menu label="显示档位" open={open} onOpenChange={setOpen}
      trigger={{ size: 'sm', title: '选择对话里显示多少过程', children: <>{value}<Icon name="chevDown" size="xs" /></> }}>
      <span className="menu-note">对话里显示多少过程</span>
      {LEVELS.map((level) => (
        <MenuItem key={level} checked={level === value} onSelect={() => { onChange(level); setOpen(false); }}>
          <span>{level}</span>
          {hints !== undefined ? <span className="mi-hint">{hints[level]}</span> : null}
          {hints !== undefined || level === value
            ? <Icon name="check" size="xs" className={'ck' + (level === value ? '' : ' off')} /> : null}
        </MenuItem>
      ))}
    </Menu>
  );
}
