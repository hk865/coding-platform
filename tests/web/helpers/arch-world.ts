/**
 * Real-Host worlds for the architecture page (fe2e2), restored from the deleted `tests/ui/helpers/E3A-world.ts` and the
 * old E3A-10 row (`git show 9af8b97c:tests/ui/…`) without their old-page parts. The catalog and the observation are
 * reached only through `architecture/adopt-initial` / `architecture/capture`; the knowledge commit world is KLS2C's
 * memory Host on a real git workspace with the adoption's two untracked `.workbench` files.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { asRecord } from '../../../src/web/view-model/values.js';
import { graphWrite, plain, readPageToken } from '../../helpers/AG2b-collaboration-fixture.js';
import { KLS2C_NEVER_IDLE_MS, kls2cAdopt, openKLS2CHost, type KLS2CHost } from '../../helpers/KLS2C-knowledge-host.js';
import type { S6ARequestWorld } from '../../helpers/S6A-request-fixture.js';

/** E3A §1.2's literals: the WorkGraph module over `src`, Other over `src/other`. */
export const ARCH = { moduleName: 'WorkGraph', moduleId: 'src/core/work-graph', otherModuleId: 'other' } as const;

function pins(world: S6ARequestWorld): unknown[] {
  return [
    { ref: { aggregateType: 'Project', projectId: world.scope.projectId }, revision: 1 },
    { ref: { aggregateType: 'Workspace', projectId: world.scope.projectId, workspaceId: world.scope.workspaceId }, revision: 1 },
  ];
}

function committed(body: unknown, what: string): void {
  if (asRecord(body)['status'] !== 'committed') throw new Error(`fe2e2 arch: ${what} did not commit: ${JSON.stringify(body)}`);
}

export async function observationState(world: S6ARequestWorld): Promise<Record<string, unknown>> {
  const body = asRecord((await world.post('architecture/observation-state', plain(world.scope, { workspace: world.scope }))).body);
  if (body['status'] !== 'ready') throw new Error(`fe2e2 arch: the observation state is not ready: ${JSON.stringify(body)}`);
  return asRecord(body['value']);
}

const persistedRefOf = (state: Record<string, unknown>): unknown => asRecord(state['current'])['persistedRef'] ?? null;

/** E3A W1: `src/other/other.ts` plus the adopted catalog (WorkGraph, Other) and a settled observation. */
export async function seedArchWorld(world: S6ARequestWorld): Promise<void> {
  await mkdir(join(world.root, 'src/other'), { recursive: true });
  await writeFile(join(world.root, 'src/other/other.ts'), "import '../module';\n");
  const scope = world.scope;
  committed((await world.post('architecture/adopt-initial', graphWrite(scope, {
    baselineId: 'e3a-baseline', description: 'E3A read-only architecture page', constraints: [],
    catalog: { requireDag: true, dependencies: [], modules: [
      { ref: { projectId: scope.projectId, moduleId: ARCH.moduleId }, name: ARCH.moduleName,
        responsibility: '目标、任务与执行的正式事实', paths: ['src'], interfaces: [] },
      { ref: { projectId: scope.projectId, moduleId: ARCH.otherModuleId }, name: 'Other',
        responsibility: '另一个模块', paths: ['src/other'], interfaces: [] },
    ] },
  }, 'e3a-adopt', pins(world)))).body, 'the architecture adoption');
  await world.settleDetached();
  let state = await observationState(world);
  if (persistedRefOf(state) !== null) return;
  committed((await world.post('architecture/capture', graphWrite(scope, {
    workspace: scope, mappings: [{ id: ARCH.moduleId, kind: 'module', paths: ['src'] }], previous: null,
  }, 'e3a-capture', pins(world)))).body, 'the architecture capture');
  for (let turn = 0; turn < 500 && persistedRefOf(state) === null; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 20));
    state = await observationState(world);
  }
  if (persistedRefOf(state) === null) throw new Error('fe2e2 arch: the observation did not settle');
}

/** E3A-10's world: the adoption leaves two untracked `.workbench` files on a git branch; `url`/`token` are the page target. */
export async function openCommitWorld(): Promise<{ world: KLS2CHost; branch: string; target: { base: string; token: string } }> {
  const world = await openKLS2CHost({ storage: 'memory', git: true, idleMs: KLS2C_NEVER_IDLE_MS });
  try {
    world.git(['config', 'user.name', 'E3A10 Person']);
    world.git(['config', 'user.email', 'e3a10-person@example.invalid']);
    await kls2cAdopt(world, ['core']);
    const branch = world.git(['rev-parse', '--abbrev-ref', 'HEAD']).trim();
    const { url } = await world.host.listen();
    return { world, branch, target: { base: url, token: await readPageToken(url) } };
  } catch (error) {
    await world.close().catch(() => undefined);
    throw error;
  }
}
