import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { parseAndCleanCSV, SAMPLE_MESSY_CSV } = require('../server/utils/csvCleaner');
const { chunkDocument, searchPolicyChunks } = require('../server/utils/rag');

describe('Messy CSV Cleaner', () => {
  it('cleans headers, whitespace, emails, stages, and removes duplicates/invalid rows', () => {
    const { cleaned, skipped, report } = parseAndCleanCSV(SAMPLE_MESSY_CSV);
    expect(report.totalRows).toBe(7);
    expect(cleaned.length).toBe(4);
    expect(skipped.length).toBe(3);
    expect(report.duplicatesRemoved).toBe(1);
    expect(cleaned[0].name).toBe('Priya Sharma');
    expect(cleaned[0].email).toBe('priya.sharma@gmail.com');
    expect(cleaned[0].stage).toBe('Screening');
  });
});

describe('Policy RAG Search', () => {
  it('chunks markdown by headings and returns cited matches', () => {
    const raw = `# Policy\n## SLA\nRespond within 5 business days.\n## Remote\nInterns work remotely.`;
    const chunks = chunkDocument(raw);
    expect(chunks.length).toBe(2);

    const results = searchPolicyChunks([{ filename: 'Policy.md', chunks }], 'business days response');
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].citation).toContain('Policy.md');
  });
});
