# Security policy

## Supported versions

Only the latest version on the `master` branch, which is what
https://guilyx.github.io/pandemic-dataviz/ serves, gets fixes.

| Version        | Supported |
| -------------- | --------- |
| 2.x (`master`) | Yes       |
| 1.x (Python)   | No        |

## Reporting a vulnerability

Please report privately, not in a public issue:

- Use GitHub's [private vulnerability reporting](https://github.com/guilyx/pandemic-dataviz/security/advisories/new) (Security tab → Report a vulnerability), or
- Email erwin.lejeune15@gmail.com with "pandemic-dataviz security" in the subject.

Include what you found, how to reproduce it, and the impact you expect. I aim to
acknowledge a report within 7 days and to agree a fix and disclosure date with
you after that. Credit is given in the release notes unless you prefer otherwise.

## Scope

pandemic-dataviz is a static site with no server, accounts, cookies or
analytics. It reads its settings from the URL hash and stores only the chosen
theme in `localStorage`. The most relevant issues would be:

- Script injection through crafted URL parameters
- A malicious link that hangs or crashes the page (for example, extreme parameter values)
- Supply-chain problems in the build dependencies

It is an educational toy, not a forecasting tool: model inaccuracies are bugs, not
security issues, and belong in a normal issue.
