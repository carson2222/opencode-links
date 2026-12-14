const NON_REQUEST = /^\s*(?:You are a subagent spawned by another session\.|Instructions from:|<skill_content\b|<system-reminder\b|#\s*(?:Checkpoint|Compaction|Conversation summary|Summary)\b)/i
const XML = /<(skill_content|system-reminder|checkpoint|conversation-checkpoint|tool_output)\b[^>]*>[\s\S]*?(?:<\/\1>|$)/gi
const FENCES = /```[^\n]*\n[\s\S]*?(?:```|$)|~~~[^\n]*\n[\s\S]*?(?:~~~|$)/g

function olderArguments(text: string) {
  if (!/^(?:Work on this Linear ticket\.|Work on this Linear issue or more at once\.)\n/.test(text)) return
  const end = [...text.matchAll(/Merging stays mine\.|or extent future issues\.|group stuff in one pr per repo etc\./g)].at(-1)
  const after = end ? end.index + end[0].length : 0
  const boundary = /^[\t ]*\n(?:[\t ]*\n)+/.exec(text.slice(after))
  if (!end || !boundary || !/Read the (?:ticket|issue), its comments and the code it touches\./.test(text.slice(0, after))) return ""
  return text.slice(after + boundary[0].length)
}

export function legacyRequest(text: string) {
  if (NON_REQUEST.test(text)) return { text: "", task: false }
  const older = olderArguments(text)
  const current = /^Start work on the Linear issue IDs or links and any extra notes below\./.test(text)
    ? /\n[\t ]*\nCarson's prompt:[\t ]*(?:\n|$)/.exec(text) : null
  if (current) text = text.slice(current.index + current[0].length).replace(/^(?:[\t ]*\n)+/, "")
  const bare = (older ?? text).replace(XML, "").replace(FENCES, "")
    .replace(/`[^`\n]*`|"[^"\n]*"|'[^'\n]*'|“[^”\n]*”|‘[^’\n]*’/g, "")
  return { text: bare, task: older !== undefined || current !== null }
}

export function request(text: string, keepQuoted?: RegExp): { text: string; task: boolean } {
  if (NON_REQUEST.test(text)) return { text: "", task: false }
  const body = text.replace(FENCES, "").replace(XML, "")
    .replace(/<([a-z][\w-]*)(?:\s[^>]*)?>[\s\S]*?<\/\1>/gi, "")
    .replace(/^[ \t]*>.*$/gm, "")
    .split(/^(?:Digest:[ \t]*$|You are a subagent spawned by another session\.)/m, 1)[0] ?? ""
  const clean = body.replace(/`[^`\n]*`|"[^"]*"|“[^”]*”|‘[^’]*’|(?<!\w)'(?:[^']|(?<=\w)'(?=\w))*'(?!\w)/g, (quoted) => {
    const literal = quoted.slice(1, -1).trim()
    return keepQuoted?.test(literal) ? literal : ""
  })
  const prompt = /^Carson's prompt:[ \t]*$/m.exec(clean) ?? /^\/issue-work(?=\s|$)/.exec(clean)
  const older = olderArguments(clean)
  const args = prompt ? clean.slice(prompt.index + prompt[0].length).trimStart() : older ?? clean
  return { text: args.split(/^Who else is on this code as this chat starts:[ \t]*$/m, 1)[0] ?? "", task: Boolean(prompt) || older !== undefined }
}
