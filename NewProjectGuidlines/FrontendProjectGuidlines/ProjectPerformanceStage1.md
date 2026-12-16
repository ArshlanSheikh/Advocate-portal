# Stage 1 – Basic Performance Guidelines

## Objective
Apply fundamental performance practices that are relevant to small and medium-sized React applications.

The coding agent must evaluate each technique individually. Do not implement every technique automatically.

## 1. Lazy Loading

### When to Implement
- When the application has multiple routes or pages.
- When certain components are not required during the initial page load.
- When large components can be loaded only when needed.

### When NOT to Implement
- For small components that are always required immediately.
- When lazy loading introduces unnecessary complexity.
- When the component is already lightweight.

### Rules
- Avoid delaying critical above-the-fold content.
- Maintain a proper loading experience.
- Avoid unnecessary loading boundaries.

## 2. Code Splitting

### When to Implement
- When the application contains multiple routes.
- When the initial JavaScript bundle becomes unnecessarily large.
- When different sections of the application are used independently.

### When NOT to Implement
- When the application is very small.
- When splitting creates many unnecessary chunks.
- When the resulting complexity outweighs the performance benefit.

### Rules
- Prioritize meaningful application boundaries.
- Avoid excessive code splitting.
- Consider initial bundle size and loading performance.

## 3. Debouncing

### When to Implement
- Search inputs that trigger API requests.
- Autocomplete and suggestion fields.
- Filters that trigger expensive operations while typing.

### When NOT to Implement
- Normal button clicks.
- Actions that must execute immediately.
- Inputs that do not trigger repeated expensive operations.

### Rules
- Avoid unnecessary API calls.
- Ensure the latest user input is processed.
- Clean up pending timers when appropriate.

## 4. Throttling

### When to Implement
- Scroll event handlers.
- Resize event handlers.
- Frequently triggered browser events.
- Operations that should execute at controlled intervals.

### When NOT to Implement
- Normal user interactions that do not trigger frequent events.
- Operations where every event must be processed immediately.

### Rules
- Avoid excessive event processing.
- Maintain responsive user interactions.
- Do not introduce unnecessary delays.

## 5. Pagination

### When to Implement
- When displaying large datasets.
- When API responses contain many records.
- When loading all records at once affects performance.

### When NOT to Implement
- When the dataset is consistently small.
- When all records must be displayed together and the dataset is manageable.
- When pagination adds unnecessary complexity.

### Rules
- Prefer server-side pagination for large datasets.
- Avoid fetching the entire dataset unnecessarily.
- Maintain consistent pagination state.

## 6. Basic Caching

### When to Implement
- When the same API data is requested repeatedly.
- When data does not change frequently.
- When navigating between pages requires previously fetched data.
- When repeated requests create unnecessary network overhead.

### When NOT to Implement
- When data must always be fetched fresh.
- When caching creates stale or inconsistent information.
- When the application does not have repeated data-fetching requirements.

### Rules
- Consider data freshness.
- Avoid caching sensitive or user-specific data incorrectly.
- Define appropriate cache invalidation requirements.
- Do not introduce a caching library without justification.

## Stage 1 General Rules

- Prioritize simplicity and maintainability.
- Avoid premature optimization.
- Do not introduce unnecessary dependencies.
- Evaluate actual application requirements before selecting techniques.
- Do not implement optimizations only because they appear in this document.
- Verify that implemented optimizations provide a meaningful benefit.