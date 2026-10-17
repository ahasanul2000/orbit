# Orbit Chatbot — Project Guidelines

> [!IMPORTANT]
> This project is a self-hosted, independent deployment of **Orbit Chatbot**.
> - Backend APIs and Authentication are hosted on the domain at `https://orbitchatbot.com`.
> - Database is PostgreSQL 18 on aaPanel (`acimotors_orbitchatbot`).
> - Keep the codebase modular, clean, and self-hosted without external proprietary lock-ins.
> - **Strict Preservation of Important Code:** Never remove existing functionality, options, parameters, or logic unless explicitly requested. Double-check all surrounding code before making edits.
> - **Zero Dead Code:** When replacing, refactoring, or removing an old implementation, always clean up unused variables, redundant imports, obsolete functions, or orphaned styles completely.
> - **Mandatory Verification:** Always review `git diff` with high scrutiny to verify that nothing extra was stripped out and no obsolete/orphan code was left behind.
