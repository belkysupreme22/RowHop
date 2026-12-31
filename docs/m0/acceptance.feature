Feature: RowHop sandbox release gates
  # Review examples only. No step definitions or runtime tests are present in M0.

  Scenario Outline: A decline never shifts identities
    Given an organiser, Sara and Dani have distinct IDs assigned to "<first>", "<middle>" and "<last>"
    And Dani has accepted and Sara has declined
    When the organiser attempts checkout with the unresolved decline
    Then checkout is blocked
    When the organiser releases only Sara's assignment
    Then Dani keeps "<last>" and the accepted vote
    And the quote displays a gap and costs <minor> minor units
    Examples:
      | first    | middle   | last     | minor  |
      | F6       | F7       | F8       | 70000  |
      | 213-9-18 | 213-9-19 | 213-9-20 | 160000 |

  Scenario: Atomic contention
    Given 100 valid quotes for one available three-seat block
    When 100 independent organisers request the block at once
    Then one hold succeeds and 99 requests return SEAT_CONFLICT
    And only three seats reference the winning hold

  Scenario: Overlapping groups
    Given an available row of four seats
    When one group requests seats 1 through 3 and another requests 2 through 4
    Then one complete group wins and the fourth unclaimed seat stays available

  Scenario: Replayed hold request
    Given a hold committed but its HTTP response was lost
    When the organiser repeats the same request and idempotency key
    Then the original hold and original deadline are returned
    And changing the request under that key returns KEY_REUSED

  Scenario: Stale worker
    Given an expired hold was reclaimed by a different order
    When the first hold's expiry job runs again
    Then the new owner's seats remain held

  Scenario: Concurrent replies
    Given two edits based on the same plan version
    When the first edit commits
    Then the second receives PLAN_CHANGED and refreshes without overwriting the first

  Scenario: Forwarded link
    Given someone opens Sara's group link with an unrelated verified email
    When they request a membership or credential
    Then neither private roster nor ticket credential is disclosed

  Scenario: Replacement
    Given Sara accepted a seat
    When a replacement takes the assignment
    Then Sara loses access and the new member is waiting
    And other accepted votes remain unchanged

  Scenario: No double charge on retry
    Given a provider has an unknown payment outcome
    When checkout is refreshed or retried
    Then the API reconciles the existing transaction before a new attempt is permitted

  Scenario: Webhook replay
    Given a valid active hold with a matching verified success
    When the callback and five duplicate deliveries arrive in either order
    Then the order is confirmed once and each seat has exactly one ticket

  Scenario: Payment mismatch
    Given a verified result has a different amount, currency or reference
    When it is received
    Then no ticket is issued and an operator can investigate the mismatch

  Scenario: Late payment
    Given the hold has expired and another buyer owns the seat
    When success is verified for the old attempt
    Then the new buyer remains unaffected and exactly one refund case is opened

  Scenario: Concurrent gate scans
    Given one valid pass for this performance
    When two scanners submit distinct requests concurrently
    Then one result is admit and the other is duplicate
    And repeating either request ID replays its original decision

  Scenario: Cancellation after sharing
    Given a paid unscanned pass is open in an invited friend's wallet
    When an eligible cancellation is approved
    Then the link shows cancelled and the old exported QR is refused
    And a delayed refund remains visible in the operator queue

  Scenario: Lost stream
    Given a client has an expired revision cursor
    When it reconnects
    Then it receives reset and fetches a consistent snapshot before applying new events

  Scenario: WebGL unavailable
    Given a visitor with a screen reader and no WebGL support
    When selecting a seat using the list
    Then price, obstruction notes and the complete checkout flow remain available

  Scenario: Private route isolation
    Given a signed-in organiser has viewed a wallet
    When an anonymous browser requests its HTML, Markdown or alternate representation
    Then no personal information or ticket data appears

  Scenario: Staff scope
    Given a staff member with only a customer OTP session or an unrelated venue grant
    When a refund, scan or inventory change is requested
    Then access is refused and the attempted operation is auditable
