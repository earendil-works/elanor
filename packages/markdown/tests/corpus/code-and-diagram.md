Here's the flow as a diagram:

```mermaid
graph LR
  A[Request] --> B{Cached?}
  B -->|yes| C[Return]
  B -->|no| D[Fetch]
```

And the code that implements it:

```ts
export async function load(key: string) {
  const hit = cache.get(key);
  if (hit) return hit;
  return fetchAndStore(key);
}
```

- [x] cache lookups
- [ ] cache invalidation

---

Let me know if you want **tests** for it.
