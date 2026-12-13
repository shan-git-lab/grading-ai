# reference/

Ground truth for Grading AI.

- `examples.json` — index of verified comics. Entries here are sent to Gemini as few-shot examples by `/api/analyze-comic` (full-analysis mode only). Loader: `src/lib/referenceExamples.ts`.
- `covers/` — the cover images those entries point to (jpg/png/webp; avif is not supported by Gemini).
- `test-set/` — comics with known answers used ONLY to measure accuracy. Never list these in `examples.json`, or the test is meaningless.
