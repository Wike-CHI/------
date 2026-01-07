## ADDED Requirements

### Requirement: Credit Service Cache Optimization
The credit service SHALL cache frequently accessed credit data to reduce database load and improve response times.

#### Scenario: User credit balance cached
- **WHEN** a user's credit balance is queried
- **THEN** the system SHALL cache the balance with a configurable TTL (default 60 seconds)

#### Scenario: Cache invalidation on credit change
- **WHEN** a user's credit balance is modified
- **THEN** the system SHALL immediately invalidate the cached balance for that user

### Requirement: Subscription Status Cache
The system SHALL cache subscription status to avoid repeated database queries for user authorization checks.

#### Scenario: Subscription status cached
- **WHEN** checking a user's subscription status
- **THEN** the system SHALL cache the status with a TTL of 5 minutes

#### Scenario: Cache refreshed on subscription change
- **WHEN** a user's subscription is modified (activated, expired, renewed)
- **THEN** the system SHALL invalidate the cached subscription status

### Requirement: Database Index for Credit Queries
The system SHALL maintain optimized indexes for credit-related database queries.

#### Scenario: User credit records query
- **WHEN** querying a user's credit records
- **THEN** the system SHALL use the compound index on `user_id` and `created_at` for efficient pagination

#### Scenario: Subscription credit query
- **WHEN** querying subscription credits for a user
- **THEN** the system SHALL use indexes on `user_id` and `credit_status` to efficiently find frozen or active credits

