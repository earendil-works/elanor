/** An agent's answer, as it would write one. */
export const answer = `## Moving the build to Node 24

Node 24 is the current long-term release. The upgrade touches **three** files and takes about ten minutes.

1. Set \`"node": ">=24"\` in \`engines\` in your \`package.json\`.
2. Update the version in \`.nvmrc\`.
3. Run the tests: \`pnpm test\`.

| File | Change |
| :-- | :-- |
| \`package.json\` | The engines range |
| \`.nvmrc\` | \`24\` |
| \`ci.yml\` | The setup step's version |

\`\`\`yaml
- uses: actions/setup-node@v4
  with:
    node-version: 24
\`\`\`

- [x] Read the [release notes](https://nodejs.org/en/blog)
- [ ] Update the CI image

> Test the build on a branch first: a native dependency may need a rebuild.
`;

/** A shorter answer, for a section of the page. */
export const update = `### The build passes

All **214** tests pass on Node 24. One step is left:

- [ ] Update the CI image in \`ci.yml\`

See the [release notes](https://nodejs.org/en/blog) for what changed.
`;
