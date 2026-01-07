## ADDED Requirements

### Requirement: Cache Statistics Monitoring
The cache service SHALL provide statistics monitoring for all cache operations, tracking hit count, miss count, and命中率 for each cache key namespace.

#### Scenario: Cache hit recorded
- **WHEN** a cache read operation successfully returns data
- **THEN** the system SHALL increment the hit counter for that cache namespace

#### Scenario: Cache miss recorded
- **WHEN** a cache read operation fails to find the requested data
- **THEN** the system SHALL increment the miss counter for that cache namespace

#### Scenario: Cache statistics exposed
- **WHEN** the system receives a request for cache statistics
- **THEN** the system SHALL return aggregated statistics including hit count, miss count, and命中率 for each monitored cache namespace

### Requirement: Cache Warmup on Startup
The system SHALL preload critical configuration data into cache during startup to ensure optimal performance for initial requests.

#### Scenario: Cache warmup executed
- **WHEN** the application service starts
- **THEN** the system SHALL asynchronously load system configuration, AI tool configurations, and subscription plans into cache

#### Scenario: Warmup completed without blocking
- **WHEN** cache warmup is in progress
- **THEN** the system SHALL not block service readiness and SHALL accept requests immediately

### Requirement: Standardized Cache Key Design
The system SHALL use a standardized cache key format to improve cache management and enable versioning.

#### Scenario: Cache key generated with namespace and version
- **WHEN** a cache key is created
- **THEN** the system SHALL format the key as `{namespace}:{version}:{key}` where namespace identifies the data domain, version enables cache invalidation, and key identifies the specific data item

#### Scenario: Cache version management
- **WHEN** cache data structure changes
- **THEN** the system SHALL increment the version number to invalidate all existing cached data with the old version

