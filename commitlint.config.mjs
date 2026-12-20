/**
 * Commit messages follow Conventional Commits: `type(scope): subject`, in English.
 *
 * The English rule rejects CJK characters in the subject and body; it is a guard against
 * accidental mixed-language messages, not a fluency check.
 */
const english = {
  rules: {
    'subject-english': ({ raw }) => {
      const ok = typeof raw === 'string' && !/[\u3400-\u9fff]/.test(raw)
      return [ok, 'commit message must be written in English']
    },
  },
}

export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [english],
  rules: {
    'subject-english': [2, 'always'],
  },
}
