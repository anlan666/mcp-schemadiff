# MCP SchemaDiff

A server upgrade makes `scope` mandatory, narrows the enum and quietly drops a tool. **Which existing calls could break?** Compare two MCP `tools/list` snapshots in a browser, a CLI or a GitHub Actions job summary.

[Try the interactive diff](https://anlan666.github.io/mcp-schemadiff/) · [中文说明](README.zh-CN.md) · [Generated summary](examples/summary.md) · [MIT](LICENSE)

### A real diff from the included fixtures

**4 breaking** · 2 review · 1 info

| Level | Tool | Change |
|---|---|---|
| 🔴 Breaking | `docs_search` | `limit.maximum` moves from 100 to 50 |
| 🔴 Breaking | `docs_search` | `scope` becomes required and drops `team` from its enum |
| 🔴 Breaking | `list_folders` | Tool removed |
| 🟠 Review | `docs_search` | `readOnlyHint` flips to false |
| 🟠 Review | `open_page` | Output shape changes |
| 🔵 Info | `list_spaces` | Tool added |

Pick a finding in the browser to compare the original and proposed values. The example has two independent violations on `scope`. Switching A and B reverses the direction of the check.

## Run in a checkout

Open `docs/index.html` directly, or use Node 20+ with no package installation.

```sh
node cli.js examples/before.json examples/after.json --fail-on never
node cli.js examples/before.json examples/after.json --format json --fail-on review
node --test
```

The second command exits 1 by design. `--format` accepts `text`, `json` and `md`. `--fail-on` accepts `breaking` (default), `review` (also breaking), `any` and `never`. Invalid snapshots and option errors exit 2.

## Put the result in a workflow

Check out the two snapshots into your workspace. On a Linux runner with Node 20+ and Bash, add this step. For production, pin the action to a reviewed commit.

```yaml
- uses: anlan666/mcp-schemadiff@main
  with:
    before: fixtures/last-release.json
    after: fixtures/candidate.json
    fail-on: breaking
```

The [composite action](action.yml) writes to `GITHUB_STEP_SUMMARY` and does not post comments. It needs no API credentials or live server connection. See the [self-test](.github/workflows/checks.yml).

## Scope

Supply a tool array, `{ "tools": [...] }` or a JSON-RPC result with `result.tools`. Merge cursor pages first. Use the same client permissions for both captures. The [MCP tools specification](https://modelcontextprotocol.io/specification/latest/server/tools) describes the input format.

- Recurses through named properties and object-valued array items. Checks required fields, narrowed types, enum values, constants, tighter bounds and property policy. Paths use JSON Pointer escaping.
- A removed property in an open object may still be accepted. New optional fields in previously open objects can constrain values that used to pass. These cases get a review flag.
- Treats output schema edits, changed hints, references, patterns and composition conservatively. It does not resolve references, prove JSON Schema equivalence, infer tool behavior or validate an entire MCP server. Some rules may overlap. Serialized bytes are separate from token counts.
- Reports include tool names and paths. Review them before sharing. Local files in the web interface are limited to 8 MiB each. The [source archive](https://github.com/anlan666/mcp-schemadiff/archive/refs/heads/main.zip) works offline.

New rule proposals are welcome with one breaking and one compatible synthetic pair in [test](test).

<!-- portable -->

## Carry a single HTML file

Open the demo in [English](https://anlan666.github.io/mcp-schemadiff/?lang=en) or [简体中文](https://anlan666.github.io/mcp-schemadiff/?lang=zh). Switch languages from the header. With Node.js 20+ you can also turn a reviewed checkout into one self-contained file. Keep it on a USB drive or use it on a machine without internet access.

```sh
node scripts/standalone.js > mcp-schemadiff.html
node --test
```

Open `mcp-schemadiff.html` in a modern desktop browser. Each script, the stylesheet, the icon and the MIT license are included. The builder reads the checked-in files only. It has no access to a browser session. Documentation links still need a network connection.

<!-- related -->

## Related tools

Use [SSE Tape](https://github.com/anlan666/sse-tape) to exercise the streaming side of an upgrade. [Browse all ten demos](https://anlan666.github.io/anlan3422/).
