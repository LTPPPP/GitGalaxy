# Contributing to GitGalaxy

Thanks for helping. Bug reports, ideas, documentation and code are all welcome.

## Getting started

1. Fork the repository and create a branch from `main`.
2. `pnpm install`, then `pnpm dev`. No GitHub token is needed: the app serves demo data.
3. Make your change, with a test when it adds logic.
4. Run the checks below and open a pull request.

## Checks

CI runs all of these on every pull request; run them before you push.

```bash
pnpm typecheck
pnpm test
pnpm build
pnpm e2e
```

## Ground rules

- **Keep changes small.** One pull request, one purpose. Prefer the simplest change that fully solves the problem, and avoid new dependencies for a few lines of code.
- **The engine stays pure.** `packages/galaxy-engine` may depend only on `packages/galaxy-schema`: no `three`, React, `fetch`, `Math.random` or `Date.now`. Time and randomness are passed in.
- **Galaxies are deterministic.** If a change moves planets or changes how they are generated, bump `GENERATOR_VERSION`. If it changes the shape of cached data, bump `SCHEMA_VERSION` (it is part of every cache key). Never renumber an existing `Channel`.
- **Measure GitHub queries.** Before adding a field to the galaxy query, try it against a large account: some fields are too slow for 100 repositories per page.
- **Secrets never reach the browser or the repository.** The GitHub token is server-side only. Do not commit `.env` files.
- **Accessibility is not optional.** Everything in the 3D scene must also be reachable in the HTML panel, motion must respect `prefers-reduced-motion`, and colour must not be the only carrier of meaning.
- **Write in English**: code, comments, commits, issues and documentation.

## Commit messages

A short imperative summary line, then what changed and why if it is not obvious.

## Reporting bugs and proposing features

Use the issue templates. For a bug, include the URL or username, what you expected, what happened, and your browser and device.

## License

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).
