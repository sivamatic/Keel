# Releasing Keel

Maintainers follow these steps for every release. Nothing is uploaded until all checks pass.

## 1. Checks

```powershell
npm ci
npm run typecheck
npm test
python training/keel/test_hypothesis.py
node scripts/oss-audit.mjs --fail-on medium
```

Run `npm run keel:bench` too when a model, the training data or the calibration changed, and update
`docs/benchmarks.md` with the new numbers. Every number in the docs must come from a real run. Vendor
numbers are cited with a URL and marked "vendor-reported" (see `artifacts/parity/CONTRACT.md`).

## 2. Version and notes

- Bump `version` in `package.json` (semver; the wire stays backward compatible within a major version).
- Add an entry to `CHANGELOG.md` and `docs/release-notes.md`, then rebuild the HTML docs:
  `node docs/build-html.mjs`.
- New downloaded datasets or weights: record the license in `docs/licenses.md`.

## 3. Size

Model weights are not stored with Git LFS. The small ONNX models under `models/keel-2` and `models/keel-3`
are tracked as plain blobs (allowed in `scripts/oss-audit.mjs`). Anything larger ships as a GitHub Release
asset or on Hugging Face and is fetched with `npm run model:fetch`.

## 4. Publish

1. Merge to `main` through a pull request with green CI.
2. Tag `vX.Y.Z` and create the GitHub release from the `CHANGELOG.md` entry.
3. Hugging Face: review the model cards in `hf/` and `hf/keel-pro/`, then run the upload scripts
   (`hf/upload.ps1`, `hf/keel-pro/upload.ps1`). Include `LICENSE`, `NOTICE` and `SHA256SUMS`.
4. Container images are built by `.github/workflows/containers.yml` on tags.
5. MCP server (only when `mcp/` changed): bump `version` in `mcp/package.json` and both `version` fields in
   `server.json`, merge, then push a tag `mcp-vX.Y.Z`. `.github/workflows/publish-mcp.yml` publishes
   `keel-decider-mcp` to npm with provenance (needs the `NPM_TOKEN` repository secret) and lists it in the MCP Registry
   through GitHub OIDC.
