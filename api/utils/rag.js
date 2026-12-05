/**
 * Splits a policy document into searchable chunks with headings.
 */
function chunkDocument(rawText) {
  const lines = rawText.split(/\r?\n/);
  const chunks = [];
  let currentHeading = 'General';
  let buffer = [];

  const flush = () => {
    const content = buffer.join('\n').trim();
    if (content.length > 0) {
      chunks.push({
        chunkIndex: chunks.length + 1,
        heading: currentHeading,
        content,
      });
    }
    buffer = [];
  };

  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      flush();
      currentHeading = headingMatch[1].trim();
    } else if (line.trim() === '' && buffer.join('\n').length > 400) {
      flush();
    } else {
      buffer.push(line);
    }
  }
  flush();

  if (chunks.length === 0 && rawText.trim().length > 0) {
    chunks.push({ chunkIndex: 1, heading: 'General', content: rawText.trim() });
  }
  return chunks;
}

const STOPWORDS = new Set([
  'the', 'is', 'at', 'which', 'on', 'a', 'an', 'and', 'or', 'for', 'to', 'in',
  'of', 'with', 'by', 'as', 'are', 'was', 'were', 'be', 'this', 'that', 'it',
  'from', 'what', 'how', 'when', 'where', 'who', 'can', 'do', 'does', 'our', 'we',
]);

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));
}

/**
 * Searches across all PolicyDoc records and returns top matching chunks with citations.
 */
function searchPolicyChunks(policyDocs, query, topK = 4) {
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) return [];

  const scored = [];
  for (const doc of policyDocs) {
    for (const chunk of doc.chunks || []) {
      const text = `${chunk.heading} ${chunk.content}`.toLowerCase();
      let score = 0;
      for (const token of queryTokens) {
        if (text.includes(token)) {
          score += chunk.heading.toLowerCase().includes(token) ? 3 : 1;
        }
      }
      if (score > 0) {
        scored.push({
          filename: doc.filename,
          chunkIndex: chunk.chunkIndex,
          heading: chunk.heading,
          content: chunk.content,
          citation: `[${doc.filename} §${chunk.chunkIndex}: ${chunk.heading}]`,
          score,
        });
      }
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

module.exports = { chunkDocument, searchPolicyChunks };
