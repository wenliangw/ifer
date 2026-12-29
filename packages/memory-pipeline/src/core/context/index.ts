import { MEMORY_CODE } from '@ifer-ai/memory'
import type { Memory, MemoryLeaf } from '@ifer-ai/memory'
import { MEMORY_PIPELINE_CODE } from '../../constants/index.ts'
import type {
  MemoryDraft,
  MemoryLocalTree,
  MemoryPipelineResult,
} from '../../types/index.ts'
import { buildFailureResult, buildSuccessResult } from '../../utils/index.ts'

/** Loads the target leaf and direct children for the draft's path. */
export async function loadLocalTree(
  memory: Memory,
  scenario: string,
  draft: MemoryDraft,
): Promise<MemoryPipelineResult<MemoryLocalTree>> {
  const targetFolder = ['scenarios', scenario, draft.kind, ...draft.area, draft.leaf].join('/')
  const targetPath = `${targetFolder}.md`
  const leafResult = await memory.read(targetPath)
  let leaf: MemoryLeaf | undefined
  if (leafResult.success) {
    leaf = leafResult.data
  } else if (leafResult.code === MEMORY_CODE.NOT_FOUND) {
    leaf = undefined
  } else if (leafResult.code === MEMORY_CODE.INVALID_PATH) {
    return buildFailureResult(
      MEMORY_PIPELINE_CODE.INVALID_DRAFT,
      `draft path is invalid: ${targetPath}`,
    )
  } else {
    return buildFailureResult(
      MEMORY_PIPELINE_CODE.MEMORY_FAILED,
      `${leafResult.code}: ${leafResult.reason ?? 'target leaf could not be read'}`,
    )
  }
  const childrenResult = await memory.list(targetFolder)
  if (!childrenResult.success) {
    return buildFailureResult(
      MEMORY_PIPELINE_CODE.MEMORY_FAILED,
      `${childrenResult.code}: ${childrenResult.reason ?? 'target folder could not be listed'}`,
    )
  }
  if (leaf !== undefined && childrenResult.data.length > 0) {
    return buildFailureResult(
      MEMORY_PIPELINE_CODE.MEMORY_FAILED,
      `target leaf and folder coexist at ${targetFolder}`,
    )
  }
  return buildSuccessResult({
    targetPath,
    targetFolder,
    children: childrenResult.data,
    ...(leaf !== undefined ? { leaf } : {}),
  })
}
