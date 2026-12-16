# Stage 3 – Advanced Performance Guidelines

## Objective
Apply advanced performance and resource-management techniques for large, complex, data-intensive, or high-traffic applications.

These techniques must be implemented only when justified by actual architectural or performance requirements.

## 1. Resource Prioritization

### When to Implement
- When multiple resources compete for network bandwidth.
- When critical resources are delayed by less important resources.
- When performance analysis identifies resource-loading priority issues.

### When NOT to Implement
- When the application has no meaningful resource-priority problem.
- When browser defaults already provide appropriate prioritization.
- When manual prioritization introduces unnecessary complexity.

### Rules
- Prioritize resources according to user experience and importance.
- Avoid prioritizing every resource.
- Do not allow non-critical resources to compete with critical content.

## 2. Parallel Requests

### When to Implement
- When multiple independent API requests are required.
- When requests do not depend on the results of one another.
- When sequential requests unnecessarily increase page-loading time.

### When NOT to Implement
- When one request depends on another request's result.
- When parallel execution overloads the backend.
- When requests must follow a specific execution order.

### Rules
- Identify dependencies before parallelizing requests.
- Consider backend capacity and rate limits.
- Handle partial failures appropriately.
- Avoid uncontrolled concurrent requests.

## 3. Batch Requests

### When to Implement
- When multiple similar requests can be combined.
- When repeated network requests create significant overhead.
- When the backend provides suitable batch endpoints.
- When bulk operations are part of application workflows.

### When NOT to Implement
- When the backend does not support batch operations.
- When individual requests are already lightweight and efficient.
- When batching introduces unnecessary response complexity.
- When operations require independent execution or immediate responses.

### Rules
- Coordinate with backend API capabilities.
- Handle individual operation failures where necessary.
- Avoid excessively large batches.
- Consider payload size and response time.

## 4. Request Cancellation

### When to Implement
- When users frequently change search queries or filters.
- When previous requests become irrelevant after navigation or state changes.
- When long-running requests consume unnecessary resources.
- When multiple requests compete to update the same UI state.

### When NOT to Implement
- When requests must complete regardless of component state.
- When cancellation could interrupt an operation that must finish.
- When cancellation adds complexity without a meaningful benefit.

### Rules
- Prevent outdated responses from overwriting newer data.
- Handle cancellation separately from genuine request failures.
- Ensure cancellation does not produce misleading error messages.
- Respect the lifecycle of the operation.

## 5. Request Deduplication

### When to Implement
- When multiple components request the same resource simultaneously.
- When repeated user interactions trigger identical requests.
- When shared application data creates duplicate network operations.
- When concurrent requests for identical data create unnecessary backend load.

### When NOT to Implement
- When requests are intentionally independent.
- When the same endpoint receives different parameters or requires different results.
- When deduplication could interfere with request-specific behavior.
- When duplicate requests are not a meaningful performance concern.

### Rules
- Identify requests using their relevant parameters.
- Avoid sharing responses between requests with different requirements.
- Consider authentication and user-specific data boundaries.
- Handle cancellation and error states consistently.

## Stage 3 General Rules

- Consider application architecture before implementing advanced optimization.
- Avoid uncontrolled concurrency.
- Protect backend resources from unnecessary request volume.
- Consider consistency, data freshness, and failure handling.
- Avoid introducing complex infrastructure without a clear requirement.
- Measure the impact of advanced optimizations.
- Prefer simpler solutions when they achieve the same result.