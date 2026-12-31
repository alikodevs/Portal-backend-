# Access rules
- New suite records use firm_id equal to the preserved tenant ID; database triggers enforce this mapping to preserve existing authorization and storage paths.
- Shared practice areas, matter types and stage templates drive staff workspace and client case views; new matter initialization generates requests on the server.
- Invoice payment recording runs in a service-role-only atomic function after signature verification; browser return URLs never mark invoices paid.
- Portal routing must use verified server membership responses, with staff membership taking precedence over legacy client linkage; database policies remain the authorization boundary.
- Staff dashboard data and document storage require a server-verified AAL2 session and protected membership; the dashboard enrollment gate is not the authorization boundary.
- Unconnected paid booking must fail closed without creating appointments; never use browser payment callbacks or simulated card processing as payment evidence.
- Module permissions resolve through protected role grants and AAL2 database functions; ethical walls are restrictive policies on matters and related records, including document storage.
- Staff invitations are accepted only by the matching verified email through a server-side, expiring, single-use lifecycle; share links explicitly until transactional email delivery is connected.

## Agent skills

### Issue tracker

Track specs and tickets locally in `.scratch/<feature-slug>/`. See [issue tracking](docs/agents/issue-tracker.md).

### Triage labels

Use the five default labels in each ticket's status field. See [triage labels](docs/agents/triage-labels.md).

### Domain docs

Use the [glossary map](GLOSSARY-MAP.md) for separate platform and firm terminology. See [domain documentation](docs/agents/domain.md) for architecture decisions.
