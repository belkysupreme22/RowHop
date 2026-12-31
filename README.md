# RowHop

Open [the M0 review](docs/m0/index.html) after extracting the full archive. The [development plan](../booking-design/RowHop-development-plan.pdf) covers the milestones. The [benchmark](../rowhop-benchmark/RowHop-benchmark.html) records the framework decision.

## Design review

1. Read the [architecture](docs/m0/01-architecture.md) and [entity constraints](docs/m0/02-data-model.md).
2. Walk through [identity, inventory and payment failures](docs/m0/03-workflows.md).
3. Compare the [worked example](docs/m0/04-contracts.md) with [OpenAPI](docs/m0/openapi.yaml), [examples](docs/m0/examples.json) and [acceptance scenarios](docs/m0/acceptance.feature).
4. Check [live prerequisites and M1 handoff](docs/m0/05-readiness.md).

The contract was checked with Swagger Parser and the message fixtures with Ajv and ajv-formats. The scenarios describe expected behaviour for future tests. No services, database migrations, real inventory or payment processing are included. The earlier prototype is a visual reference and may differ from the proposed rules.
