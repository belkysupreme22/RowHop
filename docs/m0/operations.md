# API operation index

Base path `/api/v1`. See [OpenAPI](openapi.yaml) for requests, responses and permissions.

| Operation | Access | Purpose |
|---|---|---|
| GET `/events` | Public | Discover events |
| GET `/events/{eventId}` | Public | Read an event |
| GET `/events/{eventId}/performances` | Public | List performances |
| GET `/performances/{performanceId}/inventory` | Public | Read section counts and scoped seats at one revision |
| GET `/performances/{performanceId}/recommendations` | Public | Find adjacent options without reserving |
| GET `/performances/{performanceId}/stream` | Public | Stream inventory changes |
| GET `/me` | Customer | Read verified profile and roles |
| PATCH `/me` | Customer | Set display name |
| GET `/me/saved` | Customer | List saved events |
| PUT `/me/saved/{eventId}` | Customer | Set saved status |
| GET `/me/plans` | Customer | Resume owned and claimed plans |
| POST `/plans` | Organiser | Create plan with distinct seats and invitees |
| GET `/plans/{planId}` | Member | Read authorised plan projection |
| POST `/plans/{planId}/link` | Organiser | Issue or rotate the shared URL |
| POST `/invitations/preview` | Public | Exchange a secret for a limited preview |
| POST `/invitations/claim` | Customer | Claim only the matching verified membership |
| PATCH `/plans/{planId}/vote` | Member | Update own vote while planning |
| PATCH `/plans/{planId}/members/{memberId}` | Organiser | Resolve or change one assignment |
| POST `/plans/{planId}/cancel` | Organiser | Cancel an unpaid plan |
| GET `/plans/{planId}/stream` | Member | Stream plan invalidations |
| POST `/quotes` | Organiser | Validate selections and freeze price for up to 60 seconds |
| POST `/holds` | Organiser | Reserve every quoted seat or none |
| GET `/me/holds` | Customer | Recover unexpired holds before and after order creation |
| GET `/holds/{holdId}` | Organiser | Recover deadline using server time |
| DELETE `/holds/{holdId}` | Organiser | Release only seats still owned by hold |
| POST `/orders` | Organiser | Accept the quoted terms and create order |
| GET `/orders/{orderId}` | Organiser | Read order and payment outcome |
| GET `/me/orders` | Customer | Resume orders and payment holds |
| GET `/orders/{orderId}/stream` | Organiser | Stream order invalidations |
| POST `/orders/{orderId}/attempts` | Organiser | Begin or reconcile hosted checkout |
| GET `/orders/{orderId}/attempts/{attemptId}` | Organiser | Check attempt status before retry |
| POST `/webhooks/chapa` | Provider | Authenticate and persist provider envelope before acknowledgement |
| POST `/orders/{orderId}/cancellations` | Organiser | Request whole-order cancellation under saved terms |
| GET `/me/tickets` | Customer | List authorised tickets including revoked and used |
| GET `/tickets/{ticketId}` | Customer | Read own ticket |
| GET `/tickets/{ticketId}/credential` | Customer | Get valid admission credential with no-store |
| POST `/gate/scans` | Scanner | Atomically consume a valid admission |
| POST `/ops/venues/{venueId}/layouts` | Venue staff | Validate pre-uploaded venue manifest |
| POST `/ops/layouts/{layoutId}/approve` | Venue staff | Record survey sign-off |
| POST `/ops/events` | Venue staff | Create event |
| POST `/ops/performances` | Venue staff | Create performance with price tiers |
| PATCH `/ops/performances/{performanceId}` | Venue staff | Publish, pause, postpone or close sales |
| POST `/ops/performances/{performanceId}/blocks` | Venue staff | Block or unblock eligible seats |
| GET `/ops/refunds` | Refund approver | Review scoped requests |
| POST `/ops/refunds/{refundId}/decision` | Refund approver | Approve or deny with audit reason |
