# RAG Platform

A multi-document PDF question-answering project with local layout-aware retrieval and an optional Groq research agent. The benchmark compares keyword-ranked text with answers computed from fiscal-year columns, segment labels, and chart geometry. Both methods run in the browser. The workspace starts empty. Choose one or more digital PDFs from your computer to begin. The sample report is loaded only when you explicitly run the evaluation benchmark. Select a source button below an answer to see its cited PDF region.

[Open the workspace](https://rag-platform-joshuajacob2707-7544.vercel.app/)

## Run

Use Node.js 24 and run `npm ci`, then `npm run dev`. Run `npm test` for the sample PDF regression suite and `npm run build` for the production bundle. Static hosting serves local search. For the optional AI endpoint, deploy the repository to Vercel or run it with `vercel dev`.

## How answering works

PDF.js renders pages and extracts positioned text. RAG Platform groups nearby baselines into rows, aligns percentage cells to fiscal-year headers, and computes operating margin differences in percentage points. For label-based questions it retrieves matching passages. For supported horizontal bar charts it can inspect a page raster, compare solid colored bars with a common origin, and link their pixel regions to the nearby text labels. Evidence uses page coordinates so the overlay scales with zoom.

The included Evaluation view runs the workspace’s actual answer engine and a keyword-ranked text-line baseline against the same illustrative document. It reports answer and page matches, individual outputs, and query time. These seven curated cases are regression examples, not evidence of general accuracy on financial reports.

## Scope and privacy

The browser parses and indexes uploaded PDFs for the current session. **Search locally** works without an API key. **Ask Groq** sends the question, matching filenames, page numbers and short excerpts through a Vercel Function to Groq. The agent can request a revised search across the open files or inspect nearby rows before answering. Each answer statement has a source button and a quote checked against the supplied excerpt. Opening a citation highlights its PDF region. Quote matching checks provenance; readers should verify the interpretation against the page.

### Enable Groq on Vercel

Save `GROQ_API_KEY` as a Production Secret in the project environment settings, connect a private Vercel Blob store providing `BLOB_READ_WRITE_TOKEN`, and redeploy. The default model is `llama-3.3-70b-versatile`. Set the server variable `GROQ_MODEL` to use another Groq chat model with JSON object support.

Each question can use up to three model calls. A shared counter admits up to 60 calls per UTC day across deployments connected to the store. Only daily counts are stored by the application. If Groq or the counter is unavailable, the interface shows the local results. Provider and hosting free-tier quotas also apply.

Use digital PDFs with selectable text. The app supports horizontal text, year-aligned percentage tables, labeled revenue-share charts, simple solid horizontal bars on chart pages, and passage search. It does not perform OCR, understand arbitrary diagrams, or estimate undisclosed numeric values. Unsupported questions may return a matching passage or insufficient evidence. Upload limits are 24 MB and 120 pages.

## Sample report

All Northline names and figures are illustrative. The four-page PDF is bundled in public; regenerate it with Python and ReportLab using `python scripts/sample.py`. Manrope is distributed under the SIL Open Font License in public/OFL.txt.

Use **Add PDFs** to select multiple files or append files later in the same session. Questions search all uploaded documents. Each citation opens its file and highlights the passage on its page. General answers quote relevant text; **Summarize open PDFs** extracts representative passages from each file. Selectable text is required for retrieval.

Search indexing and question matching use a dedicated browser worker. Each document is indexed once per session. General questions return cited excerpts; section headings can retrieve the passage beneath them. Named-row and year lookups use table geometry. Press Enter to ask, or Shift+Enter for a new line. Duplicate uploads are identified by PDF fingerprint and filename.
