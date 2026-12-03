import { describe, expect, it } from 'vitest';
import { catalogArchTree, type GoalsArchNode } from '../../../src/web/view-model/goals.js';

/* A directory module lists its own directory among its paths (S2a's finding): the architecture tree must not hang a
   "file" with the module's id under the module, or a lookup by id walks up into itself and React keys collide. */
describe('catalogArchTree ids', () => {
  it('a path that is a module id is not a file; every id is drawn once (catches the duplicate module/file id)', () => {
    const architecture = { catalog: { catalog: {
      modules: [
        { ref: { moduleId: 'src/web' }, name: 'web', responsibility: '', paths: ['src/web', 'src/web/main.tsx', 'src/web/api'] },
        { ref: { moduleId: 'src/web/api' }, name: 'api', responsibility: '', paths: ['src/web/api', 'src/web/api/client.ts'] },
      ],
      containment: { parentOf: [{ parent: { moduleId: 'src/web' }, child: { moduleId: 'src/web/api' } }] },
    } } };
    const tree = catalogArchTree(architecture, 'p1', null, null)!;
    const ids: string[] = [];
    const walk = (n: GoalsArchNode, depth: number): string[] => [n.kind + ' ' + n.id + '@' + depth, ...n.kids.flatMap((k) => walk(k, depth + 1))];
    const rows = walk(tree, 0);
    rows.forEach((r) => ids.push(r.split(' ')[1]!.split('@')[0]!));
    expect(rows).toEqual(['system ARCH@0', 'module src/web@1', 'module src/web/api@2', 'file src/web/api/client.ts@3', 'file src/web/main.tsx@2']);
    expect(new Set(ids).size).toBe(ids.length);
  });

  /* review M6: the tree said 架构 over a module list whose folders read as files, and the plan's files were nowhere */
  it('the root is the project; a declared folder is no file; a planned file hangs under the module owning its path (polish 121-178 package 3, M6)', () => {
    const architecture = { catalog: { catalog: { modules: [
      { ref: { moduleId: 'web' }, name: 'web', responsibility: '', paths: ['src/web/', 'src/web/pages', 'src/web/main.tsx'] },
      { ref: { moduleId: 'api' }, name: 'api', responsibility: '', paths: ['src/web/api'] },
    ] } } };
    const graph = { tasks: [{ definition: { taskId: 't1', plannedFiles: ['src/web/api/client.ts', 'src/web/pages/a.tsx'] }, effectivePhase: 'running' }] };
    const tree = catalogArchTree(architecture, 'coding-platform-next', graph as never, null)!;
    const walk = (n: GoalsArchNode): string[] => [n.kind + ' ' + n.name, ...n.kids.flatMap(walk)];
    expect(walk(tree)).toEqual(['system coding-platform-next', 'module web', 'file main.tsx', 'file a.tsx', 'module api', 'file client.ts']);
    expect(catalogArchTree(architecture, '', null, null)!.name).toBe('项目');
  });
});
