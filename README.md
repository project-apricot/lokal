# lokal

[![npm](https://img.shields.io/npm/v/@project-apricot/lokal.svg?label=%40project-apricot%2Flokal)](https://www.npmjs.com/package/@project-apricot/lokal)
[![CI](https://github.com/project-apricot/lokal/actions/workflows/ci.yml/badge.svg)](https://github.com/project-apricot/lokal/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](https://github.com/project-apricot/lokal/blob/main/LICENSE)

A generic CLI that runs multi-repo projects locally with Docker Compose. Each app repo owns its compose file; a
small project directory lists the apps; `lokal` merges them into one Compose project, runs optional hooks before a
build, and passes everything else through to `docker compose`. It knows nothing about any particular project.

## Install

```bash
npm i -g @project-apricot/lokal
```

From a checkout: `pnpm i && pnpm build`, then link the `lokal` bin onto your PATH (`npm link` works; pnpm 12
removed `pnpm link --global`).

## Usage

```bash
lokal project add ~/dev/projects/shop/shop-stack   # a directory containing lokal.yaml
lokal apps                                            # which apps are present or skipped
lokal compose build                                   # runs pre_build hooks, then docker compose build
lokal compose up -d                                   # anything else is plain docker compose
lokal compose logs -f api
```

## Documentation

- [Overview](docs/index.mdx)
- [Projects](docs/projects.mdx): `lokal.yaml`, project resolution, the project compose file
- [Apps](docs/apps.mdx): compose file conventions and running an app on its own
- [Overrides](docs/overrides.mdx): the compose override and the gitignored local override
- [Hooks](docs/hooks.mdx): `x-lokal.hooks.pre_build`
- [Commands](docs/commands.mdx): every command and flag
