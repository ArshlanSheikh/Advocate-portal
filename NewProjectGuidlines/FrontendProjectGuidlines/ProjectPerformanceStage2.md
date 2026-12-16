# Stage 2 – Intermediate Performance Guidelines

## Objective
Apply additional performance techniques when application size, rendering complexity, network usage, or resource requirements justify them.

These techniques are optional and must be evaluated individually.

## 1. Dynamic Imports

### When to Implement
- When specific modules are required only after user interaction.
- When large dependencies are not required during initial application loading.
- When conditional features can be loaded independently.

### When NOT to Implement
- For frequently used modules required immediately.
- When dynamic imports create unnecessary loading delays.
- When the application does not have meaningful opportunities for on-demand loading.

### Rules
- Avoid unnecessary dynamic imports.
- Consider loading experience and bundle size.
- Do not delay critical functionality.

## 2. Memoization

### When to Implement
- When expensive calculations are repeatedly executed.
- When components re-render unnecessarily and profiling identifies a performance issue.
- When stable references are required to prevent unnecessary downstream work.
- When large lists or complex calculations create measurable rendering overhead.

### When NOT to Implement
- For simple calculations.
- For lightweight components.
- When there is no measurable rendering problem.
- When memoization makes the code unnecessarily complicated.

### Rules
- Avoid excessive use of memoization.
- Ensure dependencies are correct.
- Do not use memoization as a replacement for proper component architecture.
- Verify that it actually reduces unnecessary work.

## 3. Virtualization

### When to Implement
- When rendering hundreds or thousands of records.
- When large lists create noticeable rendering or scrolling problems.
- When only a small portion of a dataset needs to be visible at a time.

### When NOT to Implement
- For small lists.
- When all elements must remain rendered and accessible simultaneously.
- When virtualization creates more complexity than the performance problem justifies.

### Rules
- Consider accessibility and scrolling behavior.
- Maintain stable item identities.
- Evaluate actual rendering performance.

## 4. Tree Shaking

### When to Implement
- When the application uses large third-party libraries.
- When unused exports increase production bundle size.
- When the dependency structure allows unused code to be eliminated.

### When NOT to Implement
- When there is no meaningful unused code to eliminate.
- When the application bundle is already appropriately optimized.
- When changing imports introduces compatibility problems.

### Rules
- Avoid importing unnecessary library features.
- Check production bundle output.
- Do not sacrifice functionality for negligible bundle-size reductions.

## 5. Prefetching

### When to Implement
- When the next page or resource is predictable.
- When users commonly follow a known navigation flow.
- When loading expected resources in advance improves navigation experience.

### When NOT to Implement
- When the next resource cannot be reasonably predicted.
- When bandwidth or resource usage is a concern.
- When prefetched resources are unlikely to be used.

### Rules
- Avoid prefetching everything.
- Prioritize resources based on user behavior and relevance.
- Consider bandwidth and device limitations.

## 6. Preloading

### When to Implement
- When important resources are discovered too late.
- When critical fonts, images, or other resources need earlier loading.
- When performance analysis identifies a resource-loading bottleneck.

### When NOT to Implement
- For resources that are not important during initial loading.
- When resources are already loaded at the appropriate time.
- When preloading creates unnecessary network competition.

### Rules
- Prioritize genuinely critical resources.
- Avoid excessive preloading.
- Consider the impact on other important resources.

## 7. Advanced Image Optimization

### When to Implement
- When the application contains many images.
- When large images negatively affect loading performance.
- When image-heavy pages require responsive image delivery.
- When image loading affects Core Web Vitals.

### When NOT to Implement
- When images are already optimized and appropriately sized.
- When additional optimization introduces unnecessary complexity.
- When the application contains very few lightweight images.

### Rules
- Consider image dimensions, format, compression, and responsive delivery.
- Avoid loading unnecessarily large images.
- Prioritize important visible images.
- Maintain acceptable visual quality.

## 8. Retry Mechanism

### When to Implement
- When temporary network failures are expected.
- When requests to external services occasionally fail.
- When retrying a failed request can reasonably recover the operation.

### When NOT to Implement
- For validation errors.
- For authentication or authorization failures that require user action.
- For permanent client-side errors.
- When repeating an operation could create duplicate transactions or records.

### Rules
- Limit retry attempts.
- Avoid infinite retry loops.
- Consider exponential backoff.
- Do not retry non-idempotent operations blindly.
- Provide meaningful failure feedback.

## Stage 2 General Rules

- Implement techniques only when application complexity justifies them.
- Avoid optimization without measurable or clearly identifiable benefits.
- Consider network, rendering, and resource usage together.
- Avoid introducing multiple overlapping optimization solutions.
- Verify improvements using appropriate performance measurements.