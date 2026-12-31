# Readiness and venue onboarding

**Status** · Sandbox design ready for review. The live pilot is unapproved. No merchant credentials, venue agreement, physical measurements or live ticket inventory were assumed.

| Issue | Sandbox decision | Evidence required for live operation | Owner |
|---|---|---|---|
| RH-01 | RowHop owns an exclusive allocation. Staff must not sell it off-platform. | Signed seat list, box-office procedure, cut-off, postponement process and authority to release inventory. If another system owns the lock, redesign before live sale. | Venue lead |
| RH-02 | Two fictional layouts use stable IDs and versioned assets. | Signed survey, accessibility and companion validation, obstruction checks and media usage rights. | Venue and 3D leads |
| RH-03 | Single database authority, one organiser, 1–6 tickets. | Passing race, replay and operational tests plus measured device and load results. | Engineering |
| RH-04 | One merchant and hosted Chapa ETB checkout. Simulated or sandbox funds only. | Approved account, enabled methods, settlement, fees, receipt fields, signed test deliveries and refund evidence. | Payments lead |
| RH-05 | One link, verified member email, staff MFA. | Usability test with local invitees, fallback for delivery failure, reviewed consent, retention and deletion rules. | Product and security |
| RH-06 | Separate deployment environments and managed PostgreSQL. | Region and budget approval, restore rehearsal, incident contacts and go-live decision. | Operations |

## Import contract

See [sample seat export](venue-seats.csv) for the two group regression cases. These six rows are test fragments, not surveys or complete layouts. The operator supplies a layout manifest under an immutable asset key.

- Header fields include schema version, venue external key, revision, local coordinate system, unit, pose convention, section list, row ordering, manifest checksum and associated evidence IDs.
- Rows map external seat keys to section, tier, row, number, ordinal and uninterrupted aisle segment. Use metres, a right-handed frame, +Y up, forward −Z, yaw around Y and pitch around X in degrees. Eye positions include seat and row rise. Document transformations from survey coordinates.
- Include obstruction notes, wheelchair and companion designations, linked companion keys, preview availability and reference photo ID. Unknown means unverified. Never label seats accessible from an aisle calculation alone.
- Validate unique keys, valid row order, known sections, companion links, positive dimensions, finite coordinates and complete price coverage. Reject a broken revision atomically. Missing visual evidence disables the corresponding real preview.
- A reviewer compares front, rear, edge, aisle and high-risk views to photographs. Publish a signed revision and freeze it for existing performances. Never overwrite tickets when importing a correction.

## Milestone handoff

M1 starts after design review. Initialise the new repository with these documents. Record Farm.js and API package versions, native React route smoke tests, deployment rollback, authentication environments, seed identities and generated-client checks. Keep the old prototype runnable. No production code belongs to M0.

| Next issue | Deliverable and acceptance |
|---|---|
| RH-07 · Foundation | Workspace, version lock and CI. Fresh checkout passes lint, types and tests. No secrets in output. |
| RH-08 · Farm.js boundary | Multi-page event, login and private wallet skeleton. Direct entry, refresh, back navigation, errors, asset caching and excluded private Markdown all tested. |
| RH-09 · Identity | Restore an anonymous seat draft after OTP. Refuse a forwarded invitation to the wrong account and staff access without MFA. |
| RH-10 · Contracts | Generate the API client, run request and event fixtures, validate schema changes in CI and migrate an empty test database. |
| RH-11 · Staging | Deploy web, API and worker with sample data. Demonstrate readiness checks, stream reconnection, image rollback and error correlation. |

The proposed pilot is a single screening before football capacity rehearsal. Resolve local legal, tax, refund, accessibility, privacy and hosting requirements with qualified local reviewers. Do not expose the current demo relay or sell invented seats.
