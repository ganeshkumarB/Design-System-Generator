import { createVersion, type GovernanceVersion } from '../../governance/versions'
import { newVersionId, versionStore } from '../../governance/store'
import type { GovernanceContext } from './useGovernance'

/** Snapshot the current system, rules, mappings, deprecations and scan as a version */
export async function saveVersion(ctx: GovernanceContext, label: string, opts: { note?: string; auto?: boolean } = {}): Promise<GovernanceVersion> {
  const v = createVersion({ id: newVersionId(), label, note: opts.note, auto: opts.auto, system: ctx.ds, rules: ctx.rules, mappings: ctx.mappings, deprecations: ctx.deprecations, scan: ctx.scan, governance: ctx.g })
  await versionStore.save(v)
  return v
}
