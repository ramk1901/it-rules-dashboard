/**
 * Message history compressor.
 * After Claude processes a tool result (saves/skips a finding or decides it's irrelevant),
 * the raw tool result content is no longer needed in the context window.
 * Replacing 3000-token tool results with 20-token summaries prevents context blowup.
 */

import type Anthropic from '@anthropic-ai/sdk';

// How many recent exchange pairs to keep at full fidelity
const KEEP_RECENT_TOOL_RESULTS = 4;

type Message = Anthropic.MessageParam;

/**
 * Compresses old tool result blocks in message history.
 * Keeps the last KEEP_RECENT_TOOL_RESULTS user messages (with tool results) intact.
 * Summarizes older ones to a single line.
 */
export function compressHistory(messages: Message[]): Message[] {
  // Find all user messages that contain tool_result blocks
  const toolResultIndices: number[] = [];
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (
      msg.role === 'user' &&
      Array.isArray(msg.content) &&
      msg.content.some((block) => typeof block === 'object' && 'type' in block && block.type === 'tool_result')
    ) {
      toolResultIndices.push(i);
    }
  }

  // Keep the last N tool result messages at full fidelity
  const compressThrough = toolResultIndices.length - KEEP_RECENT_TOOL_RESULTS;
  if (compressThrough <= 0) return messages;

  const indicesToCompress = new Set(toolResultIndices.slice(0, compressThrough));

  return messages.map((msg, i) => {
    if (!indicesToCompress.has(i)) return msg;

    // Compress tool_result blocks in this message
    const compressedContent = (msg.content as Anthropic.ToolResultBlockParam[]).map((block) => {
      if (block.type !== 'tool_result') return block;

      const rawContent = typeof block.content === 'string'
        ? block.content
        : Array.isArray(block.content)
        ? block.content.map((c) => ('text' in c ? c.text : '')).join('')
        : '';

      // Parse the JSON result to extract a meaningful summary
      const summary = summarizeToolResult(rawContent);

      return {
        ...block,
        content: summary,
      };
    });

    return { ...msg, content: compressedContent };
  });
}

function summarizeToolResult(rawContent: string): string {
  try {
    const parsed = JSON.parse(rawContent);

    // save_finding result
    if (parsed.status === 'saved') return `[SAVED finding #${parsed.id}]`;
    if (parsed.status === 'skipped') return `[SKIPPED: ${parsed.reason}]`;

    // exa_search / tavily_search result
    if (parsed.count !== undefined && parsed.results !== undefined) {
      const urls = (parsed.results as { url: string }[]).map((r) => r.url).slice(0, 3).join(', ');
      return `[SEARCH: ${parsed.count} results. Top: ${urls}]`;
    }

    // fetch_tier1_candidates
    if (parsed.candidates !== undefined) {
      return `[RSS CANDIDATES: ${parsed.count} unprocessed items returned]`;
    }

    // firecrawl_scrape / fetch result
    if (parsed.content !== undefined) {
      return `[PAGE FETCHED: ${parsed.url} (${parsed.length} chars)]`;
    }

    // get_recent_findings
    if (parsed.findings !== undefined) {
      return `[RECENT FINDINGS: ${parsed.count} in DB]`;
    }

    // exa_find_similar
    if (parsed.results !== undefined) {
      return `[SIMILAR: ${parsed.count} results]`;
    }

    // Error
    if (parsed.error) return `[ERROR: ${parsed.error}]`;

    return `[RESULT: ${rawContent.slice(0, 100)}]`;
  } catch {
    return `[RESULT: ${rawContent.slice(0, 100)}]`;
  }
}
