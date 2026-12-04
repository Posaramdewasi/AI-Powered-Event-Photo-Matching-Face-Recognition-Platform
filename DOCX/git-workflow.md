# Selfound — Git Workflow

This workflow maintains a clean history, predictable branching, and conflict-free collaboration across the multi-service codebase.

---

## 1. Branch Naming Conventions

Branches follow the format:
```
{type}/{scope}-{short-description}
```

### Types:
- `feat`: A new user-facing feature or API capability.
- `fix`: A bug fix.
- `chore`: Dependency updates, tooling, or configuration changes.
- `docs`: Documentation updates or additions.
- `refactor`: Code restructuring without changing behavior.

### Scopes:
- `frontend`: Changes isolated to the React SPA.
- `backend`: Changes to the Node.js / Express API.
- `ml-worker`: Changes to the Python face recognition worker.
- `schema`: Database migrations or SQL schema changes.
- `deploy`: Deployment configs (`render.yaml`, `vercel.json`, `Dockerfile`).

*Examples:*
- `feat/frontend-terms-modal`
- `feat/backend-zip-stream`
- `fix/ml-worker-memory-leak`
- `chore/schema-remove-photographer`

---

## 2. Commit Message Standards

Selfound uses Conventional Commits:
```
<type>(<scope>): <subject in imperative, present tense>
```

*Examples:*
- `feat(frontend): add biometric terms modal to signup flow`
- `feat(backend): add streaming zip endpoint with archiver v8`
- `fix(ml-worker): optimize memory footprint to squeeze under 512MB RAM`
- `chore(schema): remove legacy photographer logic and tables`

---

## 3. Pull Request Guidelines

1. **Keep PRs Scoped:** Limit each PR to a single service domain or tightly related feature where possible.
2. **Include Verification Steps:** Clearly state how the change was tested locally (e.g. tested signup with reference selfie, verified ZIP download).
3. **Database Changes:** Any PR modifying the schema must include a timestamped migration SQL file in `supabase/migrations/` and update `schema.sql`.

---

## 4. Protected Secrets & Environment Hygiene

- **Never commit credentials:** `.env`, `.env.local`, `service-account.json`, and private keys are strictly git-ignored.
- Use sanitized `.env.example` templates for onboarding documentation.
