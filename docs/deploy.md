# Deploying Heartland ESG

Deploys run from `.github/workflows/deploy.yml`, never from a laptop:

| Environment | When it deploys |
| --- | --- |
| `dev` | Automatically, on every push to `main` |
| `test`, `prod` | Only when started by hand: **Actions → deploy → Run workflow**, then pick the environment |

The workflow only deploys reviewed code. A manual run started from any branch other than
`main` fails with an error and deploys nothing. Each run installs, lints, tests and builds before publishing with the Power Apps CLI
(`pa app push --non-interactive`), signed in as a service principal
([Microsoft Learn](https://learn.microsoft.com/power-apps/developer/code-apps/how-to/use-service-principal)).

Until an environment has been set up as described below, its deploy run ends with a warning
("isn't set up yet") and deploys nothing.

## When a deploy says the environment is missing a column

The app selects every column in `src/dataverse/schema.ts` as it loads, so a column that exists in
the code but not in the environment would make it fail to load entirely. The deploy checks for that
first and stops before publishing anything (ADR 0020):

```
hlesg_pendling is missing the column hlesg_daekkerfra
The app selects these when it loads, so it would fail to load entirely.
Nothing was deployed.
```

The environment is behind the code, and the running app is untouched. To catch it up:

**Actions → dataverse-apply → Run workflow**, pick the environment, and leave *Dry run* ticked.
The run reports what it would create and changes nothing. Read that list, then run it again with
*Dry run* unticked. It finishes by running the deploy's own check, so a green run means the
environment now has everything the app reads. Then re-run **deploy** for that environment.

The workflow runs `npm run dataverse:apply` with the same service principal as the deploy, from
`main` only. Applying is additive: tables, columns and lookups are created when missing, nothing
that already exists is changed or deleted, and a column whose type differs from the schema is
reported rather than touched. The one exception is a file column below the schema's maximum size,
which is raised to it, never lowered (ADR 0042).

*Set the hlesg_ privileges* (on by default) also sets the security roles from `roles.ts`. Untick it
when another branch has added a table to the same environment, since the roles would then be set
from this branch alone and that table would lose its privileges.

`prod` is behind its environment's protection rules here, exactly as the deploy is.

You can still run it from a laptop — `npm run dataverse:apply -- --url <org>` after
`az login --tenant <tenant>` — if you have rights in the environment.

## Promote a tested commit to prod

A manual run deploys the latest `main` unless you name a commit. So that prod gets exactly
what was checked on test:

1. Deploy to **test** with *Commit* left empty. The run summary shows which commit it
   deployed, for example ``Deployed `3f2a…` to test``.
2. Check the app on test.
3. Deploy to **prod** and paste that SHA into *Commit*. The run fails unless the commit is on
   `main`.

The commit must already contain `deploy/prod/power.config.json`. The config comes from the
same commit as the code, so a deploy is always one consistent snapshot.

## Set up an environment (once per environment)

Repeat for `dev`, `test` and `prod`. Steps 1–3 need a Power Platform admin and an Entra
admin. Step 4 must be done by a person, because Power Platform requires it.

1. **Power Platform environment.** Create it with Dataverse, and turn on code apps: Power
   Platform admin center → **Manage → Environments →** the environment → **Settings →
   Product → Features → Power Apps code apps → Enable code apps**. Note the environment ID.
2. **Service principal.** In Entra, create an app registration for deployments (for example
   *Heartland ESG deploy (dev)*) with a client secret. Set an expiry and diary the rotation.
   Note the application (client) ID, the directory (tenant) ID, and the **Enterprise
   application** object ID. Don't use the app registration's object ID.
3. **Give the service principal access to the environment.** Add it as an application user
   in the Power Platform environment.
4. **First publish and share, by a maker.** The service principal can only update an app
   that already exists and has been shared with it, and it can't grant itself access. From a
   clean checkout of `main`:

   ```bash
   npm ci
   npm run build
   npx pa app init --display-name "Heartland ESG" --environment-id <environment-id>
   npx pa app push
   npx pa app share --principal <enterprise-application-object-id> --access edit
   ```

5. **Commit the environment's config.** Move the `power.config.json` that steps above wrote
   to `deploy/<environment>/power.config.json` and open a pull request. It holds IDs, not
   secrets. The root `power.config.json` is git-ignored so that a developer's own environment
   never gets committed by accident.
6. **GitHub environment.** Repository **Settings → Environments → New environment**, named
   exactly `dev`, `test` or `prod`:

   | Name | Kind | Value |
   | --- | --- | --- |
   | `PA_CLI_SP_CLIENT_ID` | Variable | Application (client) ID |
   | `PA_CLI_SP_TENANT_ID` | Variable | Directory (tenant) ID |
   | `PA_CLI_SP_CLIENT_SECRET` | **Secret** | The client secret |
   | `PA_CLI_SOLUTION_ID` | Variable, optional | Solution to add the app to |
   | `PA_DATAVERSE_URL` | Variable | The environment's Dataverse URL, `https://<org>.crm4.dynamics.com` |

   `PA_DATAVERSE_URL` is what the deploy checks the schema against before publishing (ADR 0020):
   the app selects every column in `src/dataverse/schema.ts` when it loads, so an environment
   that is behind the code fails to load entirely. Without the variable the deploy warns and
   skips that check. The service principal needs only read access to the metadata for it; it
   creates nothing.

   Under **Deployment branches**, allow `main` only. For `prod`, add required reviewers if
   the organisation's GitHub plan offers them for private repositories.

## Rotating the client secret

Create the new secret in Entra, update `PA_CLI_SP_CLIENT_SECRET` in the GitHub environment,
run a deploy to confirm it works, then delete the old secret in Entra.
