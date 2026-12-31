# Backend CI/CD

[GitHub Actions workflow](../../.github/workflows/backend.yml)

Backend pushes and pull requests run the Jest suite, route checks and a Docker build for all six services. The workflow starts the image with disposable PostgreSQL, Redis and RabbitMQ containers. It waits for service health, checks the gateway, reruns migrations, exercises tenant isolation and runs the two-firm Stripe tests using simulated provider responses. Real Stripe keys and VPS access are unnecessary for CI.

## Enable production deployment

Deployment is opt-in. Only a passing run for the current `main` commit can deploy. Feature branches and pull requests run verification only. Each enabled release transfers the tested image over SSH. No registry login is required.

1. Prepare a Linux x86-64 VPS with Bash, Docker Engine, Docker Compose v2.24.4 or newer, tar and flock. Use a dedicated SSH account with Docker access. The account must own `/opt/serawitlaw/backend-microservices` and be able to write to it.
2. Store a private `.env` there with mode 600. Start from [the environment template](../.env.example). Use `NODE_ENV=production`, `ENABLE_DEMO_SEED=false`, the HTTPS frontend origin, distinct random secrets and a private `POSTGRES_PASSWORD`. Use URL-safe database passwords. Keep `GATEWAY_PORT=3000` and `GATEWAY_BIND_ADDRESS=127.0.0.1`. Configure a TLS reverse proxy to that address. Keep Stripe in TEST until the separate rollout is approved.
3. Follow the [tenant and key setup guide](tenant-stripe.md). Provide separate persistent staff MFA and billing encryption keys with absolute paths in `STAFF_MFA_KEY_FILE` and `STRIPE_KEY_FILE`. Back up the database, uploads and keys before the first release. Check that the target uses the existing Compose project name `backend-microservices` and the shared schema. Complete any legacy data import separately.
4. Create the GitHub environment `production`, restrict deployment to `main`, and configure the secrets below. Add a required reviewer if releases need approval.
5. Merge the workflow and backend into `main`. Set the repository Actions variable `BACKEND_DEPLOY_ENABLED` to `true` when ready. Run **Backend CI/CD** on `main` from the Actions tab or push a backend change to `main`. Set the variable to `false` to pause deployment.

| Environment secret | Value |
| --- | --- |
| `VPS_HOST` | SSH hostname or IPv4 address |
| `VPS_USER` | Dedicated SSH login |
| `VPS_PORT` | Optional SSH port, defaults to 22 |
| `VPS_SSH_KEY` | Dedicated noninteractive private key with its public key authorized on the VPS |
| `VPS_KNOWN_HOSTS` | Host key line verified through the VPS console, including the bracketed host and port if nonstandard |

Never put application credentials in the release bundle. The VPS reads its own environment and key files. The runner needs only SSH access for deployment.

## Verify or recover a release

Check the Actions job and the VPS gateway with `curl -fsS http://127.0.0.1:3000/health`. The deployment keeps the Compose project and volumes stable and records `current` and `previous` only after health checks pass. A failed deployment can leave partially updated services. Inspect `docker compose -p backend-microservices ps -a` and the migration logs before retrying. Keep the previous release image and files on the VPS.

For a compatible application rollback, pause automatic deployment and run the following on the VPS. After a failed deployment use the SHA in `current` for the last healthy release. After a successful deployment use `previous`.

```bash
cd /opt/serawitlaw/backend-microservices
sha=$(cat previous)
bash "releases/$sha/infra/ci/activate.sh" "$sha"
```

Database migrations are forward-only. Review compatibility first. An incompatible schema requires a forward fix or a planned database restore. The workflow never removes production volumes.

## Repeat CI locally

From `backend-microservices` on Linux with Node 22, npm, Docker Compose, OpenSSL and curl installed, use a clean checkout.

```bash
npm ci
npm run prisma:generate:all
npm test -- --ci --silent
JWT_SECRET="$(openssl rand -hex 32)" npm run check:routes
export BACKEND_IMAGE=serawitlaw-backend:ci-local
docker build -t "$BACKEND_IMAGE" .
bash infra/ci/smoke.sh
```

The smoke script creates a random Compose project, publishes only random loopback ports and removes its test volumes on exit.
