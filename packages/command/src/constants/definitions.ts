import type { CommandDefinition } from '../types/command.ts'

/** The tool definitions exposed to the model. */
export const COMMAND_DEFINITIONS: readonly CommandDefinition[] = [
  {
    name: 'read_file',
    description: 'Read a UTF-8 text file inside the workspace.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Path relative to the workspace root, or an absolute path inside it.',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'write_file',
    description: 'Write a UTF-8 text file inside the workspace, creating parent directories.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Path relative to the workspace root, or an absolute path inside it.',
        },
        content: {
          type: 'string',
          description: 'Full file contents.',
        },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'bash',
    description:
      'Run a shell command with bash in the workspace root; result includes exitCode, stdout and stderr.',
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'Shell command passed to bash -c.',
        },
      },
      required: ['command'],
    },
  },
]
