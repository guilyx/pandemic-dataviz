# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Contributing guide, code of conduct, security policy and this changelog.
- Issue forms, a pull request template, CODEOWNERS and Dependabot for npm and GitHub Actions.
- ESLint and Prettier, with `lint`, `format`, `format:check` and `check` scripts, all run in CI.
- `.editorconfig`, `.nvmrc` and `.gitattributes`; README screenshots in dark and light.

### Fixed

- The favicon: its inline SVG had unescaped quotes, so browsers never loaded it.

## [2.0.0] - 2026-12-19

### Added

- An interactive in-browser explorer: an agent simulation side by side with a SEIRD model integrated with RK4, driven by the same parameters.
- Live stacked-area charts, R right now, peak, attack rate, deaths, herd immunity threshold and a table view.
- Scenario presets (including the four original scenarios), compare-two-runs overlay, seeded and shareable runs.
- Dark and light themes, keyboard support, phone layout and reduced-motion support.
- Vitest tests for population conservation, the final-size relation, the herd immunity threshold and deterministic seeded runs.
- GitHub Pages deployment through GitHub Actions.

### Removed

- The 2020 Python terminal simulation (still in the git history).

## [1.x] - legacy

- The original Python and matplotlib simulation of a virus spreading under several scenarios.

[Unreleased]: https://github.com/guilyx/pandemic-dataviz/compare/6cf90a2...HEAD
[2.0.0]: https://github.com/guilyx/pandemic-dataviz/commit/6cf90a2
