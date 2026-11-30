RED FOLDER PRESS 2.0 — SEPARATE REBUILD — PHASE 1

Extract this ZIP. Upload its contents to the GitHub repository:
https://github.com/luisculver/rfp-2-rebuild
preserving folder paths. All website files are inside public/ and the Cloudflare Pages Function is under functions/.
Do not upload the ZIP file itself. Do not upload to the old red-folder-press repository.

Cloudflare Pages settings remain:
- Framework: None
- Build command: exit 0
- Output: public
- Root: blank

The Pages Function /api/catalog uses server-side fetch of the working PUBLIC catalog API at redfolderpress.com; no secrets are needed. It provides a temporary bridge while the replacement backend is built. It cannot access admin data.

After deployment test:
1. https://rfp-2-rebuild.pages.dev/api/catalog -- must return success=true with books.
2. https://rfp-2-rebuild.pages.dev/books/ -- should show the book covers and filters.
3. Open a book card. Check detail page.
4. Check mobile view.

Important: Categories use temporary rules based on title/slug/category. We'll refine collection membership once the catalog is confirmed. The Unsolved Files may currently be empty in the existing public catalog. No fake listings are created.
Admin login and distinct original photo art are NOT included in Phase 1. They require separate verified implementations.
